import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError, conflict, notFound } from "../lib/errors";
import { randomCode } from "../lib/security";
import { computeRefund, DEFAULT_POLICY, type PolicySnapshot } from "./policy";
import type { Mailer, EmailResult } from "./mailer";

type Tx = Prisma.TransactionClient;
type Db = PrismaClient | Tx;

// So sanh/ghi thoi gian bang UTC, khong phu thuoc timezone cua session PostgreSQL
// (cot la TIMESTAMP khong co mui gio, Prisma luu UTC).
const NOW_UTC = Prisma.sql`(now() AT TIME ZONE 'UTC')`;

export const MAX_SEATS_PER_BOOKING = 5;
export const MAX_PENDING_PER_USER = 3;

export interface BookingConfig {
  holdMinutes: number;
}

export const bookingInclude = {
  trip: { include: { route: true, bus: true } },
  seats: { include: { seat: true }, orderBy: { createdAt: "asc" } },
  payments: { orderBy: { createdAt: "asc" } },
  cancellationRecord: true,
} satisfies Prisma.BookingInclude;

/**
 * Giai phong ghe cua moi booking PENDING da het han giu (hold). Idempotent, an toan chay song song.
 * Mot cau lenh duy nhat (CTE) => nguyen tu. Dung ca cho job nen va "lazy expire" truoc khi doc/dat ghe.
 */
export async function expireStaleHolds(db: Db, tripId?: string): Promise<number> {
  const tripFilter = tripId ? Prisma.sql`AND "tripId" = ${tripId}::uuid` : Prisma.empty;
  return db.$executeRaw`
    WITH expired AS (
      UPDATE "Booking" SET "status" = 'EXPIRED', "updatedAt" = ${NOW_UTC}
      WHERE "status" = 'PENDING' AND "holdExpiresAt" < ${NOW_UTC} ${tripFilter}
      RETURNING "id"
    ), rel AS (
      UPDATE "BookingSeat" bs SET "isActive" = false, "releasedAt" = ${NOW_UTC}
      FROM expired WHERE bs."bookingId" = expired."id" AND bs."isActive"
      RETURNING bs."seatId"
    ), pay AS (
      UPDATE "Payment" p SET "status" = 'EXPIRED', "updatedAt" = ${NOW_UTC}
      FROM expired WHERE p."bookingId" = expired."id" AND p."status" = 'PENDING'
      RETURNING p."id"
    )
    UPDATE "Seat" s SET "status" = 'AVAILABLE', "heldUntil" = NULL, "updatedAt" = ${NOW_UTC}
    FROM rel WHERE s."id" = rel."seatId" AND s."status" = 'HELD'`;
}

async function releaseBookingSeats(tx: Tx, bookingId: string) {
  await tx.$executeRaw`
    WITH rel AS (
      UPDATE "BookingSeat" SET "isActive" = false, "releasedAt" = ${NOW_UTC}
      WHERE "bookingId" = ${bookingId}::uuid AND "isActive" RETURNING "seatId"
    )
    UPDATE "Seat" s SET "status" = 'AVAILABLE', "heldUntil" = NULL, "updatedAt" = ${NOW_UTC}
    FROM rel WHERE s."id" = rel."seatId" AND s."status" IN ('HELD', 'BOOKED')`;
}

interface LockedBooking {
  id: string;
  userId: string;
  tripId: string;
  status: string;
  holdExpiresAt: Date | null;
  totalAmount: Prisma.Decimal;
  cancellationPolicySnapshot: unknown;
}

async function lockBooking(tx: Tx, bookingId: string): Promise<LockedBooking | undefined> {
  const rows = await tx.$queryRaw<LockedBooking[]>`
    SELECT "id", "userId", "tripId", "status", "holdExpiresAt", "totalAmount", "cancellationPolicySnapshot"
    FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE`;
  return rows[0];
}

export interface CreateBookingInput {
  tripId: string;
  seats: { seatNumber: string; passengerName: string; passengerPhone?: string | undefined }[];
}

export function createBookingService(prisma: PrismaClient, cfg: BookingConfig, mailer: Mailer) {
  async function loadBooking(id: string) {
    return prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  }

  return {
    expireStaleHolds: () => expireStaleHolds(prisma),

    async create(userId: string, input: CreateBookingInput) {
      const seatNumbers = input.seats.map((s) => s.seatNumber);
      if (new Set(seatNumbers).size !== seatNumbers.length) throw new AppError(400, "DUPLICATE_SEAT", "Ghe bi chon trung");
      if (seatNumbers.length < 1 || seatNumbers.length > MAX_SEATS_PER_BOOKING) {
        throw new AppError(400, "TOO_MANY_SEATS", `Moi booking chon 1-${MAX_SEATS_PER_BOOKING} ghe`);
      }

      try {
        const bookingId = await prisma.$transaction(async (tx) => {
          const trip = await tx.trip.findUnique({ where: { id: input.tripId } });
          if (!trip) throw notFound("Khong tim thay chuyen");
          if (trip.status !== "SCHEDULED" || trip.departureTime.getTime() <= Date.now()) {
            throw new AppError(409, "TRIP_NOT_BOOKABLE", "Chuyen khong con nhan dat ve");
          }

          // Giai phong cac hold da het han cua chuyen nay truoc khi kiem tra ghe.
          await expireStaleHolds(tx, trip.id);

          const pending = await tx.booking.count({ where: { userId, status: "PENDING" } });
          if (pending >= MAX_PENDING_PER_USER) {
            throw new AppError(409, "TOO_MANY_PENDING", "Ban dang giu qua nhieu don chua thanh toan");
          }

          // KHOA cac dong ghe theo thu tu id on dinh => khong deadlock, tuan tu hoa cac request tranh cung ghe.
          const locked = await tx.$queryRaw<{ id: string; seatNumber: string; status: string }[]>`
            SELECT "id", "seatNumber", "status" FROM "Seat"
            WHERE "tripId" = ${trip.id}::uuid AND "seatNumber" IN (${Prisma.join(seatNumbers)})
            ORDER BY "id" FOR UPDATE`;
          if (locked.length !== seatNumbers.length) {
            const found = new Set(locked.map((s) => s.seatNumber));
            throw new AppError(400, "INVALID_SEAT", "Ghe khong ton tai tren chuyen nay", {
              seats: seatNumbers.filter((n) => !found.has(n)),
            });
          }
          const unavailable = locked.filter((s) => s.status !== "AVAILABLE").map((s) => s.seatNumber);
          if (unavailable.length) throw new AppError(409, "SEAT_UNAVAILABLE", "Ghe da duoc giu hoac da ban", { seats: unavailable });

          const policy = await tx.cancellationPolicy.findFirst({ where: { isActive: true }, include: { tiers: true } });
          const snapshot: PolicySnapshot = policy
            ? { name: policy.name, tiers: policy.tiers.map((t) => ({ minHoursBefore: t.minHoursBefore, refundPercent: t.refundPercent })) }
            : DEFAULT_POLICY;

          // Gia do SERVER tinh tu Trip.price; khong nhan gia tu client.
          const total = trip.price.mul(seatNumbers.length);
          const holdExpiresAt = new Date(Date.now() + cfg.holdMinutes * 60_000);
          const seatBySeatNumber = new Map(locked.map((s) => [s.seatNumber, s.id]));

          const booking = await tx.booking.create({
            data: {
              bookingCode: randomCode("BK", 8),
              userId,
              tripId: trip.id,
              totalAmount: total,
              holdExpiresAt,
              cancellationPolicySnapshot: snapshot as unknown as Prisma.InputJsonValue,
            },
          });
          for (const s of input.seats) {
            await tx.bookingSeat.create({
              data: {
                bookingId: booking.id,
                seatId: seatBySeatNumber.get(s.seatNumber)!,
                passengerName: s.passengerName.trim(),
                passengerPhone: s.passengerPhone ?? null,
                ticketCode: randomCode("TK", 10),
                price: trip.price,
              },
            });
          }
          await tx.seat.updateMany({
            where: { id: { in: [...seatBySeatNumber.values()] } },
            data: { status: "HELD", heldUntil: holdExpiresAt },
          });
          return booking.id;
        });
        return (await loadBooking(bookingId))!;
      } catch (e) {
        // Phong thu cuoi: partial unique index tu choi neu co loi logic o tren.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
          throw conflict("SEAT_UNAVAILABLE", "Ghe vua duoc nguoi khac giu");
        }
        throw e;
      }
    },

    /** Thanh toan MO PHONG: khong co tien that. Idempotent theo idempotencyKey. */
    async pay(userId: string, bookingId: string, input: { idempotencyKey: string; outcome: "success" | "fail" }) {
      const result = await prisma.$transaction(async (tx) => {
        const b = await lockBooking(tx, bookingId);
        if (!b || b.userId !== userId) throw notFound("Khong tim thay booking");

        const existing = await tx.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (existing) {
          if (existing.bookingId !== b.id) throw conflict("IDEMPOTENCY_KEY_REUSED", "Idempotency key da dung cho booking khac");
          return { kind: "replay" as const, paymentId: existing.id };
        }
        if (b.status === "CONFIRMED" || b.status === "COMPLETED") throw conflict("ALREADY_PAID", "Booking da duoc thanh toan");
        if (b.status !== "PENDING") throw conflict("BOOKING_NOT_PAYABLE", `Booking dang o trang thai ${b.status}`);
        if (!b.holdExpiresAt || b.holdExpiresAt.getTime() <= Date.now()) return { kind: "expired" as const };

        const ok = input.outcome === "success";
        const payment = await tx.payment.create({
          data: {
            bookingId: b.id,
            amount: b.totalAmount, // luon lay tu booking tren server
            status: ok ? "SUCCESS" : "FAILED",
            method: "SIMULATED",
            idempotencyKey: input.idempotencyKey,
            failureReason: ok ? null : "Thanh toan mo phong bi tu choi",
            paidAt: ok ? new Date() : null,
          },
        });
        if (ok) {
          await tx.booking.update({ where: { id: b.id }, data: { status: "CONFIRMED", confirmedAt: new Date(), holdExpiresAt: null } });
          await tx.$executeRaw`
            UPDATE "Seat" s SET "status" = 'BOOKED', "heldUntil" = NULL, "updatedAt" = ${NOW_UTC}
            FROM "BookingSeat" bs WHERE bs."bookingId" = ${b.id}::uuid AND bs."isActive" AND bs."seatId" = s."id"`;
        }
        return { kind: "done" as const, paymentId: payment.id, confirmed: ok };
      });

      if (result.kind === "expired") {
        await expireStaleHolds(prisma);
        throw new AppError(409, "HOLD_EXPIRED", "Het thoi gian giu ghe, vui long dat lai");
      }

      const booking = (await loadBooking(bookingId))!;
      const payment = booking.payments.find((p) => p.id === result.paymentId)!;
      let email: EmailResult | null = null;
      if (result.kind === "done" && result.confirmed) {
        const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
        email = await mailer.sendBookingConfirmation({
          to: user.email,
          fullName: user.fullName,
          bookingCode: booking.bookingCode,
          route: `${booking.trip.route.originCity} - ${booking.trip.route.destinationCity}`,
          departureTime: booking.trip.departureTime,
          seats: booking.seats.map((s) => s.seat.seatNumber),
          totalAmount: booking.totalAmount.toString(),
        });
      }
      return { booking, payment, replayed: result.kind === "replay", email };
    },

    /** Huy ve: hoan tien (mo phong) tinh theo CHINH SACH DA CHUP luc dat. */
    async cancel(actor: { id: string; role: "CUSTOMER" | "ADMIN" }, bookingId: string, reason?: string) {
      await prisma.$transaction(async (tx) => {
        const b = await lockBooking(tx, bookingId);
        if (!b || (actor.role !== "ADMIN" && b.userId !== actor.id)) throw notFound("Khong tim thay booking");
        const record = (data: { refundPercent: number; refundAmount: Prisma.Decimal; refundStatus: "REFUNDED" | "SUCCESS"; policyApplied: object }) =>
          tx.cancellationRecord.create({
            data: { bookingId: b.id, cancelledById: actor.id, reason: reason ?? null, ...data, policyApplied: data.policyApplied as Prisma.InputJsonValue },
          });

        if (b.status === "PENDING") {
          // Chua thanh toan: huy giu cho, khong co gi de hoan.
          await tx.booking.update({ where: { id: b.id }, data: { status: "CANCELLED" } });
          await tx.payment.updateMany({ where: { bookingId: b.id, status: "PENDING" }, data: { status: "EXPIRED" } });
          await releaseBookingSeats(tx, b.id);
          await record({ refundPercent: 0, refundAmount: new Prisma.Decimal(0), refundStatus: "SUCCESS", policyApplied: { note: "Huy truoc khi thanh toan" } });
          return;
        }
        if (b.status !== "CONFIRMED") throw conflict("CANNOT_CANCEL", `Khong the huy booking o trang thai ${b.status}`);

        const trip = await tx.trip.findUniqueOrThrow({ where: { id: b.tripId } });
        const snapshot = b.cancellationPolicySnapshot as PolicySnapshot;
        const decision = computeRefund(snapshot, b.totalAmount, trip.departureTime, new Date());
        if (!decision.cancellable) throw conflict("CANNOT_CANCEL_DEPARTED", "Chuyen da khoi hanh, khong the huy");

        const refunded = decision.refundAmount.gt(0);
        await record({
          refundPercent: decision.refundPercent,
          refundAmount: decision.refundAmount,
          // Hoan tien MO PHONG: REFUNDED neu co so tien hoan; SUCCESS = khong co khoan nao can hoan.
          refundStatus: refunded ? "REFUNDED" : "SUCCESS",
          policyApplied: { snapshot, hoursBefore: Number(decision.hoursBefore.toFixed(2)) },
        });
        if (refunded) await tx.payment.updateMany({ where: { bookingId: b.id, status: "SUCCESS" }, data: { status: "REFUNDED" } });
        await tx.booking.update({ where: { id: b.id }, data: { status: "CANCELLED" } });
        await releaseBookingSeats(tx, b.id);
      });
      return (await loadBooking(bookingId))!;
    },

    async listForUser(userId: string) {
      await expireStaleHolds(prisma);
      return prisma.booking.findMany({ where: { userId }, include: bookingInclude, orderBy: { createdAt: "desc" } });
    },

    async getForUser(userId: string, bookingId: string, isAdmin = false) {
      await expireStaleHolds(prisma);
      const b = await loadBooking(bookingId);
      if (!b || (!isAdmin && b.userId !== userId)) throw notFound("Khong tim thay booking");
      return b;
    },
  };
}

export type BookingService = ReturnType<typeof createBookingService>;

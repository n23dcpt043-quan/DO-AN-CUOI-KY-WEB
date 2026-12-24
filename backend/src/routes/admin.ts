import { Router } from "express";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { AppError, conflict, notFound } from "../lib/errors";
import { generateSeatNumbers } from "../lib/seatLayout";
import { dateOnly, idParams, pagination, uuid, vnDayRange } from "../lib/validation";
import { createAuthenticate, requireRole } from "../middleware/auth";
import { bookingInclude, expireStaleHolds, type BookingService } from "../services/booking";

const money = z.coerce.number().min(0).max(1_000_000_000).transform((n) => new Prisma.Decimal(n.toFixed(2)));
const activeBookingStatuses = ["PENDING", "CONFIRMED", "COMPLETED"] as const;

function csvCell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // chong CSV/formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function adminRouter(prisma: PrismaClient, bookings: BookingService, accessSecret: string) {
  const r = Router();
  r.use(createAuthenticate(prisma, accessSecret), requireRole("ADMIN"));

  // ---------- Dashboard ----------
  r.get("/dashboard", async (_req, res) => {
    await expireStaleHolds(prisma);
    const [gross, refunds, byStatus, customers, buses, upcomingTrips, recent, seatAgg] = await Promise.all([
      prisma.payment.aggregate({ _sum: { amount: true }, where: { status: { in: ["SUCCESS", "REFUNDED"] } } }),
      prisma.cancellationRecord.aggregate({ _sum: { refundAmount: true }, where: { refundStatus: "REFUNDED" } }),
      prisma.booking.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.user.count({ where: { role: "CUSTOMER" } }),
      prisma.bus.count({ where: { isActive: true } }),
      prisma.trip.count({ where: { status: "SCHEDULED", departureTime: { gt: new Date() } } }),
      prisma.booking.findMany({ take: 5, orderBy: { createdAt: "desc" }, include: { user: { select: { fullName: true, email: true } }, trip: { include: { route: true } } } }),
      prisma.seat.groupBy({ by: ["status"], where: { trip: { status: "SCHEDULED", departureTime: { gt: new Date() } } }, _count: { _all: true } }),
    ]);
    const grossAmount = gross._sum.amount ?? new Prisma.Decimal(0);
    const refundAmount = refunds._sum.refundAmount ?? new Prisma.Decimal(0);
    res.json({
      revenue: { gross: grossAmount, refunds: refundAmount, net: grossAmount.sub(refundAmount) },
      bookingsByStatus: Object.fromEntries(byStatus.map((x) => [x.status, x._count._all])),
      customers,
      activeBuses: buses,
      upcomingTrips,
      upcomingSeats: Object.fromEntries(seatAgg.map((x) => [x.status, x._count._all])),
      recentBookings: recent,
    });
  });

  // ---------- Buses ----------
  const busBody = z.object({
    plateNumber: z.string().trim().min(4).max(20),
    busType: z.enum(["SEATER", "SLEEPER", "LIMOUSINE"]).default("SEATER"),
    seatCount: z.number().int().min(1).max(60),
    seatsPerRow: z.number().int().min(1).max(6).default(4),
    isActive: z.boolean().default(true),
  });
  r.get("/buses", async (_req, res) => res.json({ buses: await prisma.bus.findMany({ orderBy: { plateNumber: "asc" }, include: { _count: { select: { trips: true } } } }) }));
  r.post("/buses", async (req, res) => {
    const body = busBody.parse(req.body);
    generateSeatNumbers(body.seatCount, body.seatsPerRow); // nem loi neu so hang > 26
    res.status(201).json({ bus: await prisma.bus.create({ data: body }) });
  });
  r.put("/buses/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    const body = busBody.parse(req.body);
    const bus = await prisma.bus.findUnique({ where: { id }, include: { _count: { select: { trips: true } } } });
    if (!bus) throw notFound("Khong tim thay xe");
    if (bus._count.trips > 0 && (bus.seatCount !== body.seatCount || bus.seatsPerRow !== body.seatsPerRow)) {
      throw conflict("BUS_HAS_TRIPS", "Xe da co chuyen, khong doi duoc cau hinh ghe");
    }
    res.json({ bus: await prisma.bus.update({ where: { id }, data: body }) });
  });
  r.delete("/buses/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    if ((await prisma.trip.count({ where: { busId: id } })) > 0) throw conflict("BUS_HAS_TRIPS", "Xe da co chuyen, khong the xoa (hay ngung hoat dong)");
    await prisma.bus.delete({ where: { id } });
    res.status(204).end();
  });

  // ---------- Routes ----------
  const routeBody = z.object({
    originCity: z.string().trim().min(2).max(80),
    destinationCity: z.string().trim().min(2).max(80),
    distanceKm: z.number().int().positive().max(5000).nullable().optional(),
    durationMinutes: z.number().int().positive().max(3000),
    isActive: z.boolean().default(true),
  }).refine((v) => v.originCity.toLowerCase() !== v.destinationCity.toLowerCase(), { message: "Diem di va diem den phai khac nhau" });
  r.get("/routes", async (_req, res) => res.json({ routes: await prisma.route.findMany({ orderBy: [{ originCity: "asc" }, { destinationCity: "asc" }], include: { _count: { select: { trips: true } } } }) }));
  r.post("/routes", async (req, res) => res.status(201).json({ route: await prisma.route.create({ data: routeBody.parse(req.body) }) }));
  r.put("/routes/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json({ route: await prisma.route.update({ where: { id }, data: routeBody.parse(req.body) }) });
  });
  r.delete("/routes/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    if ((await prisma.trip.count({ where: { routeId: id } })) > 0) throw conflict("ROUTE_HAS_TRIPS", "Tuyen da co chuyen, khong the xoa (hay ngung hoat dong)");
    await prisma.route.delete({ where: { id } });
    res.status(204).end();
  });

  // ---------- Trips ----------
  const tripBody = z.object({
    routeId: uuid,
    busId: uuid,
    departureTime: z.coerce.date(),
    arrivalTime: z.coerce.date().optional(),
    price: money,
  });

  async function assertBusFree(busId: string, dep: Date, arr: Date, excludeTripId?: string) {
    const clash = await prisma.trip.count({
      where: { busId, status: { not: "CANCELLED" }, departureTime: { lt: arr }, arrivalTime: { gt: dep }, ...(excludeTripId ? { id: { not: excludeTripId } } : {}) },
    });
    if (clash > 0) throw conflict("BUS_BUSY", "Xe da co chuyen khac trong khoang thoi gian nay");
  }
  const bookingCountOf = (tripId: string) => prisma.booking.count({ where: { tripId, status: { in: [...activeBookingStatuses] } } });

  r.get("/trips", async (req, res) => {
    const q = z.object({ routeId: uuid.optional(), status: z.enum(["SCHEDULED", "DEPARTED", "COMPLETED", "CANCELLED"]).optional(), date: dateOnly.optional(), ...pagination.shape }).parse(req.query);
    const range = q.date ? vnDayRange(q.date) : null;
    const where: Prisma.TripWhereInput = { ...(q.routeId ? { routeId: q.routeId } : {}), ...(q.status ? { status: q.status } : {}), ...(range ? { departureTime: { gte: range.start, lt: range.end } } : {}) };
    const [items, total] = await Promise.all([
      prisma.trip.findMany({ where, include: { route: true, bus: true, _count: { select: { bookings: true } } }, orderBy: { departureTime: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      prisma.trip.count({ where }),
    ]);
    res.json({ items, total, page: q.page, pageSize: q.pageSize });
  });

  r.post("/trips", async (req, res) => {
    const body = tripBody.parse(req.body);
    const [route, bus] = await Promise.all([prisma.route.findUnique({ where: { id: body.routeId } }), prisma.bus.findUnique({ where: { id: body.busId } })]);
    if (!route || !route.isActive) throw new AppError(400, "INVALID_ROUTE", "Tuyen khong ton tai hoac da ngung");
    if (!bus || !bus.isActive) throw new AppError(400, "INVALID_BUS", "Xe khong ton tai hoac da ngung");
    const arrival = body.arrivalTime ?? new Date(body.departureTime.getTime() + route.durationMinutes * 60_000);
    if (arrival <= body.departureTime) throw new AppError(400, "INVALID_TIME", "Gio den phai sau gio di");
    if (body.departureTime.getTime() <= Date.now()) throw new AppError(400, "INVALID_TIME", "Gio khoi hanh phai o tuong lai");
    await assertBusFree(bus.id, body.departureTime, arrival);
    const trip = await prisma.$transaction(async (tx) => {
      const t = await tx.trip.create({ data: { routeId: route.id, busId: bus.id, departureTime: body.departureTime, arrivalTime: arrival, price: body.price } });
      await tx.seat.createMany({ data: generateSeatNumbers(bus.seatCount, bus.seatsPerRow).map((seatNumber) => ({ tripId: t.id, seatNumber })) });
      return t;
    });
    res.status(201).json({ trip });
  });

  r.get("/trips/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    await expireStaleHolds(prisma, id);
    const trip = await prisma.trip.findUnique({
      where: { id },
      include: { route: true, bus: true, seats: { orderBy: { seatNumber: "asc" }, include: { bookingSeats: { where: { isActive: true }, include: { booking: { select: { bookingCode: true, status: true, user: { select: { fullName: true } } } } } } } } },
    });
    if (!trip) throw notFound("Khong tim thay chuyen");
    res.json({ trip });
  });

  r.put("/trips/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    const body = tripBody.extend({ status: z.enum(["SCHEDULED", "CANCELLED"]).default("SCHEDULED") }).parse(req.body);
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) throw notFound("Khong tim thay chuyen");
    // Khong sua chuyen da co booking con hieu luc/da xac nhan de khong lam sai lech lich su.
    if ((await bookingCountOf(id)) > 0) throw conflict("TRIP_HAS_BOOKINGS", "Chuyen da co booking, khong the chinh sua");
    const route = await prisma.route.findUnique({ where: { id: body.routeId } });
    const bus = await prisma.bus.findUnique({ where: { id: body.busId } });
    if (!route || !bus) throw new AppError(400, "INVALID_REFERENCE", "Tuyen hoac xe khong ton tai");
    const arrival = body.arrivalTime ?? new Date(body.departureTime.getTime() + route.durationMinutes * 60_000);
    if (arrival <= body.departureTime) throw new AppError(400, "INVALID_TIME", "Gio den phai sau gio di");
    if (body.status !== "CANCELLED") await assertBusFree(bus.id, body.departureTime, arrival, id);
    const busChanged = bus.id !== trip.busId;
    if (busChanged && (await prisma.bookingSeat.count({ where: { seat: { tripId: id } } })) > 0) {
      throw conflict("TRIP_HAS_BOOKINGS", "Chuyen da co lich su dat ghe, khong doi xe duoc");
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (busChanged) {
        await tx.seat.deleteMany({ where: { tripId: id } });
        await tx.seat.createMany({ data: generateSeatNumbers(bus.seatCount, bus.seatsPerRow).map((seatNumber) => ({ tripId: id, seatNumber })) });
      }
      return tx.trip.update({ where: { id }, data: { routeId: route.id, busId: bus.id, departureTime: body.departureTime, arrivalTime: arrival, price: body.price, status: body.status } });
    });
    res.json({ trip: updated });
  });

  r.delete("/trips/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    if ((await prisma.booking.count({ where: { tripId: id } })) > 0) throw conflict("TRIP_HAS_BOOKINGS", "Chuyen da co booking, khong the xoa");
    await prisma.trip.delete({ where: { id } });
    res.status(204).end();
  });

  // Khoa/mo khoa ghe theo tung chuyen (BLOCKED <-> AVAILABLE).
  r.patch("/trips/:id/seats/:seatNumber", async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { seatNumber } = z.object({ seatNumber: z.string().min(1).max(10) }).parse(req.params);
    const { status } = z.object({ status: z.enum(["BLOCKED", "AVAILABLE"]) }).parse(req.body);
    await prisma.$transaction(async (tx) => {
      await expireStaleHolds(tx, id);
      const rows = await tx.$queryRaw<{ id: string; status: string }[]>`SELECT "id", "status" FROM "Seat" WHERE "tripId" = ${id}::uuid AND "seatNumber" = ${seatNumber} FOR UPDATE`;
      const seat = rows[0];
      if (!seat) throw notFound("Khong tim thay ghe");
      const from = status === "BLOCKED" ? "AVAILABLE" : "BLOCKED";
      if (seat.status !== from) throw conflict("SEAT_STATE_CONFLICT", `Ghe dang o trang thai ${seat.status}, khong the chuyen sang ${status}`);
      await tx.seat.update({ where: { id: seat.id }, data: { status } });
    });
    res.json({ seatNumber, status });
  });

  // ---------- Bookings ----------
  r.get("/bookings", async (req, res) => {
    const q = z.object({ status: z.enum(["PENDING", "CONFIRMED", "CANCELLED", "EXPIRED", "COMPLETED"]).optional(), q: z.string().trim().max(100).optional(), tripId: uuid.optional(), from: dateOnly.optional(), to: dateOnly.optional(), ...pagination.shape }).parse(req.query);
    await expireStaleHolds(prisma);
    const where: Prisma.BookingWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.tripId ? { tripId: q.tripId } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: vnDayRange(q.from).start } : {}), ...(q.to ? { lt: vnDayRange(q.to).end } : {}) } } : {}),
      ...(q.q ? { OR: [{ bookingCode: { contains: q.q.toUpperCase() } }, { user: { email: { contains: q.q, mode: "insensitive" } } }, { user: { fullName: { contains: q.q, mode: "insensitive" } } }] } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.booking.findMany({ where, include: { user: { select: { id: true, fullName: true, email: true } }, trip: { include: { route: true } }, _count: { select: { seats: true } } }, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      prisma.booking.count({ where }),
    ]);
    res.json({ items, total, page: q.page, pageSize: q.pageSize });
  });
  r.get("/bookings/:id", async (req, res) => {
    const { id } = idParams.parse(req.params);
    await expireStaleHolds(prisma);
    const booking = await prisma.booking.findUnique({ where: { id }, include: { ...bookingInclude, user: { select: { id: true, fullName: true, email: true, phone: true } } } });
    if (!booking) throw notFound("Khong tim thay booking");
    res.json({ booking });
  });
  r.post("/bookings/:id/cancel", async (req, res) => {
    const { id } = idParams.parse(req.params);
    const body = z.object({ reason: z.string().trim().max(300).optional() }).parse(req.body ?? {});
    res.json({ booking: await bookings.cancel({ id: req.auth!.id, role: "ADMIN" }, id, body.reason ?? "Huy boi quan tri vien") });
  });

  // ---------- Customers ----------
  r.get("/customers", async (req, res) => {
    const q = z.object({ q: z.string().trim().max(100).optional(), ...pagination.shape }).parse(req.query);
    const where: Prisma.UserWhereInput = { role: "CUSTOMER", ...(q.q ? { OR: [{ email: { contains: q.q, mode: "insensitive" } }, { fullName: { contains: q.q, mode: "insensitive" } }, { phone: { contains: q.q } }] } : {}) };
    const [items, total] = await Promise.all([
      prisma.user.findMany({ where, select: { id: true, email: true, fullName: true, phone: true, status: true, createdAt: true, _count: { select: { bookings: true } } }, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      prisma.user.count({ where }),
    ]);
    res.json({ items, total, page: q.page, pageSize: q.pageSize });
  });
  r.patch("/customers/:id/status", async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { status } = z.object({ status: z.enum(["ACTIVE", "LOCKED"]) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user || user.role !== "CUSTOMER") throw notFound("Khong tim thay khach hang");
    await prisma.user.update({ where: { id }, data: { status } });
    if (status === "LOCKED") await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    res.json({ id, status });
  });

  // ---------- Cancellation policy ----------
  r.get("/cancellation-policy", async (_req, res) => {
    const policy = await prisma.cancellationPolicy.findFirst({ where: { isActive: true }, include: { tiers: { orderBy: { minHoursBefore: "desc" } } } });
    res.json({ policy });
  });
  r.put("/cancellation-policy", async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().min(1).max(80),
        tiers: z.array(z.object({ minHoursBefore: z.number().int().min(0).max(24 * 365), refundPercent: z.number().int().min(0).max(100) })).min(1).max(10),
      })
      .refine((v) => new Set(v.tiers.map((t) => t.minHoursBefore)).size === v.tiers.length, { message: "minHoursBefore khong duoc trung nhau" })
      .parse(req.body);
    // Tao PHIEN BAN MOI; booking cu giu ban chup chinh sach luc dat nen khong bi anh huong hoi to.
    const policy = await prisma.$transaction(async (tx) => {
      await tx.cancellationPolicy.updateMany({ where: { isActive: true }, data: { isActive: false } });
      return tx.cancellationPolicy.create({ data: { name: body.name, isActive: true, tiers: { create: body.tiers } }, include: { tiers: { orderBy: { minHoursBefore: "desc" } } } });
    });
    res.json({ policy });
  });

  // ---------- Reports ----------
  r.get("/reports/revenue", async (req, res) => {
    const q = z.object({ from: dateOnly, to: dateOnly, groupBy: z.enum(["day", "route", "trip"]).default("day"), format: z.enum(["json", "csv"]).default("json") }).parse(req.query);
    const start = vnDayRange(q.from).start;
    const end = vnDayRange(q.to).end;
    if (end <= start) throw new AppError(400, "INVALID_RANGE", "Khoang thoi gian khong hop le");
    const [payments, refunds] = await Promise.all([
      prisma.payment.findMany({ where: { status: { in: ["SUCCESS", "REFUNDED"] }, paidAt: { gte: start, lt: end } }, include: { booking: { include: { trip: { include: { route: true } }, _count: { select: { seats: true } } } } } }),
      prisma.cancellationRecord.findMany({ where: { refundStatus: "REFUNDED", createdAt: { gte: start, lt: end } }, include: { booking: { include: { trip: { include: { route: true } } } } } }),
    ]);
    type Row = { key: string; label: string; bookings: number; tickets: number; gross: Prisma.Decimal; refunds: Prisma.Decimal };
    const rows = new Map<string, Row>();
    const dayOf = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
    const keyOf = (b: { trip: { id: string; departureTime: Date; route: { originCity: string; destinationCity: string } } }, when: Date) => {
      const route = `${b.trip.route.originCity} - ${b.trip.route.destinationCity}`;
      if (q.groupBy === "day") return { key: dayOf(when), label: dayOf(when) };
      if (q.groupBy === "route") return { key: route, label: route };
      return { key: b.trip.id, label: `${route} (${dayOf(b.trip.departureTime)} ${new Date(b.trip.departureTime.getTime() + 7 * 3_600_000).toISOString().slice(11, 16)})` };
    };
    const get = (k: { key: string; label: string }) => {
      let row = rows.get(k.key);
      if (!row) rows.set(k.key, (row = { ...k, bookings: 0, tickets: 0, gross: new Prisma.Decimal(0), refunds: new Prisma.Decimal(0) }));
      return row;
    };
    for (const p of payments) {
      const row = get(keyOf(p.booking, p.paidAt ?? p.createdAt));
      row.bookings += 1;
      row.tickets += p.booking._count.seats;
      row.gross = row.gross.add(p.amount);
    }
    for (const c of refunds) {
      const row = get(keyOf(c.booking, c.createdAt));
      row.refunds = row.refunds.add(c.refundAmount);
    }
    const data = [...rows.values()].sort((a, b) => a.key.localeCompare(b.key)).map((x) => ({ ...x, net: x.gross.sub(x.refunds) }));
    const zero = new Prisma.Decimal(0);
    const totals = { bookings: data.reduce((s, x) => s + x.bookings, 0), tickets: data.reduce((s, x) => s + x.tickets, 0), gross: data.reduce((s, x) => s.add(x.gross), zero), refunds: data.reduce((s, x) => s.add(x.refunds), zero), net: data.reduce((s, x) => s.add(x.net), zero) };

    if (q.format === "csv") {
      const lines = [["Nhom", "So booking", "So ve", "Doanh thu gop", "Hoan tien", "Doanh thu rong"].join(",")];
      for (const x of data) lines.push([x.label, x.bookings, x.tickets, x.gross, x.refunds, x.net].map(csvCell).join(","));
      lines.push(["TONG", totals.bookings, totals.tickets, totals.gross, totals.refunds, totals.net].map(csvCell).join(","));
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="doanh-thu-${q.from}-${q.to}.csv"`);
      return void res.send("\uFEFF" + lines.join("\r\n"));
    }
    res.json({ from: q.from, to: q.to, groupBy: q.groupBy, rows: data, totals });
  });

  return r;
}

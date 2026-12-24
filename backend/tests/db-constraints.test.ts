/**
 * Kiem chung migration SQL va cac rang buoc nghiep vu bang PGlite (PostgreSQL chay trong WASM).
 * GIOI HAN: PGlite la mot ket noi duy nhat, nen file nay KHONG chung minh duoc hanh vi
 * dong thoi nhieu ket noi (SELECT ... FOR UPDATE). Test do phai chay tren PostgreSQL that.
 */
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const migrationsDir = join(__dirname, "..", "prisma", "migrations");

async function freshDb() {
  const db = new PGlite();
  const dirs = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const d of dirs) await db.exec(readFileSync(join(migrationsDir, d, "migration.sql"), "utf8"));
  return db;
}

async function expectPgError(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toMatchObject({ code });
}

let db: PGlite;
let ids: { user: string; trip: string; trip2: string; seatA1: string; seatA2: string; booking1: string; booking2: string };

async function one(sql: string, params: unknown[] = []): Promise<string> {
  const r = await db.query<{ id: string }>(sql, params);
  return r.rows[0]!.id;
}

beforeEach(async () => {
  db = await freshDb();
  const user = await one(`INSERT INTO "User"(email,"passwordHash","fullName","updatedAt") VALUES ('a@x.test','hash','A',now()) RETURNING id`);
  const bus = await one(`INSERT INTO "Bus"("plateNumber","seatCount","updatedAt") VALUES ('51B-00001',8,now()) RETURNING id`);
  const route = await one(`INSERT INTO "Route"("originCity","destinationCity","durationMinutes","updatedAt") VALUES ('HCM','Da Lat',420,now()) RETURNING id`);
  const trip = await one(`INSERT INTO "Trip"("routeId","busId","departureTime","arrivalTime",price,"updatedAt") VALUES ($1,$2,'2027-01-10 08:00','2027-01-10 15:00',250000,now()) RETURNING id`, [route, bus]);
  const trip2 = await one(`INSERT INTO "Trip"("routeId","busId","departureTime","arrivalTime",price,"updatedAt") VALUES ($1,$2,'2027-01-11 08:00','2027-01-11 15:00',250000,now()) RETURNING id`, [route, bus]);
  const seatA1 = await one(`INSERT INTO "Seat"("tripId","seatNumber","updatedAt") VALUES ($1,'A1',now()) RETURNING id`, [trip]);
  const seatA2 = await one(`INSERT INTO "Seat"("tripId","seatNumber","updatedAt") VALUES ($1,'A2',now()) RETURNING id`, [trip]);
  const mkBooking = (code: string) =>
    one(`INSERT INTO "Booking"("bookingCode","userId","tripId","totalAmount","holdExpiresAt","cancellationPolicySnapshot","updatedAt") VALUES ($1,$2,$3,250000,now()+interval '10 minutes','[]',now()) RETURNING id`, [code, user, trip]);
  ids = { user, trip, trip2, seatA1, seatA2, booking1: await mkBooking("BK1"), booking2: await mkBooking("BK2") };
});

const addSeat = (booking: string, seat: string, ticket: string) =>
  db.query(`INSERT INTO "BookingSeat"("bookingId","seatId","passengerName","ticketCode",price) VALUES ($1,$2,'P',$3,250000)`, [booking, seat, ticket]);

describe("migration", () => {
  it("chay duoc tu database rong va tao du 12 bang", async () => {
    const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`);
    expect(r.rows[0]!.n).toBe(12);
  });
});

describe("chong dat trung ghe", () => {
  it("hai booking dang hieu luc khong the giu cung mot ghe (23505)", async () => {
    await addSeat(ids.booking1, ids.seatA1, "T1");
    await expectPgError(addSeat(ids.booking2, ids.seatA1, "T2"), "23505");
  });

  it("giai phong ghe (isActive=false) thi booking khac dat duoc", async () => {
    await addSeat(ids.booking1, ids.seatA1, "T1");
    await db.query(`UPDATE "BookingSeat" SET "isActive"=false,"releasedAt"=now() WHERE "bookingId"=$1`, [ids.booking1]);
    await addSeat(ids.booking2, ids.seatA1, "T2");
    const r = await db.query<{ n: number }>(`SELECT count(*)::int n FROM "BookingSeat" WHERE "seatId"=$1 AND "isActive"`, [ids.seatA1]);
    expect(r.rows[0]!.n).toBe(1);
  });

  it("trung ticketCode bi tu choi", async () => {
    await addSeat(ids.booking1, ids.seatA1, "T1");
    await expectPgError(addSeat(ids.booking2, ids.seatA2, "T1"), "23505");
  });
});

describe("toi da 5 ghe / booking va dung chuyen", () => {
  it("ghe thu 6 bi tu choi (23514), 5 ghe dau hop le", async () => {
    for (let i = 1; i <= 6; i++) {
      await db.query(`INSERT INTO "Seat"("tripId","seatNumber","updatedAt") VALUES ($1,$2,now())`, [ids.trip, `S${i}`]);
    }
    const seats = (await db.query<{ id: string }>(`SELECT id FROM "Seat" WHERE "seatNumber" LIKE 'S%' ORDER BY "seatNumber"`)).rows;
    for (let i = 0; i < 5; i++) await addSeat(ids.booking1, seats[i]!.id, `X${i}`);
    await expectPgError(addSeat(ids.booking1, seats[5]!.id, "X5"), "23514");
  });

  it("ghe cua chuyen khac bi tu choi (23514)", async () => {
    const other = await one(`INSERT INTO "Seat"("tripId","seatNumber","updatedAt") VALUES ($1,'A1',now()) RETURNING id`, [ids.trip2]);
    await expectPgError(addSeat(ids.booking1, other, "Y1"), "23514");
  });
});

describe("thanh toan", () => {
  const pay = (key: string, status: string) =>
    db.query(`INSERT INTO "Payment"("bookingId",amount,status,"idempotencyKey","updatedAt") VALUES ($1,250000,$2::"PaymentStatus",$3,now())`, [ids.booking1, status, key]);

  it("trung idempotencyKey bi tu choi", async () => {
    await pay("k1", "PENDING");
    await expectPgError(pay("k1", "PENDING"), "23505");
  });

  it("that bai roi thu lai thanh cong duoc; thanh cong lan hai bi tu choi", async () => {
    await pay("k1", "FAILED");
    await pay("k2", "SUCCESS");
    await expectPgError(pay("k3", "SUCCESS"), "23505");
  });
});

describe("CHECK constraints", () => {
  it("ghe HELD phai co heldUntil (23514)", async () => {
    await expectPgError(db.query(`UPDATE "Seat" SET status='HELD' WHERE id=$1`, [ids.seatA1]), "23514");
    await db.query(`UPDATE "Seat" SET status='HELD',"heldUntil"=now() WHERE id=$1`, [ids.seatA1]);
  });

  it("gio den phai sau gio di; gia khong am", async () => {
    const mk = (dep: string, arr: string, price: number) =>
      db.query(`INSERT INTO "Trip"("routeId","busId","departureTime","arrivalTime",price,"updatedAt") SELECT "routeId","busId",$1::timestamp,$2::timestamp,$3,now() FROM "Trip" WHERE id=$4`, [dep, arr, price, ids.trip]);
    await expectPgError(mk("2027-02-01 10:00", "2027-02-01 09:00", 1), "23514");
    await expectPgError(mk("2027-02-02 10:00", "2027-02-02 12:00", -1), "23514");
  });

  it("mot xe khong xuat ben hai chuyen cung gio (23505)", async () => {
    await expectPgError(
      db.query(`INSERT INTO "Trip"("routeId","busId","departureTime","arrivalTime",price,"updatedAt") SELECT "routeId","busId","departureTime","arrivalTime",1,now() FROM "Trip" WHERE id=$1`, [ids.trip]),
      "23505",
    );
  });

  it("booking PENDING phai co holdExpiresAt; tong tien khong am", async () => {
    await expectPgError(
      db.query(`INSERT INTO "Booking"("bookingCode","userId","tripId","totalAmount","cancellationPolicySnapshot","updatedAt") VALUES ('BK9',$1,$2,1,'[]',now())`, [ids.user, ids.trip]),
      "23514",
    );
    await expectPgError(
      db.query(`INSERT INTO "Booking"("bookingCode","userId","tripId","totalAmount","holdExpiresAt","cancellationPolicySnapshot","updatedAt") VALUES ('BK8',$1,$2,-1,now(),'[]',now())`, [ids.user, ids.trip]),
      "23514",
    );
  });

  it("ty le hoan tien phai trong 0..100", async () => {
    const pol = await one(`INSERT INTO "CancellationPolicy"(name) VALUES ('p') RETURNING id`);
    await expectPgError(db.query(`INSERT INTO "CancellationPolicyTier"("policyId","minHoursBefore","refundPercent") VALUES ($1,24,101)`, [pol]), "23514");
  });

  it("chi mot chinh sach huy duoc active", async () => {
    await db.query(`INSERT INTO "CancellationPolicy"(name,"isActive") VALUES ('p1',true)`);
    await db.query(`INSERT INTO "CancellationPolicy"(name,"isActive") VALUES ('p2',false)`);
    await expectPgError(db.query(`INSERT INTO "CancellationPolicy"(name,"isActive") VALUES ('p3',true)`), "23505");
  });
});

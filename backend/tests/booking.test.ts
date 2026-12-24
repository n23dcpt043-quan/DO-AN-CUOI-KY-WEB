import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { expireStaleHolds } from "../src/services/booking";
import { book, cancel, createAdmin, hasDb, makeTestApp, pay, registerUser, resetDb, seedTrip, setDeparture } from "./helpers";

describe.skipIf(!hasDb)("dat ve (PostgreSQL that)", () => {
  const { app, prisma } = makeTestApp();
  beforeEach(() => resetDb(prisma));
  afterAll(() => prisma.$disconnect());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const seatStatus = async (tripId: string, n: string) => (await prisma.seat.findUniqueOrThrow({ where: { tripId_seatNumber: { tripId, seatNumber: n } } })).status;

  describe("tim chuyen & so do ghe", () => {
    it("tim theo diem di/den/ngay va dem ghe con trong", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      await book(app, u.token, trip.id, ["A1", "A2"]);
      const day = new Date(trip.departureTime.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
      const res = await request(app).get("/api/trips").query({ origin: "HCM", destination: "Da Lat", date: day });
      expect(res.status).toBe(200);
      expect(res.body.trips).toHaveLength(1);
      expect(res.body.trips[0].availableSeats).toBe(6);
      expect((await request(app).get("/api/trips").query({ origin: "Ha Noi" })).body.trips).toHaveLength(0);
      expect((await request(app).get("/api/trips").query({ date: "2027-13-99" })).status).toBe(400);
    });
    it("chi tiet chuyen tra so do ghe voi trang thai", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      await book(app, u.token, trip.id, ["A1"]);
      const res = await request(app).get(`/api/trips/${trip.id}`);
      expect(res.body.trip.seats).toHaveLength(8);
      expect(res.body.trip.seats.find((s: any) => s.seatNumber === "A1").status).toBe("HELD");
      expect((await request(app).get("/api/trips/not-a-uuid")).status).toBe(400);
    });
  });

  describe("tao booking", () => {
    it("gia do server tinh, bo qua gia/userId client gui; ghe chuyen HELD", async () => {
      const { trip } = await seedTrip(prisma, { price: "250000" });
      const u = await registerUser(app);
      const res = await request(app).post("/api/bookings").set(auth(u.token)).send({
        tripId: trip.id, totalAmount: 1, price: 1, userId: "00000000-0000-0000-0000-000000000000",
        seats: [{ seatNumber: "A1", passengerName: "Nguyen Van A", price: 1 }, { seatNumber: "A2", passengerName: "Tran Thi B" }],
      });
      expect(res.status).toBe(201);
      expect(res.body.booking.status).toBe("PENDING");
      expect(res.body.booking.totalAmount).toBe("500000");
      expect(res.body.booking.userId).toBe(u.id);
      expect(res.body.booking.seats).toHaveLength(2);
      const hold = new Date(res.body.booking.holdExpiresAt).getTime() - Date.now();
      expect(hold).toBeGreaterThan(9 * 60_000);
      expect(hold).toBeLessThanOrEqual(10 * 60_000);
      expect(await seatStatus(trip.id, "A1")).toBe("HELD");
      expect(res.body.booking.cancellationPolicySnapshot.tiers.length).toBeGreaterThan(0);
    });

    it("validation: 6 ghe, ghe trung, ghe khong ton tai, chua dang nhap, 0 ghe", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      expect((await book(app, u.token, trip.id, ["A1", "A2", "A3", "A4", "B1", "B2"])).status).toBe(400);
      expect((await book(app, u.token, trip.id, ["A1", "A1"])).body.error.code).toBe("DUPLICATE_SEAT");
      const ghost = await book(app, u.token, trip.id, ["Z9"]);
      expect(ghost.status).toBe(400);
      expect(ghost.body.error.code).toBe("INVALID_SEAT");
      expect((await book(app, u.token, trip.id, [])).status).toBe(400);
      expect((await request(app).post("/api/bookings").send({ tripId: trip.id, seats: [] })).status).toBe(401);
      expect(await prisma.booking.count()).toBe(0);
    });

    it("dat dung 5 ghe duoc", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      expect((await book(app, u.token, trip.id, ["A1", "A2", "A3", "A4", "B1"])).status).toBe(201);
    });

    it("ghe da giu -> 409 va khong tao booking thu hai", async () => {
      const { trip } = await seedTrip(prisma);
      const [u1, u2] = [await registerUser(app), await registerUser(app)];
      expect((await book(app, u1.token, trip.id, ["A1"])).status).toBe(201);
      const r = await book(app, u2.token, trip.id, ["A1", "A2"]);
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe("SEAT_UNAVAILABLE");
      expect(r.body.error.details.seats).toEqual(["A1"]);
      expect(await prisma.booking.count()).toBe(1);
      expect(await seatStatus(trip.id, "A2")).toBe("AVAILABLE"); // rollback: khong giu A2
    });

    it("chuyen da khoi hanh/da huy khong dat duoc; gioi han booking PENDING moi nguoi", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      expect((await book(app, u.token, trip.id, ["A1"])).status).toBe(201);
      expect((await book(app, u.token, trip.id, ["A2"])).status).toBe(201);
      expect((await book(app, u.token, trip.id, ["A3"])).status).toBe(201);
      const fourth = await book(app, u.token, trip.id, ["A4"]);
      expect(fourth.status).toBe(409);
      expect(fourth.body.error.code).toBe("TOO_MANY_PENDING");
      const past = await seedTrip(prisma);
      await setDeparture(prisma, past.trip.id, new Date(Date.now() - 3_600_000));
      const u2 = await registerUser(app);
      expect((await book(app, u2.token, past.trip.id, ["A1"])).body.error.code).toBe("TRIP_NOT_BOOKABLE");
    });
  });

  describe("CHONG DAT TRUNG GHE khi dong thoi", () => {
    it("8 nguoi cung tranh 1 ghe: dung 1 thanh cong, 7 bi 409, khong co 500", async () => {
      const { trip } = await seedTrip(prisma);
      const users = await Promise.all(Array.from({ length: 8 }, () => registerUser(app)));
      const results = await Promise.all(users.map((u) => book(app, u.token, trip.id, ["A1"])));
      const codes = results.map((r) => r.status).sort();
      expect(codes.filter((c) => c === 201)).toHaveLength(1);
      expect(codes.filter((c) => c === 409)).toHaveLength(7);
      expect(codes.filter((c) => c >= 500)).toHaveLength(0);
      const active = await prisma.bookingSeat.count({ where: { isActive: true, seat: { tripId: trip.id, seatNumber: "A1" } } });
      expect(active).toBe(1);
      expect(await prisma.booking.count({ where: { status: "PENDING" } })).toBe(1);
    });

    it("tranh ghe chong cheo theo thu tu nguoc nhau (A1,A2 vs A2,A1) khong deadlock, khong 500", async () => {
      for (let round = 0; round < 4; round++) {
        const { trip } = await seedTrip(prisma);
        const [u1, u2, u3] = await Promise.all([registerUser(app), registerUser(app), registerUser(app)]);
        const rs = await Promise.all([book(app, u1.token, trip.id, ["A1", "A2"]), book(app, u2.token, trip.id, ["A2", "A1"]), book(app, u3.token, trip.id, ["A2", "A3", "A1"])]);
        expect(rs.map((r) => r.status).filter((s) => s >= 500)).toHaveLength(0);
        expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
        const activeSeats = await prisma.bookingSeat.findMany({ where: { isActive: true, seat: { tripId: trip.id } }, select: { seatId: true } });
        expect(new Set(activeSeats.map((s) => s.seatId)).size).toBe(activeSeats.length);
      }
    });

    it("nhieu nguoi dat ghe khac nhau cung luc deu thanh cong", async () => {
      const { trip } = await seedTrip(prisma);
      const users = await Promise.all(Array.from({ length: 6 }, () => registerUser(app)));
      const seats = ["A1", "A2", "A3", "A4", "B1", "B2"];
      const rs = await Promise.all(users.map((u, i) => book(app, u.token, trip.id, [seats[i]!])));
      expect(rs.every((r) => r.status === 201)).toBe(true);
    });

    it("CSDL tu choi du code loi: chen truc tiep BookingSeat cho ghe da giu bi chan boi index", async () => {
      const { trip } = await seedTrip(prisma);
      const [u1, u2] = [await registerUser(app), await registerUser(app)];
      const b1 = await book(app, u1.token, trip.id, ["A1"]);
      const b2 = await prisma.booking.create({ data: { bookingCode: "BKRAW00001", userId: u2.id, tripId: trip.id, totalAmount: 1, holdExpiresAt: new Date(Date.now() + 60_000), cancellationPolicySnapshot: {} } });
      const seat = await prisma.seat.findUniqueOrThrow({ where: { tripId_seatNumber: { tripId: trip.id, seatNumber: "A1" } } });
      await expect(prisma.bookingSeat.create({ data: { bookingId: b2.id, seatId: seat.id, passengerName: "X", ticketCode: "TKRAW00001", price: 1 } })).rejects.toMatchObject({ code: "P2002" });
      expect(b1.status).toBe(201);
    });
  });

  describe("het han giu ghe 10 phut", () => {
    it("booking het han duoc giai phong khi doc; nguoi khac dat duoc ghe do", async () => {
      const { trip } = await seedTrip(prisma);
      const [u1, u2] = [await registerUser(app), await registerUser(app)];
      const b = (await book(app, u1.token, trip.id, ["A1"])).body.booking;
      await prisma.booking.update({ where: { id: b.id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
      const view = await request(app).get(`/api/bookings/${b.id}`).set(auth(u1.token));
      expect(view.body.booking.status).toBe("EXPIRED");
      expect(await seatStatus(trip.id, "A1")).toBe("AVAILABLE");
      expect(view.body.booking.seats[0].isActive).toBe(false);
      expect((await book(app, u2.token, trip.id, ["A1"])).status).toBe(201);
    });

    it("lazy expire khi dat ghe: khong can job nen van dat duoc ghe cua hold het han", async () => {
      const { trip } = await seedTrip(prisma);
      const [u1, u2] = [await registerUser(app), await registerUser(app)];
      const b = (await book(app, u1.token, trip.id, ["A1"])).body.booking;
      await prisma.booking.update({ where: { id: b.id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
      expect((await book(app, u2.token, trip.id, ["A1"])).status).toBe(201);
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("EXPIRED");
    });

    it("job nen expireStaleHolds: tra so ghe giai phong, idempotent, khong dong vao booking con han", async () => {
      const { trip } = await seedTrip(prisma);
      const [u1, u2] = [await registerUser(app), await registerUser(app)];
      const old = (await book(app, u1.token, trip.id, ["A1", "A2"])).body.booking;
      const fresh = (await book(app, u2.token, trip.id, ["B1"])).body.booking;
      await prisma.booking.update({ where: { id: old.id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
      expect(await expireStaleHolds(prisma)).toBe(2);
      expect(await expireStaleHolds(prisma)).toBe(0);
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: fresh.id } })).status).toBe("PENDING");
      expect(await seatStatus(trip.id, "B1")).toBe("HELD");
    });

    it("thanh toan khi da het han -> 409 HOLD_EXPIRED va ghe duoc tra", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      await prisma.booking.update({ where: { id: b.id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
      const p = await pay(app, u.token, b.id);
      expect(p.status).toBe(409);
      expect(p.body.error.code).toBe("HOLD_EXPIRED");
      expect(await seatStatus(trip.id, "A1")).toBe("AVAILABLE");
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("EXPIRED");
      expect(await prisma.payment.count()).toBe(0);
    });

    it("booking da xac nhan khong bi job het han dong vao", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      expect((await pay(app, u.token, b.id)).status).toBe(201);
      await expireStaleHolds(prisma);
      expect(await seatStatus(trip.id, "A1")).toBe("BOOKED");
    });
  });

  describe("thanh toan mo phong", () => {
    it("thanh cong: CONFIRMED, ghe BOOKED, so tien lay tu server, email dev khong gia vo da gui", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1", "A2"])).body.booking;
      const res = await request(app).post(`/api/bookings/${b.id}/pay`).set(auth(u.token)).send({ idempotencyKey: "key-success-001", outcome: "success", amount: 1 });
      expect(res.status).toBe(201);
      expect(res.body.simulation).toBe(true);
      expect(res.body.booking.status).toBe("CONFIRMED");
      expect(res.body.payment.amount).toBe("500000");
      expect(res.body.payment.method).toBe("SIMULATED");
      expect(res.body.email.status).toBe("NOT_SENT_DEV_MODE");
      expect(await seatStatus(trip.id, "A1")).toBe("BOOKED");
    });

    it("lap lai cung idempotencyKey -> tra ket qua cu, khong tao thanh toan thu hai", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      const first = await pay(app, u.token, b.id, "same-key-0001");
      const again = await pay(app, u.token, b.id, "same-key-0001");
      expect(again.status).toBe(200);
      expect(again.body.replayed).toBe(true);
      expect(again.body.payment.id).toBe(first.body.payment.id);
      expect(again.body.email).toBeNull(); // khong gui lai email
      expect(await prisma.payment.count()).toBe(1);
    });

    it("5 request dong thoi cung key: dung 1 payment", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      const rs = await Promise.all(Array.from({ length: 5 }, () => pay(app, u.token, b.id, "race-same-key-1")));
      expect(rs.every((r) => r.status === 200 || r.status === 201)).toBe(true);
      expect(await prisma.payment.count()).toBe(1);
      expect(new Set(rs.map((r) => r.body.payment.id)).size).toBe(1);
    });

    it("5 request dong thoi KHAC key: dung 1 SUCCESS, con lai 409 ALREADY_PAID", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      const rs = await Promise.all(Array.from({ length: 5 }, (_, i) => pay(app, u.token, b.id, `race-diff-key-${i}`)));
      expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
      expect(rs.filter((r) => r.status === 409)).toHaveLength(4);
      expect(await prisma.payment.count({ where: { status: "SUCCESS" } })).toBe(1);
    });

    it("that bai giu nguyen PENDING + giu ghe; thu lai bang key moi thanh cong", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      const failed = await pay(app, u.token, b.id, "fail-key-0001", "fail");
      expect(failed.status).toBe(201);
      expect(failed.body.payment.status).toBe("FAILED");
      expect(failed.body.booking.status).toBe("PENDING");
      expect(failed.body.email).toBeNull();
      expect(await seatStatus(trip.id, "A1")).toBe("HELD");
      const retry = await pay(app, u.token, b.id, "retry-key-0002");
      expect(retry.body.booking.status).toBe("CONFIRMED");
      expect(await prisma.payment.count({ where: { bookingId: b.id } })).toBe(2);
    });

    it("khong thanh toan booking nguoi khac (404); dung lai key cho booking khac (409); thanh toan lai (409)", async () => {
      const { trip } = await seedTrip(prisma);
      const [u1, u2] = [await registerUser(app), await registerUser(app)];
      const b1 = (await book(app, u1.token, trip.id, ["A1"])).body.booking;
      const b2 = (await book(app, u1.token, trip.id, ["A2"])).body.booking;
      expect((await pay(app, u2.token, b1.id)).status).toBe(404);
      expect((await pay(app, u1.token, b1.id, "key-for-b1-0001")).status).toBe(201);
      expect((await pay(app, u1.token, b2.id, "key-for-b1-0001")).body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
      expect((await pay(app, u1.token, b1.id, "another-key-0001")).body.error.code).toBe("ALREADY_PAID");
      expect((await request(app).post(`/api/bookings/${b1.id}/pay`).set(auth(u1.token)).send({ idempotencyKey: "x" })).status).toBe(400);
    });

    it("lich su booking: chi thay cua minh", async () => {
      const { trip } = await seedTrip(prisma);
      const [u1, u2] = [await registerUser(app), await registerUser(app)];
      const b = (await book(app, u1.token, trip.id, ["A1"])).body.booking;
      expect((await request(app).get("/api/bookings").set(auth(u1.token))).body.bookings).toHaveLength(1);
      expect((await request(app).get("/api/bookings").set(auth(u2.token))).body.bookings).toHaveLength(0);
      expect((await request(app).get(`/api/bookings/${b.id}`).set(auth(u2.token))).status).toBe(404);
    });
  });

  describe("huy ve & hoan tien mo phong", () => {
    async function paidBooking(hoursAhead: number) {
      const { trip } = await seedTrip(prisma, { price: "200000" });
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1", "A2"])).body.booking;
      expect((await pay(app, u.token, b.id)).status).toBe(201);
      await setDeparture(prisma, trip.id, new Date(Date.now() + hoursAhead * 3_600_000));
      return { trip, u, b };
    }

    it("con > 24h: hoan 100%, ghi CancellationRecord, tra ghe, nguoi khac dat lai duoc", async () => {
      const { trip, u, b } = await paidBooking(30);
      const res = await cancel(app, u.token, b.id);
      expect(res.status).toBe(200);
      expect(res.body.booking.status).toBe("CANCELLED");
      expect(res.body.booking.cancellationRecord).toMatchObject({ refundPercent: 100, refundAmount: "400000", refundStatus: "REFUNDED" });
      expect(res.body.booking.payments[0].status).toBe("REFUNDED");
      expect(await seatStatus(trip.id, "A1")).toBe("AVAILABLE");
      expect((await book(app, (await registerUser(app)).token, trip.id, ["A1"])).status).toBe(201);
    });
    it("6-24h: hoan 50%", async () => {
      const { u, b } = await paidBooking(10);
      expect((await cancel(app, u.token, b.id)).body.booking.cancellationRecord).toMatchObject({ refundPercent: 50, refundAmount: "200000" });
    });
    it("< 6h: khong hoan nhung van huy duoc", async () => {
      const { u, b } = await paidBooking(3);
      const r = await cancel(app, u.token, b.id);
      expect(r.body.booking.cancellationRecord).toMatchObject({ refundPercent: 0, refundAmount: "0" });
      expect(r.body.booking.payments[0].status).toBe("SUCCESS");
    });
    it("sau gio khoi hanh: 409 va booking giu nguyen", async () => {
      const { u, b } = await paidBooking(-2);
      const r = await cancel(app, u.token, b.id);
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe("CANNOT_CANCEL_DEPARTED");
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("CONFIRMED");
    });
    it("huy hai lan -> 409; nguoi khac huy -> 404; admin huy duoc", async () => {
      const { u, b } = await paidBooking(30);
      const other = await registerUser(app);
      expect((await cancel(app, other.token, b.id)).status).toBe(404);
      const admin = await createAdmin(prisma, app);
      expect((await cancel(app, admin.token, b.id)).status).toBe(200);
      expect((await cancel(app, u.token, b.id)).status).toBe(409);
      expect(await prisma.cancellationRecord.count()).toBe(1);
    });
    it("huy booking chua thanh toan: tra ghe, khong hoan tien", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      const r = await cancel(app, u.token, b.id);
      expect(r.body.booking.status).toBe("CANCELLED");
      expect(r.body.booking.cancellationRecord.refundAmount).toBe("0");
      expect(await seatStatus(trip.id, "A1")).toBe("AVAILABLE");
    });
    it("doi chinh sach SAU khi dat khong anh huong hoi to (dung ban chup luc dat)", async () => {
      const { trip } = await seedTrip(prisma, { price: "200000" });
      const u = await registerUser(app);
      const admin = await createAdmin(prisma, app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      await pay(app, u.token, b.id);
      await setDeparture(prisma, trip.id, new Date(Date.now() + 30 * 3_600_000));
      const put = await request(app).put("/api/admin/cancellation-policy").set(auth(admin.token)).send({ name: "Khong hoan", tiers: [{ minHoursBefore: 0, refundPercent: 0 }] });
      expect(put.status).toBe(200);
      const r = await cancel(app, u.token, b.id);
      expect(r.body.booking.cancellationRecord.refundPercent).toBe(100);
      expect(await prisma.cancellationPolicy.count({ where: { isActive: true } })).toBe(1);
      const b2 = (await book(app, (await registerUser(app)).token, trip.id, ["B1"])).body.booking; // booking moi dung chinh sach moi
      expect(b2.cancellationPolicySnapshot.name).toBe("Khong hoan");
    });
  });

  describe("ve PDF/QR & xac minh", () => {
    it("tai PDF khi da thanh toan; chua thanh toan 409; nguoi khac 404", async () => {
      const { trip } = await seedTrip(prisma);
      const [u, other] = [await registerUser(app, "Nguyễn Văn Á"), await registerUser(app)];
      const b = (await book(app, u.token, trip.id, ["A1", "A2"])).body.booking;
      expect((await request(app).get(`/api/bookings/${b.id}/ticket.pdf`).set(auth(u.token))).status).toBe(409);
      await pay(app, u.token, b.id);
      const res = await request(app).get(`/api/bookings/${b.id}/ticket.pdf`).set(auth(u.token)).buffer(true).parse((r, cb) => { const c: Buffer[] = []; r.on("data", (d) => c.push(d)); r.on("end", () => cb(null, Buffer.concat(c))); });
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
      const buf = res.body as Buffer;
      expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
      expect(buf.length).toBeGreaterThan(5000);
      expect((buf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length).toBe(2); // 1 trang/ghe
      expect((await request(app).get(`/api/bookings/${b.id}/ticket.pdf`).set(auth(other.token))).status).toBe(404);
    });

    it("xac minh ve: hop le khi da thanh toan, mat hieu luc sau khi huy, che ten hanh khach", async () => {
      const { trip } = await seedTrip(prisma);
      const u = await registerUser(app);
      const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
      const code = b.seats[0].ticketCode;
      expect((await request(app).get(`/api/tickets/verify/${code}`)).body.valid).toBe(false); // chua thanh toan
      await pay(app, u.token, b.id);
      const v = await request(app).get(`/api/tickets/verify/${code}`);
      expect(v.status).toBe(200);
      expect(v.body).toMatchObject({ valid: true, seatNumber: "A1", route: "HCM - Da Lat" });
      expect(v.body.passenger).toBe("H*** K*** A***");
      expect(JSON.stringify(v.body)).not.toContain("Hanh Khach");
      await cancel(app, u.token, b.id);
      expect((await request(app).get(`/api/tickets/verify/${code}`)).body.valid).toBe(false);
      expect((await request(app).get("/api/tickets/verify/TKAAAAAAAAAA")).status).toBe(404);
      expect((await request(app).get("/api/tickets/verify/bad")).status).toBe(400);
    });
  });
});

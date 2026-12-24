import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { book, cancel, createAdmin, hasDb, makeTestApp, pay, registerUser, resetDb, seedTrip, setDeparture } from "./helpers";

describe.skipIf(!hasDb)("admin (PostgreSQL that)", () => {
  const { app, prisma } = makeTestApp();
  beforeEach(() => resetDb(prisma));
  afterAll(() => prisma.$disconnect());
  const A = (t: string) => ({ Authorization: `Bearer ${t}` });
  const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

  it("CRUD xe: tao, sua, ngung, khong xoa/doi ghe khi da co chuyen", async () => {
    const ad = await createAdmin(prisma, app);
    const c = await request(app).post("/api/admin/buses").set(A(ad.token)).send({ plateNumber: "51B-99999", seatCount: 12, seatsPerRow: 4 });
    expect(c.status).toBe(201);
    expect((await request(app).post("/api/admin/buses").set(A(ad.token)).send({ plateNumber: "51B-99999", seatCount: 12 })).status).toBe(409);
    expect((await request(app).post("/api/admin/buses").set(A(ad.token)).send({ plateNumber: "X", seatCount: 0 })).status).toBe(400);
    const id = c.body.bus.id;
    expect((await request(app).put(`/api/admin/buses/${id}`).set(A(ad.token)).send({ plateNumber: "51B-99999", seatCount: 16, seatsPerRow: 4, isActive: true })).status).toBe(200);
    const route = (await request(app).post("/api/admin/routes").set(A(ad.token)).send({ originCity: "HCM", destinationCity: "Vung Tau", durationMinutes: 120 })).body.route;
    expect((await request(app).post("/api/admin/trips").set(A(ad.token)).send({ routeId: route.id, busId: id, departureTime: inHours(48), price: 100000 })).status).toBe(201);
    expect((await request(app).delete(`/api/admin/buses/${id}`).set(A(ad.token))).body.error.code).toBe("BUS_HAS_TRIPS");
    expect((await request(app).put(`/api/admin/buses/${id}`).set(A(ad.token)).send({ plateNumber: "51B-99999", seatCount: 20, seatsPerRow: 4 })).status).toBe(409);
    expect((await request(app).delete(`/api/admin/routes/${route.id}`).set(A(ad.token))).status).toBe(409);
  });

  it("CRUD tuyen: diem di = diem den bi tu choi, trung tuyen 409, xoa tuyen chua dung duoc", async () => {
    const ad = await createAdmin(prisma, app);
    expect((await request(app).post("/api/admin/routes").set(A(ad.token)).send({ originCity: "A City", destinationCity: "a city", durationMinutes: 60 })).status).toBe(400);
    const body = { originCity: "Hue", destinationCity: "Da Nang", durationMinutes: 150 };
    const r = await request(app).post("/api/admin/routes").set(A(ad.token)).send(body);
    expect(r.status).toBe(201);
    expect((await request(app).post("/api/admin/routes").set(A(ad.token)).send(body)).status).toBe(409);
    expect((await request(app).delete(`/api/admin/routes/${r.body.route.id}`).set(A(ad.token))).status).toBe(204);
  });

  it("tao chuyen: sinh ghe theo xe, tinh gio den, chong trung lich xe, tu choi gio qua khu", async () => {
    const ad = await createAdmin(prisma, app);
    const bus = (await request(app).post("/api/admin/buses").set(A(ad.token)).send({ plateNumber: "51B-11111", seatCount: 10, seatsPerRow: 4 })).body.bus;
    const route = (await request(app).post("/api/admin/routes").set(A(ad.token)).send({ originCity: "HCM", destinationCity: "Can Tho", durationMinutes: 180 })).body.route;
    const mk = (dep: string) => request(app).post("/api/admin/trips").set(A(ad.token)).send({ routeId: route.id, busId: bus.id, departureTime: dep, price: 150000 });
    const t = await mk(inHours(72));
    expect(t.status).toBe(201);
    expect(await prisma.seat.count({ where: { tripId: t.body.trip.id } })).toBe(10);
    expect(new Date(t.body.trip.arrivalTime).getTime() - new Date(t.body.trip.departureTime).getTime()).toBe(180 * 60_000);
    expect((await mk(inHours(73))).body.error.code).toBe("BUS_BUSY");
    expect((await mk(inHours(-5))).status).toBe(400);
    expect((await request(app).post("/api/admin/trips").set(A(ad.token)).send({ routeId: route.id, busId: bus.id, departureTime: inHours(200), price: -5 })).status).toBe(400);
    expect((await mk(inHours(100))).status).toBe(201);
  });

  it("chuyen da co booking: khong sua/khong xoa; chuyen chua co booking sua/xoa duoc", async () => {
    const ad = await createAdmin(prisma, app);
    const { trip } = await seedTrip(prisma);
    const u = await registerUser(app);
    const free = await seedTrip(prisma);
    const payload = (t: typeof trip) => ({ routeId: t.routeId, busId: t.busId, departureTime: t.departureTime.toISOString(), price: 999000 });
    expect((await request(app).put(`/api/admin/trips/${free.trip.id}`).set(A(ad.token)).send(payload(free.trip))).status).toBe(200);
    const b = (await book(app, u.token, trip.id, ["A1"])).body.booking;
    await pay(app, u.token, b.id);
    expect((await request(app).put(`/api/admin/trips/${trip.id}`).set(A(ad.token)).send(payload(trip))).body.error.code).toBe("TRIP_HAS_BOOKINGS");
    expect((await request(app).delete(`/api/admin/trips/${trip.id}`).set(A(ad.token))).status).toBe(409);
    expect((await request(app).put(`/api/admin/trips/${trip.id}`).set(A(ad.token)).send({ ...payload(trip), status: "CANCELLED" })).status).toBe(409);
    expect((await request(app).delete(`/api/admin/trips/${free.trip.id}`).set(A(ad.token))).status).toBe(204);
    expect(await prisma.seat.count({ where: { tripId: free.trip.id } })).toBe(0);
  });

  it("khoa/mo ghe: ghe BLOCKED khong dat duoc; chi doi khi dung trang thai", async () => {
    const ad = await createAdmin(prisma, app);
    const { trip } = await seedTrip(prisma);
    const u = await registerUser(app);
    const patch = (n: string, status: string) => request(app).patch(`/api/admin/trips/${trip.id}/seats/${n}`).set(A(ad.token)).send({ status });
    expect((await patch("A1", "BLOCKED")).status).toBe(200);
    expect((await book(app, u.token, trip.id, ["A1"])).body.error.code).toBe("SEAT_UNAVAILABLE");
    expect((await request(app).get(`/api/trips/${trip.id}`)).body.trip.seats.find((s: any) => s.seatNumber === "A1").status).toBe("BLOCKED");
    expect((await patch("A1", "BLOCKED")).status).toBe(409);
    expect((await patch("A1", "AVAILABLE")).status).toBe(200);
    expect((await book(app, u.token, trip.id, ["A1"])).status).toBe(201);
    expect((await patch("A1", "BLOCKED")).status).toBe(409); // dang HELD
    expect((await patch("Z9", "BLOCKED")).status).toBe(404);
  });

  it("danh sach booking: loc theo trang thai, tim theo ma/email, phan trang; chi tiet", async () => {
    const ad = await createAdmin(prisma, app);
    const { trip } = await seedTrip(prisma);
    const u = await registerUser(app, "Le Van Tim");
    const b1 = (await book(app, u.token, trip.id, ["A1"])).body.booking;
    const b2 = (await book(app, u.token, trip.id, ["A2"])).body.booking;
    await pay(app, u.token, b1.id);
    const list = (qs: string) => request(app).get(`/api/admin/bookings?${qs}`).set(A(ad.token));
    expect((await list("status=CONFIRMED")).body.total).toBe(1);
    expect((await list("status=PENDING")).body.items[0].id).toBe(b2.id);
    expect((await list(`q=${b1.bookingCode.toLowerCase()}`)).body.total).toBe(1);
    expect((await list(`q=${encodeURIComponent(u.email)}`)).body.total).toBe(2);
    expect((await list("pageSize=1&page=2")).body.items).toHaveLength(1);
    expect((await list("status=INVALID")).status).toBe(400);
    expect((await request(app).get(`/api/admin/bookings/${b1.id}`).set(A(ad.token))).body.booking.user.email).toBe(u.email);
  });

  it("khach hang: tim kiem + khoa/mo khoa; khong khoa duoc admin", async () => {
    const ad = await createAdmin(prisma, app);
    const u = await registerUser(app, "Pham Khach Hang");
    expect((await request(app).get("/api/admin/customers?q=khach hang").set(A(ad.token))).body.total).toBe(1);
    expect((await request(app).patch(`/api/admin/customers/${ad.id}/status`).set(A(ad.token)).send({ status: "LOCKED" })).status).toBe(404);
    await request(app).patch(`/api/admin/customers/${u.id}/status`).set(A(ad.token)).send({ status: "LOCKED" });
    await request(app).patch(`/api/admin/customers/${u.id}/status`).set(A(ad.token)).send({ status: "ACTIVE" });
    expect((await request(app).post("/api/auth/login").send({ email: u.email, password: "Passw0rd123" })).status).toBe(200);
  });

  it("chinh sach huy: doc/cap nhat, chi 1 ban active, validation", async () => {
    const ad = await createAdmin(prisma, app);
    await seedTrip(prisma);
    expect((await request(app).get("/api/admin/cancellation-policy").set(A(ad.token))).body.policy.tiers).toHaveLength(3);
    const bad = await request(app).put("/api/admin/cancellation-policy").set(A(ad.token)).send({ name: "x", tiers: [{ minHoursBefore: 1, refundPercent: 150 }] });
    expect(bad.status).toBe(400);
    expect((await request(app).put("/api/admin/cancellation-policy").set(A(ad.token)).send({ name: "x", tiers: [{ minHoursBefore: 1, refundPercent: 5 }, { minHoursBefore: 1, refundPercent: 9 }] })).status).toBe(400);
    const ok = await request(app).put("/api/admin/cancellation-policy").set(A(ad.token)).send({ name: "Moi", tiers: [{ minHoursBefore: 48, refundPercent: 100 }, { minHoursBefore: 0, refundPercent: 20 }] });
    expect(ok.status).toBe(200);
    expect(await prisma.cancellationPolicy.count({ where: { isActive: true } })).toBe(1);
    expect(await prisma.cancellationPolicy.count()).toBe(2); // giu lich su
  });

  it("dashboard + bao cao doanh thu lay tu DB: gop, hoan tien, rong; CSV", async () => {
    const ad = await createAdmin(prisma, app);
    const { trip } = await seedTrip(prisma, { price: "200000" });
    const [u1, u2] = [await registerUser(app), await registerUser(app)];
    const b1 = (await book(app, u1.token, trip.id, ["A1", "A2"])).body.booking; // 400000
    const b2 = (await book(app, u2.token, trip.id, ["B1"])).body.booking; // 200000
    await pay(app, u1.token, b1.id);
    await pay(app, u2.token, b2.id);
    await setDeparture(prisma, trip.id, new Date(Date.now() + 10 * 3_600_000)); // 50%
    await cancel(app, u1.token, b1.id); // hoan 200000
    const dash = (await request(app).get("/api/admin/dashboard").set(A(ad.token))).body;
    expect(dash.revenue).toMatchObject({ gross: "600000", refunds: "200000", net: "400000" });
    expect(dash.bookingsByStatus).toMatchObject({ CONFIRMED: 1, CANCELLED: 1 });
    expect(dash.customers).toBe(2);
    const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    const rep = await request(app).get(`/api/admin/reports/revenue?from=${today}&to=${today}&groupBy=route`).set(A(ad.token));
    expect(rep.status).toBe(200);
    expect(rep.body.rows).toHaveLength(1);
    expect(rep.body.totals).toMatchObject({ bookings: 2, tickets: 3, gross: "600000", refunds: "200000", net: "400000" });
    const byDay = await request(app).get(`/api/admin/reports/revenue?from=${today}&to=${today}&groupBy=day`).set(A(ad.token));
    expect(byDay.body.rows[0].key).toBe(today);
    const byTrip = await request(app).get(`/api/admin/reports/revenue?from=${today}&to=${today}&groupBy=trip`).set(A(ad.token));
    expect(byTrip.body.rows[0].key).toBe(trip.id);
    const csv = await request(app).get(`/api/admin/reports/revenue?from=${today}&to=${today}&groupBy=route&format=csv`).set(A(ad.token));
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.text).toContain("TONG,2,3,600000,200000,400000");
    expect((await request(app).get("/api/admin/reports/revenue?from=2027-02-01&to=2027-01-01").set(A(ad.token))).status).toBe(400);
    expect((await request(app).get("/api/admin/reports/revenue?from=2020-01-01&to=2020-01-02").set(A(ad.token))).body.rows).toHaveLength(0);
  });
});

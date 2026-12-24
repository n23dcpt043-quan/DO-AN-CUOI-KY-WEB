// Kich ban end-to-end qua HTTP that. Can backend dang chay + da seed (npm run db:seed).
// Chay: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... node scripts/e2e.mjs
const API = process.env.API ?? "http://localhost:4000";
const FRONT = process.env.FRONTEND ?? "http://localhost:3000";
const ADMIN = { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD };
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + extra}`); };
const call = async (path, { method = "GET", token, body, headers = {} } = {}) => {
  const res = await fetch(API + path, { method, headers: { ...(body && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }), ...headers }, body: body && JSON.stringify(body) });
  const ct = res.headers.get("content-type") ?? "";
  return { status: res.status, headers: res.headers, body: ct.includes("json") ? await res.json() : ct.includes("pdf") ? Buffer.from(await res.arrayBuffer()) : await res.text() };
};
const stamp = Date.now().toString(36);
const reg = async (n) => (await call("/api/auth/register", { method: "POST", body: { email: `e2e-${stamp}-${n}@test.dev`, password: "Passw0rd123", fullName: `Khach E2E ${n}` } })).body;

for (const p of ["/", "/login", "/register", "/search?origin=a&destination=b&date=2027-01-01"]) {
  const r = await fetch(FRONT + p);
  const html = await r.text();
  check(`frontend ${p} -> 200 va co lang=vi`, r.status === 200 && html.includes('lang="vi"'), r.status);
}
const pre = await fetch(API + "/api/bookings", { method: "OPTIONS", headers: { Origin: "http://localhost:3000", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type" } });
check("CORS preflight cho origin frontend", pre.headers.get("access-control-allow-origin") === "http://localhost:3000", pre.headers.get("access-control-allow-origin"));
const bad = await fetch(API + "/api/trips", { headers: { Origin: "http://evil.example" } });
check("CORS khong cap phep origin la", bad.headers.get("access-control-allow-origin") !== "http://evil.example");

const loc = await call("/api/locations");
check("GET /api/locations co diem di/den", loc.body.origins?.length > 0 && loc.body.destinations?.length > 0);
const search = await call(`/api/trips?origin=${encodeURIComponent("TP. Ho Chi Minh")}&destination=Da%20Lat`);
const trip = search.body.trips?.[0];
check("tim chuyen tra ve chuyen kem so ghe trong", !!trip && trip.availableSeats > 0);

const u1 = await reg(1), u2 = await reg(2);
check("dang ky tra token", !!u1.accessToken && u1.user.role === "CUSTOMER");

const seatsFree = (await call(`/api/trips/${trip.id}`)).body.trip.seats.filter((s) => s.status === "AVAILABLE").map((s) => s.seatNumber);
const [s1, s2, s3] = seatsFree.slice(-3);
const b = await call("/api/bookings", { method: "POST", token: u1.accessToken, body: { tripId: trip.id, totalAmount: 1, seats: [{ seatNumber: s1, passengerName: "Nguyen Van A" }, { seatNumber: s2, passengerName: "Tran Thi B", passengerPhone: "0901234567" }] } });
check("tao booking 2 ghe, gia do server tinh (bo qua totalAmount=1)", b.status === 201 && Number(b.body.booking.totalAmount) === Number(trip.price) * 2, JSON.stringify(b.body).slice(0, 200));
const bk = b.body.booking;
const other = await call("/api/bookings", { method: "POST", token: u2.accessToken, body: { tripId: trip.id, seats: [{ seatNumber: s1, passengerName: "Nguoi Khac" }] } });
check("nguoi khac dat cung ghe -> 409 SEAT_UNAVAILABLE", other.status === 409 && other.body.error.code === "SEAT_UNAVAILABLE");
check("chua thanh toan thi khong tai duoc ve (409)", (await call(`/api/bookings/${bk.id}/ticket.pdf`, { token: u1.accessToken })).status === 409);
const pf = await call(`/api/bookings/${bk.id}/pay`, { method: "POST", token: u1.accessToken, body: { idempotencyKey: `e2e-fail-${stamp}`, outcome: "fail" } });
check("thanh toan that bai mo phong: booking van PENDING", pf.body.booking?.status === "PENDING" && pf.body.payment.status === "FAILED");
const key = `e2e-ok-${stamp}`;
const p1 = await call(`/api/bookings/${bk.id}/pay`, { method: "POST", token: u1.accessToken, body: { idempotencyKey: key } });
const p2 = await call(`/api/bookings/${bk.id}/pay`, { method: "POST", token: u1.accessToken, body: { idempotencyKey: key } });
check("thanh toan thanh cong -> CONFIRMED", p1.status === 201 && p1.body.booking.status === "CONFIRMED");
check("lap lai idempotencyKey -> cung payment, khong tao moi", p2.status === 200 && p2.body.payment.id === p1.body.payment.id);
check("email o che do dev bao ro NOT_SENT_DEV_MODE", p1.body.email?.status === "NOT_SENT_DEV_MODE", JSON.stringify(p1.body.email));
const pdf = await call(`/api/bookings/${bk.id}/ticket.pdf`, { token: u1.accessToken });
check("tai ve PDF hop le", pdf.status === 200 && pdf.body.subarray(0, 5).toString() === "%PDF-" && pdf.body.length > 5000);
const v = await call(`/api/tickets/verify/${bk.seats[0].ticketCode}`);
check("xac minh ma ve (QR) hop le, che ten hanh khach", v.body.valid === true && !JSON.stringify(v.body).includes("Nguyen"));
check("nguoi khac khong xem duoc booking (404)", (await call(`/api/bookings/${bk.id}`, { token: u2.accessToken })).status === 404);

const hoursLeft = (new Date(trip.departureTime) - Date.now()) / 3.6e6;
const c = await call(`/api/bookings/${bk.id}/cancel`, { method: "POST", token: u1.accessToken, body: {} });
const expectPct = hoursLeft >= 24 ? 100 : hoursLeft >= 6 ? 50 : 0;
check(`huy ve (con ${hoursLeft.toFixed(1)}h) -> hoan ${expectPct}%`, c.status === 200 && c.body.booking.cancellationRecord.refundPercent === expectPct, JSON.stringify(c.body).slice(0, 200));
check("huy lan hai -> 409", (await call(`/api/bookings/${bk.id}/cancel`, { method: "POST", token: u1.accessToken, body: {} })).status === 409);
const reb = await call("/api/bookings", { method: "POST", token: u2.accessToken, body: { tripId: trip.id, seats: [{ seatNumber: s1, passengerName: "Nguoi Khac" }] } });
check("ghe da huy duoc nguoi khac dat lai", reb.status === 201);
await call(`/api/bookings/${reb.body.booking.id}/cancel`, { method: "POST", token: u2.accessToken, body: {} });

const racers = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => reg(`r${n}`)));
const race = await Promise.all(racers.map((u) => call("/api/bookings", { method: "POST", token: u.accessToken, body: { tripId: trip.id, seats: [{ seatNumber: s3, passengerName: "Dua Tranh" }] } })));
const codes = race.map((r) => r.status);
check("6 nguoi tranh 1 ghe qua HTTP: dung 1 x 201, con lai 409", codes.filter((x) => x === 201).length === 1 && codes.filter((x) => x === 409).length === 5, codes.join(","));
const winner = race.find((r) => r.status === 201);
await call(`/api/bookings/${winner.body.booking.id}/cancel`, { method: "POST", token: racers[race.indexOf(winner)].accessToken, body: {} });

const adm = await call("/api/auth/login", { method: "POST", body: ADMIN });
check("admin dang nhap", adm.status === 200 && adm.body.user.role === "ADMIN");
check("khach vao /api/admin -> 403", (await call("/api/admin/dashboard", { token: u1.accessToken })).status === 403);
const dash = await call("/api/admin/dashboard", { token: adm.body.accessToken });
check("dashboard co so lieu tu DB", dash.status === 200 && dash.body.revenue && typeof dash.body.customers === "number");
const today = new Date(Date.now() + 7 * 3.6e6).toISOString().slice(0, 10);
const rep = await call(`/api/admin/reports/revenue?from=${today}&to=${today}&groupBy=route`, { token: adm.body.accessToken });
check("bao cao doanh thu", rep.status === 200 && !!rep.body.totals);
const csv = await call(`/api/admin/reports/revenue?from=${today}&to=${today}&format=csv`, { token: adm.body.accessToken });
check("xuat CSV", csv.status === 200 && typeof csv.body === "string" && csv.body.includes("TONG"));
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);

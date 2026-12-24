import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createAdmin, hasDb, makeTestApp, registerUser, resetDb } from "./helpers";

describe.skipIf(!hasDb)("auth & RBAC (PostgreSQL that)", () => {
  const { app, prisma } = makeTestApp();
  beforeEach(() => resetDb(prisma));
  afterAll(() => prisma.$disconnect());

  it("dang ky -> 201, luon la CUSTOMER du client gui role=ADMIN", async () => {
    const res = await request(app).post("/api/auth/register").send({ email: "A@Test.dev", password: "Passw0rd123", fullName: "Nguyen A", role: "ADMIN" });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("CUSTOMER");
    expect(res.body.user.email).toBe("a@test.dev");
    expect(res.body.user.passwordHash).toBeUndefined();
    const row = await prisma.user.findUniqueOrThrow({ where: { email: "a@test.dev" } });
    expect(row.passwordHash).not.toContain("Passw0rd123");
    expect(row.passwordHash.startsWith("$2")).toBe(true);
  });

  it("dang ky: email trung 409, mat khau yeu 400, email sai 400", async () => {
    const ok = { email: "b@test.dev", password: "Passw0rd123", fullName: "B B" };
    expect((await request(app).post("/api/auth/register").send(ok)).status).toBe(201);
    expect((await request(app).post("/api/auth/register").send(ok)).status).toBe(409);
    expect((await request(app).post("/api/auth/register").send({ ...ok, email: "c@test.dev", password: "12345678" })).status).toBe(400);
    expect((await request(app).post("/api/auth/register").send({ ...ok, email: "khong-phai-email" })).status).toBe(400);
  });

  it("dang nhap dung/sai; sai khong lo email co ton tai hay khong", async () => {
    const u = await registerUser(app);
    expect((await request(app).post("/api/auth/login").send({ email: u.email, password: "Passw0rd123" })).status).toBe(200);
    const wrong = await request(app).post("/api/auth/login").send({ email: u.email, password: "SaiMatKhau1" });
    const ghost = await request(app).post("/api/auth/login").send({ email: "ghost@test.dev", password: "SaiMatKhau1" });
    expect(wrong.status).toBe(401);
    expect(ghost.status).toBe(401);
    expect(wrong.body.error.message).toBe(ghost.body.error.message);
  });

  it("/me can token; token sai bi tu choi", async () => {
    const u = await registerUser(app);
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer abc.def.ghi")).status).toBe(401);
    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${u.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(u.email);
  });

  it("refresh xoay vong; dung lai token cu => thu hoi toan bo phien", async () => {
    const u = await registerUser(app);
    const r1 = await request(app).post("/api/auth/refresh").send({ refreshToken: u.refreshToken });
    expect(r1.status).toBe(200);
    expect(r1.body.refreshToken).not.toBe(u.refreshToken);
    const reuse = await request(app).post("/api/auth/refresh").send({ refreshToken: u.refreshToken });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe("REFRESH_REUSED");
    expect((await request(app).post("/api/auth/refresh").send({ refreshToken: r1.body.refreshToken })).status).toBe(401);
  });

  it("refresh dong thoi cung mot token: chi mot request thanh cong", async () => {
    const u = await registerUser(app);
    const rs = await Promise.all(Array.from({ length: 5 }, () => request(app).post("/api/auth/refresh").send({ refreshToken: u.refreshToken })));
    expect(rs.filter((r) => r.status === 200).length).toBe(1);
  });

  it("refresh token chi luu dang hash trong DB", async () => {
    const u = await registerUser(app);
    const rows = await prisma.refreshToken.findMany();
    expect(rows.some((r) => r.tokenHash === u.refreshToken)).toBe(false);
  });

  it("logout thu hoi refresh token", async () => {
    const u = await registerUser(app);
    expect((await request(app).post("/api/auth/logout").send({ refreshToken: u.refreshToken })).status).toBe(204);
    expect((await request(app).post("/api/auth/refresh").send({ refreshToken: u.refreshToken })).status).toBe(401);
  });

  it("cap nhat ho so; doi mat khau can mat khau cu va thu hoi phien", async () => {
    const u = await registerUser(app);
    const auth = { Authorization: `Bearer ${u.token}` };
    const up = await request(app).patch("/api/auth/me").set(auth).send({ fullName: "Ten Moi", phone: "0901234567" });
    expect(up.status).toBe(200);
    expect(up.body.user.fullName).toBe("Ten Moi");
    expect((await request(app).patch("/api/auth/me").set(auth).send({ role: "ADMIN" })).status).toBe(400); // strict
    expect((await request(app).patch("/api/auth/me").set(auth).send({ newPassword: "NewPassw0rd1", currentPassword: "sai" })).status).toBe(401);
    expect((await request(app).patch("/api/auth/me").set(auth).send({ newPassword: "NewPassw0rd1", currentPassword: "Passw0rd123" })).status).toBe(200);
    expect((await request(app).post("/api/auth/refresh").send({ refreshToken: u.refreshToken })).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send({ email: u.email, password: "NewPassw0rd1" })).status).toBe(200);
  });

  it("RBAC: khach khong vao duoc /api/admin, admin vao duoc, khong token thi 401", async () => {
    const u = await registerUser(app);
    const admin = await createAdmin(prisma, app);
    expect((await request(app).get("/api/admin/dashboard")).status).toBe(401);
    expect((await request(app).get("/api/admin/dashboard").set("Authorization", `Bearer ${u.token}`)).status).toBe(403);
    expect((await request(app).get("/api/admin/dashboard").set("Authorization", `Bearer ${admin.token}`)).status).toBe(200);
  });

  it("khoa tai khoan: dang nhap bi chan va access token cu mat hieu luc ngay", async () => {
    const u = await registerUser(app);
    const admin = await createAdmin(prisma, app);
    const lock = await request(app).patch(`/api/admin/customers/${u.id}/status`).set("Authorization", `Bearer ${admin.token}`).send({ status: "LOCKED" });
    expect(lock.status).toBe(200);
    expect((await request(app).post("/api/auth/login").send({ email: u.email, password: "Passw0rd123" })).status).toBe(403);
    expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${u.token}`)).status).toBe(403);
    expect((await request(app).post("/api/auth/refresh").send({ refreshToken: u.refreshToken })).status).toBe(401);
  });

  it("rate limit dang nhap: vuot nguong -> 429", async () => {
    const strict = makeTestApp({ authRateLimit: 3 });
    const results: number[] = [];
    for (let i = 0; i < 5; i++) results.push((await request(strict.app).post("/api/auth/login").send({ email: "x@test.dev", password: "Passw0rd123" })).status);
    expect(results.slice(0, 3)).toEqual([401, 401, 401]);
    expect(results[4]).toBe(429);
    await strict.prisma.$disconnect();
  });
});

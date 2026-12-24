import request from "supertest";
import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { createApp } from "../src/app";
import { loadEnv } from "../src/config/env";
import { generateSeatNumbers } from "../src/lib/seatLayout";
import { createMailer } from "../src/services/mailer";
import { baseConfig } from "./helpers";

const fakePrisma = (ok: boolean) =>
  ({ $queryRaw: async () => { if (!ok) throw new Error("connection refused"); return [{}]; } }) as unknown as PrismaClient;
const mk = (ok: boolean) => createApp({ prisma: fakePrisma(ok), mailer: createMailer({ EMAIL_MODE: "dev", EMAIL_FROM: "x" }), config: baseConfig });

describe("health", () => {
  it("GET /health -> 200", async () => {
    const res = await request(mk(true)).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
  it("GET /health/db -> 200 khi DB len", async () => {
    expect((await request(mk(true)).get("/health/db")).status).toBe(200);
  });
  it("GET /health/db -> 503 khi DB loi (khong gia vo ok)", async () => {
    const res = await request(mk(false)).get("/health/db");
    expect(res.status).toBe(503);
    expect(res.body.database).toBe("down");
  });
  it("route khong ton tai -> 404 voi dang loi thong nhat", async () => {
    const res = await request(mk(true)).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
  it("JSON hong -> 400, khong 500", async () => {
    const res = await request(mk(true)).post("/api/auth/login").set("Content-Type", "application/json").send("{bad");
    expect(res.status).toBe(400);
  });
});

describe("env", () => {
  const good = { DATABASE_URL: "postgresql://x", JWT_ACCESS_SECRET: "a".repeat(32), JWT_REFRESH_SECRET: "b".repeat(32) } as NodeJS.ProcessEnv;
  it("thieu DATABASE_URL -> bao loi", () => {
    expect(() => loadEnv({ NODE_ENV: "test" } as NodeJS.ProcessEnv)).toThrow(/DATABASE_URL/);
  });
  it("secret JWT ngan bi tu choi va khong lo gia tri", () => {
    try {
      loadEnv({ ...good, JWT_ACCESS_SECRET: "short-secret" });
      throw new Error("should fail");
    } catch (e) {
      expect(String(e)).toMatch(/JWT_ACCESS_SECRET/);
      expect(String(e)).not.toMatch(/short-secret/);
    }
  });
  it("hop le -> HOLD_MINUTES mac dinh 10", () => {
    expect(loadEnv(good).HOLD_MINUTES).toBe(10);
  });
  it("EMAIL_MODE=smtp thieu SMTP_HOST -> bao loi", () => {
    expect(() => loadEnv({ ...good, EMAIL_MODE: "smtp" })).toThrow(/SMTP_HOST/);
  });
});

describe("generateSeatNumbers", () => {
  it("sinh dung ma ghe va khong trung", () => {
    expect(generateSeatNumbers(10, 4)).toEqual(["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4", "C1", "C2"]);
    expect(new Set(generateSeatNumbers(40, 4)).size).toBe(40);
  });
  it("tu choi tham so khong hop le", () => {
    expect(() => generateSeatNumbers(0, 4)).toThrow();
    expect(() => generateSeatNumbers(10, 0)).toThrow();
  });
});

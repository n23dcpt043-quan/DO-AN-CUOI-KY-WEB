import nodemailer from "nodemailer";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { computeRefund, DEFAULT_POLICY } from "../src/services/policy";
import { createMailer } from "../src/services/mailer";

const total = new Prisma.Decimal("500000");
const now = new Date("2027-01-10T00:00:00Z");
const at = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe("computeRefund (chinh sach mac dinh theo SRS)", () => {
  const cases: [number, number][] = [[48, 100], [24.01, 100], [24, 100], [23.9, 50], [6, 50], [5.99, 0], [0.5, 0]];
  it.each(cases)("con %s gio -> hoan %s%%", (h, pct) => {
    const d = computeRefund(DEFAULT_POLICY, total, at(h), now);
    expect(d).toMatchObject({ cancellable: true, refundPercent: pct });
    if (d.cancellable) expect(d.refundAmount.toString()).toBe(total.mul(pct).div(100).toString());
  });
  it("sau gio khoi hanh -> khong huy duoc", () => {
    expect(computeRefund(DEFAULT_POLICY, total, at(-1), now)).toEqual({ cancellable: false, reason: "DEPARTED" });
    expect(computeRefund(DEFAULT_POLICY, total, at(0), now).cancellable).toBe(false);
  });
  it("lam tron 2 chu so thap phan, khong dung so thuc dau phay dong", () => {
    const d = computeRefund({ name: "x", tiers: [{ minHoursBefore: 0, refundPercent: 33 }] }, new Prisma.Decimal("100.01"), at(10), now);
    expect(d.cancellable && d.refundAmount.toString()).toBe("33");
  });
  it("khong co bac nao khop -> hoan 0%", () => {
    const d = computeRefund({ name: "x", tiers: [{ minHoursBefore: 100, refundPercent: 100 }] }, total, at(10), now);
    expect(d).toMatchObject({ cancellable: true, refundPercent: 0 });
  });
});

describe("mailer", () => {
  const data = { to: "a@b.test", fullName: "A", bookingCode: "BKABC12345", route: "HCM - Da Lat", departureTime: new Date(), seats: ["A1"], totalAmount: "250000" };
  const env = { EMAIL_MODE: "smtp" as const, EMAIL_FROM: "x@y.test" };
  it("dev mode: tra NOT_SENT_DEV_MODE, khong gia vo da gui", async () => {
    expect((await createMailer({ EMAIL_MODE: "dev", EMAIL_FROM: "x" }).sendBookingConfirmation(data)).status).toBe("NOT_SENT_DEV_MODE");
  });
  it("smtp thanh cong (transport gia lap JSON) -> SENT va noi dung co ma dat ve", async () => {
    const t = nodemailer.createTransport({ jsonTransport: true });
    let body = "";
    const orig = t.sendMail.bind(t);
    t.sendMail = (async (m: any) => { const r = await orig(m); body = String((r as any).message); return r; }) as any;
    const res = await createMailer(env, t).sendBookingConfirmation(data);
    expect(res.status).toBe("SENT");
    expect(body).toContain("BKABC12345");
  });
  it("smtp loi -> FAILED kem ly do (khong nuot loi)", async () => {
    const t = nodemailer.createTransport({ jsonTransport: true });
    t.sendMail = (async () => { throw new Error("SMTP down"); }) as any;
    const res = await createMailer(env, t).sendBookingConfirmation(data);
    expect(res).toMatchObject({ status: "FAILED", error: "SMTP down" });
  });
});

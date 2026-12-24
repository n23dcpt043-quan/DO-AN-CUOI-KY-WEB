import "dotenv/config";
import bcrypt from "bcryptjs";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createApp, type AppConfig } from "../src/app";
import { createPrisma } from "../src/lib/prisma";
import { createMailer, type Mailer } from "../src/services/mailer";
import { generateSeatNumbers } from "../src/lib/seatLayout";

export const TEST_DB = process.env["TEST_DATABASE_URL"];
export const hasDb = Boolean(TEST_DB);

export const baseConfig: AppConfig = {
  corsOrigin: "http://localhost:3000",
  appBaseUrl: "http://localhost:3000",
  jwtAccessSecret: "test-access-secret-0123456789-0123456789",
  accessTtlMinutes: 15,
  refreshTtlDays: 7,
  holdMinutes: 10,
  authRateLimit: 100000,
  globalRateLimit: 1000000,
  bcryptCost: 4,
};

export function makeTestApp(overrides: Partial<AppConfig> = {}, mailer?: Mailer) {
  const prisma = createPrisma(TEST_DB);
  const m = mailer ?? createMailer({ EMAIL_MODE: "dev", EMAIL_FROM: "x" });
  const app: Express = createApp({ prisma, mailer: m, config: { ...baseConfig, ...overrides } });
  return { prisma, app };
}

export async function resetDb(prisma: PrismaClient) {
  await prisma.$executeRawUnsafe(
    `TRUNCATE "CancellationRecord","Payment","BookingSeat","Booking","Seat","Trip","Route","Bus","RefreshToken","CancellationPolicyTier","CancellationPolicy","User" CASCADE`,
  );
}

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

export async function createAdmin(prisma: PrismaClient, app: Express) {
  const email = `admin-${uniq()}@test.dev`;
  await prisma.user.create({ data: { email, passwordHash: await bcrypt.hash("Admin12345", 4), fullName: "Admin", role: "ADMIN" } });
  const res = await request(app).post("/api/auth/login").send({ email, password: "Admin12345" });
  return { token: res.body.accessToken as string, id: res.body.user.id as string, email };
}

export async function registerUser(app: Express, name = "Khach Test") {
  const email = `user-${uniq()}@test.dev`;
  const res = await request(app).post("/api/auth/register").send({ email, password: "Passw0rd123", fullName: name });
  if (res.status !== 201) throw new Error(`register failed ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.accessToken as string, refreshToken: res.body.refreshToken as string, id: res.body.user.id as string, email };
}

export async function ensureDefaultPolicy(prisma: PrismaClient) {
  if (await prisma.cancellationPolicy.findFirst({ where: { isActive: true } })) return;
  await prisma.cancellationPolicy.create({
    data: { name: "Mac dinh", isActive: true, tiers: { create: [{ minHoursBefore: 24, refundPercent: 100 }, { minHoursBefore: 6, refundPercent: 50 }, { minHoursBefore: 0, refundPercent: 0 }] } },
  });
}

export async function seedTrip(prisma: PrismaClient, opts: { hoursAhead?: number; seatCount?: number; price?: string } = {}) {
  await ensureDefaultPolicy(prisma);
  const seatCount = opts.seatCount ?? 8;
  const bus = await prisma.bus.create({ data: { plateNumber: `T-${uniq()}`, seatCount, seatsPerRow: 4 } });
  const route = await prisma.route.upsert({
    where: { originCity_destinationCity: { originCity: "HCM", destinationCity: "Da Lat" } },
    update: {},
    create: { originCity: "HCM", destinationCity: "Da Lat", durationMinutes: 420 },
  });
  const departureTime = new Date(Date.now() + (opts.hoursAhead ?? 48) * 3_600_000);
  const trip = await prisma.trip.create({
    data: { routeId: route.id, busId: bus.id, departureTime, arrivalTime: new Date(departureTime.getTime() + 7 * 3_600_000), price: opts.price ?? "250000" },
  });
  await prisma.seat.createMany({ data: generateSeatNumbers(seatCount, 4).map((seatNumber) => ({ tripId: trip.id, seatNumber })) });
  return { trip, bus, route };
}

export const book = (app: Express, token: string, tripId: string, seatNumbers: string[]) =>
  request(app)
    .post("/api/bookings")
    .set("Authorization", `Bearer ${token}`)
    .send({ tripId, seats: seatNumbers.map((seatNumber) => ({ seatNumber, passengerName: `Hanh Khach ${seatNumber}` })) });

export const pay = (app: Express, token: string, bookingId: string, key = `key-${uniq()}-padding`, outcome: "success" | "fail" = "success") =>
  request(app).post(`/api/bookings/${bookingId}/pay`).set("Authorization", `Bearer ${token}`).send({ idempotencyKey: key, outcome });

export const cancel = (app: Express, token: string, bookingId: string) =>
  request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${token}`).send({});

/** Dich chuyen sang gio khac (bo qua kiem tra "tuong lai" cua API) de test chinh sach huy. */
export async function setDeparture(prisma: PrismaClient, tripId: string, date: Date) {
  await prisma.trip.update({ where: { id: tripId }, data: { departureTime: date, arrivalTime: new Date(date.getTime() + 7 * 3_600_000) } });
}

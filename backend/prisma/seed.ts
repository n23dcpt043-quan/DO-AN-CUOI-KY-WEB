/**
 * Seed du lieu phat trien. Idempotent: chay lai nhieu lan khong nhan doi du lieu va
 * khong ghi de mat khau da co. KHONG chua secret: tai khoan lay tu bien moi truong.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { BusType, Role } from "@prisma/client";
import { createPrisma } from "../src/lib/prisma";
import { generateSeatNumbers } from "../src/lib/seatLayout";

const prisma = createPrisma();

function requireEnv(name: string, minLen = 1): string {
  const v = process.env[name];
  if (!v || v.length < minLen || v.startsWith("CHANGE_ME")) {
    throw new Error(`Seed: dat bien ${name} trong .env (toi thieu ${minLen} ky tu, khong dung gia tri CHANGE_ME).`);
  }
  return v;
}

async function upsertUser(email: string, password: string, fullName: string, role: Role) {
  const passwordHash = await bcrypt.hash(password, 12);
  // update rong: khong ghi de mat khau/ten neu user da ton tai.
  return prisma.user.upsert({ where: { email }, update: {}, create: { email, passwordHash, fullName, role } });
}

async function main() {
  await upsertUser(requireEnv("SEED_ADMIN_EMAIL"), requireEnv("SEED_ADMIN_PASSWORD", 12), "Quan tri vien", Role.ADMIN);
  await upsertUser(requireEnv("SEED_CUSTOMER_EMAIL"), requireEnv("SEED_CUSTOMER_PASSWORD", 12), "Khach hang mau", Role.CUSTOMER);

  const buses = [
    { plateNumber: "51B-12345", busType: BusType.SEATER, seatCount: 40, seatsPerRow: 4 },
    { plateNumber: "51B-67890", busType: BusType.LIMOUSINE, seatCount: 22, seatsPerRow: 2 },
  ];
  const busRows = [];
  for (const b of buses) {
    busRows.push(await prisma.bus.upsert({ where: { plateNumber: b.plateNumber }, update: {}, create: b }));
  }

  const routes = [
    { originCity: "TP. Ho Chi Minh", destinationCity: "Da Lat", durationMinutes: 420, distanceKm: 300, price: "250000" },
    { originCity: "Da Lat", destinationCity: "TP. Ho Chi Minh", durationMinutes: 420, distanceKm: 300, price: "250000" },
    { originCity: "TP. Ho Chi Minh", destinationCity: "Nha Trang", durationMinutes: 520, distanceKm: 430, price: "320000" },
    { originCity: "Nha Trang", destinationCity: "TP. Ho Chi Minh", durationMinutes: 520, distanceKm: 430, price: "320000" },
  ];
  const routeRows = [];
  for (const r of routes) {
    const row = await prisma.route.upsert({
      where: { originCity_destinationCity: { originCity: r.originCity, destinationCity: r.destinationCity } },
      update: {},
      create: { originCity: r.originCity, destinationCity: r.destinationCity, durationMinutes: r.durationMinutes, distanceKm: r.distanceKm },
    });
    routeRows.push({ row, price: r.price, durationMinutes: r.durationMinutes });
  }

  // Chinh sach huy mac dinh theo SRS: >=24h hoan 100%, >=6h hoan 50%, con lai 0%.
  // (Sau gio khoi hanh khong cho huy: xu ly o service.)
  const hasActive = await prisma.cancellationPolicy.findFirst({ where: { isActive: true } });
  if (!hasActive) {
    await prisma.cancellationPolicy.create({
      data: {
        name: "Mac dinh",
        isActive: true,
        tiers: { create: [
          { minHoursBefore: 24, refundPercent: 100 },
          { minHoursBefore: 6, refundPercent: 50 },
          { minHoursBefore: 0, refundPercent: 0 },
        ] },
      },
    });
  }

  // Chuyen 7 ngay toi (tinh tu 00:00 UTC hom nay). 01:00 UTC = 08:00 gio Viet Nam.
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  let tripCount = 0;
  for (let day = 1; day <= 7; day++) {
    for (let i = 0; i < routeRows.length; i++) {
      const { row, price, durationMinutes } = routeRows[i]!;
      const bus = busRows[i % busRows.length]!;
      // Cung xe chay 2 tuyen/ngay -> lech gio de khong trung (busId, departureTime).
      const departureTime = new Date(today.getTime() + day * 86_400_000 + (1 + i * 2) * 3_600_000);
      const arrivalTime = new Date(departureTime.getTime() + durationMinutes * 60_000);
      const trip = await prisma.trip.upsert({
        where: { busId_departureTime: { busId: bus.id, departureTime } },
        update: {},
        create: { routeId: row.id, busId: bus.id, departureTime, arrivalTime, price },
      });
      await prisma.seat.createMany({
        data: generateSeatNumbers(bus.seatCount, bus.seatsPerRow).map((seatNumber) => ({ tripId: trip.id, seatNumber })),
        skipDuplicates: true,
      });
      tripCount++;
    }
  }
  console.log(`Seed xong: 2 tai khoan, ${busRows.length} xe, ${routeRows.length} tuyen, ${tripCount} chuyen.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

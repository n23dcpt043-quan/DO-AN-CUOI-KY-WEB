import { Prisma, type PrismaClient } from "@prisma/client";
import { expireStaleHolds } from "./booking";

const NOW_UTC = Prisma.sql`(now() AT TIME ZONE 'UTC')`;

/** Cap nhat trang thai theo thoi gian: chuyen da di/da den, booking da hoan thanh. */
export async function advanceTimeBasedStatuses(prisma: PrismaClient) {
  await prisma.$executeRaw`UPDATE "Trip" SET "status" = 'DEPARTED', "updatedAt" = ${NOW_UTC}
    WHERE "status" = 'SCHEDULED' AND "departureTime" < ${NOW_UTC}`;
  await prisma.$executeRaw`UPDATE "Trip" SET "status" = 'COMPLETED', "updatedAt" = ${NOW_UTC}
    WHERE "status" IN ('SCHEDULED', 'DEPARTED') AND "arrivalTime" < ${NOW_UTC}`;
  await prisma.$executeRaw`UPDATE "Booking" b SET "status" = 'COMPLETED', "updatedAt" = ${NOW_UTC}
    FROM "Trip" t WHERE b."tripId" = t."id" AND b."status" = 'CONFIRMED' AND t."arrivalTime" < ${NOW_UTC}`;
}

/**
 * Job nen: giai phong ghe het han moi `everySeconds` giay. Khong dua vao timer cua trinh duyet.
 * Ngoai job nay, moi lan doc/dat ghe deu "lazy expire" nen dung ca khi job tre.
 */
export function startMaintenanceJob(prisma: PrismaClient, everySeconds: number) {
  const run = async () => {
    try {
      const released = await expireStaleHolds(prisma);
      await advanceTimeBasedStatuses(prisma);
      if (released > 0) console.log(`[maintenance] giai phong ${released} ghe het han giu`);
    } catch (e) {
      console.error("[maintenance] loi:", e instanceof Error ? e.message : "unknown");
    }
  };
  void run();
  const timer = setInterval(run, everySeconds * 1000);
  timer.unref();
  return () => clearInterval(timer);
}

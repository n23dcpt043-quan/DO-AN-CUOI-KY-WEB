import { createApp } from "./app";
import { loadEnv } from "./config/env";
import { createPrisma } from "./lib/prisma";
import { startMaintenanceJob } from "./services/maintenance";
import { createMailer } from "./services/mailer";

const env = loadEnv();
const prisma = createPrisma(env.DATABASE_URL);

const app = createApp({
  prisma,
  mailer: createMailer(env),
  config: {
    corsOrigin: env.CORS_ORIGIN,
    appBaseUrl: env.APP_BASE_URL,
    jwtAccessSecret: env.JWT_ACCESS_SECRET,
    accessTtlMinutes: env.ACCESS_TTL_MINUTES,
    refreshTtlDays: env.REFRESH_TTL_DAYS,
    holdMinutes: env.HOLD_MINUTES,
  },
});

if (env.EMAIL_MODE === "dev") console.warn("[email] EMAIL_MODE=dev: email KHONG duoc gui that.");
const stopJob = startMaintenanceJob(prisma, env.HOLD_SWEEP_SECONDS);

const server = app.listen(env.PORT, () => {
  console.log(`Backend listening on port ${env.PORT} (${env.NODE_ENV})`);
});

async function shutdown() {
  stopJob();
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

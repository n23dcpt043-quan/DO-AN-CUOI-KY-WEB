import cors from "cors";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import type { PrismaClient } from "@prisma/client";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { bookingsRouter } from "./routes/bookings";
import { healthRouter } from "./routes/health";
import { publicRouter } from "./routes/public";
import { createAuthService } from "./services/auth";
import { createBookingService } from "./services/booking";
import type { Mailer } from "./services/mailer";

export interface AppConfig {
  corsOrigin: string;
  appBaseUrl: string;
  jwtAccessSecret: string;
  accessTtlMinutes: number;
  refreshTtlDays: number;
  holdMinutes: number;
  authRateLimit?: number;
  bcryptCost?: number;
  globalRateLimit?: number;
}
export interface AppDeps {
  prisma: PrismaClient;
  mailer: Mailer;
  config: AppConfig;
}

export function createApp({ prisma, mailer, config }: AppDeps) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin.split(",").map((s) => s.trim()), credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(rateLimit({ windowMs: 60_000, limit: config.globalRateLimit ?? 600, standardHeaders: true, legacyHeaders: false }));

  const auth = createAuthService(prisma, { jwtAccessSecret: config.jwtAccessSecret, accessTtlMinutes: config.accessTtlMinutes, refreshTtlDays: config.refreshTtlDays, ...(config.bcryptCost ? { bcryptCost: config.bcryptCost } : {}) });
  const bookings = createBookingService(prisma, { holdMinutes: config.holdMinutes }, mailer);

  app.use(healthRouter({ ping: async () => void (await prisma.$queryRaw`SELECT 1`) }));
  app.use("/api/auth", authRouter(prisma, auth, config.jwtAccessSecret, config.authRateLimit));
  app.use("/api", publicRouter(prisma));
  app.use("/api/bookings", bookingsRouter(prisma, bookings, config.jwtAccessSecret, config.appBaseUrl));
  app.use("/api/admin", adminRouter(prisma, bookings, config.jwtAccessSecret));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

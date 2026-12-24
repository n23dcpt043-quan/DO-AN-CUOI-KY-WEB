import { Router } from "express";

export interface DbChecker {
  ping(): Promise<void>;
}

export function healthRouter(db: DbChecker) {
  const router = Router();

  // Liveness: process con song, khong dung DB.
  router.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "dat-ve-backend", time: new Date().toISOString() });
  });

  // Readiness: kiem tra ket noi DB that. Loi -> 503, khong gia vo "ok".
  router.get("/health/db", async (_req, res) => {
    try {
      await db.ping();
      res.json({ status: "ok", database: "up" });
    } catch {
      res.status(503).json({ status: "error", database: "down" });
    }
  });

  return router;
}

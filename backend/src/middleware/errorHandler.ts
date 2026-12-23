import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { AppError } from "../lib/errors";

// Dinh dang loi thong nhat: { error: { code, message, details? } }
export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
    });
  }
  if (err instanceof AppError) {
    return res
      .status(err.status)
      .json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return res.status(409).json({ error: { code: "DUPLICATE", message: "Du lieu bi trung" } });
    if (err.code === "P2003") return res.status(409).json({ error: { code: "IN_USE", message: "Du lieu dang duoc su dung" } });
    if (err.code === "P2025") return res.status(404).json({ error: { code: "NOT_FOUND", message: "Khong tim thay" } });
  }
  if (typeof err === "object" && err !== null && (err as { type?: string }).type === "entity.parse.failed") {
    return res.status(400).json({ error: { code: "BAD_JSON", message: "JSON khong hop le" } });
  }
  // Loi khong du doan: chi log ten/message, khong tra chi tiet noi bo cho client.
  console.error("Unhandled error:", err instanceof Error ? err.message : "unknown");
  return res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Internal server error" } });
}

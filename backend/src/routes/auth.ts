import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { createAuthenticate } from "../middleware/auth";
import { password, phone } from "../lib/validation";
import { publicUser, type createAuthService } from "../services/auth";

export function authRouter(prisma: PrismaClient, auth: ReturnType<typeof createAuthService>, accessSecret: string, strictLimit = 20) {
  const r = Router();
  const authenticate = createAuthenticate(prisma, accessSecret);
  // Gioi han chat cho cac endpoint dang nhap/dang ky (chong do mat khau).
  const limiter = rateLimit({ windowMs: 15 * 60_000, limit: strictLimit, standardHeaders: true, legacyHeaders: false, message: { error: { code: "RATE_LIMITED", message: "Qua nhieu yeu cau, thu lai sau" } } });

  r.post("/register", limiter, async (req, res) => {
    const body = z.object({ email: z.string().trim().email().max(254), password, fullName: z.string().trim().min(2).max(100), phone: phone.optional() }).parse(req.body);
    res.status(201).json(await auth.register(body));
  });
  r.post("/login", limiter, async (req, res) => {
    const body = z.object({ email: z.string().trim().email(), password: z.string().min(1).max(200) }).parse(req.body);
    res.json(await auth.login(body.email, body.password));
  });
  r.post("/refresh", limiter, async (req, res) => {
    const { refreshToken } = z.object({ refreshToken: z.string().min(10) }).parse(req.body);
    res.json(await auth.refresh(refreshToken));
  });
  r.post("/logout", async (req, res) => {
    const { refreshToken } = z.object({ refreshToken: z.string().min(10) }).parse(req.body);
    await auth.logout(refreshToken);
    res.status(204).end();
  });
  r.get("/me", authenticate, async (req, res) => {
    res.json({ user: publicUser(await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.id } })) });
  });
  r.patch("/me", authenticate, async (req, res) => {
    const body = z
      .object({ fullName: z.string().trim().min(2).max(100).optional(), phone: phone.nullable().optional(), currentPassword: z.string().optional(), newPassword: password.optional() })
      .strict()
      .parse(req.body);
    res.json({ user: await auth.updateProfile(req.auth!.id, body) });
  });
  return r;
}

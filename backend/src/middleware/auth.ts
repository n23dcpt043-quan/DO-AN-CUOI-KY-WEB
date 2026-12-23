import type { NextFunction, Request, Response } from "express";
import type { PrismaClient, Role } from "@prisma/client";
import { forbidden, unauthorized } from "../lib/errors";
import { verifyAccessToken } from "../lib/jwt";

export interface AuthUser {
  id: string;
  role: Role;
}

declare module "express-serve-static-core" {
  interface Request {
    auth?: AuthUser;
  }
}

/** Xac thuc Bearer JWT, roi doc user tu DB de role/trang thai luon moi nhat (khoa tai khoan co hieu luc ngay). */
export function createAuthenticate(prisma: PrismaClient, accessSecret: string) {
  return async function authenticate(req: Request, _res: Response, next: NextFunction) {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw unauthorized("Thieu access token");
    let claims;
    try {
      claims = verifyAccessToken(header.slice(7), accessSecret);
    } catch {
      throw unauthorized("Access token khong hop le hoac het han");
    }
    const user = await prisma.user.findUnique({ where: { id: claims.sub }, select: { id: true, role: true, status: true } });
    if (!user) throw unauthorized("Tai khoan khong ton tai");
    if (user.status !== "ACTIVE") throw forbidden("Tai khoan da bi khoa");
    req.auth = { id: user.id, role: user.role };
    next();
  };
}

export function requireRole(role: Role) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) throw unauthorized();
    if (req.auth.role !== role) throw forbidden("Khong du quyen");
    next();
  };
}

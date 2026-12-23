import jwt from "jsonwebtoken";
import type { Role } from "@prisma/client";

export interface AccessClaims {
  sub: string;
  role: Role;
}

export function signAccessToken(claims: AccessClaims, secret: string, ttlMinutes: number): string {
  return jwt.sign({ role: claims.role }, secret, { subject: claims.sub, expiresIn: `${ttlMinutes}m`, algorithm: "HS256" });
}

export function verifyAccessToken(token: string, secret: string): AccessClaims {
  const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
  if (typeof payload === "string" || !payload.sub || !payload["role"]) throw new Error("bad token");
  return { sub: payload.sub, role: payload["role"] as Role };
}

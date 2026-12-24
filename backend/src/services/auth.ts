import bcrypt from "bcryptjs";
import type { PrismaClient, User } from "@prisma/client";
import { AppError, conflict, forbidden, unauthorized } from "../lib/errors";
import { signAccessToken } from "../lib/jwt";
import { randomToken, sha256 } from "../lib/security";

export interface AuthConfig {
  jwtAccessSecret: string;
  accessTtlMinutes: number;
  refreshTtlDays: number;
  bcryptCost?: number;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

export const publicUser = (u: User) => ({
  id: u.id,
  email: u.email,
  fullName: u.fullName,
  phone: u.phone,
  role: u.role,
  status: u.status,
  createdAt: u.createdAt,
});

// Hash gia de thoi gian phan hoi khong lo email nao ton tai.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export function createAuthService(prisma: PrismaClient, cfg: AuthConfig) {
  async function issueTokens(user: User): Promise<Tokens> {
    const refreshToken = randomToken();
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + cfg.refreshTtlDays * 86_400_000),
      },
    });
    return {
      accessToken: signAccessToken({ sub: user.id, role: user.role }, cfg.jwtAccessSecret, cfg.accessTtlMinutes),
      refreshToken,
      expiresInSeconds: cfg.accessTtlMinutes * 60,
    };
  }

  return {
    async register(input: { email: string; password: string; fullName: string; phone?: string | undefined }) {
      const email = input.email.trim().toLowerCase();
      const exists = await prisma.user.findUnique({ where: { email } });
      if (exists) throw conflict("EMAIL_TAKEN", "Email da duoc dang ky");
      const passwordHash = await bcrypt.hash(input.password, cfg.bcryptCost ?? 12);
      // Role LUON la CUSTOMER khi tu dang ky; khong nhan role tu client.
      const user = await prisma.user.create({
        data: { email, passwordHash, fullName: input.fullName.trim(), phone: input.phone ?? null, role: "CUSTOMER" },
      });
      return { user: publicUser(user), ...(await issueTokens(user)) };
    },

    async login(emailRaw: string, password: string) {
      const user = await prisma.user.findUnique({ where: { email: emailRaw.trim().toLowerCase() } });
      const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) throw unauthorized("Email hoac mat khau khong dung");
      if (user.status !== "ACTIVE") throw forbidden("Tai khoan da bi khoa");
      return { user: publicUser(user), ...(await issueTokens(user)) };
    },

    /** Xoay vong refresh token; dung lai token da thu hoi => thu hoi toan bo phien (reuse detection). */
    async refresh(refreshToken: string) {
      const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) }, include: { user: true } });
      if (!row) throw unauthorized("Refresh token khong hop le");
      if (row.revokedAt) {
        await prisma.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } });
        throw new AppError(401, "REFRESH_REUSED", "Phien dang nhap khong hop le, vui long dang nhap lai");
      }
      if (row.expiresAt <= new Date()) throw unauthorized("Refresh token da het han");
      if (row.user.status !== "ACTIVE") throw forbidden("Tai khoan da bi khoa");
      // Chi mot request thang cuoc khi hai request refresh dong thoi.
      const claimed = await prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
      if (claimed.count !== 1) throw unauthorized("Refresh token khong hop le");
      return { user: publicUser(row.user), ...(await issueTokens(row.user)) };
    },

    async logout(refreshToken: string) {
      await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(refreshToken), revokedAt: null }, data: { revokedAt: new Date() } });
    },

    async updateProfile(userId: string, input: { fullName?: string | undefined; phone?: string | null | undefined; currentPassword?: string | undefined; newPassword?: string | undefined }) {
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      const data: { fullName?: string; phone?: string | null; passwordHash?: string } = {};
      if (input.fullName !== undefined) data.fullName = input.fullName.trim();
      if (input.phone !== undefined) data.phone = input.phone;
      if (input.newPassword) {
        if (!input.currentPassword || !(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
          throw unauthorized("Mat khau hien tai khong dung");
        }
        data.passwordHash = await bcrypt.hash(input.newPassword, cfg.bcryptCost ?? 12);
      }
      const updated = await prisma.user.update({ where: { id: userId }, data });
      if (data.passwordHash) {
        await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return publicUser(updated);
    },
  };
}

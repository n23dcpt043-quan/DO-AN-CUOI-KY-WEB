"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, getSession, setSession } from "./api";

export interface User { id: string; email: string; fullName: string; phone: string | null; role: "CUSTOMER" | "ADMIN"; status: string }
interface Ctx {
  user: User | null;
  ready: boolean;
  login(email: string, password: string): Promise<User>;
  register(input: { email: string; password: string; fullName: string; phone?: string }): Promise<User>;
  logout(): Promise<void>;
  setUser(u: User): void;
}
const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getSession()) return setReady(true);
    api<{ user: User }>("/api/auth/me")
      .then((r) => setUser(r.user))
      .catch(() => setSession(null))
      .finally(() => setReady(true));
  }, []);

  const finish = (r: { user: User; accessToken: string; refreshToken: string }) => {
    setSession({ accessToken: r.accessToken, refreshToken: r.refreshToken });
    setUser(r.user);
    return r.user;
  };
  const login = useCallback(async (email: string, password: string) => finish(await api("/api/auth/login", { method: "POST", body: { email, password }, auth: false })), []);
  const register = useCallback(async (input: any) => finish(await api("/api/auth/register", { method: "POST", body: input, auth: false })), []);
  const logout = useCallback(async () => {
    const s = getSession();
    setSession(null);
    setUser(null);
    if (s) await api("/api/auth/logout", { method: "POST", body: { refreshToken: s.refreshToken }, auth: false }).catch(() => {});
  }, []);

  return <AuthCtx.Provider value={{ user, ready, login, register, logout, setUser }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}

/** Chuyen huong ve /login neu chua dang nhap; ve / neu sai vai tro. Tra ve user khi san sang. */
export function useRequireAuth(role?: "ADMIN") {
  const { user, ready } = useAuth();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (role && user.role !== role) router.replace("/");
  }, [ready, user, role, router, path]);
  return ready && user && (!role || user.role === role) ? user : null;
}

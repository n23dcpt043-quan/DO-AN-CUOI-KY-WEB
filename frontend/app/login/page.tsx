"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ErrorBox, Field, Loading, PageTitle } from "@/components/ui";
import { errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

function Form() {
  const { login } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) return setErr("Nhập email và mật khẩu.");
    setBusy(true); setErr("");
    try {
      const u = await login(email, password);
      // Chi cho phep chuyen huong noi bo
      router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : u.role === "ADMIN" ? "/admin" : "/");
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="mx-auto max-w-md">
      <PageTitle>Đăng nhập</PageTitle>
      <form onSubmit={submit} className="card space-y-4 p-6" noValidate>
        <Field label="Email" htmlFor="email"><input id="email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Mật khẩu" htmlFor="password"><input id="password" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <ErrorBox message={err} />}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
        <p className="text-sm">Chưa có tài khoản? <Link className="text-road underline" href="/register">Đăng ký</Link></p>
      </form>
    </div>
  );
}
export default function LoginPage() { return <Suspense fallback={<Loading />}><Form /></Suspense>; }

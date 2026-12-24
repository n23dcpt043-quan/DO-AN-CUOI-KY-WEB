"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorBox, Field, PageTitle } from "@/components/ui";
import { errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (f.fullName.trim().length < 2) v.fullName = "Nhập họ tên (tối thiểu 2 ký tự).";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) v.email = "Email không hợp lệ.";
    if (f.phone && !/^[0-9+\-\s]{8,15}$/.test(f.phone)) v.phone = "Số điện thoại không hợp lệ.";
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) v.password = "Mật khẩu tối thiểu 8 ký tự, gồm chữ và số.";
    setErrs(v);
    if (Object.keys(v).length) return;
    setBusy(true); setErr("");
    try { await register({ fullName: f.fullName.trim(), email: f.email.trim(), password: f.password, ...(f.phone && { phone: f.phone.trim() }) }); router.push("/"); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="mx-auto max-w-md">
      <PageTitle>Tạo tài khoản</PageTitle>
      <form onSubmit={submit} className="card space-y-4 p-6" noValidate>
        <Field label="Họ và tên" htmlFor="fullName" error={errs.fullName}><input id="fullName" className="input" autoComplete="name" value={f.fullName} onChange={set("fullName")} aria-invalid={!!errs.fullName} /></Field>
        <Field label="Email" htmlFor="email" error={errs.email}><input id="email" type="email" className="input" autoComplete="email" value={f.email} onChange={set("email")} aria-invalid={!!errs.email} /></Field>
        <Field label="Số điện thoại (không bắt buộc)" htmlFor="phone" error={errs.phone}><input id="phone" className="input" inputMode="tel" value={f.phone} onChange={set("phone")} aria-invalid={!!errs.phone} /></Field>
        <Field label="Mật khẩu" htmlFor="password" error={errs.password}><input id="password" type="password" className="input" autoComplete="new-password" value={f.password} onChange={set("password")} aria-invalid={!!errs.password} /></Field>
        {err && <ErrorBox message={err} />}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Đang tạo…" : "Đăng ký"}</button>
        <p className="text-sm">Đã có tài khoản? <Link className="text-road underline" href="/login">Đăng nhập</Link></p>
      </form>
    </div>
  );
}

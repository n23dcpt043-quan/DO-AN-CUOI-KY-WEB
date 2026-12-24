"use client";
import { useEffect, useState } from "react";
import { ErrorBox, Field, Loading, Notice, PageTitle } from "@/components/ui";
import { api, errMsg, setSession } from "@/lib/api";
import { useAuth, useRequireAuth } from "@/lib/auth-context";

export default function AccountPage() {
  const user = useRequireAuth();
  const { setUser, logout } = useAuth();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (user) { setFullName(user.fullName); setPhone(user.phone ?? ""); } }, [user]);
  if (!user) return <Loading />;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ user: any }>("/api/auth/me", { method: "PATCH", body: { fullName, phone: phone.trim() || null } });
      setUser(r.user); setMsg({ ok: true, text: "Đã cập nhật thông tin." });
    } catch (e) { setMsg({ ok: false, text: errMsg(e) }); }
  }
  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) return setMsg({ ok: false, text: "Mật khẩu mới tối thiểu 8 ký tự, gồm chữ và số." });
    try {
      await api("/api/auth/me", { method: "PATCH", body: { currentPassword: cur, newPassword: next } });
      setSession(null); await logout();
      window.location.href = "/login";
    } catch (e) { setMsg({ ok: false, text: errMsg(e) }); }
  }
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageTitle sub={user.email}>Tài khoản</PageTitle>
      {msg && (msg.ok ? <Notice tone="ok">{msg.text}</Notice> : <ErrorBox message={msg.text} />)}
      <form onSubmit={saveProfile} className="card space-y-4 p-6">
        <h2 className="font-bold">Thông tin cá nhân</h2>
        <Field label="Họ và tên" htmlFor="fn"><input id="fn" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
        <Field label="Số điện thoại" htmlFor="ph"><input id="ph" className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <button className="btn btn-primary">Lưu thay đổi</button>
      </form>
      <form onSubmit={changePw} className="card space-y-4 p-6">
        <h2 className="font-bold">Đổi mật khẩu</h2>
        <p className="text-sm text-slate-600">Sau khi đổi, mọi phiên đăng nhập sẽ bị đăng xuất.</p>
        <Field label="Mật khẩu hiện tại" htmlFor="cur"><input id="cur" type="password" autoComplete="current-password" className="input" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
        <Field label="Mật khẩu mới" htmlFor="new"><input id="new" type="password" autoComplete="new-password" className="input" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <button className="btn">Đổi mật khẩu</button>
      </form>
    </div>
  );
}

"use client";
import { useState } from "react";
import { ErrorBox, Loading, Notice, PageTitle } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function Customers() {
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useFetch<any>(`/api/admin/customers?page=${page}&pageSize=15${applied ? `&q=${encodeURIComponent(applied)}` : ""}`);
  const [err, setErr] = useState("");
  async function setStatus(id: string, status: "ACTIVE" | "LOCKED") {
    try { await api(`/api/admin/customers/${id}/status`, { method: "PATCH", body: { status } }); setErr(""); reload(); } catch (e) { setErr(errMsg(e)); }
  }
  return (
    <>
      <PageTitle>Khách hàng</PageTitle>
      <form className="mb-4 flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); setApplied(q.trim()); setPage(1); }}>
        <div><label className="label" htmlFor="q">Tìm theo tên, email, SĐT</label><input id="q" className="input" value={q} onChange={(e) => setQ(e.target.value)} /></div><button className="btn btn-primary">Tìm</button>
      </form>
      {err && <div className="mb-3"><ErrorBox message={err} /></div>}
      {loading ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
        <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Họ tên</th><th>Email</th><th>SĐT</th><th>Đơn</th><th>Đăng ký</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{data.items.map((u: any) => <tr key={u.id}><td className="font-medium">{u.fullName}</td><td>{u.email}</td><td>{u.phone ?? "-"}</td><td>{u._count.bookings}</td><td>{dateTime(u.createdAt)}</td><td>{u.status === "ACTIVE" ? "Hoạt động" : "Đã khóa"}</td>
            <td className="text-right">{u.status === "ACTIVE" ? <button className="btn btn-danger" onClick={() => setStatus(u.id, "LOCKED")}>Khóa</button> : <button className="btn" onClick={() => setStatus(u.id, "ACTIVE")}>Mở khóa</button>}</td></tr>)}</tbody></table>
          {data.items.length === 0 && <p className="p-6 text-center text-slate-600">Không có khách hàng phù hợp.</p>}
          <div className="flex items-center justify-between p-3 text-sm"><span>{data.total} khách hàng</span><span className="space-x-2"><button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button className="btn" disabled={page * 15 >= data.total} onClick={() => setPage(page + 1)}>Sau</button></span></div></div>)}
      <div className="mt-4"><Notice>Khóa tài khoản có hiệu lực ngay: khách bị đăng xuất và không đăng nhập lại được.</Notice></div>
    </>
  );
}

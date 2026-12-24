"use client";
import Link from "next/link";
import { useState } from "react";
import { ErrorBox, Loading, PageTitle, StatusBadge } from "@/components/ui";
import { dateTime, money } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function AdminBookings() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ page: String(page), pageSize: "15", ...(status && { status }), ...(applied && { q: applied }) });
  const { data, error, loading, reload } = useFetch<any>(`/api/admin/bookings?${qs}`);
  return (
    <>
      <PageTitle>Đặt vé</PageTitle>
      <form className="mb-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setApplied(q.trim()); setPage(1); }}>
        <div><label className="label" htmlFor="q">Tìm theo mã, email hoặc tên</label><input id="q" className="input" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div><label className="label" htmlFor="s">Trạng thái</label><select id="s" className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Tất cả</option>{["PENDING", "CONFIRMED", "CANCELLED", "EXPIRED", "COMPLETED"].map((s) => <option key={s}>{s}</option>)}</select></div>
        <button className="btn btn-primary">Tìm</button>
      </form>
      {loading ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
        <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Mã</th><th>Khách</th><th>Tuyến / giờ đi</th><th>Ghế</th><th>Trạng thái</th><th className="text-right">Tổng</th></tr></thead>
          <tbody>{data.items.map((b: any) => <tr key={b.id}><td><Link className="text-road underline" href={`/admin/bookings/${b.id}`}>{b.bookingCode}</Link></td><td>{b.user.fullName}<br /><span className="text-xs text-slate-500">{b.user.email}</span></td><td>{b.trip.route.originCity} → {b.trip.route.destinationCity}<br /><span className="text-xs text-slate-500">{dateTime(b.trip.departureTime)}</span></td><td>{b._count.seats}</td><td><StatusBadge status={b.status} /></td><td className="text-right">{money(b.totalAmount)}</td></tr>)}</tbody></table>
          {data.items.length === 0 && <p className="p-6 text-center text-slate-600">Không có đơn phù hợp.</p>}
          <div className="flex items-center justify-between p-3 text-sm"><span>{data.total} đơn</span><span className="space-x-2"><button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button className="btn" disabled={page * 15 >= data.total} onClick={() => setPage(page + 1)}>Sau</button></span></div></div>)}
    </>
  );
}

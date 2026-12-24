"use client";
import Link from "next/link";
import { useState } from "react";
import { ErrorBox, Field, Loading, Notice, PageTitle } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { dateTime, localInputToIso, money } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function AdminTrips() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useFetch<any>(`/api/admin/trips?page=${page}&pageSize=15${status ? `&status=${status}` : ""}`);
  const routes = useFetch<{ routes: any[] }>("/api/admin/routes");
  const buses = useFetch<{ buses: any[] }>("/api/admin/buses");
  const [f, setF] = useState({ routeId: "", busId: "", departureTime: "", price: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (!f.routeId || !f.busId || !f.departureTime) return setMsg({ ok: false, text: "Chọn tuyến, xe và giờ khởi hành." });
    if (!(Number(f.price) >= 0) || f.price === "") return setMsg({ ok: false, text: "Nhập giá vé hợp lệ." });
    try { await api("/api/admin/trips", { method: "POST", body: { routeId: f.routeId, busId: f.busId, departureTime: localInputToIso(f.departureTime), price: Number(f.price) } }); setMsg({ ok: true, text: "Đã tạo chuyến và sinh ghế theo xe." }); setF({ ...f, departureTime: "" }); reload(); }
    catch (e) { setMsg({ ok: false, text: errMsg(e) }); }
  }
  async function del(id: string) { try { await api(`/api/admin/trips/${id}`, { method: "DELETE" }); reload(); } catch (e) { setMsg({ ok: false, text: errMsg(e) }); } }

  return (
    <>
      <PageTitle>Quản lý chuyến</PageTitle>
      {msg && <div className="mb-4">{msg.ok ? <Notice tone="ok">{msg.text}</Notice> : <ErrorBox message={msg.text} />}</div>}
      <form onSubmit={create} className="card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5" noValidate>
        <Field label="Tuyến" htmlFor="r"><select id="r" className="input" value={f.routeId} onChange={(e) => setF({ ...f, routeId: e.target.value })}><option value="">Chọn tuyến</option>{routes.data?.routes.filter((r) => r.isActive).map((r) => <option key={r.id} value={r.id}>{r.originCity} → {r.destinationCity}</option>)}</select></Field>
        <Field label="Xe" htmlFor="b"><select id="b" className="input" value={f.busId} onChange={(e) => setF({ ...f, busId: e.target.value })}><option value="">Chọn xe</option>{buses.data?.buses.filter((b) => b.isActive).map((b) => <option key={b.id} value={b.id}>{b.plateNumber} ({b.seatCount} ghế)</option>)}</select></Field>
        <Field label="Giờ khởi hành" htmlFor="t"><input id="t" type="datetime-local" className="input" value={f.departureTime} onChange={(e) => setF({ ...f, departureTime: e.target.value })} /></Field>
        <Field label="Giá vé (₫)" htmlFor="p"><input id="p" type="number" min={0} step={1000} className="input" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
        <div className="flex items-end"><button className="btn btn-primary w-full">Tạo chuyến</button></div>
      </form>
      <div className="mb-3 flex items-center gap-2"><label htmlFor="st" className="text-sm">Trạng thái</label><select id="st" className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Tất cả</option>{["SCHEDULED", "DEPARTED", "COMPLETED", "CANCELLED"].map((s) => <option key={s}>{s}</option>)}</select></div>
      {loading ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
        <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Tuyến</th><th>Khởi hành</th><th>Xe</th><th>Giá</th><th>Đơn</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{data.items.map((t: any) => <tr key={t.id}><td className="font-medium">{t.route.originCity} → {t.route.destinationCity}</td><td>{dateTime(t.departureTime)}</td><td>{t.bus.plateNumber}</td><td>{money(t.price)}</td><td>{t._count.bookings}</td><td>{t.status}</td>
            <td className="space-x-2 whitespace-nowrap text-right"><Link className="btn" href={`/admin/trips/${t.id}`}>Ghế</Link><button className="btn btn-danger" onClick={() => del(t.id)}>Xóa</button></td></tr>)}</tbody></table>
          {data.items.length === 0 && <p className="p-6 text-center text-slate-600">Không có chuyến.</p>}
          <div className="flex items-center justify-between p-3 text-sm"><span>{data.total} chuyến</span><span className="space-x-2"><button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button className="btn" disabled={page * 15 >= data.total} onClick={() => setPage(page + 1)}>Sau</button></span></div></div>)}
    </>
  );
}

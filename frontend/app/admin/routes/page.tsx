"use client";
import { useState } from "react";
import { ErrorBox, Field, Loading, Notice, PageTitle } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { duration } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

const empty = { originCity: "", destinationCity: "", distanceKm: "", durationMinutes: 240, isActive: true };

export default function RoutesPage() {
  const { data, error, loading, reload } = useFetch<{ routes: any[] }>("/api/admin/routes");
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const body = { originCity: form.originCity.trim(), destinationCity: form.destinationCity.trim(), distanceKm: form.distanceKm === "" ? null : Number(form.distanceKm), durationMinutes: Number(form.durationMinutes), isActive: form.isActive };
    if (body.originCity.length < 2 || body.destinationCity.length < 2) return setMsg({ ok: false, text: "Nhập điểm đi và điểm đến." });
    if (body.originCity.toLowerCase() === body.destinationCity.toLowerCase()) return setMsg({ ok: false, text: "Điểm đi và điểm đến phải khác nhau." });
    if (!(body.durationMinutes > 0)) return setMsg({ ok: false, text: "Thời lượng phải lớn hơn 0." });
    try { await api(editing ? `/api/admin/routes/${editing}` : "/api/admin/routes", { method: editing ? "PUT" : "POST", body }); setForm(empty); setEditing(null); setMsg({ ok: true, text: "Đã lưu." }); reload(); }
    catch (e) { setMsg({ ok: false, text: errMsg(e) }); }
  }
  async function del(id: string) { try { await api(`/api/admin/routes/${id}`, { method: "DELETE" }); reload(); } catch (e) { setMsg({ ok: false, text: errMsg(e) }); } }
  return (
    <>
      <PageTitle>Quản lý tuyến</PageTitle>
      {msg && <div className="mb-4">{msg.ok ? <Notice tone="ok">{msg.text}</Notice> : <ErrorBox message={msg.text} />}</div>}
      <form onSubmit={save} className="card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5" noValidate>
        <Field label="Điểm đi" htmlFor="o"><input id="o" className="input" value={form.originCity} onChange={(e) => setForm({ ...form, originCity: e.target.value })} /></Field>
        <Field label="Điểm đến" htmlFor="d"><input id="d" className="input" value={form.destinationCity} onChange={(e) => setForm({ ...form, destinationCity: e.target.value })} /></Field>
        <Field label="Khoảng cách (km)" htmlFor="km"><input id="km" type="number" min={1} className="input" value={form.distanceKm} onChange={(e) => setForm({ ...form, distanceKm: e.target.value })} /></Field>
        <Field label="Thời lượng (phút)" htmlFor="min"><input id="min" type="number" min={1} className="input" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} /></Field>
        <div className="flex items-end gap-2"><label className="flex items-center gap-2"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Hoạt động</label><button className="btn btn-primary">{editing ? "Cập nhật" : "Thêm tuyến"}</button>{editing && <button type="button" className="btn" onClick={() => { setEditing(null); setForm(empty); }}>Hủy</button>}</div>
      </form>
      {loading ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
        <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Tuyến</th><th>Khoảng cách</th><th>Thời lượng</th><th>Chuyến</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{data!.routes.map((r) => <tr key={r.id}><td className="font-medium">{r.originCity} → {r.destinationCity}</td><td>{r.distanceKm ? `${r.distanceKm} km` : "-"}</td><td>{duration(r.durationMinutes)}</td><td>{r._count.trips}</td><td>{r.isActive ? "Hoạt động" : "Ngừng"}</td>
            <td className="space-x-2 whitespace-nowrap text-right"><button className="btn" onClick={() => { setEditing(r.id); setForm({ originCity: r.originCity, destinationCity: r.destinationCity, distanceKm: r.distanceKm ?? "", durationMinutes: r.durationMinutes, isActive: r.isActive }); }}>Sửa</button><button className="btn btn-danger" onClick={() => del(r.id)}>Xóa</button></td></tr>)}</tbody></table>
          {data!.routes.length === 0 && <p className="p-6 text-center text-slate-600">Chưa có tuyến nào.</p>}</div>)}
    </>
  );
}

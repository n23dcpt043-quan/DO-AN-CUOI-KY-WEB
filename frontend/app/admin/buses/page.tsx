"use client";
import { useState } from "react";
import { ErrorBox, Field, Loading, Notice, PageTitle } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { useFetch } from "@/lib/hooks";

const TYPES: Record<string, string> = { SEATER: "Ghế ngồi", SLEEPER: "Giường nằm", LIMOUSINE: "Limousine" };
const empty = { plateNumber: "", busType: "SEATER", seatCount: 40, seatsPerRow: 4, isActive: true };

export default function BusesPage() {
  const { data, error, loading, reload } = useFetch<{ buses: any[] }>("/api/admin/buses");
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const body = { plateNumber: form.plateNumber.trim(), busType: form.busType, seatCount: Number(form.seatCount), seatsPerRow: Number(form.seatsPerRow), isActive: form.isActive };
    if (body.plateNumber.length < 4) return setMsg({ ok: false, text: "Biển số tối thiểu 4 ký tự." });
    if (!(body.seatCount >= 1 && body.seatCount <= 60)) return setMsg({ ok: false, text: "Số ghế từ 1 đến 60." });
    try { await api(editing ? `/api/admin/buses/${editing}` : "/api/admin/buses", { method: editing ? "PUT" : "POST", body }); setForm(empty); setEditing(null); setMsg({ ok: true, text: "Đã lưu." }); reload(); }
    catch (e) { setMsg({ ok: false, text: errMsg(e) }); }
  }
  async function del(id: string) { try { await api(`/api/admin/buses/${id}`, { method: "DELETE" }); reload(); } catch (e) { setMsg({ ok: false, text: errMsg(e) }); } }
  return (
    <>
      <PageTitle>Quản lý xe</PageTitle>
      {msg && <div className="mb-4">{msg.ok ? <Notice tone="ok">{msg.text}</Notice> : <ErrorBox message={msg.text} />}</div>}
      <form onSubmit={save} className="card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5" noValidate>
        <Field label="Biển số" htmlFor="plate"><input id="plate" className="input" value={form.plateNumber} onChange={(e) => setForm({ ...form, plateNumber: e.target.value })} /></Field>
        <Field label="Loại xe" htmlFor="type"><select id="type" className="input" value={form.busType} onChange={(e) => setForm({ ...form, busType: e.target.value })}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Số ghế" htmlFor="sc"><input id="sc" type="number" min={1} max={60} className="input" value={form.seatCount} onChange={(e) => setForm({ ...form, seatCount: e.target.value })} /></Field>
        <Field label="Ghế mỗi hàng" htmlFor="spr"><input id="spr" type="number" min={1} max={6} className="input" value={form.seatsPerRow} onChange={(e) => setForm({ ...form, seatsPerRow: e.target.value })} /></Field>
        <div className="flex items-end gap-2"><label className="flex items-center gap-2"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Hoạt động</label><button className="btn btn-primary">{editing ? "Cập nhật" : "Thêm xe"}</button>{editing && <button type="button" className="btn" onClick={() => { setEditing(null); setForm(empty); }}>Hủy</button>}</div>
      </form>
      {loading ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
        <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Biển số</th><th>Loại</th><th>Ghế</th><th>Chuyến</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{data!.buses.map((b) => <tr key={b.id}><td className="font-medium">{b.plateNumber}</td><td>{TYPES[b.busType]}</td><td>{b.seatCount} ({b.seatsPerRow}/hàng)</td><td>{b._count.trips}</td><td>{b.isActive ? "Hoạt động" : "Ngừng"}</td>
            <td className="space-x-2 whitespace-nowrap text-right"><button className="btn" onClick={() => { setEditing(b.id); setForm({ plateNumber: b.plateNumber, busType: b.busType, seatCount: b.seatCount, seatsPerRow: b.seatsPerRow, isActive: b.isActive }); }}>Sửa</button><button className="btn btn-danger" onClick={() => del(b.id)}>Xóa</button></td></tr>)}</tbody></table>
          {data!.buses.length === 0 && <p className="p-6 text-center text-slate-600">Chưa có xe nào.</p>}</div>)}
    </>
  );
}

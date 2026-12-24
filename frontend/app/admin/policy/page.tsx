"use client";
import { useEffect, useState } from "react";
import { ErrorBox, Loading, Notice, PageTitle } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { useFetch } from "@/lib/hooks";

interface Row { minHoursBefore: string; refundPercent: string }

export default function PolicyPage() {
  const { data, error, loading, reload } = useFetch<{ policy: any }>("/api/admin/cancellation-policy");
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (data?.policy) { setName(data.policy.name); setRows(data.policy.tiers.map((t: any) => ({ minHoursBefore: String(t.minHoursBefore), refundPercent: String(t.refundPercent) }))); } }, [data]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const upd = (i: number, k: keyof Row, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const tiers = rows.map((r) => ({ minHoursBefore: Number(r.minHoursBefore), refundPercent: Number(r.refundPercent) }));
    if (!name.trim()) return setMsg({ ok: false, text: "Nhập tên chính sách." });
    if (tiers.length === 0) return setMsg({ ok: false, text: "Cần ít nhất một mức." });
    if (tiers.some((t) => !Number.isInteger(t.minHoursBefore) || t.minHoursBefore < 0 || !Number.isInteger(t.refundPercent) || t.refundPercent < 0 || t.refundPercent > 100)) return setMsg({ ok: false, text: "Số giờ phải là số nguyên ≥ 0 và phần trăm từ 0 đến 100." });
    if (new Set(tiers.map((t) => t.minHoursBefore)).size !== tiers.length) return setMsg({ ok: false, text: "Các mức giờ không được trùng nhau." });
    try { await api("/api/admin/cancellation-policy", { method: "PUT", body: { name: name.trim(), tiers } }); setMsg({ ok: true, text: "Đã lưu phiên bản chính sách mới. Chỉ áp dụng cho đơn đặt SAU thời điểm này." }); reload(); }
    catch (e) { setMsg({ ok: false, text: errMsg(e) }); }
  }
  return (
    <>
      <PageTitle sub="Hủy khi còn từ N giờ trở lên trước giờ khởi hành thì hoàn X%. Sau giờ khởi hành không thể hủy.">Chính sách hủy vé</PageTitle>
      {msg && <div className="mb-4">{msg.ok ? <Notice tone="ok">{msg.text}</Notice> : <ErrorBox message={msg.text} />}</div>}
      <form onSubmit={save} className="card max-w-xl space-y-4 p-5" noValidate>
        <div><label className="label" htmlFor="n">Tên chính sách</label><input id="n" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <table className="table"><thead><tr><th>Còn từ (giờ) trở lên</th><th>Hoàn (%)</th><th /></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td><input aria-label={`Mức ${i + 1}: số giờ`} type="number" min={0} className="input" value={r.minHoursBefore} onChange={(e) => upd(i, "minHoursBefore", e.target.value)} /></td><td><input aria-label={`Mức ${i + 1}: phần trăm hoàn`} type="number" min={0} max={100} className="input" value={r.refundPercent} onChange={(e) => upd(i, "refundPercent", e.target.value)} /></td><td><button type="button" className="btn" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Xóa</button></td></tr>)}</tbody></table>
        <div className="flex gap-2"><button type="button" className="btn" onClick={() => setRows([...rows, { minHoursBefore: "", refundPercent: "" }])}>Thêm mức</button><button className="btn btn-primary">Lưu phiên bản mới</button></div>
      </form>
    </>
  );
}

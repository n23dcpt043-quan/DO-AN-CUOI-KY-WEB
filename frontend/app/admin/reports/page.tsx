"use client";
import { useState } from "react";
import { ErrorBox, Loading, PageTitle } from "@/components/ui";
import { api, download, errMsg } from "@/lib/api";
import { money, todayVN } from "@/lib/format";

export default function Reports() {
  const [from, setFrom] = useState(() => new Date(Date.now() + 7 * 3_600_000 - 29 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(todayVN());
  const [groupBy, setGroupBy] = useState("day");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const qs = () => new URLSearchParams({ from, to, groupBy }).toString();
  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    if (!from || !to || to < from) return setErr("Khoảng thời gian không hợp lệ.");
    setLoading(true); setErr("");
    try { setData(await api(`/api/admin/reports/revenue?${qs()}`)); } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); }
  }
  async function csv() { try { await download(`/api/admin/reports/revenue?${qs()}&format=csv`, `doanh-thu-${from}-${to}.csv`); } catch (e) { setErr(errMsg(e)); } }
  return (
    <>
      <PageTitle sub="Doanh thu ròng = tổng thanh toán thành công − hoàn tiền mô phỏng trong kỳ.">Báo cáo doanh thu</PageTitle>
      <form onSubmit={run} className="mb-4 flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="f">Từ ngày</label><input id="f" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className="label" htmlFor="t">Đến ngày</label><input id="t" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div><label className="label" htmlFor="g">Nhóm theo</label><select id="g" className="input" value={groupBy} onChange={(e) => setGroupBy(e.target.value)}><option value="day">Ngày</option><option value="route">Tuyến</option><option value="trip">Chuyến</option></select></div>
        <button className="btn btn-primary">Xem báo cáo</button>
        <button type="button" className="btn" onClick={csv}>Xuất CSV</button>
      </form>
      {err && <ErrorBox message={err} />}
      {loading && <Loading />}
      {data && !loading && (
        <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Nhóm</th><th className="text-right">Đơn</th><th className="text-right">Vé</th><th className="text-right">Gộp</th><th className="text-right">Hoàn</th><th className="text-right">Ròng</th></tr></thead>
          <tbody>{data.rows.map((r: any) => <tr key={r.key}><td>{r.label}</td><td className="text-right">{r.bookings}</td><td className="text-right">{r.tickets}</td><td className="text-right">{money(r.gross)}</td><td className="text-right">{money(r.refunds)}</td><td className="text-right font-medium">{money(r.net)}</td></tr>)}</tbody>
          <tfoot><tr className="font-bold"><td className="p-3">Tổng</td><td className="text-right">{data.totals.bookings}</td><td className="text-right">{data.totals.tickets}</td><td className="text-right">{money(data.totals.gross)}</td><td className="text-right">{money(data.totals.refunds)}</td><td className="text-right">{money(data.totals.net)}</td></tr></tfoot></table>
          {data.rows.length === 0 && <p className="p-6 text-center text-slate-600">Không có doanh thu trong khoảng này.</p>}</div>
      )}
    </>
  );
}

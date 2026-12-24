"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ErrorBox, Loading, Notice, PageTitle, StatusBadge } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function AdminBookingDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useFetch<{ booking: any }>(`/api/admin/bookings/${id}`);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "Lỗi"} onRetry={reload} />;
  const b = data.booking;
  async function cancel() {
    try { await api(`/api/admin/bookings/${id}/cancel`, { method: "POST", body: { reason: "Hủy bởi quản trị viên" } }); setConfirm(false); setMsg({ ok: true, text: "Đã hủy đơn theo chính sách đã chụp lúc đặt." }); reload(); }
    catch (e) { setMsg({ ok: false, text: errMsg(e) }); }
  }
  return (
    <>
      <PageTitle sub={`${b.user.fullName} · ${b.user.email}${b.user.phone ? ` · ${b.user.phone}` : ""}`}>Đơn {b.bookingCode}</PageTitle>
      {msg && <div className="mb-4">{msg.ok ? <Notice tone="ok">{msg.text}</Notice> : <ErrorBox message={msg.text} />}</div>}
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><StatusBadge status={b.status} /><span className="text-sm">{b.trip.route.originCity} → {b.trip.route.destinationCity} · {dateTime(b.trip.departureTime)}</span></div>
        <table className="table"><thead><tr><th>Ghế</th><th>Hành khách</th><th>Mã vé</th><th>Còn hiệu lực</th><th className="text-right">Giá</th></tr></thead>
          <tbody>{b.seats.map((s: any) => <tr key={s.id}><td>{s.seat.seatNumber}</td><td>{s.passengerName}{s.passengerPhone ? ` · ${s.passengerPhone}` : ""}</td><td className="font-mono text-xs">{s.ticketCode}</td><td>{s.isActive ? "Có" : "Không"}</td><td className="text-right">{money(s.price)}</td></tr>)}</tbody></table>
        <p className="text-right font-bold">Tổng {money(b.totalAmount)}</p>
        <div><h2 className="font-bold">Thanh toán (mô phỏng)</h2><ul className="mt-1 text-sm">{b.payments.length === 0 ? <li>Chưa có.</li> : b.payments.map((p: any) => <li key={p.id}>{dateTime(p.createdAt)} · {money(p.amount)} · {p.status}</li>)}</ul></div>
        {b.cancellationRecord && <div><h2 className="font-bold">Hủy vé</h2><p className="text-sm">Hoàn {b.cancellationRecord.refundPercent}% = {money(b.cancellationRecord.refundAmount)} · {dateTime(b.cancellationRecord.createdAt)}{b.cancellationRecord.reason ? ` · ${b.cancellationRecord.reason}` : ""}</p></div>}
        <div><h2 className="font-bold">Chính sách hủy áp dụng cho đơn này</h2><p className="text-sm text-slate-600">{b.cancellationPolicySnapshot.name}: {[...b.cancellationPolicySnapshot.tiers].sort((x: any, y: any) => y.minHoursBefore - x.minHoursBefore).map((t: any) => `≥${t.minHoursBefore}h → ${t.refundPercent}%`).join(" · ")}</p></div>
        {["PENDING", "CONFIRMED"].includes(b.status) && (confirm ? <div className="flex gap-2"><button className="btn btn-danger" onClick={cancel}>Xác nhận hủy đơn</button><button className="btn" onClick={() => setConfirm(false)}>Không</button></div> : <button className="btn btn-danger" onClick={() => setConfirm(true)}>Hủy đơn</button>)}
      </div>
    </>
  );
}

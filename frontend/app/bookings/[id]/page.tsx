"use client";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ErrorBox, Loading, Notice, PageTitle, StatusBadge } from "@/components/ui";
import { api, download, errMsg } from "@/lib/api";
import { useRequireAuth } from "@/lib/auth-context";
import { dateTime, money, previewRefundPercent } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const user = useRequireAuth();
  const { data, error, loading, reload } = useFetch<{ booking: any }>(user ? `/api/bookings/${id}` : null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const payKey = useRef(crypto.randomUUID());
  const b = data?.booking;

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const msLeft = b?.status === "PENDING" && b.holdExpiresAt ? new Date(b.holdExpiresAt).getTime() - now : null;
  useEffect(() => { if (msLeft !== null && msLeft <= 0) reload(); }, [msLeft !== null && msLeft <= 0]); // eslint-disable-line

  if (!user || loading) return <Loading />;
  if (error || !b) return <ErrorBox message={error ?? "Không tìm thấy đơn"} onRetry={reload} />;

  async function pay(outcome: "success" | "fail") {
    setBusy("pay"); setMsg(null);
    try {
      const r = await api<any>(`/api/bookings/${id}/pay`, { method: "POST", body: { idempotencyKey: payKey.current, outcome } });
      payKey.current = crypto.randomUUID(); // moi lan thu moi dung khoa moi; bam dup luc dang gui bi chan boi `busy`
      if (r.payment.status === "FAILED") setMsg({ tone: "warn", text: "Thanh toán mô phỏng thất bại. Ghế vẫn được giữ, bạn có thể thử lại trước khi hết hạn." });
      else setMsg({ tone: "ok", text: `Thanh toán mô phỏng thành công. Email xác nhận: ${r.email?.status === "SENT" ? "đã gửi" : r.email?.status === "FAILED" ? "gửi thất bại" : "chưa gửi (máy chủ đang ở chế độ phát triển)"}.` });
      reload();
    } catch (e) { setMsg({ tone: "warn", text: errMsg(e) }); reload(); } finally { setBusy(""); }
  }
  async function cancel() {
    setBusy("cancel"); setMsg(null);
    try { await api(`/api/bookings/${id}/cancel`, { method: "POST", body: {} }); setConfirmCancel(false); setMsg({ tone: "ok", text: "Đã hủy vé." }); reload(); }
    catch (e) { setMsg({ tone: "warn", text: errMsg(e) }); } finally { setBusy(""); }
  }
  async function pdf() {
    setBusy("pdf");
    try { await download(`/api/bookings/${id}/ticket.pdf`, `ve-${b.bookingCode}.pdf`); } catch (e) { setMsg({ tone: "warn", text: errMsg(e) }); } finally { setBusy(""); }
  }

  const rec = b.cancellationRecord;
  const pct = b.status === "CONFIRMED" ? previewRefundPercent(b.cancellationPolicySnapshot.tiers, b.trip.departureTime) : null;
  const mm = msLeft !== null ? Math.max(0, Math.floor(msLeft / 60000)) : 0;
  const ss = msLeft !== null ? Math.max(0, Math.floor((msLeft % 60000) / 1000)) : 0;

  return (
    <>
      <PageTitle sub={`Mã đặt vé ${b.bookingCode}`}>{b.trip.route.originCity} → {b.trip.route.destinationCity}</PageTitle>
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="space-y-4">
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <div className="ticket p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><StatusBadge status={b.status} /><p className="text-sm text-slate-600">Khởi hành {dateTime(b.trip.departureTime)} · Xe {b.trip.bus.plateNumber}</p></div>
            <table className="table mt-4"><thead><tr><th>Ghế</th><th>Hành khách</th><th>Mã vé</th><th className="text-right">Giá</th></tr></thead>
              <tbody>{b.seats.map((s: any) => <tr key={s.id}><td className="font-medium">{s.seat.seatNumber}</td><td>{s.passengerName}</td><td className="font-mono text-xs">{s.ticketCode}</td><td className="text-right">{money(s.price)}</td></tr>)}</tbody></table>
            <p className="mt-3 text-right text-lg font-bold text-road">Tổng: {money(b.totalAmount)}</p>
          </div>
          {rec && <div className="card p-5"><h2 className="font-bold">Thông tin hủy vé</h2><p className="mt-1 text-sm">Hoàn {rec.refundPercent}% = <b>{money(rec.refundAmount)}</b> (mô phỏng, không có giao dịch tiền thật). Hủy lúc {dateTime(rec.createdAt)}{rec.reason ? ` · Lý do: ${rec.reason}` : ""}.</p></div>}
          {b.payments.length > 0 && <div className="card p-5"><h2 className="font-bold">Lịch sử thanh toán</h2><ul className="mt-2 space-y-1 text-sm">{b.payments.map((p: any) => <li key={p.id}>{dateTime(p.createdAt)} · {money(p.amount)} · <b>{p.status}</b> (mô phỏng)</li>)}</ul></div>}
        </section>
        <aside className="space-y-4">
          {b.status === "PENDING" && (
            <div className="card space-y-3 p-5">
              <p className="text-sm">Ghế đang được giữ cho bạn</p>
              <p className={`text-3xl font-bold tabular-nums ${mm < 2 ? "text-danger" : ""}`} aria-live="off">{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}</p>
              <button className="btn btn-primary w-full" disabled={!!busy || (msLeft ?? 0) <= 0} onClick={() => pay("success")}>{busy === "pay" ? "Đang xử lý…" : `Thanh toán ${money(b.totalAmount)} (mô phỏng)`}</button>
              <button className="btn w-full" disabled={!!busy || (msLeft ?? 0) <= 0} onClick={() => pay("fail")}>Mô phỏng thanh toán thất bại</button>
              <p className="text-xs text-slate-500">Đây là cổng thanh toán giả lập để demo; không trừ tiền thật.</p>
            </div>
          )}
          {b.status === "EXPIRED" && <Notice tone="warn">Đã hết thời gian giữ ghế. Vui lòng đặt lại chuyến.</Notice>}
          {["CONFIRMED", "COMPLETED"].includes(b.status) && <button className="btn btn-primary w-full" disabled={busy === "pdf"} onClick={pdf}>Tải vé PDF (có mã QR)</button>}
          {["PENDING", "CONFIRMED"].includes(b.status) && (
            <div className="card space-y-3 p-5">
              <h2 className="font-bold">Hủy vé</h2>
              {b.status === "CONFIRMED" && (pct === null ? <p className="text-sm text-danger">Chuyến đã khởi hành, không thể hủy.</p> : <p className="text-sm">Nếu hủy bây giờ, dự kiến hoàn <b>{pct}%</b> ({money((Number(b.totalAmount) * pct) / 100)}). Số tiền chính thức do máy chủ tính theo chính sách tại thời điểm đặt.</p>)}
              {b.status === "PENDING" && <p className="text-sm">Đơn chưa thanh toán, hủy sẽ trả ghế ngay.</p>}
              {!(b.status === "CONFIRMED" && pct === null) && (confirmCancel ? (
                <div className="flex gap-2"><button className="btn btn-danger" disabled={!!busy} onClick={cancel}>{busy === "cancel" ? "Đang hủy…" : "Xác nhận hủy"}</button><button className="btn" onClick={() => setConfirmCancel(false)}>Không hủy</button></div>
              ) : <button className="btn btn-danger" onClick={() => setConfirmCancel(true)}>Hủy vé</button>)}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

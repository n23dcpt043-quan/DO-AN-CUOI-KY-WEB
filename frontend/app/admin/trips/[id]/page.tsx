"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { SeatMap } from "@/components/SeatMap";
import { ErrorBox, Loading, Notice, PageTitle } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function AdminTripSeats() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useFetch<{ trip: any }>(`/api/admin/trips/${id}`);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "Lỗi"} onRetry={reload} />;
  const t = data.trip;
  const seats = t.seats.map((s: any) => { const bs = s.bookingSeats[0]; return { seatNumber: s.seatNumber, status: s.status, label: bs ? `${bs.booking.bookingCode} – ${bs.booking.user.fullName}` : undefined }; });
  async function toggle(n: string) {
    const cur = seats.find((s: any) => s.seatNumber === n)!.status;
    try { await api(`/api/admin/trips/${id}/seats/${encodeURIComponent(n)}`, { method: "PATCH", body: { status: cur === "BLOCKED" ? "AVAILABLE" : "BLOCKED" } }); setMsg({ ok: true, text: `Ghế ${n}: ${cur === "BLOCKED" ? "đã mở bán" : "đã khóa"}.` }); reload(); }
    catch (e) { setMsg({ ok: false, text: errMsg(e) }); reload(); }
  }
  return (
    <>
      <PageTitle sub={`${dateTime(t.departureTime)} · Xe ${t.bus.plateNumber} · ${money(t.price)} · ${t.status}`}>{t.route.originCity} → {t.route.destinationCity}</PageTitle>
      {msg && <div className="mb-4">{msg.ok ? <Notice tone="ok">{msg.text}</Notice> : <ErrorBox message={msg.text} />}</div>}
      <p className="mb-3 text-sm text-slate-600">Bấm ghế trống để khóa, bấm ghế đã khóa để mở bán. Ghế đang giữ/đã bán chỉ thay đổi qua đơn đặt vé (rê chuột để xem mã đơn).</p>
      <SeatMap seats={seats} mode="admin" onToggle={toggle} />
    </>
  );
}

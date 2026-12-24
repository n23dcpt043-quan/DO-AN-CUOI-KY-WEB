"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { SeatMap } from "@/components/SeatMap";
import { ErrorBox, Field, Loading, Notice, PageTitle } from "@/components/ui";
import { ApiError, api, errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { dateTime, duration, money } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

const MAX = 5;

export default function TripPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, ready } = useAuth();
  const { data, error, loading, reload } = useFetch<{ trip: any }>(`/api/trips/${id}`, { auth: false });
  const [selected, setSelected] = useState<string[]>([]);
  const [pax, setPax] = useState<Record<string, { name: string; phone: string }>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState("");

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "Không tải được chuyến"} onRetry={reload} />;
  const t = data.trip;
  const bookable = t.status === "SCHEDULED" && new Date(t.departureTime) > new Date();
  const total = Number(t.price) * selected.length;

  const toggle = (n: string) => setSelected((s) => (s.includes(n) ? s.filter((x) => x !== n) : s.length < MAX ? [...s, n] : s));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    for (const n of selected) {
      const p = pax[n];
      if (!p || p.name.trim().length < 2) errs[`name-${n}`] = "Nhập họ tên hành khách (tối thiểu 2 ký tự).";
      if (p?.phone && !/^[0-9+\-\s]{8,15}$/.test(p.phone.trim())) errs[`phone-${n}`] = "Số điện thoại không hợp lệ.";
    }
    setErrors(errs);
    if (Object.keys(errs).length || selected.length === 0) return;
    setSubmitting(true);
    setFormErr("");
    try {
      // Chi gui ma ghe + thong tin hanh khach. Gia do server tinh.
      const res = await api<{ booking: { id: string } }>("/api/bookings", { method: "POST", body: { tripId: t.id, seats: selected.map((n) => ({ seatNumber: n, passengerName: pax[n]!.name.trim(), ...(pax[n]!.phone.trim() && { passengerPhone: pax[n]!.phone.trim() }) })) } });
      router.push(`/bookings/${res.booking.id}`);
    } catch (e) {
      setFormErr(errMsg(e));
      if (e instanceof ApiError && e.code === "SEAT_UNAVAILABLE") {
        const gone: string[] = e.details?.seats ?? [];
        setSelected((s) => s.filter((x) => !gone.includes(x)));
        reload();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageTitle sub={`${dateTime(t.departureTime)} · ${duration(t.route.durationMinutes)} · Xe ${t.bus.plateNumber}`}>{t.route.originCity} → {t.route.destinationCity}</PageTitle>
      {!bookable && <div className="mb-4"><Notice tone="warn">Chuyến này không còn nhận đặt vé.</Notice></div>}
      <div className="grid gap-8 lg:grid-cols-[auto_1fr]">
        <section aria-labelledby="seats"><h2 id="seats" className="mb-3 text-lg font-bold">Chọn ghế (tối đa {MAX})</h2>
          <SeatMap seats={t.seats} selected={selected} onToggle={bookable ? toggle : () => {}} max={MAX} /></section>
        <section aria-labelledby="pax">
          <h2 id="pax" className="mb-3 text-lg font-bold">Thông tin hành khách</h2>
          {selected.length === 0 ? <p className="text-slate-600">Chọn ít nhất một ghế để nhập thông tin hành khách.</p> : (
            <form onSubmit={submit} className="space-y-4" noValidate>
              {selected.map((n) => (
                <fieldset key={n} className="card grid gap-3 p-4 sm:grid-cols-2"><legend className="px-1 font-medium">Ghế {n}</legend>
                  <Field label="Họ và tên" htmlFor={`name-${n}`} error={errors[`name-${n}`]}><input id={`name-${n}`} className="input" aria-invalid={!!errors[`name-${n}`]} value={pax[n]?.name ?? ""} onChange={(e) => setPax((p) => ({ ...p, [n]: { name: e.target.value, phone: p[n]?.phone ?? "" } }))} /></Field>
                  <Field label="Số điện thoại (không bắt buộc)" htmlFor={`phone-${n}`} error={errors[`phone-${n}`]}><input id={`phone-${n}`} inputMode="tel" className="input" aria-invalid={!!errors[`phone-${n}`]} value={pax[n]?.phone ?? ""} onChange={(e) => setPax((p) => ({ ...p, [n]: { name: p[n]?.name ?? "", phone: e.target.value } }))} /></Field>
                </fieldset>
              ))}
              <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div><p className="text-sm text-slate-600">{selected.length} ghế × {money(t.price)}</p><p className="text-xl font-bold text-road">{money(total)}</p><p className="text-xs text-slate-500">Số tiền cuối cùng do máy chủ tính khi tạo đơn.</p></div>
                {ready && !user ? <Link className="btn btn-primary" href={`/login?next=${encodeURIComponent(`/trips/${t.id}`)}`}>Đăng nhập để đặt vé</Link> : <button className="btn btn-primary" disabled={submitting || !bookable}>{submitting ? "Đang giữ ghế…" : "Giữ ghế & tiếp tục"}</button>}
              </div>
              {formErr && <ErrorBox message={formErr} />}
              <p className="text-sm text-slate-600">Ghế được giữ 10 phút kể từ khi tạo đơn. Hết thời gian mà chưa thanh toán, ghế sẽ được trả lại.</p>
            </form>
          )}
        </section>
      </div>
    </>
  );
}

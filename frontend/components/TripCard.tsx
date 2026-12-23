import Link from "next/link";
import { dateOnly, duration, money, timeOnly } from "@/lib/format";

export function TripCard({ t }: { t: any }) {
  const full = t.availableSeats === 0;
  return (
    <article className="ticket grid sm:grid-cols-[1fr_14rem]">
      <div className="p-5">
        <p className="text-sm text-slate-600">{dateOnly(t.departureTime)} · {t.bus.busType === "SLEEPER" ? "Giường nằm" : t.bus.busType === "LIMOUSINE" ? "Limousine" : "Ghế ngồi"} · {t.bus.plateNumber}</p>
        <div className="mt-3 flex items-center gap-4">
          <div><p className="text-2xl font-bold">{timeOnly(t.departureTime)}</p><p className="text-sm">{t.route.originCity}</p></div>
          <div className="flex-1 text-center text-xs text-slate-500"><div className="border-t-2 border-road" />{duration(t.route.durationMinutes)}</div>
          <div className="text-right"><p className="text-2xl font-bold">{timeOnly(t.arrivalTime)}</p><p className="text-sm">{t.route.destinationCity}</p></div>
        </div>
      </div>
      <div className="ticket-stub flex flex-col items-start justify-between gap-3 p-5 sm:items-end">
        <div className="sm:text-right"><p className="text-xl font-bold text-road">{money(t.price)}</p><p className={`text-sm ${full ? "text-danger" : "text-slate-600"}`}>{full ? "Hết chỗ" : `Còn ${t.availableSeats}/${t.totalSeats} ghế`}</p></div>
        <Link href={`/trips/${t.id}`} className="btn btn-primary">{full ? "Xem chi tiết" : "Chọn ghế"}</Link>
      </div>
    </article>
  );
}

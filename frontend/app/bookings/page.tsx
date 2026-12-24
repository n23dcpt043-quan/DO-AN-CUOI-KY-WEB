"use client";
import Link from "next/link";
import { Empty, ErrorBox, Loading, PageTitle, StatusBadge } from "@/components/ui";
import { useRequireAuth } from "@/lib/auth-context";
import { dateTime, money } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function BookingsPage() {
  const user = useRequireAuth();
  const { data, error, loading, reload } = useFetch<{ bookings: any[] }>(user ? "/api/bookings" : null);
  if (!user || loading) return <Loading />;
  return (
    <>
      <PageTitle>Vé của tôi</PageTitle>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (data.bookings.length === 0 ? <Empty>Bạn chưa có đơn đặt vé nào. <Link className="text-road underline" href="/">Tìm chuyến</Link></Empty> : (
        <ul className="space-y-3">{data.bookings.map((b) => (
          <li key={b.id}><Link href={`/bookings/${b.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-sky">
            <div><p className="font-bold">{b.trip.route.originCity} → {b.trip.route.destinationCity}</p><p className="text-sm text-slate-600">{dateTime(b.trip.departureTime)} · Ghế {b.seats.map((s: any) => s.seat.seatNumber).join(", ")} · Mã {b.bookingCode}</p></div>
            <div className="text-right"><StatusBadge status={b.status} /><p className="mt-1 font-bold text-road">{money(b.totalAmount)}</p></div>
          </Link></li>
        ))}</ul>
      ))}
    </>
  );
}

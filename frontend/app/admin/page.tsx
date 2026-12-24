"use client";
import Link from "next/link";
import { ErrorBox, Loading, PageTitle, StatusBadge } from "@/components/ui";
import { dateTime, money } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function Dashboard() {
  const { data: d, error, loading, reload } = useFetch<any>("/api/admin/dashboard");
  if (loading) return <Loading />;
  if (error || !d) return <ErrorBox message={error ?? "Lỗi"} onRetry={reload} />;
  const stat = (label: string, value: string | number, sub?: string) => <div className="card p-4"><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p>{sub && <p className="text-xs text-slate-500">{sub}</p>}</div>;
  const seats = d.upcomingSeats ?? {};
  const totalSeats = Object.values<number>(seats).reduce((a, b) => a + b, 0);
  return (
    <>
      <PageTitle>Tổng quan</PageTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stat("Doanh thu ròng", money(d.revenue.net), `Gộp ${money(d.revenue.gross)} − hoàn ${money(d.revenue.refunds)}`)}
        {stat("Đơn đã xác nhận", d.bookingsByStatus.CONFIRMED ?? 0, `Chờ thanh toán: ${d.bookingsByStatus.PENDING ?? 0} · Đã hủy: ${d.bookingsByStatus.CANCELLED ?? 0}`)}
        {stat("Chuyến sắp chạy", d.upcomingTrips, `${d.activeBuses} xe đang hoạt động`)}
        {stat("Khách hàng", d.customers)}
      </div>
      <div className="card mt-6 p-4"><h2 className="font-bold">Lấp đầy ghế các chuyến sắp chạy</h2>
        <p className="mt-1 text-sm text-slate-600">Đã bán {seats.BOOKED ?? 0} · Đang giữ {seats.HELD ?? 0} · Khóa {seats.BLOCKED ?? 0} · Còn trống {seats.AVAILABLE ?? 0} (tổng {totalSeats})</p>
        {totalSeats > 0 && <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-slate-200" aria-hidden="true"><div className="bg-road" style={{ width: `${((seats.BOOKED ?? 0) / totalSeats) * 100}%` }} /><div className="bg-signal" style={{ width: `${((seats.HELD ?? 0) / totalSeats) * 100}%` }} /></div>}
      </div>
      <div className="card mt-6 overflow-x-auto p-4"><h2 className="mb-2 font-bold">Đặt vé gần đây</h2>
        <table className="table"><thead><tr><th>Mã</th><th>Khách</th><th>Tuyến</th><th>Trạng thái</th><th className="text-right">Tổng</th></tr></thead>
          <tbody>{d.recentBookings.map((b: any) => <tr key={b.id}><td><Link className="text-road underline" href={`/admin/bookings/${b.id}`}>{b.bookingCode}</Link></td><td>{b.user.fullName}</td><td>{b.trip.route.originCity} → {b.trip.route.destinationCity}<br /><span className="text-xs text-slate-500">{dateTime(b.trip.departureTime)}</span></td><td><StatusBadge status={b.status} /></td><td className="text-right">{money(b.totalAmount)}</td></tr>)}</tbody></table>
        {d.recentBookings.length === 0 && <p className="p-4 text-center text-slate-600">Chưa có đơn nào.</p>}
      </div>
    </>
  );
}

"use client";
import { useParams } from "next/navigation";
import { ErrorBox, Loading, PageTitle } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function VerifyPage() {
  const { code } = useParams<{ code: string }>();
  const { data, error, loading } = useFetch<any>(`/api/tickets/verify/${code}`, { auth: false });
  if (loading) return <Loading label="Đang xác minh vé…" />;
  if (error || !data) return <div className="mx-auto max-w-md"><PageTitle>Xác minh vé</PageTitle><ErrorBox message={error ?? "Không tìm thấy vé"} /></div>;
  return (
    <div className="mx-auto max-w-md">
      <PageTitle>Xác minh vé</PageTitle>
      <div className={`card p-6 ${data.valid ? "border-ok" : "border-danger"}`}>
        <p className={`text-xl font-bold ${data.valid ? "text-ok" : "text-danger"}`}>{data.valid ? "Vé hợp lệ" : "Vé không còn hiệu lực"}</p>
        <dl className="mt-4 space-y-2 text-sm">
          <div><dt className="text-slate-500">Mã vé</dt><dd className="font-mono">{data.ticketCode}</dd></div>
          <div><dt className="text-slate-500">Tuyến</dt><dd>{data.route}</dd></div>
          <div><dt className="text-slate-500">Khởi hành</dt><dd>{dateTime(data.departureTime)}</dd></div>
          <div><dt className="text-slate-500">Ghế</dt><dd>{data.seatNumber}</dd></div>
          <div><dt className="text-slate-500">Hành khách</dt><dd>{data.passenger}</dd></div>
        </dl>
      </div>
    </div>
  );
}

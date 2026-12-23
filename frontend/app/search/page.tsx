"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TripCard } from "@/components/TripCard";
import { Empty, ErrorBox, Loading, PageTitle } from "@/components/ui";
import { useFetch } from "@/lib/hooks";

function Results() {
  const sp = useSearchParams();
  const origin = sp.get("origin") ?? "";
  const destination = sp.get("destination") ?? "";
  const date = sp.get("date") ?? "";
  const { data, error, loading, reload } = useFetch<{ trips: any[] }>(`/api/trips?${new URLSearchParams({ ...(origin && { origin }), ...(destination && { destination }), ...(date && { date }) })}`, { auth: false });
  return (
    <>
      <PageTitle sub={date && `Ngày ${date.split("-").reverse().join("/")}`}>{origin || "Mọi nơi"} → {destination || "Mọi nơi"}</PageTitle>
      {loading && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (data.trips.length === 0
        ? <Empty>Không có chuyến phù hợp. <Link className="text-road underline" href="/">Thử ngày hoặc tuyến khác</Link></Empty>
        : <div className="space-y-4">{data.trips.map((t) => <TripCard key={t.id} t={t} />)}</div>)}
    </>
  );
}
export default function SearchPage() {
  return <Suspense fallback={<Loading />}><Results /></Suspense>;
}

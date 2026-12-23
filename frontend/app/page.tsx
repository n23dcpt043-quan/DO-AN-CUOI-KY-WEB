"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TripCard } from "@/components/TripCard";
import { Empty, ErrorBox, Loading } from "@/components/ui";
import { useFetch } from "@/lib/hooks";
import { todayVN } from "@/lib/format";

export default function Home() {
  const router = useRouter();
  const loc = useFetch<{ origins: string[]; destinations: string[] }>("/api/locations", { auth: false });
  const upcoming = useFetch<{ trips: any[] }>("/api/trips", { auth: false });
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState(todayVN());
  const [err, setErr] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!origin || !destination) return setErr("Vui lòng chọn điểm đi và điểm đến.");
    if (origin === destination) return setErr("Điểm đi và điểm đến phải khác nhau.");
    if (!date) return setErr("Vui lòng chọn ngày đi.");
    router.push(`/search?${new URLSearchParams({ origin, destination, date })}`);
  }

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-road p-6 text-white sm:p-10">
        <h1 className="max-w-xl text-3xl font-bold leading-tight sm:text-4xl">Chọn ghế, giữ chỗ trong 10 phút, đi đúng giờ.</h1>
        <form onSubmit={submit} className="mt-6 grid gap-3 rounded-xl bg-white p-4 text-ink sm:grid-cols-[1fr_1fr_11rem_auto]" noValidate>
          <div><label className="label" htmlFor="origin">Điểm đi</label>
            <select id="origin" className="input" value={origin} onChange={(e) => setOrigin(e.target.value)}><option value="">Chọn điểm đi</option>{loc.data?.origins.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label" htmlFor="destination">Điểm đến</label>
            <select id="destination" className="input" value={destination} onChange={(e) => setDestination(e.target.value)}><option value="">Chọn điểm đến</option>{loc.data?.destinations.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label" htmlFor="date">Ngày đi</label><input id="date" type="date" className="input" min={todayVN()} value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <button className="btn btn-primary self-end">Tìm chuyến</button>
          {(err || loc.error) && <p className="text-danger sm:col-span-4" role="alert">{err || loc.error}</p>}
        </form>
      </section>
      <section aria-labelledby="up">
        <h2 id="up" className="mb-4 text-xl font-bold">Chuyến sắp khởi hành</h2>
        {upcoming.loading && <Loading />}
        {upcoming.error && <ErrorBox message={upcoming.error} onRetry={upcoming.reload} />}
        {upcoming.data && (upcoming.data.trips.length === 0 ? <Empty>Hiện chưa có chuyến nào được mở bán.</Empty> : <div className="space-y-4">{upcoming.data.trips.slice(0, 6).map((t) => <TripCard key={t.id} t={t} />)}</div>)}
      </section>
    </div>
  );
}

import type { ReactNode } from "react";
import { BOOKING_STATUS } from "@/lib/format";

export const Loading = ({ label = "Đang tải…" }: { label?: string }) => (
  <p role="status" className="py-10 text-center text-slate-600">{label}</p>
);
export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div role="alert" className="rounded-lg border border-danger/40 bg-rose-50 p-4 text-danger">
    <p>{message}</p>
    {onRetry && <button className="btn mt-3" onClick={onRetry}>Thử lại</button>}
  </div>
);
export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="rounded-lg border border-dashed border-line bg-white p-8 text-center text-slate-600">{children}</div>
);
export const Notice = ({ tone = "info", children }: { tone?: "info" | "ok" | "warn"; children: ReactNode }) => (
  <div role={tone === "warn" ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${tone === "ok" ? "border-ok/40 bg-emerald-50 text-ok" : tone === "warn" ? "border-signal bg-amber-50 text-amber-900" : "border-line bg-sky text-ink"}`}>{children}</div>
);
export const StatusBadge = ({ status }: { status: string }) => {
  const s = BOOKING_STATUS[status] ?? { label: status, tone: "bg-slate-200 text-slate-700" };
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${s.tone}`}>{s.label}</span>;
};
export const Field = ({ label, error, children, htmlFor }: { label: string; error?: string | undefined; children: ReactNode; htmlFor: string }) => (
  <div>
    <label className="label" htmlFor={htmlFor}>{label}</label>
    {children}
    {error && <p className="mt-1 text-sm text-danger" id={`${htmlFor}-err`}>{error}</p>}
  </div>
);
export const PageTitle = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => (
  <div className="mb-6"><h1 className="text-2xl font-bold">{children}</h1>{sub && <p className="mt-1 text-slate-600">{sub}</p>}</div>
);

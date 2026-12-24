"use client";

export interface SeatInfo { seatNumber: string; status: "AVAILABLE" | "HELD" | "BOOKED" | "BLOCKED"; label?: string }

const STATUS_VI: Record<string, string> = { AVAILABLE: "còn trống", HELD: "đang được giữ", BOOKED: "đã bán", BLOCKED: "không bán" };

/** So do ghe. Khach: chon toi da `max` ghe. Admin: onToggle dung de khoa/mo khoa. */
export function SeatMap({ seats, selected = [], onToggle, max = 5, mode = "customer" }: { seats: SeatInfo[]; selected?: string[]; onToggle?: (seatNumber: string) => void; max?: number; mode?: "customer" | "admin" }) {
  const rows = new Map<string, SeatInfo[]>();
  for (const s of seats) {
    const r = s.seatNumber.replace(/[0-9]+$/, "");
    rows.set(r, [...(rows.get(r) ?? []), s]);
  }
  const atLimit = selected.length >= max;
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-sm" aria-hidden="true">
        {[["", "Còn trống"], ["HELD", "Đang giữ"], ["BOOKED", "Đã bán"], ["BLOCKED", "Không bán"]].map(([st, label]) => (
          <span key={label} className="flex items-center gap-1.5"><span className="seat !h-5 !w-5 !cursor-default" data-status={st || undefined} /> {label}</span>
        ))}
        {mode === "customer" && <span className="flex items-center gap-1.5"><span className="seat !h-5 !w-5 !cursor-default" aria-pressed="true" /> Bạn chọn</span>}
      </div>
      <div className="inline-block rounded-2xl border border-line bg-white p-4">
        <div className="mb-3 text-center text-xs text-slate-500">Đầu xe ▲</div>
        <div className="space-y-2">
          {[...rows.entries()].map(([row, list]) => {
            const aisleAfter = Math.ceil(list.length / 2);
            return (
              <div key={row} className="flex items-center gap-2" role="group" aria-label={`Hàng ${row}`}>
                {list.map((s, i) => {
                  const isSel = selected.includes(s.seatNumber);
                  const clickable = mode === "admin" ? s.status === "AVAILABLE" || s.status === "BLOCKED" : s.status === "AVAILABLE" && (isSel || !atLimit);
                  return (
                    <span key={s.seatNumber} className={i === aisleAfter && list.length > 2 ? "ml-6" : ""}>
                      <button type="button" className="seat" data-status={s.status === "AVAILABLE" ? undefined : s.status} aria-pressed={isSel} disabled={!clickable} title={s.label ?? undefined} aria-label={`Ghế ${s.seatNumber}, ${isSel ? "đã chọn" : STATUS_VI[s.status]}`} onClick={() => onToggle?.(s.seatNumber)}>
                        {s.seatNumber}
                      </button>
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {mode === "customer" && <p className="mt-2 text-sm text-slate-600">Đã chọn {selected.length}/{max} ghế.</p>}
    </div>
  );
}

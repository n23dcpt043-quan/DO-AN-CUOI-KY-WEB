export const money = (v: string | number | null | undefined) =>
  v == null ? "-" : `${Number(v).toLocaleString("vi-VN")} ₫`;

const TZ = "Asia/Ho_Chi_Minh";
export const dateTime = (iso: string | Date) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: TZ, hour12: false, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const timeOnly = (iso: string | Date) => new Date(iso).toLocaleTimeString("vi-VN", { timeZone: TZ, hour12: false, hour: "2-digit", minute: "2-digit" });
export const dateOnly = (iso: string | Date) => new Date(iso).toLocaleDateString("vi-VN", { timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });

export const duration = (min: number) => `${Math.floor(min / 60)}g${String(min % 60).padStart(2, "0")}`;

/** YYYY-MM-DD cua hom nay theo gio Viet Nam */
export const todayVN = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

/** Gia tri <input type="datetime-local"> (gio may nguoi dung) -> ISO UTC */
export const localInputToIso = (v: string) => new Date(v).toISOString();

export const BOOKING_STATUS: Record<string, { label: string; tone: string }> = {
  PENDING: { label: "Chờ thanh toán", tone: "bg-amber-100 text-amber-900" },
  CONFIRMED: { label: "Đã xác nhận", tone: "bg-emerald-100 text-emerald-900" },
  CANCELLED: { label: "Đã hủy", tone: "bg-slate-200 text-slate-700" },
  EXPIRED: { label: "Hết hạn giữ ghế", tone: "bg-rose-100 text-rose-900" },
  COMPLETED: { label: "Đã hoàn thành", tone: "bg-sky-100 text-sky-900" },
};

export interface PolicyTier { minHoursBefore: number; refundPercent: number }
/** CHI DE XEM TRUOC tren UI. So tien hoan chinh thuc do server tinh khi huy. */
export function previewRefundPercent(tiers: PolicyTier[], departure: string | Date, now = new Date()): number | null {
  const hours = (new Date(departure).getTime() - now.getTime()) / 3_600_000;
  if (hours <= 0) return null;
  const tier = [...tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore).find((t) => hours >= t.minHoursBefore);
  return tier?.refundPercent ?? 0;
}

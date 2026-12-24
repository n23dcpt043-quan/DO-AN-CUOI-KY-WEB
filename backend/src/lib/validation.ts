import { z } from "zod";
import { AppError } from "./errors";

export const uuid = z.string().uuid("ID khong hop le");
export const idParams = z.object({ id: uuid });
export const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const password = z
  .string()
  .min(8, "Mat khau toi thieu 8 ky tu")
  .max(72, "Mat khau toi da 72 ky tu")
  .regex(/[A-Za-z]/, "Mat khau can co chu cai")
  .regex(/[0-9]/, "Mat khau can co chu so");
export const phone = z.string().trim().regex(/^[0-9+\-\s]{8,15}$/, "So dien thoai khong hop le");
export const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngay phai co dang YYYY-MM-DD");

/** Ngay YYYY-MM-DD theo gio Viet Nam (UTC+7) -> khoang [start, end) bang UTC. */
export function vnDayRange(date: string): { start: Date; end: Date } {
  const start = new Date(`${date}T00:00:00+07:00`);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const roundTrip = new Date(Date.UTC(y, m - 1, d));
  // Tu choi ngay khong ton tai (vd 2027-13-99, 2027-02-30) thay vi de JS tu "cuon" sang ngay khac.
  if (Number.isNaN(start.getTime()) || roundTrip.getUTCMonth() !== m - 1 || roundTrip.getUTCDate() !== d) {
    throw new AppError(400, "INVALID_DATE", "Ngay khong hop le");
  }
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

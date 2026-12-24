import { Prisma } from "@prisma/client";

export interface PolicyTier {
  minHoursBefore: number;
  refundPercent: number;
}
export interface PolicySnapshot {
  name: string;
  tiers: PolicyTier[];
}

export type RefundDecision =
  | { cancellable: false; reason: "DEPARTED" }
  | { cancellable: true; refundPercent: number; refundAmount: Prisma.Decimal; hoursBefore: number };

/**
 * Tinh hoan tien tren SERVER tu chinh sach da chup luc dat (khong doc chinh sach hien hanh).
 * Quy tac SRS: > 24h: 100%; 6-24h: 50%; < 6h: 0%; sau gio khoi hanh: khong huy.
 * Bac thang: huy khi con >= minHoursBefore gio thi hoan refundPercent %.
 */
export function computeRefund(
  snapshot: PolicySnapshot,
  totalPaid: Prisma.Decimal,
  departureTime: Date,
  now: Date,
): RefundDecision {
  const hoursBefore = (departureTime.getTime() - now.getTime()) / 3_600_000;
  if (hoursBefore <= 0) return { cancellable: false, reason: "DEPARTED" };
  const tiers = [...snapshot.tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore);
  const tier = tiers.find((t) => hoursBefore >= t.minHoursBefore);
  const refundPercent = tier?.refundPercent ?? 0;
  const refundAmount = totalPaid.mul(refundPercent).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  return { cancellable: true, refundPercent, refundAmount, hoursBefore };
}

export const DEFAULT_POLICY: PolicySnapshot = {
  name: "Mac dinh",
  tiers: [
    { minHoursBefore: 24, refundPercent: 100 },
    { minHoursBefore: 6, refundPercent: 50 },
    { minHoursBefore: 0, refundPercent: 0 },
  ],
};

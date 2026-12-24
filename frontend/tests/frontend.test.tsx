import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SeatMap, type SeatInfo } from "@/components/SeatMap";
import { money, previewRefundPercent } from "@/lib/format";

const seats: SeatInfo[] = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"].map((n) => ({ seatNumber: n, status: "AVAILABLE" as const }));
seats[1]!.status = "HELD"; seats[2]!.status = "BOOKED"; seats[3]!.status = "BLOCKED";

function Harness({ max = 5 }: { max?: number }) {
  const [sel, setSel] = useState<string[]>([]);
  return <SeatMap seats={seats} selected={sel} max={max} onToggle={(n) => setSel((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]))} />;
}

describe("SeatMap", () => {
  it("ghe HELD/BOOKED/BLOCKED bi vo hieu hoa, ghe trong chon duoc", () => {
    render(<Harness />);
    for (const n of ["A2", "A3", "A4"]) expect(screen.getByRole("button", { name: new RegExp(`Ghế ${n},`) })).toBeDisabled();
    const a1 = screen.getByRole("button", { name: /Ghế A1,/ });
    fireEvent.click(a1);
    expect(a1).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(a1);
    expect(a1).toHaveAttribute("aria-pressed", "false");
  });
  it("khong chon qua gioi han: ghe con lai bi khoa khi du so luong", () => {
    render(<Harness max={2} />);
    fireEvent.click(screen.getByRole("button", { name: /Ghế A1,/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ghế B1,/ }));
    expect(screen.getByRole("button", { name: /Ghế B2,/ })).toBeDisabled();
    expect(screen.getByText("Đã chọn 2/2 ghế.")).toBeInTheDocument();
    // bo chon van duoc
    expect(screen.getByRole("button", { name: /Ghế B1,/ })).toBeEnabled();
  });
  it("che do admin: chi ghe trong/khoa bam duoc va goi onToggle", () => {
    const onToggle = vi.fn();
    render(<SeatMap seats={seats} mode="admin" onToggle={onToggle} />);
    expect(screen.getByRole("button", { name: /Ghế A2,/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Ghế A4,/ }));
    expect(onToggle).toHaveBeenCalledWith("A4");
  });
});

describe("format", () => {
  it("money dinh dang VND", () => expect(money("250000")).toMatch(/250\.000/));
  it("previewRefundPercent theo bac thang, null sau gio khoi hanh", () => {
    const tiers = [{ minHoursBefore: 24, refundPercent: 100 }, { minHoursBefore: 6, refundPercent: 50 }, { minHoursBefore: 0, refundPercent: 0 }];
    const now = new Date("2027-01-10T00:00:00Z");
    const at = (h: number) => new Date(now.getTime() + h * 3_600_000);
    expect(previewRefundPercent(tiers, at(30), now)).toBe(100);
    expect(previewRefundPercent(tiers, at(10), now)).toBe(50);
    expect(previewRefundPercent(tiers, at(2), now)).toBe(0);
    expect(previewRefundPercent(tiers, at(-1), now)).toBeNull();
  });
});

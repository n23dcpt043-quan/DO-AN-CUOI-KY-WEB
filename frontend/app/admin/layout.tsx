"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Loading } from "@/components/ui";
import { useRequireAuth } from "@/lib/auth-context";

const NAV = [["/admin", "Tổng quan"], ["/admin/buses", "Xe"], ["/admin/routes", "Tuyến"], ["/admin/trips", "Chuyến"], ["/admin/bookings", "Đặt vé"], ["/admin/customers", "Khách hàng"], ["/admin/policy", "Chính sách hủy"], ["/admin/reports", "Báo cáo"]] as const;

export default function AdminLayout({ children }: { children: ReactNode }) {
  const user = useRequireAuth("ADMIN");
  const path = usePathname();
  if (!user) return <Loading />;
  return (
    <div className="grid gap-6 md:grid-cols-[12rem_1fr]">
      <nav aria-label="Quản trị" className="flex gap-1 overflow-x-auto md:flex-col">
        {NAV.map(([href, label]) => {
          const active = href === "/admin" ? path === href : path.startsWith(href);
          return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`whitespace-nowrap rounded-lg px-3 py-2 ${active ? "bg-road text-white" : "hover:bg-sky"}`}>{label}</Link>;
        })}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

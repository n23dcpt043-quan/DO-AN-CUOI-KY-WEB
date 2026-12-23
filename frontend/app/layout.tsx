import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { AuthProvider } from "@/lib/auth-context";
import "./globals.css";

export const metadata: Metadata = { title: "Chuyến Việt – Đặt vé xe khách trực tuyến", description: "Đặt vé xe khách trực tuyến của một nhà xe (đồ án học phần, thanh toán mô phỏng)." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <AuthProvider>
          <Header />
          <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
          <footer className="mx-auto max-w-6xl px-4 pb-10 text-sm text-slate-500">Đồ án học phần – thanh toán mô phỏng, không có giao dịch tiền thật.</footer>
        </AuthProvider>
      </body>
    </html>
  );
}

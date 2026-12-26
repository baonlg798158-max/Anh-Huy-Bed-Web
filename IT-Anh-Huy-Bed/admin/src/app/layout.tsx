import type { Metadata } from "next";
import { headers } from "next/headers";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Ánh Huy Bed — Quản Trị Vận Hành (Admin OMS/ERP)",
  robots: { index: false, follow: false },
};

export default async function AdminRootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Đọc header để mọi trang render theo từng request: Next gắn nonce CSP (src/middleware.ts) vào script của nó.
  await headers();
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}

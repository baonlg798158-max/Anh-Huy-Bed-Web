import type { Metadata } from "next";
import { WarrantyLookupClient } from "@/components/warranty/WarrantyLookupClient";

export const metadata: Metadata = {
  title: "Tra cứu bảo hành — Ánh Huy Bed",
  description:
    "Tra cứu thời hạn bảo hành nệm, gối, chăn, ga, mùng bằng số điện thoại và mã đơn hoặc mã bảo hành.",
};

interface PageProps {
  searchParams: Promise<{ phone?: string; code?: string }>;
}

export default async function WarrantyLookupPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  return (
    <WarrantyLookupClient
      initialPhone={sp.phone ?? ""}
      initialCode={sp.code ?? ""}
    />
  );
}

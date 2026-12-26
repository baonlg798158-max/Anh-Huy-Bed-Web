import PurchaseDetailClient from "@/components/stock/PurchaseDetailClient";

export default async function PurchaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PurchaseDetailClient purchaseId={Number(id)} />;
}

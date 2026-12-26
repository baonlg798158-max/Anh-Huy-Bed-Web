import PriceBookForm from "@/components/pricing/PriceBookForm";

export default async function PriceListDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PriceBookForm id={Number(id)} />;
}

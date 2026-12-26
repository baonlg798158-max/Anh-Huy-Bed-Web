import StocktakeDetailClient from "@/components/stock/StocktakeDetailClient";

export default async function StocktakeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StocktakeDetailClient stocktakeId={Number(id)} />;
}

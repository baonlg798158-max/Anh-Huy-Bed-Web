import PromotionForm from "@/components/promotions/PromotionForm";

export default async function EditPromotionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PromotionForm id={Number(id)} />;
}

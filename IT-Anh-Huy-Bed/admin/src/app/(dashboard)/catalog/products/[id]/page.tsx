import ProductEditor from "@/components/catalog/ProductEditor";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const productId = Number(id);
  return <ProductEditor mode="edit" productId={Number.isNaN(productId) ? undefined : productId} />;
}

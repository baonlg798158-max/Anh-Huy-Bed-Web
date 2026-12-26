import PackClient from "@/components/shipping/PackClient";

export default async function PackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PackClient fulfillmentId={Number(id)} />;
}

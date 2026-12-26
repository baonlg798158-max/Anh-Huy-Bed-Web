import ShipmentDetailClient from "@/components/shipping/ShipmentDetailClient";

export default async function ShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ShipmentDetailClient shipmentId={Number(id)} />;
}

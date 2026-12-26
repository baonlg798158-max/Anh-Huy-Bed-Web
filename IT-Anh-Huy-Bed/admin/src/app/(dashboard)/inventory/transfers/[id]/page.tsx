import TransferClient from "@/components/stockops/TransferClient";

export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TransferClient id={Number(id)} />;
}

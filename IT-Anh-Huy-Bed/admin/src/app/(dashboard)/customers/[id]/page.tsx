import CustomerDetailClient from "@/components/customers/CustomerDetailClient";

export default async function AdminCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CustomerDetailClient customerId={Number(id)} />;
}

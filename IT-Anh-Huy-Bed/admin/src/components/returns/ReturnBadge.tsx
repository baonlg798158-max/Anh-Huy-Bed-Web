import { RETURN_STATUS_LABELS } from "@/lib/ops-api";

export default function ReturnBadge({ status }: { status: string }) {
  const tone =
    status === "REQUESTED" || status === "APPROVED" ? "bg-amber-50 text-amber-800 border-amber-200"
    : status === "REJECTED" ? "bg-red-50 text-red-700 border-red-200"
    : status === "CLOSED" || status === "REFUNDED" ? "bg-green-50 text-green-800 border-green-200"
    : "bg-blue-50 text-blue-800 border-blue-200";
  return <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${tone}`}>{RETURN_STATUS_LABELS[status] ?? status}</span>;
}

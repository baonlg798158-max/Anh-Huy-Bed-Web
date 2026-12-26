import { SHIPMENT_LABELS, SHIPMENT_TONE } from "@/lib/shipping-api";

export default function ShipBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ${SHIPMENT_TONE[status] ?? "bg-slate-100 ring-slate-200"}`}>
      {SHIPMENT_LABELS[status] ?? status}
    </span>
  );
}

// Đóng gói & vận chuyển: hàng chờ đóng gói, quét mã, bàn giao, vận đơn, đối soát COD.
import { adminFetch } from "./admin-api";

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export type PackStep = "TO_PICK" | "PICKING" | "PACKED";
export interface QueueRow {
  orderId: number; orderCode: string; customerName: string; customerPhone: string; shippingAddress: string; channel: string;
  orderStatus: string; totalVnd: number; dueVnd: number; itemCount: number; createdAt: string; deliveryDate: string | null;
  fulfillmentId: number | null; fulfillmentCode: string | null; fulfillmentStatus: string | null; packedAt: string | null;
  printedAt: string | null; scanVerified: boolean; shipmentId: number | null; carrierCode: string | null; trackingNumber: string | null;
  codAmountVnd: number; note: string | null;
}
export interface Counts { toPick: number; picking: number; packed: number; shipments: Record<string, number>; codPendingCount: number; codPendingVnd: number }
export interface PackLine { variantId: number | null; sku: string; barcode: string | null; name: string; quantity: number }
export interface PackView { row: QueueRow; lines: PackLine[] }
export interface ShipmentRow {
  id: number; orderId: number; orderCode: string; customerName: string; customerPhone: string; shippingAddress: string;
  carrierCode: string; carrierName: string; trackingNumber: string | null; trackingUrl: string | null; status: string; statusLabel: string;
  shippingFeeVnd: number; codAmountVnd: number; codSettledAt: string | null; codSettleRef: string | null; fulfillmentCode: string | null;
  handoverCode: string | null; createdAt: string; pickedUpAt: string | null; deliveredAt: string | null; updatedAt: string; note: string | null;
}
export interface TrackingRow { status: string; statusLabel: string; description: string | null; occurredAt: string }
export interface ShipmentView { shipment: ShipmentRow; events: TrackingRow[]; nextStatuses: string[] }
export interface Handover { id: number; code: string; carrierCode: string; carrierName: string; note: string | null; createdByName: string | null; createdAt: string; parcels: number; codVnd: number }
export interface HandoverView { handover: Handover; shipments: ShipmentRow[] }
export interface OverviewRow { status: string; label: string; count: number; codVnd: number }
export interface CarrierRow { carrierCode: string; carrierName: string; count: number; delivered: number; codVnd: number }
export interface Overview { from: string; to: string; byStatus: OverviewRow[]; byCarrier: CarrierRow[]; total: number; delivered: number; returned: number }
export interface Page<T> { items: T[]; page: number; size: number; totalItems: number; totalPages: number }
export interface OrderShipping { fulfillments: QueueRow[]; shipments: ShipmentRow[] }

export const SHIPMENT_LABELS: Record<string, string> = {
  PENDING: "Chờ lấy hàng", READY_TO_SHIP: "Chờ lấy hàng", IN_TRANSIT: "Đã lấy hàng", OUT_FOR_DELIVERY: "Đang giao",
  FAILED_DELIVERY: "Chờ giao lại", RETURNING: "Đang hoàn", RETURNED: "Đã hoàn", DELIVERED: "Đã giao", CANCELLED: "Hủy giao",
};
export const SHIPMENT_TONE: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-900 ring-amber-200", READY_TO_SHIP: "bg-amber-50 text-amber-900 ring-amber-200",
  IN_TRANSIT: "bg-sky-50 text-sky-900 ring-sky-200", OUT_FOR_DELIVERY: "bg-sky-50 text-sky-900 ring-sky-200",
  FAILED_DELIVERY: "bg-orange-50 text-orange-900 ring-orange-200", RETURNING: "bg-rose-50 text-rose-900 ring-rose-200",
  RETURNED: "bg-rose-50 text-rose-900 ring-rose-200", DELIVERED: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  CANCELLED: "bg-slate-100 text-slate-700 ring-slate-200",
};

export interface ParcelRow {
  fulfillmentId: number; fulfillmentCode: string; orderId: number; orderCode: string; customerName: string; fulfillmentStatus: string;
  orderStatus: string; shipmentId: number | null; shipmentStatus: string | null; shipmentLabel: string | null; carrierCode: string | null;
  trackingNumber: string | null; handoverCode: string | null; printed: boolean; createdAt: string; packedAt: string | null;
}
export interface ParcelStats { inTransit: number; returning: number; returned: number; delivered: number; cancelled: number }
export interface ParcelPage { stats: ParcelStats; page: Page<ParcelRow> }
export interface ScanResult { parcel: PackView; shipment: ShipmentRow | null }
export interface ReturnScanResult { orderCode: string; fulfillmentCode: string; trackingNumber: string | null; mode: string; refundedVnd: number; message: string }
export interface ReturnOverview { returnedInRange: number; stillReturning: number; waiting: ShipmentRow[] }
export interface ParcelFilter { q?: string; pack?: string; ship?: string; printed?: string; handover?: string; cancelled?: string; from?: string; to?: string; page?: number; size?: number }

export const shippingApi = {
  parcels: (p: ParcelFilter) => {
    const s = new URLSearchParams();
    Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== "") s.set(k, String(v)); });
    return adminFetch<ParcelPage>(`/admin/parcels?${s}`);
  },
  lookup: (code: string) => adminFetch<ScanResult>(`/admin/parcels/lookup?code=${encodeURIComponent(code)}`),
  receiveReturn: (b: { code: string; mode: "RESTOCK" | "NO_RESTOCK"; autoRefund: boolean; note?: string }) =>
    adminFetch<ReturnScanResult>("/admin/parcels/receive-return", json("POST", b)),
  returnsOverview: (from: string, to: string, carrier?: string) =>
    adminFetch<ReturnOverview>(`/admin/parcels/returns-overview?from=${from}&to=${to}${carrier ? `&carrier=${carrier}` : ""}`),
  queue: (step: PackStep, q?: string) => adminFetch<QueueRow[]>(`/admin/packing/queue?step=${step}${q ? `&q=${encodeURIComponent(q)}` : ""}`),
  counts: () => adminFetch<Counts>("/admin/packing/counts"),
  start: (ids: number[]) => adminFetch<{ started: number; skipped: string[] }>("/admin/packing/start", json("POST", { ids })),
  packView: (id: number) => adminFetch<PackView>(`/admin/packing/${id}`),
  pack: (id: number, b: { scanned: Record<string, number>; skipScan: boolean; carrierCode: string; trackingNumber?: string; codAmountVnd?: number; shippingFeeVnd?: number; weightG?: number; note?: string }) =>
    adminFetch<PackView>(`/admin/packing/${id}/pack`, json("POST", b)),
  cancel: (id: number, note?: string) => adminFetch<string>(`/admin/packing/${id}/cancel`, json("POST", { note })),
  printed: (ids: number[]) => adminFetch<{ updated: number }>("/admin/packing/printed", json("POST", { ids })),
  handovers: () => adminFetch<Handover[]>("/admin/handovers"),
  handover: (b: { fulfillmentIds: number[]; carrierCode?: string; note?: string }) => adminFetch<HandoverView>("/admin/handovers", json("POST", b)),
  handoverView: (id: number) => adminFetch<HandoverView>(`/admin/handovers/${id}`),
  shipments: (p: { status?: string; carrier?: string; q?: string; cod?: string; page?: number; size?: number }) => {
    const s = new URLSearchParams();
    Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== "") s.set(k, String(v)); });
    return adminFetch<Page<ShipmentRow>>(`/admin/shipping/shipments?${s}`);
  },
  shipment: (id: number) => adminFetch<ShipmentView>(`/admin/shipping/shipments/${id}`),
  updateShipment: (id: number, b: { status?: string; trackingNumber?: string; note?: string }) =>
    adminFetch<ShipmentView>(`/admin/shipping/shipments/${id}/status`, json("POST", b)),
  settleCod: (b: { shipmentIds: number[]; reference?: string; note?: string }) =>
    adminFetch<{ settled: number; totalVnd: number }>("/admin/shipping/cod/settle", json("POST", b)),
  overview: (from: string, to: string) => adminFetch<Overview>(`/admin/shipping/overview?from=${from}&to=${to}`),
  orderShipping: (orderId: number) => adminFetch<OrderShipping>(`/admin/orders/${orderId}/shipping`),
};

// Chuyển dữ liệu đơn hàng / phiếu đóng gói sang dữ liệu chứng từ in.
import type { OrderDetailDto } from "@/lib/types";
import type { OrderExtras } from "@/lib/ops-api";
import type { PackView } from "@/lib/shipping-api";
import type { DocLine, InvoiceData, ShippingData } from "@/lib/print-templates";

export function orderLines(o: OrderDetailDto): DocLine[] {
  return o.lines.map((l) => ({
    name: l.nameSnapshot, sku: l.skuSnapshot, variant: [l.sizeSnapshot, l.colorSnapshot].filter(Boolean).join(" · "),
    qty: l.quantity, unitPrice: l.unitPriceVnd, total: l.lineTotalVnd,
  }));
}

export function invoiceFromOrder(o: OrderDetailDto, x: OrderExtras, channelLabel: string, carrierName: string | null): InvoiceData {
  return {
    code: o.orderCode, createdAt: o.createdAt, channel: channelLabel, customerName: o.customerName ?? "", customerPhone: o.customerPhone ?? "",
    address: o.shippingAddress ?? "", staffName: x.assignedName, deliveryDate: x.deliveryDate, carrier: carrierName, lines: orderLines(o),
    subtotal: o.subtotalVnd ?? 0, discount: o.discountVnd ?? 0, shippingFee: o.shippingFeeVnd ?? 0, tax: o.taxVnd ?? 0, total: o.totalVnd,
    paid: x.paidVnd, remaining: x.remainingVnd, note: o.note ?? null,
  };
}

export function shippingFromOrder(o: OrderDetailDto, x: OrderExtras, carrierName: string | null): ShippingData {
  const f = [...(o.fulfillments ?? [])].reverse().find((v) => v.trackingCode) ?? null;
  return {
    code: o.orderCode, orderCode: o.orderCode, carrier: carrierName ?? "", tracking: f?.trackingCode ?? null,
    customerName: o.customerName ?? "", customerPhone: o.customerPhone ?? "", address: o.shippingAddress ?? "", lines: orderLines(o),
    cod: x.delivery?.plannedCodVnd ?? x.remainingVnd, total: o.totalVnd, note: x.delivery?.shippingNote || o.note || null,
    weightG: x.delivery?.weightG ?? null, createdAt: o.createdAt,
  };
}

export function shippingFromPack(v: PackView, carrierName: string | null): ShippingData {
  const r = v.row;
  return {
    code: r.fulfillmentCode ?? r.orderCode, orderCode: r.orderCode, carrier: carrierName ?? r.carrierCode ?? "", tracking: r.trackingNumber,
    customerName: r.customerName, customerPhone: r.customerPhone, address: r.shippingAddress,
    lines: v.lines.map((l) => ({ name: l.name, sku: l.sku, variant: "", qty: l.quantity, unitPrice: 0, total: 0 })),
    cod: r.codAmountVnd, total: r.totalVnd, note: r.note, weightG: null, createdAt: r.createdAt,
  };
}

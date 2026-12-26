// API for the owner-driven modules added on 2026-12-15: media upload, attributes, price lists,
// manual orders, promotions, shipping, warranty, staff and settings. Same transport as admin-api.ts.
import { adminFetch } from "./admin-api";
import type { AdminVariantDto, OrderDetailDto, OrderStatus, PaymentStatus, ProductImageDto } from "./types";

export type AttributeType = "SIZE" | "COLOR" | "THICKNESS" | "MATERIAL";
export interface AttributeValue {
  id: number;
  attributeType: AttributeType;
  value: string;
  colorHex: string | null;
  sortOrder: number;
  active: boolean;
}
export interface UploadedMedia {
  url: string;
  originalName: string;
  sizeBytes: number;
}
export interface GroupPrice {
  customerGroupId: number;
  variantId: number;
  priceVnd: number;
}
export type Channel = "WEB" | "FACEBOOK" | "SHOWROOM" | "ZALO" | "SHOPEE" | "PHONE" | "POS";
export interface CreateOrderRequest {
  channel: Channel;
  customerId?: number | null;
  customerGroupId?: number | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  shippingAddress?: string | null;
  province?: string | null;
  lines: { variantId: number; quantity: number }[];
  promotionCode?: string | null;
  shippingFeeVnd?: number | null;
  carrierCode?: string | null;
  note?: string | null;
  confirmNow?: boolean;
  invoiceRequested?: boolean;
  invoiceCompany?: string | null;
  invoiceTaxCode?: string | null;
  invoiceAddress?: string | null;
  invoiceEmail?: string | null;
  orderCode?: string | null;
  saveAsDraft?: boolean;
  extras?: OrderCreateExtras;
}
export interface QuoteLine {
  variantId: number;
  sku: string;
  name: string;
  sizeLabel: string | null;
  colorLabel: string | null;
  quantity: number;
  unitPriceVnd: number;
  lineTotalVnd: number;
  vatRate: number;
  taxVnd: number;
  available: number;
  discountVnd?: number;
}
export interface Quote {
  lines: QuoteLine[];
  subtotalVnd: number;
  discountVnd: number;
  shippingFeeVnd: number;
  shippingDiscountVnd: number;
  taxVnd: number;
  totalVnd: number;
  promotionCode: string | null;
  promotions?: QuotePromotion[];
}
export interface HistoryEntry {
  id: number;
  field: "ORDER" | "PAYMENT" | "FULFILLMENT";
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  actorType: string;
  actorName: string | null;
  createdAt: string;
}
export type PromoType =
  | "ORDER_PERCENT" | "ORDER_AMOUNT"
  | "PRODUCT_PERCENT" | "PRODUCT_AMOUNT" | "PRODUCT_FIXED"
  | "BUY_X_GET_Y" | "FREESHIP";
/** 4 nhóm như Sapo: giảm giá đơn hàng, giảm giá sản phẩm, mua X tặng Y, miễn phí vận chuyển. */
export type PromoKind = "ORDER" | "PRODUCT" | "BXGY" | "SHIP";
export const PROMO_KIND_LABELS: Record<PromoKind, string> = {
  ORDER: "Giảm giá đơn hàng",
  PRODUCT: "Giảm giá sản phẩm",
  BXGY: "Mua X tặng Y",
  SHIP: "Miễn phí vận chuyển",
};
export const promoKind = (t: PromoType): PromoKind =>
  t.startsWith("ORDER_") ? "ORDER" : t.startsWith("PRODUCT_") ? "PRODUCT" : t === "BUY_X_GET_Y" ? "BXGY" : "SHIP";
export type PromoTargetRole =
  | "GROUP" | "CUSTOMER" | "BRANCH" | "PRODUCT" | "VARIANT" | "CATEGORY"
  | "BUY_PRODUCT" | "BUY_VARIANT" | "GET_PRODUCT" | "GET_VARIANT";
export interface Promotion {
  id: number;
  code: string | null;
  name: string;
  promoType: PromoType;
  value: number;
  minOrderVnd: number;
  maxDiscountVnd: number | null;
  usageLimit: number | null;
  usedCount: number;
  channels: string;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  note: string | null;
  applyMode: "CODE" | "AUTO";
  conditionType: "NONE" | "MIN_ORDER" | "MIN_QTY";
  minQty: number | null;
  customerScope: "ALL" | "GROUPS" | "CUSTOMERS";
  productScope: "ALL" | "PRODUCTS" | "VARIANTS" | "CATEGORIES";
  provinces: string;
  oncePerCustomer: boolean;
  combineOrder: boolean;
  combineProduct: boolean;
  combineShip: boolean;
  buyQty: number | null;
  getQty: number | null;
  getPercent: number | null;
  maxApplyPerOrder: number | null;
  targets: Partial<Record<PromoTargetRole, number[]>>;
}
export type PromotionRequest = Omit<Promotion, "id" | "usedCount">;
export interface QuotePromotion {
  promotionId: number | null;
  code: string | null;
  name: string;
  promoType: PromoType;
  discountVnd: number;
  shippingDiscountVnd: number;
}
export interface OrderPromotion extends QuotePromotion {
  released: boolean;
}
export interface Carrier {
  id: number;
  code: string;
  name: string;
  trackingUrlTemplate: string | null;
  active: boolean;
  note: string | null;
}
export interface ShippingRate {
  id: number;
  name: string;
  carrierId: number | null;
  province: string | null;
  minOrderVnd: number;
  feeVnd: number;
  sortOrder: number;
  active: boolean;
}
export interface WarrantyClaim {
  id: number;
  warrantyId: number;
  issue: string;
  resolution: string | null;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "REJECTED";
  createdAt: string;
  updatedAt: string;
}
export interface Warranty {
  id: number;
  warrantyCode: string;
  orderId: number | null;
  orderCode: string | null;
  productName: string;
  sku: string | null;
  customerName: string;
  customerPhone: string;
  startsOn: string;
  endsOn: string;
  status: "ACTIVE" | "VOID";
  note: string | null;
  expired: boolean;
  claims: WarrantyClaim[];
}
export interface StaffRole {
  roleCode: string;
  roleName: string;
  branchId: number | null;
  branchName: string | null;
}
export interface Staff {
  id: number;
  staffCode: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: "ACTIVE" | "DISABLED";
  lastLoginAt: string | null;
  createdAt: string;
  owner: boolean;
  roles: StaffRole[];
}
export interface RoleOption {
  code: string;
  name: string;
  description: string | null;
  permissions: string[];
}
export interface StaffRequest {
  email?: string;
  fullName?: string;
  phone?: string | null;
  roleCode?: string;
  branchId?: number | null;
  status?: "ACTIVE" | "DISABLED";
  /** Blank = auto NV0001... */
  staffCode?: string | null;
  /** Only when creating; blank = staff sets their own via a one-time link. */
  password?: string | null;
}
export interface StaffWithLink {
  staff: Staff;
  /** null when the owner set the password directly. */
  setupLink: string | null;
  emailSent: boolean;
}
export interface Lot {
  id: number;
  variantId: number;
  sku: string;
  productName: string;
  lotCode: string;
  expiresOn: string | null;
  quantity: number;
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export interface VariantHit {
  variantId: number;
  productId: number;
  productName: string;
  sku: string;
  barcode: string | null;
  sizeLabel: string | null;
  colorLabel: string | null;
  thicknessLabel: string | null;
  materialLabel: string | null;
  priceVnd: number;
  available: number;
  imageUrl: string | null;
}

export interface OrderPaymentRow {
  id: number;
  amountVnd: number;
  method: string;
  reference: string | null;
  note: string | null;
  receivedAt: string;
  createdByName: string | null;
}
export interface OrderExtras {
  assignedTo: number | null;
  assignedName: string | null;
  deliveryDate: string | null;
  tags: string | null;
  totalVnd: number;
  paidVnd: number;
  remainingVnd: number;
  payments: OrderPaymentRow[];
  delivery: OrderDelivery | null;
  preferredPayment?: "QR" | "COD" | "MOMO" | null;
}
export interface OrderDelivery {
  shippingMethod: ShippingMethod;
  plannedCodVnd: number | null;
  weightG: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  deliveryRequirement: DeliveryRequirement | null;
  shippingNote: string | null;
  orderedAt: string;
  manualDiscountVnd: number;
}
export type ShippingMethod = "CARRIER" | "SELF" | "DELIVERED" | "LATER";
export type DeliveryRequirement = "VIEW_NO_TRY" | "TRY_ALLOWED" | "NO_VIEW";
export const SHIPPING_METHOD_LABELS: Record<ShippingMethod, string> = {
  CARRIER: "Đơn vị vận chuyển",
  SELF: "Tự giao hàng",
  DELIVERED: "Đã giao hàng",
  LATER: "Giao hàng sau",
};
export const DELIVERY_REQ_LABELS: Record<DeliveryRequirement, string> = {
  VIEW_NO_TRY: "Cho xem hàng, không cho thử",
  TRY_ALLOWED: "Cho thử hàng",
  NO_VIEW: "Không cho xem hàng",
};
export interface OrderCreateExtras {
  branchId?: number | null;
  assignedTo?: number | null;
  orderedOn?: string | null;
  deliveryDate?: string | null;
  tags?: string | null;
  manualDiscountVnd?: number | null;
  shippingMethod?: ShippingMethod;
  codVnd?: number | null;
  weightG?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  deliveryRequirement?: DeliveryRequirement | null;
  shippingNote?: string | null;
  paid?: boolean;
  paymentMethod?: string | null;
}
export const PAY_METHOD_LABELS: Record<string, string> = {
  CASH: "Tiền mặt",
  BANK_TRANSFER: "Chuyển khoản",
  CARD: "Quẹt thẻ",
  COD: "Thu hộ (COD)",
  EWALLET: "Ví điện tử",
  OTHER: "Khác",
};

export type ReturnStatus = "REQUESTED" | "APPROVED" | "RECEIVED" | "INSPECTED" | "RESTOCKED" | "DISCARDED" | "REFUNDED" | "REJECTED" | "CLOSED";
export const RETURN_STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Chờ nhận hàng",
  APPROVED: "Đã duyệt",
  RECEIVED: "Đã nhận hàng",
  INSPECTED: "Đã kiểm tra",
  RESTOCKED: "Đã nhập lại kho",
  DISCARDED: "Đã nhận (hủy hàng)",
  REFUNDED: "Đã hoàn tiền",
  REJECTED: "Từ chối",
  CLOSED: "Hoàn tất",
};
export interface ReturnSummary {
  id: number;
  returnCode: string;
  orderId: number;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  status: ReturnStatus;
  reason: string;
  refundAmountVnd: number;
  refundedVnd: number;
  itemCount: number;
  createdAt: string;
}
export interface ReturnItemRow {
  id: number;
  orderLineId: number;
  variantId: number | null;
  sku: string;
  name: string;
  quantity: number;
  unitRefundVnd: number;
  restock: boolean;
  conditionNote: string | null;
}
export interface ReturnDetail {
  summary: ReturnSummary;
  note: string | null;
  restockDecision: string | null;
  createdByName: string | null;
  items: ReturnItemRow[];
}
export interface ReturnableLine {
  orderLineId: number;
  variantId: number | null;
  sku: string;
  name: string;
  ordered: number;
  alreadyReturned: number;
  returnable: number;
  unitRefundVnd: number;
}
export interface CreateReturnRequest {
  orderId: number;
  reason: string;
  note?: string | null;
  items: { orderLineId: number; quantity: number; restock: boolean; conditionNote?: string | null }[];
}

export const opsApi = {
  // returns
  listReturns: (p: { status?: string; q?: string; orderId?: number; page?: number; size?: number }) => {
    const sp = new URLSearchParams();
    if (p.status) sp.set("status", p.status);
    if (p.q) sp.set("q", p.q);
    if (p.orderId) sp.set("orderId", String(p.orderId));
    sp.set("page", String(p.page ?? 0));
    sp.set("size", String(p.size ?? 20));
    return adminFetch<{ items: ReturnSummary[]; page: number; size: number; totalItems: number; totalPages: number }>(`/admin/returns?${sp}`);
  },
  getReturn: (id: number) => adminFetch<ReturnDetail>(`/admin/returns/${id}`),
  returnable: (orderId: number) => adminFetch<ReturnableLine[]>(`/admin/orders/${orderId}/returnable`),
  createReturn: (b: CreateReturnRequest) => adminFetch<ReturnDetail>("/admin/returns", json("POST", b)),
  receiveReturn: (id: number) => adminFetch<ReturnDetail>(`/admin/returns/${id}/receive`, json("POST")),
  refundReturn: (id: number, b: { amountVnd: number; method: string; note?: string }) =>
    adminFetch<ReturnDetail>(`/admin/returns/${id}/refund`, json("POST", b)),
  rejectReturn: (id: number, note: string) => adminFetch<ReturnDetail>(`/admin/returns/${id}/reject`, json("POST", { note })),
  closeReturn: (id: number) => adminFetch<ReturnDetail>(`/admin/returns/${id}/close`, json("POST")),
  orderExtras: (id: number) => adminFetch<OrderExtras>(`/admin/orders/${id}/extras`),
  receivePayment: (id: number, b: { amountVnd: number; method: string; reference?: string; note?: string }) =>
    adminFetch<OrderExtras>(`/admin/orders/${id}/payments`, json("POST", b)),
  updateOrderMeta: (id: number, b: { assignedTo: number | null; deliveryDate: string | null; tags: string | null }) =>
    adminFetch<OrderExtras>(`/admin/orders/${id}/meta`, json("PUT", b)),
  copyOrder: (id: number) => adminFetch<OrderDetailDto>(`/admin/orders/${id}/copy`, json("POST")),
  searchVariants: (q: string) => adminFetch<VariantHit[]>(`/admin/variants/search?q=${encodeURIComponent(q)}`),
  // media
  upload: (files: File[], folder = "products") => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    fd.append("folder", folder);
    return adminFetch<UploadedMedia[]>("/admin/media", { method: "POST", body: fd });
  },

  // catalog extras
  attributes: (type?: AttributeType) => adminFetch<AttributeValue[]>(`/admin/attributes${type ? `?type=${type}` : ""}`),
  createAttribute: (b: Partial<AttributeValue>) => adminFetch<AttributeValue>("/admin/attributes", json("POST", b)),
  updateAttribute: (id: number, b: Partial<AttributeValue>) => adminFetch<AttributeValue>(`/admin/attributes/${id}`, json("PUT", b)),
  deleteAttribute: (id: number) => adminFetch<string>(`/admin/attributes/${id}`, json("DELETE")),
  generateVariants: (productId: number, b: { sizes: string[]; colors: string[]; thicknesses: string[]; materials: string[]; priceVnd: number; compareAtVnd?: number | null; costVnd: number }) =>
    adminFetch<AdminVariantDto[]>(`/admin/products/${productId}/variants/generate`, json("POST", b)),
  updateImage: (productId: number, imageId: number, b: { variantId?: number | null; primaryImage?: boolean; sortOrder?: number; altText?: string }) =>
    adminFetch<ProductImageDto>(`/admin/products/${productId}/images/${imageId}`, json("PATCH", b)),
  pricesForVariants: (variantIds: number[]) =>
    adminFetch<GroupPrice[]>(`/admin/price-lists?${variantIds.map((v) => `variantIds=${v}`).join("&")}`),
  savePrices: (items: { customerGroupId: number; variantId: number; priceVnd: number | null }[]) =>
    adminFetch<string>("/admin/price-lists", json("PUT", items)),
  lots: (expiringOnly = false) => adminFetch<Lot[]>(`/admin/inventory/lots?expiringOnly=${expiringOnly}`),

  // orders
  nextOrderCode: () => adminFetch<string>("/admin/orders/next-code"),
  quote: (b: CreateOrderRequest) => adminFetch<Quote>("/admin/orders/quote", json("POST", b)),
  createOrder: (b: CreateOrderRequest, idempotencyKey: string) =>
    adminFetch<OrderDetailDto>("/admin/orders", { ...json("POST", b), headers: { "Idempotency-Key": idempotencyKey } }),
  changeStatus: (id: number, status: OrderStatus, note?: string) =>
    adminFetch<OrderDetailDto>(`/admin/orders/${id}/status`, json("PATCH", { status, note })),
  changePayment: (id: number, status: PaymentStatus, note?: string) =>
    adminFetch<OrderDetailDto>(`/admin/orders/${id}/payment-status`, json("PATCH", { status, note })),
  history: (id: number) => adminFetch<HistoryEntry[]>(`/admin/orders/${id}/history`),

  // promotions
  promotions: () => adminFetch<Promotion[]>("/admin/promotions"),
  savePromotion: (id: number | null, b: Partial<PromotionRequest>) =>
    adminFetch<Promotion>(id ? `/admin/promotions/${id}` : "/admin/promotions", json(id ? "PUT" : "POST", b)),
  deletePromotion: (id: number) => adminFetch<string>(`/admin/promotions/${id}`, json("DELETE")),
  promotion: (id: number) => adminFetch<Promotion>(`/admin/promotions/${id}`),
  promotionLabels: (id: number) => adminFetch<Partial<Record<PromoTargetRole, Record<string, string>>>>(`/admin/promotions/${id}/labels`),
  setPromotionActive: (id: number, active: boolean) => adminFetch<Promotion>(`/admin/promotions/${id}/active`, json("POST", { active })),
  orderPromotions: (orderId: number) => adminFetch<OrderPromotion[]>(`/admin/orders/${orderId}/promotions`),

  // shipping
  carriers: () => adminFetch<Carrier[]>("/admin/shipping/carriers"),
  saveCarrier: (id: number | null, b: Partial<Carrier>) =>
    adminFetch<Carrier>(id ? `/admin/shipping/carriers/${id}` : "/admin/shipping/carriers", json(id ? "PUT" : "POST", b)),
  rates: () => adminFetch<ShippingRate[]>("/admin/shipping/rates"),
  saveRate: (id: number | null, b: Partial<ShippingRate>) =>
    adminFetch<ShippingRate>(id ? `/admin/shipping/rates/${id}` : "/admin/shipping/rates", json(id ? "PUT" : "POST", b)),
  deleteRate: (id: number) => adminFetch<string>(`/admin/shipping/rates/${id}`, json("DELETE")),

  // warranty
  warranties: (q?: string) => adminFetch<Warranty[]>(`/admin/warranties${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  addClaim: (warrantyId: number, issue: string) => adminFetch<WarrantyClaim>(`/admin/warranties/${warrantyId}/claims`, json("POST", { issue })),
  updateClaim: (claimId: number, status: WarrantyClaim["status"], resolution: string) =>
    adminFetch<string>(`/admin/warranty-claims/${claimId}`, json("PUT", { status, resolution })),

  // staff & auth
  staff: () => adminFetch<Staff[]>("/admin/staff"),
  roles: () => adminFetch<RoleOption[]>("/admin/roles"),
  createStaff: (b: StaffRequest) => adminFetch<StaffWithLink>("/admin/staff", json("POST", b)),
  updateStaff: (id: number, b: StaffRequest) => adminFetch<Staff>(`/admin/staff/${id}`, json("PUT", b)),
  setStaffPassword: (id: number, newPassword: string) => adminFetch<Staff>(`/admin/staff/${id}/password`, json("POST", { newPassword })),
  staffResetLink: (id: number) => adminFetch<StaffWithLink>(`/admin/staff/${id}/reset-link`, json("POST")),
  forgotPassword: (email: string) => adminFetch<string>("/auth/admin/forgot-password", { ...json("POST", { email }), skipAuthRefresh: true }),
  resetPassword: (token: string, newPassword: string) =>
    adminFetch<string>("/auth/admin/reset-password", { ...json("POST", { token, newPassword }), skipAuthRefresh: true }),
  changePassword: (currentPassword: string, newPassword: string) =>
    adminFetch<string>("/auth/admin/change-password", json("POST", { currentPassword, newPassword })),

  // settings
  settings: () => adminFetch<Record<string, string>>("/admin/settings"),
  saveSettings: (b: Record<string, string>) => adminFetch<Record<string, string>>("/admin/settings", json("PUT", b)),
};

export const CHANNEL_LABELS: Record<Channel, string> = {
  WEB: "Website",
  FACEBOOK: "Facebook",
  SHOWROOM: "Showroom",
  ZALO: "Zalo",
  SHOPEE: "Shopee",
  PHONE: "Điện thoại",
  POS: "POS",
};

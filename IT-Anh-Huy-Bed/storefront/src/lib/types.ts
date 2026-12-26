export interface ApiResponse<T> {
  success: boolean;
  data: T;
  timestamp: string;
}

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface PublicCategory {
  id: number;
  parentId: number | null;
  name: string;
  slug: string;
  sortOrder: number;
  imageUrl?: string | null;
  description?: string | null;
}

export interface PublicVariant {
  id: number;
  sku: string;
  sizeLabel: string | null;
  colorLabel: string | null;
  priceVnd: number;
  compareAtVnd: number | null;
  imageUrl: string | null;
  availableQuantity: number;
  inStock: boolean;
  thicknessLabel?: string | null;
  materialLabel?: string | null;
  /** Mã màu #RRGGBB từ thuộc tính màu (nếu backend có trả). */
  colorHex?: string | null;
}

export interface PublicImage {
  id: number;
  variantId: number | null;
  imageUrl: string;
  altText: string | null;
  sortOrder: number;
  primaryImage: boolean;
}

export interface PublicProductSummary {
  id: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  name: string;
  slug: string;
  brand: string | null;
  summary: string | null;
  primaryImageUrl: string | null;
  minPriceVnd: number;
  maxPriceVnd: number;
  totalAvailable: number;
  inStock: boolean;
  availableSizes: string[];
}

export interface PublicProductDetail {
  id: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  name: string;
  slug: string;
  brand: string | null;
  summary: string | null;
  description: string | null;
  specs: Record<string, unknown> | null;
  layers: Array<Record<string, unknown>> | null;
  images: PublicImage[];
  variants: PublicVariant[];
}

export interface CustomerProfile {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  marketingConsent?: boolean;
  createdAt?: string;
}

export interface CustomerAuthResponse {
  accessToken: string;
  expiresInSeconds: number;
  customer?: CustomerProfile;
  user?: CustomerProfile;
}

export interface CustomerAddress {
  id: number;
  recipientName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  isDefault: boolean;
}

export interface CustomerAddressInput {
  recipientName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  isDefault: boolean;
}

export type OrderStatus =
  | "DRAFT"
  | "PENDING_CONFIRMATION"
  | "CONFIRMED"
  | "PROCESSING"
  | "COMPLETED"
  | "CANCELLED"
  | (string & {});

export type PaymentStatus =
  | "UNPAID"
  | "PENDING"
  | "PARTIALLY_PAID"
  | "PAID"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED"
  | "FAILED"
  | (string & {});

export type FulfillmentStatus =
  | "UNFULFILLED"
  | "PICKING"
  | "PACKED"
  | "HANDED_OVER"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "RETURNING"
  | "RETURNED"
  | (string & {});

export interface OrderLine {
  id?: number;
  sku?: string;
  skuSnapshot?: string;
  productName?: string;
  nameSnapshot?: string;
  variantLabel?: string | null;
  sizeSnapshot?: string | null;
  colorSnapshot?: string | null;
  quantity: number;
  unitPriceVnd: number;
  discountVnd?: number;
  lineTotalVnd: number;
}

export interface OrderSummary {
  id: number;
  orderCode: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  totalVnd: number;
  itemCount?: number;
  createdAt: string;
}

export interface OrderDetail extends OrderSummary {
  subtotalVnd?: number;
  discountVnd?: number;
  shippingFeeVnd?: number;
  paymentMethod?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  shippingAddress?: string | null;
  note?: string | null;
  carrierName?: string | null;
  trackingCode?: string | null;
  lines: OrderLine[];
  statusTimeline?: OrderTimelineStep[] | null;
}

/** One step of the order journey shown to customers (no staff names or internal notes). */
export interface OrderTimelineStep {
  code: string;
  label: string;
  state: "DONE" | "CURRENT" | "UPCOMING";
  at?: string | null;
}

export interface OrderLookupResult {
  orderCode: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  totalVnd: number;
  customerName?: string | null;
  maskedRecipientName?: string | null;
  maskedPhone?: string | null;
  maskedAddress?: string | null;
  shippingCity?: string | null;
  carrierName?: string | null;
  trackingCode?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  lines?: OrderLine[];
  statusTimeline?: OrderTimelineStep[] | null;
}

export interface ProductQueryParams {
  q?: string;
  category?: string;
  size?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: "newest" | "price_asc" | "price_desc";
  page?: number;
  sizePage?: number;
}

export interface WarrantyClaimPublic {
  [key: string]: unknown;
}

export interface PublicWarranty {
  warrantyCode: string;
  orderCode: string | null;
  productName: string;
  sku: string | null;
  customerName: string | null;
  maskedPhone: string | null;
  startsOn: string;
  endsOn: string;
  status: string;
  expired: boolean;
  daysLeft: number;
  claims: WarrantyClaimPublic[];
}

/** Các khóa công khai từ GET /store-info, ví dụ "store.phone". */
export type StoreInfo = Record<string, string>;

// ---- Giỏ hàng & đặt hàng (khớp OrderCommandService của backend) ----
export interface OrderLineInput {
  variantId: number;
  quantity: number;
}

export interface QuoteRequest {
  lines: OrderLineInput[];
  promotionCode?: string;
  province?: string;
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
  promotionId: number | null;
  /** Các khuyến mại đã áp (tự động + mã) */
  promotions?: QuotePromotion[];
}

export interface QuotePromotion {
  promotionId: number;
  code: string | null;
  name: string;
  promoType: string;
  discountVnd: number;
  shippingDiscountVnd: number;
}

export interface PlaceOrderRequest extends QuoteRequest {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  note?: string;
  invoiceRequested?: boolean;
  invoiceCompany?: string;
  invoiceTaxCode?: string;
  invoiceAddress?: string;
  invoiceEmail?: string;
}

export interface PlacedOrder {
  id: number;
  orderCode: string;
  totalVnd?: number;
  [key: string]: unknown;
}

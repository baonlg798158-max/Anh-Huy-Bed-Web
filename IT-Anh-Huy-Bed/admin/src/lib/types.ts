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

export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  errors?: Record<string, string>;
}

// ==================== AUTH ====================

export type ActorType = "STAFF" | "CUSTOMER";

export interface AuthPrincipal {
  id: number;
  actorType: ActorType;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  branchIds: number[];
}

export interface AuthTokenResponse {
  accessToken: string;
  expiresInSeconds: number;
  user: AuthPrincipal;
}

export interface LoginRequest {
  email: string;
  password: string;
}

// ==================== CATALOG ====================

export type ProductStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export interface Category {
  id: number;
  parentId: number | null;
  name: string;
  slug: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  imageUrl?: string | null;
  description?: string | null;
}

export interface CategoryUpsertRequest {
  parentId?: number | null;
  name: string;
  slug: string;
  sortOrder?: number;
  active?: boolean;
  imageUrl?: string | null;
  description?: string | null;
}

export interface AdminVariantDto {
  id: number;
  sku: string;
  barcode: string | null;
  sizeLabel: string | null;
  colorLabel: string | null;
  priceVnd: number;
  compareAtVnd: number | null;
  costVnd: number;
  imageUrl: string | null;
  weightGrams: number | null;
  active: boolean;
  thicknessLabel: string | null;
  materialLabel: string | null;
}

export interface ProductImageDto {
  id: number;
  variantId: number | null;
  imageUrl: string;
  altText: string | null;
  sortOrder: number;
  primaryImage: boolean;
}

export interface AdminProductDetailDto {
  id: number;
  categoryId: number;
  name: string;
  slug: string;
  brand: string | null;
  summary: string | null;
  description: string | null;
  specs: Record<string, unknown>;
  layers: Array<Record<string, unknown>>;
  status: ProductStatus;
  createdAt: string;
  updatedAt: string;
  variants: AdminVariantDto[];
  images: ProductImageDto[];
  vatRate: number;
  warrantyMonths: number;
}

export interface ProductUpsertRequest {
  categoryId: number;
  name: string;
  slug: string;
  brand?: string | null;
  summary?: string | null;
  description?: string | null;
  specs?: Record<string, unknown>;
  layers?: Array<Record<string, unknown>>;
  status: ProductStatus;
  vatRate?: number;
  warrantyMonths?: number;
}

export interface VariantUpsertRequest {
  sku?: string | null;
  barcode?: string | null;
  sizeLabel?: string | null;
  colorLabel?: string | null;
  priceVnd: number;
  compareAtVnd?: number | null;
  costVnd: number;
  imageUrl?: string | null;
  weightGrams?: number | null;
  active?: boolean;
  thicknessLabel?: string | null;
  materialLabel?: string | null;
}

export interface ProductImageCreateRequest {
  variantId?: number | null;
  imageUrl: string;
  altText?: string | null;
  sortOrder?: number;
  primaryImage?: boolean;
}

// ==================== INVENTORY ====================

export type MovementType =
  | "PURCHASE_IN"
  | "RESERVE"
  | "RELEASE_RESERVE"
  | "FULFILL_OUT"
  | "TRANSFER_IN"
  | "TRANSFER_OUT"
  | "STOCKTAKE_ADJUST"
  | "RETURN_RESTOCK";

export interface Branch {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  address: string | null;
  defaultBranch: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: number;
  branchId: number;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
}

export interface BalanceDto {
  id: number;
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  branchId: number | null;
  variantId: number;
  sku?: string;
  productName?: string;
  variantLabel?: string | null;
  costVnd?: number;
  priceVnd?: number;
  onHand: number;
  reserved: number;
  available: number;
  updatedAt: string;
}

export interface InventoryMovement {
  id: number;
  warehouseId: number;
  variantId: number;
  movementType: MovementType;
  quantityDelta: number;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  actorId: number | null;
  createdAt: string;
}

export interface CreateMovementRequest {
  warehouseId: number;
  variantId: number;
  movementType: MovementType;
  quantityDelta: number;
  referenceType?: string;
  referenceId?: string;
  note?: string;
  lotCode?: string;
  expiresOn?: string;
}

// ==================== ORDERS & FULFILLMENT ====================

export type OrderStatus =
  | "DRAFT"
  | "PENDING_CONFIRMATION"
  | "CONFIRMED"
  | "PROCESSING"
  | "COMPLETED"
  | "CANCELLED";

export type PaymentStatus =
  | "UNPAID"
  | "PENDING"
  | "PARTIALLY_PAID"
  | "PAID"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED"
  | "FAILED";

export type FulfillmentStatus =
  | "UNFULFILLED"
  | "PICKING"
  | "PACKED"
  | "HANDED_OVER"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "RETURNING"
  | "RETURNED";

export interface OrderLineDto {
  id: number;
  variantId?: number | null;
  skuSnapshot: string;
  nameSnapshot: string;
  sizeSnapshot?: string | null;
  colorSnapshot?: string | null;
  quantity: number;
  unitPriceVnd: number;
  discountVnd?: number;
  taxVnd?: number;
  lineTotalVnd: number;
}

export interface FulfillmentDto {
  id: number;
  orderId: number;
  warehouseId?: number | null;
  status: FulfillmentStatus;
  carrierCode?: string | null;
  trackingCode?: string | null;
  note?: string | null;
  packedAt?: string | null;
  handedOverAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderSummaryDto {
  id: number;
  orderCode: string;
  branchId?: number | null;
  customerId?: number | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  channel: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  paymentMethod?: string | null;
  subtotalVnd?: number;
  discountVnd?: number;
  shippingFeeVnd?: number;
  taxVnd?: number;
  totalVnd: number;
  note?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderDetailDto extends OrderSummaryDto {
  shippingAddress?: string | null;
  shippingProvince?: string | null;
  shippingDistrict?: string | null;
  shippingWard?: string | null;
  lines: OrderLineDto[];
  fulfillments: FulfillmentDto[];
  promotionCode?: string | null;
  carrierCode?: string | null;
  stockState?: "NONE" | "RESERVED" | "DEDUCTED" | "RELEASED";
  invoiceRequested?: boolean;
  invoiceCompany?: string | null;
  invoiceTaxCode?: string | null;
  invoiceAddress?: string | null;
  invoiceEmail?: string | null;
  cancelReason?: string | null;
}

export interface CreateFulfillmentRequest {
  warehouseId?: number | null;
  carrierCode?: string;
  trackingCode?: string;
  note?: string;
}

export interface UpdateFulfillmentStatusRequest {
  status: FulfillmentStatus;
  carrierCode?: string;
  trackingCode?: string;
  note?: string;
}

// ==================== CUSTOMERS & GROUPS ====================

export type CustomerStatus = "ACTIVE" | "INACTIVE" | "BLOCKED";

export interface CustomerGroup {
  id: number;
  code: string;
  name: string;
  description: string | null;
  groupType: string;
  createdAt: string;
}

export interface CustomerAddress {
  id: number;
  customerId: number;
  recipientName: string;
  phone: string;
  province: string | null;
  district: string | null;
  ward: string | null;
  streetAddress: string;
  defaultAddress: boolean;
  createdAt: string;
}

export interface AdminCustomerDto {
  id: number;
  email: string | null;
  phone: string;
  fullName: string;
  status: string;
  marketingConsent: boolean;
  note: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  groups: CustomerGroup[];
  addresses?: CustomerAddress[];
  orderCount?: number;
  totalSpentVnd?: number;
  registered?: boolean;
  lastOrderAt?: string | null;
  lastAddress?: string | null;
  debtVnd?: number;
  tags?: string | null;
}

export interface UpdateCustomerRequest {
  fullName?: string;
  status?: string;
  marketingConsent?: boolean;
  note?: string | null;
  groupIds?: number[];
}

export interface CreateCustomerGroupRequest {
  code: string;
  name: string;
  description?: string;
  groupType?: string;
}

// ==================== AUDIT LOGS ====================

export interface AuditLog {
  id: number;
  actorType: string;
  actorId: number | null;
  branchId: number | null;
  action: string;
  entityType: string;
  entityId: string | null;
  beforeJson: unknown;
  afterJson: unknown;
  ipAddress: string | null;
  requestId: string | null;
  createdAt: string;
}

import type {
  ApiResponse,
  CustomerAddress,
  CustomerAddressInput,
  CustomerAuthResponse,
  CustomerProfile,
  OrderDetail,
  OrderLookupResult,
  OrderSummary,
  PageResponse,
  ProductQueryParams,
  PublicCategory,
  PublicProductDetail,
  PublicProductSummary,
  PlacedOrder,
  PlaceOrderRequest,
  PublicWarranty,
  Quote,
  QuoteRequest,
  StoreInfo,
} from "@/lib/types";

function resolveApiBase(): string {
  const pub = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (typeof window === "undefined") {
    const internal = process.env.API_INTERNAL_URL?.trim();
    if (internal) return internal.replace(/\/+$/, "");
    const localBackend = process.env.LOCAL_BACKEND_URL?.trim();
    if (localBackend) return `${localBackend.replace(/\/+$/, "")}/api/v1`;
    if (pub && /^https?:\/\//i.test(pub)) return pub.replace(/\/+$/, "");
    return "http://localhost:8080/api/v1";
  }
  return (pub || "http://localhost:8080/api/v1").replace(/\/+$/, "");
}

export const API_BASE = resolveApiBase();

/** Chuẩn hóa đường dẫn ảnh từ Backend (/media/... hoặc https://...) cho cả SSR, Local & Wi-Fi LAN. */
export function resolveMediaUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) {
    // Ảnh tĩnh nằm sẵn trong storefront/public (ví dụ /images/..., /logo-badge.png)
    if (!trimmed.startsWith("/media/") && !trimmed.startsWith("/uploads/")) {
      return trimmed;
    }
    const pub = process.env.NEXT_PUBLIC_API_URL?.trim();
    if (pub && pub.startsWith("/")) {
      // Đang chạy qua Next.js rewrites (/media/:path* -> backend/media/:path*)
      return trimmed;
    }
    const base = pub && /^https?:\/\//i.test(pub) ? pub : "http://localhost:8080/api/v1";
    try {
      return `${new URL(base).origin}${trimmed}`;
    } catch {
      return trimmed;
    }
  }
  return null;
}

export const CUSTOMER_TOKEN_KEY = "anhhuy_customer_token";
export const CHAT_TOKEN_KEY = "anhhuy_chat_token";
export const CUSTOMER_AUTH_EVENT = "anhhuy:customer-auth-changed";

interface ProblemDetailPayload {
  status?: number;
  title?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    status: number,
    detail: string,
    fieldErrors?: Record<string, string>
  ) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.fieldErrors = fieldErrors;
  }
}

export function getCustomerToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage.getItem(CUSTOMER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setCustomerToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    window.dispatchEvent(new Event(CUSTOMER_AUTH_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCustomerToken(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    window.dispatchEvent(new Event(CUSTOMER_AUTH_EVENT));
  } catch {
    // Ignore storage errors
  }
}

let pendingRefresh: Promise<boolean> | null = null;

/** Đổi refresh cookie lấy access token mới. Nhiều yêu cầu cùng lúc chỉ gọi một lần. */
export function refreshCustomerSession(): Promise<boolean> {
  if (!pendingRefresh) {
    pendingRefresh = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/customers/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!res.ok) return false;
        const payload = (await res.json()) as ApiResponse<CustomerAuthResponse>;
        const token = payload.data?.accessToken;
        if (!token) return false;
        setCustomerToken(token);
        return true;
      } catch {
        return false;
      } finally {
        pendingRefresh = null;
      }
    })();
  }
  return pendingRefresh;
}

/** Kiểm tra phiên khách hàng: nếu mất localStorage nhưng còn HttpOnly refresh cookie 14 ngày thì tự khôi phục. */
export async function ensureCustomerSession(): Promise<boolean> {
  if (getCustomerToken()) return true;
  return refreshCustomerSession();
}

export interface ApiFetchOptions extends RequestInit {
  idempotencyKey?: string;
  auth?: boolean;
}

export async function apiFetch<T>(
  path: string,
  init?: ApiFetchOptions,
  retried = false
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("Accept", "application/json");

  if (init?.idempotencyKey) {
    headers.set("Idempotency-Key", init.idempotencyKey);
  }

  if (init?.auth) {
    const token = getCustomerToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      credentials: "include",
      cache: init?.cache ?? "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng và thử lại."
    );
  }

  if (!res.ok) {
    if (res.status === 401 && init?.auth && !retried && (await refreshCustomerSession())) {
      return apiFetch<T>(path, init, true);
    }

    let detail = `Yêu cầu thất bại (mã ${res.status})`;
    let fieldErrors: Record<string, string> | undefined;

    try {
      const problem = (await res.json()) as ProblemDetailPayload;
      if (problem.detail) {
        detail = problem.detail;
      } else if (problem.message) {
        detail = problem.message;
      } else if (problem.title) {
        detail = problem.title;
      }
      if (problem.errors && typeof problem.errors === "object") {
        fieldErrors = problem.errors;
      }
    } catch {
      // Response body is not JSON
    }

    if (res.status === 401 && init?.auth) {
      clearCustomerToken();
    }

    throw new ApiError(res.status, detail, fieldErrors);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const payload = (await res.json()) as ApiResponse<T>;
  return payload.data;
}

// =============================================================================
// Public Catalog APIs
// =============================================================================

export function getCategories(): Promise<PublicCategory[]> {
  return apiFetch<PublicCategory[]>("/categories");
}

export function getProducts(
  params?: ProductQueryParams
): Promise<PageResponse<PublicProductSummary>> {
  const sp = new URLSearchParams();
  if (params?.q?.trim()) sp.set("q", params.q.trim());
  if (params?.category?.trim()) sp.set("category", params.category.trim());
  if (params?.size?.trim()) sp.set("size", params.size.trim());
  if (typeof params?.minPrice === "number")
    sp.set("minPrice", String(params.minPrice));
  if (typeof params?.maxPrice === "number")
    sp.set("maxPrice", String(params.maxPrice));
  if (typeof params?.inStock === "boolean")
    sp.set("inStock", String(params.inStock));
  if (params?.sort) sp.set("sort", params.sort);
  if (typeof params?.page === "number") sp.set("page", String(params.page));
  if (typeof params?.sizePage === "number")
    sp.set("sizePage", String(params.sizePage));

  const query = sp.toString();
  return apiFetch<PageResponse<PublicProductSummary>>(
    `/products${query ? `?${query}` : ""}`
  );
}

export function getProductBySlug(slug: string): Promise<PublicProductDetail> {
  return apiFetch<PublicProductDetail>(
    `/products/${encodeURIComponent(slug)}`
  );
}

// =============================================================================
// Public Order & Warranty Lookup APIs
// =============================================================================

export function lookupOrder(
  orderCode: string,
  phone: string
): Promise<OrderLookupResult> {
  const sp = new URLSearchParams({
    orderCode: orderCode.trim().toUpperCase(),
    phone: phone.trim().replace(/[\s.-]/g, ""),
  });
  return apiFetch<OrderLookupResult>(`/orders/lookup?${sp.toString()}`);
}

export function getStoreInfo(): Promise<StoreInfo> {
  return apiFetch<StoreInfo>("/store-info");
}

export function lookupWarranty(
  phone: string,
  code: string
): Promise<PublicWarranty[]> {
  const sp = new URLSearchParams({
    phone: phone.trim().replace(/[\s.-]/g, ""),
    code: code.trim().toUpperCase(),
  });
  return apiFetch<PublicWarranty[]>(`/warranties/lookup?${sp.toString()}`);
}

// =============================================================================
// Cart quote & order placement
// =============================================================================

export function quoteCart(req: QuoteRequest): Promise<Quote> {
  return apiFetch<Quote>("/quotes", {
    method: "POST",
    body: JSON.stringify(req),
    auth: true,
  });
}

export function placeOrder(
  req: PlaceOrderRequest,
  idempotencyKey: string,
  payment?: "QR" | "COD" | "MOMO"
): Promise<PlacedOrder> {
  return apiFetch<PlacedOrder>(payment ? `/orders?payment=${payment}` : "/orders", {
    method: "POST",
    body: JSON.stringify(req),
    idempotencyKey,
    auth: true,
  });
}

// =============================================================================
// Customer Auth APIs
// =============================================================================

export interface CustomerRegisterRequest {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

export interface CustomerLoginRequest {
  email: string;
  password: string;
}

export async function registerCustomer(
  body: CustomerRegisterRequest
): Promise<CustomerAuthResponse> {
  const result = await apiFetch<CustomerAuthResponse>(
    "/auth/customers/register",
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
  if (result?.accessToken) {
    setCustomerToken(result.accessToken);
  }
  return result;
}

export async function loginCustomer(
  body: CustomerLoginRequest
): Promise<CustomerAuthResponse> {
  const result = await apiFetch<CustomerAuthResponse>("/auth/customers/login", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (result?.accessToken) {
    setCustomerToken(result.accessToken);
  }
  return result;
}

export async function logoutCustomer(): Promise<void> {
  try {
    await apiFetch<string>("/auth/customers/logout", {
      method: "POST",
      auth: true,
    });
  } catch {
    // Clear local session even if backend token already expired
  } finally {
    // Xóa cả chat token khi đăng xuất để chống lộ lịch sử chat trên máy dùng chung
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(CHAT_TOKEN_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    clearCustomerToken();
  }
}

// =============================================================================
// Customer Account (/me) APIs
// =============================================================================

export function getMyProfile(): Promise<CustomerProfile> {
  return apiFetch<CustomerProfile>("/me/profile", { auth: true });
}

export interface UpdateProfileRequest {
  fullName: string;
  phone: string;
  marketingConsent?: boolean;
}

export function updateMyProfile(
  body: UpdateProfileRequest
): Promise<CustomerProfile> {
  return apiFetch<CustomerProfile>("/me/profile", {
    method: "PUT",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function getMyAddresses(): Promise<CustomerAddress[]> {
  return apiFetch<CustomerAddress[]>("/me/addresses", { auth: true });
}

export function createMyAddress(
  body: CustomerAddressInput
): Promise<CustomerAddress> {
  return apiFetch<CustomerAddress>("/me/addresses", {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function updateMyAddress(
  id: number,
  body: CustomerAddressInput
): Promise<CustomerAddress> {
  return apiFetch<CustomerAddress>(`/me/addresses/${id}`, {
    method: "PUT",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function deleteMyAddress(id: number): Promise<void> {
  return apiFetch<void>(`/me/addresses/${id}`, {
    method: "DELETE",
    auth: true,
  });
}

export function getMyOrders(
  page = 0,
  size = 10
): Promise<PageResponse<OrderSummary>> {
  const sp = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  return apiFetch<PageResponse<OrderSummary>>(`/me/orders?${sp.toString()}`, {
    auth: true,
  });
}

export function getMyOrderDetail(orderCode: string): Promise<OrderDetail> {
  return apiFetch<OrderDetail>(
    `/me/orders/${encodeURIComponent(orderCode)}`,
    { auth: true }
  );
}

// =============================================================================
// Thanh toán QR / MoMo
// =============================================================================

export interface PaymentOptions {
  qrEnabled: boolean;
  autoConfirm: boolean;
  momoEnabled: boolean;
}

export interface OrderPaymentInfo {
  orderCode: string;
  orderStatus: string;
  paymentStatus: string;
  totalVnd: number;
  paidVnd: number;
  remainingVnd: number;
  transferContent: string;
  bankBin: string | null;
  bankAccount: string | null;
  bankAccountName: string | null;
  qrUrl: string | null;
  qrEnabled: boolean;
  autoConfirm: boolean;
  preferredPayment: "QR" | "COD" | "MOMO" | null;
  momoEnabled: boolean;
  momoPhone: string | null;
  momoName: string | null;
  momoQrUrl: string | null;
}

export function getPaymentOptions(): Promise<PaymentOptions> {
  return apiFetch<PaymentOptions>("/payment/options");
}

export function getOrderPayment(orderCode: string, phone: string): Promise<OrderPaymentInfo> {
  const sp = new URLSearchParams({
    orderCode: orderCode.trim().toUpperCase(),
    phone: phone.trim().replace(/[\s.-]/g, ""),
  });
  return apiFetch<OrderPaymentInfo>(`/orders/payment?${sp.toString()}`);
}

// =============================================================================
// Chat với shop
// =============================================================================

export interface ChatMessage {
  id: number;
  sender: "CUSTOMER" | "STAFF";
  body: string;
  createdAt: string;
}

export interface ChatConversation {
  token: string;
  name: string;
  phone: string;
  status: "OPEN" | "CLOSED";
  unread: number;
  messages: ChatMessage[];
}

export function startChat(body: {
  name?: string;
  phone?: string;
  message: string;
  pageUrl?: string;
}): Promise<ChatConversation> {
  return apiFetch<ChatConversation>("/chat/conversations", {
    method: "POST",
    body: JSON.stringify(body),
    auth: true,
  });
}

export function getChat(token: string, after?: number): Promise<ChatConversation> {
  const q = after ? `?after=${after}` : "";
  return apiFetch<ChatConversation>(`/chat/conversations/${encodeURIComponent(token)}${q}`);
}

export function getChatUnread(token: string): Promise<{ unread: number }> {
  return apiFetch<{ unread: number }>(`/chat/conversations/${encodeURIComponent(token)}/unread`);
}

export function sendChat(token: string, body: string): Promise<ChatConversation> {
  return apiFetch<ChatConversation>(`/chat/conversations/${encodeURIComponent(token)}/messages`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export function getMyChat(): Promise<ChatConversation | null> {
  return apiFetch<ChatConversation | null>("/me/chat", { auth: true });
}

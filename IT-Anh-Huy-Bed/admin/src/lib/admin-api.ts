import type {
  AdminCustomerDto,
  AdminProductDetailDto,
  AdminVariantDto,
  ApiResponse,
  AuditLog,
  AuthPrincipal,
  AuthTokenResponse,
  BalanceDto,
  Branch,
  Category,
  CategoryUpsertRequest,
  CreateCustomerGroupRequest,
  CreateFulfillmentRequest,
  CreateMovementRequest,
  CustomerGroup,
  FulfillmentDto,
  FulfillmentStatus,
  InventoryMovement,
  LoginRequest,
  MovementType,
  OrderDetailDto,
  OrderStatus,
  OrderSummaryDto,
  PageResponse,
  PaymentStatus,
  ProblemDetail,
  ProductImageCreateRequest,
  ProductImageDto,
  ProductUpsertRequest,
  UpdateCustomerRequest,
  UpdateFulfillmentStatusRequest,
  VariantUpsertRequest,
  Warehouse,
} from "./types";

// NEXT_PUBLIC_API_URL có thể là đường dẫn tương đối ("/api/v1", chạy thử trên laptop qua Wi-Fi):
// trình duyệt gọi qua chính cổng admin, phía máy chủ dùng API_INTERNAL_URL.
const API_BASE =
  (typeof window === "undefined" ? process.env.API_INTERNAL_URL : undefined) ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:8080/api/v1";

export const ADMIN_TOKEN_STORAGE_KEY = "anhhuy_admin_token";

export class AdminApiError extends Error {
  status: number;
  detail: string;
  fieldErrors?: Record<string, string>;
  errorType?: string;

  constructor(
    status: number,
    detail: string,
    fieldErrors?: Record<string, string>,
    errorType?: string
  ) {
    super(detail);
    this.name = "AdminApiError";
    this.status = status;
    this.detail = detail;
    this.fieldErrors = fieldErrors;
    this.errorType = errorType;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function clearStoredToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    qs.set(key, String(value));
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
}

async function parseErrorResponse(res: Response): Promise<AdminApiError> {
  let detail = `Yêu cầu thất bại (HTTP ${res.status})`;
  let fieldErrors: Record<string, string> | undefined;
  let errorType: string | undefined;

  try {
    const body = (await res.json()) as ProblemDetail & { message?: string };
    if (body.detail) {
      detail = body.detail;
    } else if (body.message) {
      detail = body.message;
    } else if (body.title) {
      detail = body.title;
    }
    if (body.errors && typeof body.errors === "object") {
      fieldErrors = body.errors;
    }
    if (body.type) {
      errorType = body.type;
    }
  } catch {
    if (res.status === 401) {
      detail = "Phiên đăng nhập hết hạn hoặc thông tin xác thực không hợp lệ.";
    } else if (res.status === 403) {
      detail = "Bạn không có quyền thực hiện thao tác này.";
    } else if (res.status === 409) {
      detail = "Dữ liệu bị trùng lặp hoặc xung đột với hệ thống.";
    } else if (res.status === 423) {
      detail = "Tài khoản đang bị tạm khóa do nhập sai mật khẩu quá số lần cho phép.";
    }
  }

  return new AdminApiError(res.status, detail, fieldErrors, errorType);
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/admin/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
      if (!res.ok) {
        clearStoredToken();
        return null;
      }
      const payload = (await res.json()) as ApiResponse<AuthTokenResponse>;
      if (payload?.data?.accessToken) {
        setStoredToken(payload.data.accessToken);
        return payload.data.accessToken;
      }
      clearStoredToken();
      return null;
    } catch {
      clearStoredToken();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function adminFetch<T>(
  path: string,
  init?: RequestInit & { skipAuthRefresh?: boolean }
): Promise<T> {
  const { skipAuthRefresh, ...fetchInit } = init ?? {};

  const doRequest = (token: string | null) => {
    const headers = new Headers(fetchInit.headers);
    if (!headers.has("Content-Type") && !(fetchInit.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(`${API_BASE}${path}`, {
      ...fetchInit,
      credentials: "include",
      headers,
      cache: "no-store",
    });
  };

  let res: Response;
  try {
    res = await doRequest(getStoredToken());
  } catch {
    throw new AdminApiError(
      0,
      "Không thể kết nối tới máy chủ Backend. Vui lòng kiểm tra máy chủ API (:8080) và mạng."
    );
  }

  const isAuthEndpoint =
    path.startsWith("/auth/admin/login") || path.startsWith("/auth/admin/refresh");

  if (res.status === 401 && !skipAuthRefresh && !isAuthEndpoint) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await doRequest(newToken);
    } else {
      clearStoredToken();
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
      throw await parseErrorResponse(res);
    }
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  if (!text) {
    return undefined as T;
  }

  const payload = JSON.parse(text) as ApiResponse<T>;
  return payload.data;
}

export const adminApi = {
  // ==================== AUTH ====================
  login: async (body: LoginRequest): Promise<AuthTokenResponse> => {
    const data = await adminFetch<AuthTokenResponse>("/auth/admin/login", {
      method: "POST",
      body: JSON.stringify(body),
      skipAuthRefresh: true,
    });
    if (data?.accessToken) {
      setStoredToken(data.accessToken);
    }
    return data;
  },

  refresh: async (): Promise<AuthTokenResponse> => {
    const data = await adminFetch<AuthTokenResponse>("/auth/admin/refresh", {
      method: "POST",
      skipAuthRefresh: true,
    });
    if (data?.accessToken) {
      setStoredToken(data.accessToken);
    }
    return data;
  },

  logout: async (): Promise<void> => {
    try {
      await adminFetch<string>("/auth/admin/logout", {
        method: "POST",
        skipAuthRefresh: true,
      });
    } finally {
      clearStoredToken();
    }
  },

  me: (): Promise<AuthPrincipal> => adminFetch<AuthPrincipal>("/auth/admin/me"),

  // ==================== CATEGORIES ====================
  listCategories: (): Promise<Category[]> =>
    adminFetch<Category[]>("/admin/categories"),

  createCategory: (body: CategoryUpsertRequest): Promise<Category> =>
    adminFetch<Category>("/admin/categories", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateCategory: (id: number, body: CategoryUpsertRequest): Promise<Category> =>
    adminFetch<Category>(`/admin/categories/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  deleteCategory: (id: number): Promise<void> =>
    adminFetch<void>(`/admin/categories/${id}`, {
      method: "DELETE",
    }),

  // ==================== PRODUCTS / VARIANTS / IMAGES ====================
  listProducts: (params?: {
    q?: string;
    categoryId?: number;
    status?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<AdminProductDetailDto>> =>
    adminFetch<PageResponse<AdminProductDetailDto>>(
      `/admin/products${buildQuery({
        q: params?.q,
        categoryId: params?.categoryId,
        status: params?.status,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      })}`
    ),

  getProduct: (id: number): Promise<AdminProductDetailDto> =>
    adminFetch<AdminProductDetailDto>(`/admin/products/${id}`),

  createProduct: (body: ProductUpsertRequest): Promise<AdminProductDetailDto> =>
    adminFetch<AdminProductDetailDto>("/admin/products", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateProduct: (
    id: number,
    body: ProductUpsertRequest
  ): Promise<AdminProductDetailDto> =>
    adminFetch<AdminProductDetailDto>(`/admin/products/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  archiveProduct: (id: number): Promise<void> =>
    adminFetch<void>(`/admin/products/${id}`, {
      method: "DELETE",
    }),

  createVariant: (
    productId: number,
    body: VariantUpsertRequest
  ): Promise<AdminVariantDto> =>
    adminFetch<AdminVariantDto>(`/admin/products/${productId}/variants`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateVariant: (
    productId: number,
    variantId: number,
    body: VariantUpsertRequest
  ): Promise<AdminVariantDto> =>
    adminFetch<AdminVariantDto>(
      `/admin/products/${productId}/variants/${variantId}`,
      {
        method: "PUT",
        body: JSON.stringify(body),
      }
    ),

  deactivateVariant: (productId: number, variantId: number): Promise<void> =>
    adminFetch<void>(`/admin/products/${productId}/variants/${variantId}`, {
      method: "DELETE",
    }),

  addProductImage: (
    productId: number,
    body: ProductImageCreateRequest
  ): Promise<ProductImageDto> =>
    adminFetch<ProductImageDto>(`/admin/products/${productId}/images`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  deleteProductImage: (productId: number, imageId: number): Promise<void> =>
    adminFetch<void>(`/admin/products/${productId}/images/${imageId}`, {
      method: "DELETE",
    }),

  // ==================== INVENTORY ====================
  listBranches: (): Promise<Branch[]> => adminFetch<Branch[]>("/admin/branches"),

  listWarehouses: (branchId?: number): Promise<Warehouse[]> =>
    adminFetch<Warehouse[]>(
      `/admin/warehouses${buildQuery({ branchId })}`
    ),

  listInventoryBalances: (params?: {
    branchId?: number;
    warehouseId?: number;
    variantId?: number;
    lowStockOnly?: boolean;
    threshold?: number;
    page?: number;
    size?: number;
  }): Promise<PageResponse<BalanceDto>> =>
    adminFetch<PageResponse<BalanceDto>>(
      `/admin/inventory/balances${buildQuery({
        branchId: params?.branchId,
        warehouseId: params?.warehouseId,
        variantId: params?.variantId,
        lowStockOnly: params?.lowStockOnly,
        threshold: params?.threshold,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      })}`
    ),

  listInventoryMovements: (params?: {
    warehouseId?: number;
    variantId?: number;
    movementType?: MovementType;
    page?: number;
    size?: number;
  }): Promise<PageResponse<InventoryMovement>> =>
    adminFetch<PageResponse<InventoryMovement>>(
      `/admin/inventory/movements${buildQuery({
        warehouseId: params?.warehouseId,
        variantId: params?.variantId,
        movementType: params?.movementType,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      })}`
    ),

  recordInventoryMovement: (body: CreateMovementRequest): Promise<BalanceDto> =>
    adminFetch<BalanceDto>("/admin/inventory/movements", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // ==================== ORDERS & FULFILLMENTS ====================
  listOrders: (params?: {
    q?: string;
    orderStatus?: OrderStatus;
    paymentStatus?: PaymentStatus;
    fulfillmentStatus?: FulfillmentStatus;
    fromDate?: string;
    toDate?: string;
    tab?: string;
    channel?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<OrderSummaryDto>> =>
    adminFetch<PageResponse<OrderSummaryDto>>(
      `/admin/orders${buildQuery({
        q: params?.q,
        orderStatus: params?.orderStatus,
        paymentStatus: params?.paymentStatus,
        fulfillmentStatus: params?.fulfillmentStatus,
        fromDate: params?.fromDate,
        toDate: params?.toDate,
        tab: params?.tab,
        channel: params?.channel,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      })}`
    ),

  orderTabCounts: (): Promise<Record<string, number>> => adminFetch<Record<string, number>>("/admin/orders/tab-counts"),

  getOrder: (id: number): Promise<OrderDetailDto> =>
    adminFetch<OrderDetailDto>(`/admin/orders/${id}`),

  updateOrderStatus: (id: number, status: OrderStatus, note?: string): Promise<OrderDetailDto> =>
    adminFetch<OrderDetailDto>(`/admin/orders/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, note }),
    }),

  createFulfillment: (
    orderId: number,
    body: CreateFulfillmentRequest
  ): Promise<FulfillmentDto> =>
    adminFetch<FulfillmentDto>(`/admin/orders/${orderId}/fulfillments`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateFulfillmentStatus: (
    _orderId: number,
    fulfillmentId: number,
    body: UpdateFulfillmentStatusRequest
  ): Promise<FulfillmentDto> =>
    adminFetch<FulfillmentDto>(
      `/admin/fulfillments/${fulfillmentId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(body),
      }
    ),

  // ==================== CUSTOMERS & GROUPS ====================
  listCustomers: (params?: {
    q?: string;
    groupId?: number;
    status?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<AdminCustomerDto>> =>
    adminFetch<PageResponse<AdminCustomerDto>>(
      `/admin/customers${buildQuery({
        q: params?.q,
        groupId: params?.groupId,
        status: params?.status,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      })}`
    ),

  getCustomer: (id: number): Promise<AdminCustomerDto> =>
    adminFetch<AdminCustomerDto>(`/admin/customers/${id}`),

  updateCustomer: (
    id: number,
    body: UpdateCustomerRequest
  ): Promise<AdminCustomerDto> =>
    adminFetch<AdminCustomerDto>(`/admin/customers/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  listCustomerOrders: (
    customerId: number,
    params?: { page?: number; size?: number }
  ): Promise<PageResponse<OrderSummaryDto>> =>
    adminFetch<PageResponse<OrderSummaryDto>>(
      `/admin/customers/${customerId}/orders${buildQuery({
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      })}`
    ),

  listCustomerGroups: (): Promise<CustomerGroup[]> =>
    adminFetch<CustomerGroup[]>("/admin/customer-groups"),

  createCustomerGroup: (body: CreateCustomerGroupRequest): Promise<CustomerGroup> =>
    adminFetch<CustomerGroup>("/admin/customer-groups", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // ==================== AUDIT LOGS ====================
  listAuditLogs: (params?: {
    entityType?: string;
    action?: string;
    actorId?: number;
    page?: number;
    size?: number;
  }): Promise<PageResponse<AuditLog>> =>
    adminFetch<PageResponse<AuditLog>>(
      `/admin/audit-logs${buildQuery({
        entityType: params?.entityType,
        action: params?.action,
        actorId: params?.actorId,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      })}`
    ),
};

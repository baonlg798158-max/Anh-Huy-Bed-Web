# Session Checkpoint — Ánh Huy Bed (`d:\IT-anhhuy\anh-huy-bed`)

> Cập nhật: 2026-12-14 | Quy tắc mặc định: `ponytail` (full) + `zero-background-token-guard` (hỏi xác nhận trước khi chạy lệnh hoặc tiếp tục tác vụ).

## 1. Trạng thái hiện tại (Weeks 1–4 hoàn thành)
- **Database & Contracts**: `V1`, `V2`, `V3` Flyway migrations + `R__seed_dev_data.sql` + `contracts/openapi-v1.yaml` + `docs/contracts/webhooks-and-notifications.md`.
- **Backend (`backend/`)**:
  - `mvn -B test`: **PASS 22/22** (`CatalogServiceTest`, `FulfillmentStateMachineTest`, `InventoryServiceTest`, `OrderOwnershipAndLookupTest`, `JwtAndPrincipalTest`).
  - Modules hoàn chỉnh cho Tuần 1–4: `auth` (JWT + `HttpOnly` refresh cookie + RBAC + `AuditLog`), `catalog` (Public/Admin CRUD + slug/SKU duplicate 409), `inventory` (Branches/Warehouses/Balances + `PESSIMISTIC_WRITE` chống tồn âm + Movements), `crm` (Customers/Groups/Addresses + `/me/*` owner-scoped), `order` (Admin filter + `/me/orders` + `/orders/lookup`), `fulfillment` (State machine + `ManualCarrierAdapter` + `webhook_inbox` idempotent), `returns` (Read API), `notification` (Logging adapter với `PiiMaskingUtil`).
- **Storefront (`storefront/`)**:
  - `npm run typecheck` + `npm run build`: **PASS 9/9 routes** (`/`, `/san-pham`, `/san-pham/[slug]`, `/dang-nhap`, `/dang-ky`, `/tai-khoan`, `/tai-khoan/don-hang`, `/tra-cuu-don-hang`).
- **Admin (`admin/`)**:
  - `npm run typecheck` + `npm run build`: **PASS 12/12 routes** (`/login`, `/`, `/catalog/categories`, `/catalog/products`, `/catalog/products/new`, `/catalog/products/[id]`, `/inventory`, `/orders`, `/orders/[id]`, `/customers`, `/customers/[id]`, `/settings/audit-logs`).

## 2. Chưa thực hiện / Điểm cần lưu ý
- **GitHub**: Commit hiện tại trên `origin/main` mới dừng ở khung Phase 1 (`1038932`); code Tuần 1–4 ở local **chưa commit/push**.
- **Runtime DB**: Chưa chạy `docker compose -f docker-compose.dev.yml up -d` và `mvn spring-boot:run` để kiểm chứng Flyway `V1`–`V3` + Hibernate `ddl-auto: validate` trên PostgreSQL 16 thật.
- **Phạm vi còn lại (Tuần 5+ / Phase 3–6)**: Giỏ hàng & Quote server-side, Checkout tạo đơn thật + thanh toán VietQR/VNPay/MoMo + IPN webhook, Nhập mua hàng/NCC/Chuyển kho/Kiểm kê, Hoàn tiền, Sổ quỹ/Báo cáo, CMS & Deploy.

## 3. Lệnh kiểm tra / tiếp tục gợi ý (chờ user xác nhận)
- Push Tuần 1–4 lên `main`: `git status` -> `git add -A` -> `git commit` -> `git push origin main`
- Chạy thử local với Postgres: `docker compose -f docker-compose.dev.yml up -d` -> `mvn spring-boot:run`

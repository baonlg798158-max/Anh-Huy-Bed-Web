# ÁNH HUY BED — Website bán hàng + Trang quản trị + API

Tên miền: **suckhoegiacngu-anhhuy.com** · Chủ cửa hàng: `anhhuythebeadshop@gmail.com`

| Thư mục | Là gì | Chạy local |
|---|---|---|
| `storefront/` | Website bán hàng cho khách (Next.js 15) | http://localhost:3000 |
| `admin/` | Trang quản trị cho chủ và nhân viên (Next.js 15) | http://localhost:3001 |
| `backend/` | API + nghiệp vụ (Java 21, Spring Boot 3.4, PostgreSQL, Flyway) | http://localhost:8080 |
| `local/` | Script chạy thử trên laptop Windows | |
| `docs/deploy/DEPLOY.md` | Hướng dẫn đưa lên Internet (Vercel + VPS + Cloudflare R2) | |
| `docs/deploy/HUONG-DAN-VPS-1-MAY.md` | Phương án tiết kiệm: website + admin + API + DB trên 1 VPS (Docker Compose + Caddy), không cần Vercel | |

---

## 1. Chạy thử trên laptop (Windows)

**Cần cài sẵn:** Java 21+, Node.js 20+, PostgreSQL đang chạy ở `localhost:5432` với
database `anhhuy_bed`, user `anhhuy_user`, mật khẩu `anhhuy_dev_pass`.

1. Copy `local\local.env.example` thành `local\local.env` (file này không được đưa lên GitHub).
   Đổi `BOOTSTRAP_ADMIN_PASSWORD` thành mật khẩu của anh.
2. Bấm đúp **`local\start-local.bat`**. Lần đầu mất 5–10 phút để cài thư viện và build, các lần sau khoảng 30 giây.
   Bảng dữ liệu tự tạo (Flyway), không cần tạo tay.
3. Mở:
   - Website: http://localhost:3000
   - Admin: http://localhost:3001 — đăng nhập bằng `anhhuythebeadshop@gmail.com` + mật khẩu `BOOTSTRAP_ADMIN_PASSWORD`.
4. Dừng: bấm đúp `local\stop-local.bat`. Log lỗi nằm ở `local\backend.log`, `local\admin.log`, `local\storefront.log`.

Chi tiết: [`local/HUONG-DAN-CHAY-LOCAL.md`](local/HUONG-DAN-CHAY-LOCAL.md).

**Nên thử sau khi chạy:**
- Admin › Cài đặt chung: điền tên, số điện thoại, địa chỉ cửa hàng (hiện ở chân trang, nút Gọi/Zalo trên điện thoại) và tải ảnh **banner trang chủ** (tối đa 6, có hiệu ứng 3D).
- Admin › Cài đặt chung › **Phối cảnh phòng ngủ**: tải ảnh phòng đã phối, tìm sản phẩm rồi bấm lên ảnh để đặt ghim số. Trang chủ hiện vòng xoay 3D; khách bấm vào để xem từng món, chọn kích thước và "Thêm cả bộ vào giỏ" (giá trọn bộ do máy chủ tính, khuyến mãi combo tự áp).
- Admin › Danh mục: thêm danh mục + ảnh danh mục (hiện thành ô ảnh 3D ở trang chủ và menu danh mục).
- Admin › Sản phẩm: thêm sản phẩm, biến thể (kích thước 1m2/1m4/1m6/1m8/2m2 × 2m, màu, độ dày, chất liệu), ảnh, giá.
- Website: thêm vào giỏ → đặt hàng → admin nhận đơn (email đơn mới nếu đã điền `SMTP_PASSWORD` là mật khẩu ứng dụng Gmail).
- Website: Tra cứu đơn hàng, Tra cứu bảo hành.

Chạy từng phần bằng tay (không dùng script): `backend` → `mvn spring-boot:run`; `storefront` và `admin` → `npm ci && npm run dev`.

---

## 2. Khi deploy: cần điền link / khóa ở đâu

Anh tự mua VPS và deploy theo [`docs/deploy/DEPLOY.md`](docs/deploy/DEPLOY.md). Dưới đây là **tất cả chỗ cần điền đường link hoặc khóa**:

### 2.1 Trên VPS (backend + PostgreSQL) — file `.env` ở thư mục gốc
Copy `.env.prod.example` → `.env`, rồi điền:

| Biến | Điền gì |
|---|---|
| `API_DOMAIN` | `api.suckhoegiacngu-anhhuy.com` |
| `STOREFRONT_DOMAIN` | `suckhoegiacngu-anhhuy.com` |
| `ADMIN_DOMAIN` | `admin.suckhoegiacngu-anhhuy.com` |
| `ACME_EMAIL` | Email nhận thông báo chứng chỉ HTTPS |
| `POSTGRES_PASSWORD`, `JWT_SECRET`, `APP_CARRIER_MANUAL_WEBHOOK_SECRET` | Chuỗi ngẫu nhiên: `openssl rand -base64 48` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Lấy từ Cloudflare › R2 › Manage API tokens |
| `R2_BUCKET`, `R2_BACKUP_BUCKET` | `anhhuy-media`, `anhhuy-backups` |
| `R2_PUBLIC_BASE_URL` | `https://media.suckhoegiacngu-anhhuy.com` |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | Gmail + mật khẩu ứng dụng (https://myaccount.google.com/apppasswords) |
| `OWNER_EMAIL` | `anhhuythebeadshop@gmail.com` |

Chạy: `docker compose -f docker-compose.prod.yml --env-file .env up -d --build`

### 2.2 Trên Vercel — mục Settings › Environment Variables
| Project (Root Directory) | Biến |
|---|---|
| `storefront` | `NEXT_PUBLIC_API_URL=https://api.suckhoegiacngu-anhhuy.com/api/v1`<br>`NEXT_PUBLIC_SITE_URL=https://suckhoegiacngu-anhhuy.com` |
| `admin` | `NEXT_PUBLIC_API_URL=https://api.suckhoegiacngu-anhhuy.com/api/v1` |

Biến `NEXT_PUBLIC_*` được đóng vào lúc build: đổi giá trị thì bấm **Redeploy**.

### 2.3 DNS (Mắt Bão hoặc Cloudflare)
`@` và `www` → Vercel (storefront) · `admin` → Vercel (admin) · `api` → IP VPS · `media` → bucket R2.
Bảng chi tiết: mục 3 trong [`docs/deploy/DEPLOY.md`](docs/deploy/DEPLOY.md).

### 2.4 Nếu đổi tên miền ảnh
Website chỉ hiển thị ảnh từ các địa chỉ khai báo trong `storefront/next.config.ts` (`images.remotePatterns`). Đổi tên miền ảnh thì sửa ở đó.

> Không bao giờ đưa `.env`, `local/local.env` hay file `.jar` lên GitHub (đã có trong `.gitignore`).

---

# Tài liệu kiến trúc (bản gốc)

# ÁNH HUY BED — Hệ Thống Thương Mại Điện Tử & Quản Trị Vận Hành Độc Lập

> **Tài liệu định hướng kiến trúc, khung toàn bộ file phát triển và lộ trình triển khai**  
> Nguồn thiết kế gốc: `UML_ThietKe_DocLap_SucKhoeGiacNgu_AnhHuy.docx` (Use Case · Class Diagram · Sequence Diagram · Đối chiếu 59 màn hình vận hành Sapo · Rà soát workspace).

---

## 1. Tầm Nhìn & Kết Luận Kiến Trúc Độc Lập

Dự án xây dựng nền tảng bán hàng **Mùng · Chăn · Ga · Gối · Nệm** (`suckhoegiacngu-anhhuy.com`) theo mô hình **tự làm chủ hoàn toàn dữ liệu và quy trình** (Independent Self-Owned Commerce & OMS/ERP):

- **Không phụ thuộc Haravan hay Sapo làm nguồn sự thật**: Catalog, SKU, bảng giá, tồn kho theo chi nhánh/lô, đơn hàng, thanh toán, đóng gói, giao vận, hoàn trả, sổ quỹ, công nợ và báo cáo đều lưu trong **PostgreSQL riêng** của dự án.
- **Tách 3 ranh giới triển khai rõ ràng**:
  1. `storefront/` — Website mua hàng độc lập cho khách (Next.js App Router).
  2. `admin/` — Ứng dụng quản trị vận hành độc lập cho Admin/Nhân viên (Next.js App Router, deploy host/port riêng, không dùng chung state với Storefront).
  3. `backend/` — Backend API trung tâm (Java 21 + Spring Boot 3.4 Modular Monolith) — **duy nhất** được kết nối PostgreSQL, Redis và Object Storage.
- **Tích hợp ngoài có ranh giới (Ports & Adapters)**: Cổng thanh toán (VietQR, VNPay, MoMo, COD), hãng vận chuyển (GHN, GHTK, ViettelPost...), thông báo (Email/SMS/Zalo/Telegram) chỉ giao tiếp với Backend qua Adapter; toàn bộ secret giữ ở server; mọi webhook đi qua `webhook_inbox` xác thực chữ ký + chống trùng lặp (`idempotency`).

```mermaid
flowchart LR
    Customer[Khách mua hàng] -->|HTTPS| SF[storefront/\nNext.js 15 Storefront]
    Staff[Admin / Nhân viên] -->|HTTPS| AD[admin/\nNext.js 15 Admin OMS/ERP]

    SF -->|HTTPS JSON /api/v1/*| BE[backend/\nSpring Boot 3.4 Modular Monolith\nAuth · RBAC · Nghiệp vụ · Adapter]
    AD -->|HTTPS JSON /api/v1/admin/*| BE

    BE -->|ACID SQL| DB[(PostgreSQL 16\nNguồn chuẩn dữ liệu)]
    BE -->|Rate Limit / Session / Cache| RD[(Redis 7)]
    BE -->|Ảnh SP / Chứng từ / Mẫu in| S3[(Object Storage\nMinIO / R2 / S3)]
    BE -->|Outbox / Đối soát / Thông báo| WK[Worker & Scheduler]

    BE <-->|Adapter + Signed Webhook| PAY[Payment API\nVietQR · VNPay · MoMo]
    BE <-->|Adapter + Signed Webhook| CAR[Carrier API\nGHN · GHTK · VTP]
    BE -->|Adapter| NTF[Notification API\nEmail · SMS · Telegram]
```

---

## 2. Nguyên Tắc Kỹ Thuật & Hệ Thống Skill Áp Dụng

Khung dự án này hợp nhất chuẩn mực từ toàn bộ bộ skill đã cài đặt:

| Trụ cột / Skill | Quy chuẩn áp dụng trực tiếp vào dự án |
| :--- | :--- |
| **Kiến trúc & Code (`aas-master-playbook`)** | **Modular Monolith** theo miền nghiệp vụ (`modules/{feature}/`), chỉ import chéo qua port/interface công khai; Frontend tách rõ `server-state` (TanStack Query / RSC) và `client-state` (Zustand/URL state); promote component vào `shared/` chỉ khi có consumer thứ 2. |
| **Kỷ luật Tối giản (`ponytail` / YAGNI)** | Không tách Microservices sớm, không tạo abstraction/wrapper thừa cho thứ chưa dùng. Chia rõ **MVP cốt lõi (Phase 1–3)** chạy bán hàng thật trước khi mở rộng **ERP/Kho/Tài chính/CMS (Phase 4–6)**. Mọi giải pháp rút gọn tạm thời bắt buộc ghi chú `// shortcut: <giới hạn>, <khi nào nâng cấp>`. |
| **Bảo mật (`OWASP Top 10:2025`)** | Zero Trust ở Backend: JWT access ngắn hạn + Refresh token trong `HttpOnly; Secure; SameSite` cookie + CSRF token; BCrypt(12); khóa tạm sau 5 lần sai; Rate limit theo IP/user bằng Redis; RBAC theo `Role` + `Permission` + `Branch`; xác thực webhook HMAC hằng thời gian; che SĐT/PII trong log; `AuditLog` bất biến cho mọi thao tác admin & export. |
| **UI/UX & Hệ thống Thiết kế (`ui-ux-pro-max`)** | Chuẩn 10 lớp ưu tiên: WCAG AA (4.5:1 text / 3:1 icon) → Touch target ≥ 44×44px → Performance (WebP/AVIF, CLS < 0.1) → SVG icon nhất quán (không dùng emoji làm icon) → Mobile-first → 3 tầng Design Tokens (`Primitive → Semantic → Component`) lưu tại `docs/design-system/MASTER.md` → GPU motion + `prefers-reduced-motion` → Form validation rõ lỗi tại trường. |
| **Thẩm mỹ Storefront (`design-taste-frontend`)** | Phân loại thương hiệu: **Product & Place** (`site-kind: other` — sản phẩm vật lý + showroom trải nghiệm nằm thử). Dẫn dắt bằng ảnh thật sản phẩm/phòng ngủ sắc nét, nền phẳng ấm, bố cục thoáng 1 section/màn hình, swatch màu đổi trực tiếp ảnh sản phẩm, micro-hover tinh tế (lift 2px, zoom 1.02–1.03), không nhồi shader/WebGL trang trí hay copy sáo rỗng kiểu AI. |
| **Kiểm chứng & Vận hành (`Evidence Before Claims`)** | TDD cho logic lõi (Quote/Pricing, State Machine đơn hàng, Inventory Movement chống tồn âm, Webhook Idempotency). CI tự động kiểm tra biên dịch, unit/integration test, Flyway migration và quét lỗ hổng trước khi merge. |

---

## 3. Đối Chiếu Workspace Hiện Tại (Tái Sử Dụng vs Viết Mới)

Trong thư mục `d:\IT-anhhuy` hiện có 2 codebase tham khảo và 1 bộ UML nguồn:

| Nguồn hiện có | Thực trạng qua rà soát | Quyết định cho dự án mới (`anh-huy-bed/`) |
| :--- | :--- | :--- |
| `bedding-ecommerce/` | Có khung Spring Boot 3.4 + Next.js 15, Flyway V1/V2. Tuy nhiên dùng HTTP Basic, tắt CSRF, chưa có RBAC, API cập nhật tồn kho mới trả `READY` chưa ghi DB, `/admin` nằm chung app với storefront và dùng mock state. | **Không dùng làm nền trực tiếp**. Chỉ tham khảo ý tưởng 5 nhóm sản phẩm, VietQR/VNPay/MoMo helper và luồng checkout 1 bước. |
| `sleep-shop/sleep-shop/` | Có cấu trúc module tốt, Docker Compose, Caddyfile, scripts `backup.sh`/`restore-test.sh`/`deploy.sh`, Redis rate-limit, và `docs/UC-MAPPING.md`. Tuy nhiên bị thiết kế xoay quanh **Haravan là nguồn sự thật**. | **Tái sử dụng chọn lọc**: Học tập hạ tầng Docker/Caddy/CI-CD/Scripts, cấu trúc Security cookie + Redis, và các module hậu mãi (Quiz chọn nệm, Bảo hành điện tử, Showroom booking, Loyalty). **Loại bỏ hoàn toàn** Haravan làm nguồn chuẩn. |
| `UML_ThietKe_DocLap_SucKhoeGiacNgu_AnhHuy.docx` | Chốt kiến trúc 3 ranh giới độc lập, 10 phân hệ vận hành từ 59 ảnh Sapo, Class Diagram lõi và 3 Sequence Diagram. | **Nguồn chân lý thiết kế (Source of Truth)** cho toàn bộ cây thư mục và lộ trình bên dưới. |

---

## 4. Khung Toàn Bộ Thư Mục & File Cần Phát Triển

Khuyến nghị khởi tạo dự án mới sạch sẽ trong thư mục `anh-huy-bed/` (monorepo có ranh giới deploy độc lập cho từng app):

```text
anh-huy-bed/
├── README.md                                  # Tài liệu tổng quan & hướng dẫn chạy nhanh
├── .env.example                               # Mẫu biến môi trường tổng (không commit .env thật)
├── .gitignore                                 # Ignore build artifacts, secrets, node_modules, target
├── docker-compose.dev.yml                     # PostgreSQL 16 + Redis 7 + MinIO (local S3) + Mailpit
├── docker-compose.prod.yml                    # Production stack: backend + storefront + admin + caddy + db + redis
│
├── contracts/                                 # Hợp đồng API trung tâm (Contract-first)
│   └── openapi-v1.yaml                        # OpenAPI 3.1 spec cho Public, Account, Admin & Webhook API
│
├── docs/                                      # Tài liệu kỹ thuật, thiết kế & vận hành
│   ├── architecture/
│   │   ├── ADR-001-independent-modular-monolith.md
│   │   ├── ADR-002-order-payment-fulfillment-states.md
│   │   └── ADR-003-inventory-ledger-and-idempotency.md
│   ├── design-system/
│   │   ├── MASTER.md                          # Design tokens 3 tầng (ui-ux-pro-max)
│   │   ├── storefront-guidelines.md           # Quy chuẩn ảnh thật, layout, typography (design-taste-frontend)
│   │   └── admin-guidelines.md                # Quy chuẩn bảng dữ liệu, mật độ, phím tắt quét mã
│   ├── domain/
│   │   ├── STATE-MACHINES.md                  # Bảng chuyển trạng thái Order / Payment / Shipment / Return
│   │   ├── RBAC-MATRIX.md                     # Ma trận Role × Permission × Branch
│   │   └── CHECKLIST-GOLIVE.md                # Checklist bảo mật, đối soát, backup, SEO, pháp lý
│   └── roadmap/
│       └── PHASES-AND-TEAM.md                 # Phân rã sprint & phân công nhóm Backend / Frontend / DevOps
│
├── infra/                                     # Hạ tầng triển khai & vận hành 24/7
│   ├── caddy/
│   │   └── Caddyfile                          # Reverse proxy tách 3 domain: storefront / admin / api
│   └── scripts/
│       ├── server-bootstrap.sh                # Cài Docker, UFW, fail2ban trên VPS Ubuntu
│       ├── deploy.sh                          # Deploy zero-downtime + healthcheck + auto rollback
│       ├── backup.sh                          # pg_dump mã hóa + đẩy offsite storage
│       └── restore-test.sh                    # Tự động kiểm thử khôi phục backup định kỳ
│
├── .github/
│   └── workflows/
│       ├── ci.yml                             # Build + Test Backend, Typecheck/Lint/Build Storefront & Admin, Secret Scan
│       └── deploy.yml                         # Deploy staging (develop) & production (main, cần approval)
│
├── backend/                                   # ==========================================================
│   │                                          # 1. BACKEND API TRUNG TÂM (Java 21 + Spring Boot 3.4)
│   │                                          # ==========================================================
│   ├── pom.xml                                # Spring Web, Security, Data JPA, Validation, Flyway, Redis, Actuator, Testcontainers
│   ├── Dockerfile                             # Multi-stage build (Maven -> Eclipse Temurin 21 JRE Alpine)
│   └── src/
│       ├── main/
│       │   ├── resources/
│       │   │   ├── application.yml            # Cấu hình chung, feature flags, upload limits, pagination
│       │   │   ├── application-dev.yml        # Profile dev (Swagger bật, seed data, mock payment/carrier)
│       │   │   ├── application-prod.yml       # Profile prod (Swagger tắt, strict cookie, JSON logging)
│       │   │   └── db/
│       │   │       ├── migration/             # Flyway migrations (Source of Truth cho PostgreSQL 16)
│       │   │       │   ├── V1__init_auth_rbac_branches_audit.sql       # branches, warehouses, staff_users, roles, permissions, audit_logs
│       │   │       │   ├── V2__init_catalog_pricing.sql                # categories, products, product_variants (SKU/barcode), product_media, price_lists
│       │   │       │   ├── V3__init_inventory_and_lots.sql             # inventory_balances, inventory_lots, inventory_movements, stock_reservations
│       │   │       │   ├── V4__init_customers_and_promotions.sql       # customers, customer_addresses, customer_groups, promotions, promotion_usages
│       │   │       │   ├── V5__init_carts_quotes_orders.sql            # carts, order_quotes, orders, order_lines (snapshot), order_status_history
│       │   │       │   ├── V6__init_payments_and_webhooks.sql          # payment_attempts, webhook_inbox (provider+event_id unique), outbox_events
│       │   │       │   ├── V7__init_fulfillment_shipments_returns.sql  # fulfillments, packages, shipments, return_requests, return_items, refunds
│       │   │       │   ├── V8__init_suppliers_and_purchasing.sql       # suppliers, purchase_orders, purchase_receipts, supplier_returns, stock_transfers
│       │   │       │   ├── V9__init_finance_cashbook_debt.sql          # cashbook_entries, debt_ledger (khách hàng & NCC)
│       │   │       │   └── V10__init_cms_aftercare_settings.sql        # cms_pages, menus, banners, reviews, warranties, showroom_bookings, print_templates, system_settings, metafields
│       │   │       └── dev/
│       │   │           └── R__seed_dev_data.sql                    # Dữ liệu mẫu 5 nhóm Mùng/Chăn/Ga/Gối/Nệm, chi nhánh, voucher (chỉ chạy profile dev)
│       │   └── java/com/anhhuybed/
│       │       ├── AnhHuyBedApplication.java
│       │       │
│       │       ├── common/                    # Kernel dùng chung (chỉ chứa thứ thực sự đa module dùng)
│       │       │   ├── config/
│       │       │   │   ├── SecurityConfig.java                     # Tách filter chain: Public / Account / Admin / Webhook
│       │       │   │   ├── CorsConfig.java                         # Whitelist đúng domain storefront & admin
│       │       │   │   ├── RedisRateLimitFilter.java               # Rate limit login, checkout, lookup, webhook
│       │       │   │   ├── OpenApiConfig.java                      # Cấu hình OpenAPI / Swagger (chỉ dev)
│       │       │   │   └── StorageConfig.java                      # Client S3/MinIO cho upload ảnh & chứng từ
│       │       │   ├── web/
│       │       │   │   ├── ApiResponse.java                        # Envelope chuẩn + traceId
│       │       │   │   ├── PageResponse.java                       # Phân trang chuẩn
│       │       │   │   ├── GlobalExceptionHandler.java             # RFC 7807 ProblemDetail, không lộ stack trace
│       │       │   │   └── IdempotencyKeyFilter.java               # Kiểm tra header Idempotency-Key cho POST tạo đơn/refund
│       │       │   ├── security/
│       │       │   │   ├── JwtTokenProvider.java                   # Access JWT + Refresh cookie HttpOnly
│       │       │   │   ├── CurrentUser.java                        # Principal chứa userId, role, permissions, branchIds
│       │       │   │   ├── RequirePermission.java                  # Annotation kiểm tra quyền + phạm vi chi nhánh
│       │       │   │   └── PiiMaskingUtil.java                     # Che SĐT/email trước khi ghi log
│       │       │   └── domain/
│       │       │       ├── BaseEntity.java                         # id (UUIDv7/TSID), createdAt, updatedAt, version (@Version)
│       │       │       └── Money.java                              # Giá trị tiền VND (long, không dùng float/double)
│       │       │
│       │       └── modules/                   # 12 Module nghiệp vụ độc lập (Feature-Module Architecture)
│       │           ├── auth/                  # Đăng nhập Khách & Nhân viên, RBAC, Session, AuditLog
│       │           │   ├── api/               # AuthController, AdminStaffController, AdminRoleController, AdminAuditController
│       │           │   ├── application/       # AuthService, RbacService, AuditLogService
│       │           │   ├── domain/            # StaffUser, Role, Permission, RefreshToken, AuditLog
│       │           │   └── infrastructure/    # Repositories
│       │           │
│       │           ├── catalog/               # Danh mục, Sản phẩm, Biến thể/SKU/Barcode, Bảng giá, Import/Export
│       │           │   ├── api/               # PublicCatalogController, AdminProductController, AdminPriceListController
│       │           │   ├── application/       # CatalogQueryService, ProductCommandService, PriceResolutionService, CatalogImportExportService
│       │           │   ├── domain/            # Category, Product, ProductVariant, ProductMedia, PriceList, ProductSpec
│       │           │   └── infrastructure/    # Repositories + Specification lọc đa chiều & tìm kiếm không dấu
│       │           │
│       │           ├── inventory/             # Tồn kho theo chi nhánh/vị trí/lô-HSD, Movement, Giữ chỗ, Kiểm kê, Chuyển kho
│       │           │   ├── api/               # AdminInventoryController, AdminStockTransferController
│       │           │   ├── application/       # InventoryLedgerService (chống tồn âm trong transaction), StockReservationService, StocktakeService
│       │           │   ├── domain/            # InventoryBalance, InventoryLot, InventoryMovement, StockReservation, StockTransfer
│       │           │   └── infrastructure/    # Repositories (pessimistic/optimistic lock)
│       │           │
│       │           ├── purchasing/            # Nhà cung cấp, Đặt mua hàng (PO), Nhận hàng, Trả NCC, Giá vốn
│       │           │   ├── api/               # AdminSupplierController, AdminPurchaseOrderController
│       │           │   ├── application/       # SupplierService, PurchaseOrderService, GoodsReceiptService
│       │           │   ├── domain/            # Supplier, PurchaseOrder, PurchaseOrderLine, GoodsReceipt, SupplierReturn
│       │           │   └── infrastructure/    # Repositories
│       │           │
│       │           ├── cart/                  # Giỏ hàng (guest session & member), Báo giá (Quote có thời hạn)
│       │           │   ├── api/               # CartController, QuoteController
│       │           │   ├── application/       # CartService, QuoteCalculationService (tính giá, phí giao, voucher server-side)
│       │           │   ├── domain/            # Cart, CartItem, OrderQuote
│       │           │   └── infrastructure/    # Repositories
│       │           │
│       │           ├── order/                 # Đặt hàng 1 bước/2 bước, Tra cứu đơn, State Machine đơn hàng, Lịch sử
│       │           │   ├── api/               # PublicOrderController, CustomerOrderController, AdminOrderController
│       │           │   ├── application/       # OrderCreationService, OrderStateMachine, OrderLookupService, AdminOrderService
│       │           │   ├── domain/            # Order, OrderLine (snapshot giá/SKU/thuế), OrderStatus, OrderEvent
│       │           │   └── infrastructure/    # Repositories
│       │           │
│       │           ├── payment/               # Thanh toán tách biệt OrderStatus, Adapter VietQR/VNPay/MoMo/COD, Webhook Inbox
│       │           │   ├── api/               # PaymentController, PaymentWebhookController
│       │           │   ├── application/       # PaymentOrchestrator (gọi cổng ngoài transaction DB), WebhookProcessor (idempotent)
│       │           │   ├── domain/            # PaymentAttempt, PaymentStatus, WebhookInboxEvent
│       │           │   └── infrastructure/    # PaymentGatewayPort + VietQrAdapter, VnPayAdapter, MoMoAdapter, CodAdapter
│       │           │
│       │           ├── fulfillment/           # Soạn hàng, Quét mã SKU/vận đơn, Đóng gói, Bàn giao, Giao vận & Carrier Webhook
│       │           │   ├── api/               # AdminFulfillmentController, CarrierWebhookController
│       │           │   ├── application/       # PickingPackingService, ShipmentService, CarrierWebhookService
│       │           │   ├── domain/            # Fulfillment, Package, Shipment, ShipmentStatus
│       │           │   └── infrastructure/    # CarrierGatewayPort + ManualCarrierAdapter, GhnAdapter, GhtkAdapter
│       │           │
│       │           ├── returns/               # Hoàn hàng (quét đơn hoàn, nhận/nhập kho hay không nhập kho) & Hoàn tiền (Refund)
│       │           │   ├── api/               # CustomerReturnController, AdminReturnController
│       │           │   ├── application/       # ReturnRequestService, ReturnInspectionService, RefundService
│       │           │   ├── domain/            # ReturnRequest, ReturnItem, ReturnStatus, RefundRecord
│       │           │   └── infrastructure/    # Repositories
│       │           │
│       │           ├── crm/                   # Hồ sơ khách hàng, Nhóm khách thủ công/tự động, Consent, Khuyến mại/Voucher
│       │           │   ├── api/               # PublicPromotionController, AdminCustomerController, AdminPromotionController
│       │           │   ├── application/       # CustomerService, CustomerSegmentationService, PromotionEngineService
│       │           │   ├── domain/            # Customer, CustomerGroup, CustomerAddress, Promotion, PromotionRule
│       │           │   └── infrastructure/    # Repositories
│       │           │
│       │           ├── finance/               # Sổ quỹ thu/chi/chuyển quỹ, Công nợ khách & NCC, Báo cáo & Export có audit
│       │           │   ├── api/               # AdminCashbookController, AdminDebtController, AdminReportController
│       │           │   ├── application/       # CashbookService, DebtLedgerService, ReportQueryService, ReportExportService
│       │           │   ├── domain/            # CashbookEntry, DebtTransaction
│       │           │   └── infrastructure/    # Repositories + Read-only SQL projections tối ưu (không SELECT *)
│       │           │
│       │           ├── cms/                   # Nội dung website (Banner, Menu, Bài viết, 7 trang chính sách, SEO), Hậu mãi & Cấu hình
│       │           │   ├── api/               # PublicCmsController, PublicAftercareController, AdminCmsController, AdminSettingsController
│       │           │   ├── application/       # CmsService, ReviewService, WarrantyService, ShowroomBookingService, SleepQuizService, SettingsService
│       │           │   ├── domain/            # CmsPage, Banner, Review, WarrantyCard, ShowroomBooking, Branch, PrintTemplate, SystemSetting, Metafield
│       │           │   └── infrastructure/    # Repositories
│       │           │
│       │           └── notification/          # Outbox Worker, Gửi Email/SMS/Telegram/Zalo bất đồng bộ có retry
│       │               ├── application/       # OutboxRelayWorker, NotificationDispatcher
│       │               ├── domain/            # OutboxEvent, NotificationTemplate
│       │               └── infrastructure/    # EmailAdapter, SmsAdapter, TelegramAdapter
│       │
│       └── test/java/com/anhhuybed/           # TDD & Verification Suite
│           ├── modules/order/OrderCreationAndStateMachineTest.java
│           ├── modules/inventory/InventoryNoNegativeStockConcurrencyTest.java
│           ├── modules/payment/PaymentWebhookIdempotencyTest.java
│           ├── modules/crm/PromotionValidationTest.java
│           └── security/AdminRbacAuthorizationIntegrationTest.java
│
├── storefront/                                # ==========================================================
│   │                                          # 2. WEBSITE MUA HÀNG ĐỘC LẬP (Next.js 15 + TypeScript + Tailwind)
│   │                                          # ==========================================================
│   ├── package.json                           # next, react, tailwindcss, @tanstack/react-query, zustand, zod, lucide-react
│   ├── next.config.ts                         # Image domains (WebP/AVIF), security headers
│   ├── tsconfig.json                          # strict: true
│   ├── .env.example                           # NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SITE_URL
│   ├── Dockerfile
│   ├── public/
│   │   └── images/                            # Ảnh thật sản phẩm, showroom, chất liệu (WebP chuẩn tỷ lệ 4:3 / 1:1)
│   └── src/
│       ├── styles/
│       │   ├── tokens.css                     # 3-layer Design Tokens (Primitive -> Semantic -> Component)
│       │   └── globals.css                    # Base typography (16px+, line-height 1.5), reduced-motion, focus-visible
│       ├── lib/
│       │   ├── api-client.ts                  # Typed fetch wrapper gọi backend /api/v1/* (kèm Idempotency-Key & error normalization)
│       │   ├── format.ts                      # Định dạng tiền VND, ngày giờ VN
│       │   └── seo.ts                         # Metadata & JSON-LD (Product, Organization, Breadcrumb)
│       ├── stores/
│       │   └── cart-store.ts                  # Client cart state đồng bộ với Backend Quote API
│       ├── components/
│       │   ├── layout/                        # Header, MegaMenu, SearchBox (không dấu), Footer (thông tin DN + 7 chính sách), FloatingContact
│       │   ├── ui/                            # Button, Input, Badge, Drawer, Modal, Skeleton (chuẩn a11y + 44px touch target)
│       │   ├── catalog/                       # ProductCard (swatch đổi ảnh thật), FilterPanel, LayerDiagram (cấu trúc tầng nệm), CompareBar
│       │   └── checkout/                      # CartDrawer, FreeshipProgress, VoucherInput, PaymentMethodPicker, VietQrModal
│       └── app/
│           ├── layout.tsx                     # Root layout, fonts, QueryProvider, JSON-LD
│           ├── page.tsx                       # Trang chủ (Hero ảnh thật, 5 nhóm sản phẩm, Bộ sưu tập, Showroom, Cam kết)
│           ├── sitemap.ts                     # Dynamic sitemap từ Backend catalog/pages
│           ├── robots.ts                      # Chặn index ở staging (ALLOW_INDEX=false)
│           ├── san-pham/
│           │   ├── page.tsx                   # Danh sách + lọc đa chiều (danh mục, kích thước 1m6/1m8/2m2, chất liệu, độ cứng, giá)
│           │   └── [slug]/page.tsx            # Chi tiết sản phẩm (PDP), chọn SKU, xem tồn theo chi nhánh, cấu trúc tầng nệm, đánh giá
│           ├── gio-hang/page.tsx              # Giỏ hàng đầy đủ + tính Quote realtime từ Backend
│           ├── thanh-toan/page.tsx            # Checkout Guest hoặc Hội viên, địa chỉ, phí giao, voucher, 4 kênh thanh toán
│           ├── dat-hang-thanh-cong/[code]/page.tsx  # Xác nhận đơn + QR thanh toán / trạng thái PaymentStatus
│           ├── tra-cuu-don-hang/page.tsx      # Tra cứu bằng Mã đơn + SĐT (xác minh 2 trường)
│           ├── tai-khoan/
│           │   ├── page.tsx                   # Hồ sơ, sổ địa chỉ, consent
│           │   ├── don-hang/page.tsx          # Lịch sử đơn hàng & yêu cầu hoàn/đổi trả
│           │   └── bao-hanh/page.tsx          # Bảo hành điện tử & theo dõi ngủ thử
│           ├── trac-nghiem-chon-nem/page.tsx  # Quiz tư vấn chọn nệm phù hợp
│           ├── so-sanh/page.tsx               # So sánh 2–4 sản phẩm
│           ├── showroom/page.tsx              # Danh sách showroom & đặt lịch nằm thử
│           └── chinh-sach/[slug]/page.tsx     # 7 trang chính sách & bài viết CMS
│
└── admin/                                     # ==========================================================
    │                                          # 3. ỨNG DỤNG QUẢN TRỊ ĐỘC LẬP (Next.js 15 + TypeScript + Tailwind)
    │                                          # ==========================================================
    ├── package.json                           # next, react, tailwindcss, @tanstack/react-query, @tanstack/react-table, recharts, zod, lucide-react
    ├── next.config.ts                         # noindex mặc định, strict CSP & security headers
    ├── tsconfig.json                          # strict: true
    ├── .env.example                           # NEXT_PUBLIC_API_URL
    ├── Dockerfile
    └── src/
        ├── styles/
        │   ├── tokens.css                     # Semantic tokens cho Admin (tương phản cao, mật độ dữ liệu tối ưu)
        │   └── globals.css
        ├── lib/
        │   ├── admin-api.ts                   # Typed fetch wrapper (cookie credentials + CSRF header + auto refresh)
        │   ├── permissions.ts                 # Helper ẩn/hiện UI theo permission (chỉ UX; Backend luôn là cổng chặn thật)
        │   └── barcode.ts                     # Parser luồng quét mã vạch (SKU / mã đơn / mã vận đơn)
        ├── components/
        │   ├── layout/                        # AdminSidebar (nhóm theo 10 phân hệ), Topbar (chọn Chi nhánh), PermissionGuard
        │   ├── data-table/                    # DataTable server-side pagination/filter/sort + Export trigger
        │   ├── forms/                         # FormField, CurrencyInput, MediaUploader, PrintPreviewModal
        │   └── charts/                        # RevenueChart, OrderStatusChart, InventoryHealthChart
        └── app/
            ├── layout.tsx                     # Root layout Admin
            ├── login/page.tsx                 # Đăng nhập Admin/Staff (rate-limited, lockout feedback)
            └── (dashboard)/                   # Protected layout (yêu cầu session hợp lệ)
                ├── layout.tsx                 # Sidebar + Branch switcher + Breadcrumb
                ├── page.tsx                   # 1. Dashboard: KPI doanh thu/đơn/thanh toán/giao vận theo ngày & chi nhánh, hoạt động gần đây
                ├── orders/
                │   ├── page.tsx               # 2. Danh sách đơn hàng, lọc đa trạng thái (OrderStatus & PaymentStatus)
                │   ├── new/page.tsx           # Tạo đơn tại quầy / qua điện thoại (tính giá từ Backend)
                │   └── [id]/page.tsx          # Chi tiết đơn, đối soát thanh toán, timeline thao tác, in phiếu
                ├── fulfillment/
                │   ├── page.tsx               # 3. Hàng đợi soạn hàng & đóng gói
                │   ├── scan/page.tsx          # Quét mã đơn/SKU/vận đơn, tạo gói hàng, bàn giao hãng vận chuyển
                │   └── shipments/page.tsx     # Quản lý vận đơn, tracking, phí giao, đối soát COD
                ├── returns/
                │   ├── page.tsx               # 4. Danh sách đơn hoàn & yêu cầu đổi trả
                │   └── [id]/page.tsx          # Quét nhận hoàn, quyết định nhập kho / không nhập kho, tạo Refund
                ├── catalog/
                │   ├── products/page.tsx      # 5. Danh sách sản phẩm & biến thể SKU, Import/Export file
                │   ├── products/[id]/page.tsx # Thêm/sửa sản phẩm, SKU, barcode, ảnh, tầng nệm, metafield
                │   ├── categories/page.tsx    # Quản lý cây danh mục
                │   └── price-lists/page.tsx   # Bảng giá theo chi nhánh / nhóm khách / kênh bán
                ├── inventory/
                │   ├── page.tsx               # 6. Tồn kho theo chi nhánh, vị trí, lô/HSD, cảnh báo sắp hết
                │   ├── movements/page.tsx     # Sổ biến động kho (nhập/giữ/xuất/chuyển/kiểm kê/hoàn)
                │   ├── transfers/page.tsx     # Phiếu chuyển kho giữa các chi nhánh
                │   └── stocktake/page.tsx     # Kiểm kê & xử lý chênh lệch
                ├── purchasing/
                │   ├── suppliers/page.tsx     # 7. Danh sách Nhà cung cấp & công nợ NCC
                │   ├── orders/page.tsx        # Đơn đặt mua hàng (PO)
                │   └── receipts/page.tsx      # Phiếu nhận hàng nhập kho & trả NCC
                ├── customers/
                │   ├── page.tsx               # 8. Hồ sơ khách hàng, lịch sử mua, consent
                │   └── groups/page.tsx        # Nhóm khách hàng thủ công / tự động
                ├── promotions/
                │   └── page.tsx               # Mã giảm giá & chương trình khuyến mại (giới hạn, điều kiện, kênh)
                ├── finance/
                │   ├── cashbook/page.tsx      # 9. Sổ quỹ thu / chi / chuyển quỹ
                │   ├── debt/page.tsx          # Công nợ khách hàng & nhà cung cấp
                │   └── reports/page.tsx       # Báo cáo doanh thu, lợi nhuận, hàng hoàn, kho, thanh toán (export có audit)
                ├── cms/
                │   ├── pages/page.tsx         # 10a. Quản lý bài viết, 7 trang chính sách, SEO, banner, menu
                │   ├── reviews/page.tsx       # Duyệt đánh giá khách hàng
                │   └── bookings/page.tsx      # Lịch hẹn nằm thử showroom & bảo hành
                └── settings/
                    ├── store/page.tsx         # 10b. Thông tin cửa hàng, chi nhánh, kho, thuế, kênh bán
                    ├── staff-roles/page.tsx   # Quản lý nhân viên, Role & Permission theo chi nhánh
                    ├── payments-shipping/page.tsx # Cấu hình cổng thanh toán, hãng vận chuyển, quy tắc phí giao & hoàn hàng
                    ├── templates/page.tsx     # Mẫu in (hóa đơn, phiếu giao, tem SKU) & mẫu thông báo Email/SMS
                    └── audit-logs/page.tsx    # Nhật ký thao tác hệ thống (AuditLog) & Webhook Inbox lỗi
```

---

## 5. Quy Tắc Bất Biến Của Miền Nghiệp Vụ (Domain Invariants)

Bắt buộc tuân thủ tuyệt đối khi viết code (khớp với Class Diagram và 3 Sequence Diagrams trong tài liệu UML):

1. **Tách biệt hoàn toàn 4 trục trạng thái**:
   - `OrderStatus`: `DRAFT` → `PENDING_CONFIRMATION` → `CONFIRMED` → `PROCESSING` → `COMPLETED` | `CANCELLED`
   - `PaymentStatus`: `UNPAID` → `PENDING` → `PARTIALLY_PAID` → `PAID` → `PARTIALLY_REFUNDED` | `REFUNDED` | `FAILED`
   - `FulfillmentStatus` / `ShipmentStatus`: `UNFULFILLED` → `PICKING` → `PACKED` → `HANDED_OVER` → `IN_TRANSIT` → `DELIVERED` | `RETURNING` | `RETURNED`
   - `ReturnStatus`: `REQUESTED` → `RECEIVED` → `INSPECTED` → `RESTOCKED` | `DISCARDED` → `REFUNDED` | `CLOSED`
   - *Hệ quả*: Đơn COD đang giao (`IN_TRANSIT`) vẫn có `PaymentStatus = UNPAID`. Thanh toán thành công (`PAID`) không tự chuyển đơn sang `COMPLETED`.
2. **Đặt hàng 2 bước & Server-side Truth**:
   - `POST /api/v1/orders/quote` tính giá, khuyến mại, phí giao và giữ chỗ ngắn hạn (`StockReservation`).
   - `POST /api/v1/orders` bắt buộc có `Idempotency-Key`, tính lại toàn bộ giá ở server, chụp snapshot vào `order_lines` (`sku`, `product_name`, `unit_price`, `discount_amount`, `tax_amount`) và commit đơn trong `@Transactional`.
   - **Gọi cổng thanh toán (VNPay/MoMo/VietQR API) luôn nằm NGOÀI transaction DB** để không giữ connection/lock DB khi mạng ngoài chậm.
3. **Tồn kho dạng Sổ Cái (Inventory Ledger) — Chống tồn âm**:
   - Mọi thay đổi tồn kho phải tạo một bản ghi `inventory_movements` có nguồn gốc (`PURCHASE_RECEIPT`, `RESERVE`, `FULFILL_OUT`, `TRANSFER_IN/OUT`, `STOCKTAKE_ADJUST`, `RETURN_RESTOCK`).
   - Cập nhật `inventory_balances` trong transaction với khóa chống tranh chấp (`SELECT ... FOR UPDATE` hoặc optimistic locking `@Version`), chặn bán vượt tồn khả dụng (`available = on_hand - reserved`).
4. **Webhook Idempotent & Xác thực chữ ký**:
   - Mọi callback từ Payment/Carrier phải xác thực chữ ký HMAC (so sánh constant-time), kiểm tra `merchant_id`, `order_code`, `amount`.
   - Ghi vào `webhook_inbox` với ràng buộc `UNIQUE(provider, event_id)`. Event đã xử lý sẽ trả HTTP 200 ngay mà không cập nhật lặp trạng thái hay ghi sổ quỹ 2 lần.
5. **Kiểm soát quyền & Audit ở Backend**:
   - Mọi endpoint `/api/v1/admin/**` kiểm tra quyền `Permission` + phạm vi `branchId` tại Backend.
   - Mọi thao tác nhạy cảm (đổi trạng thái đơn, điều chỉnh kho, hoàn tiền, đổi giá, phân quyền, xuất báo cáo) ghi `audit_logs` (`actor_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `ip`, `created_at`).

---

## 6. Hợp Đồng API Mục Tiêu (`/api/v1`)

| Nhóm | Method & Endpoint chính | Quyền & Ràng buộc |
| :--- | :--- | :--- |
| **Public Catalog** | `GET /api/v1/categories`, `/products`, `/products/{slug}`, `/search`, `/cms/pages/{slug}` | Public; chỉ trả dữ liệu công khai, tối ưu cache/index. |
| **Checkout** | `POST /api/v1/orders/quote`, `POST /api/v1/orders`, `GET /api/v1/orders/lookup?code=&phone=` | Public/Member; `Idempotency-Key` bắt buộc khi tạo đơn; tra đơn bắt buộc khớp Mã đơn + SĐT. |
| **Account** | `POST /api/v1/auth/login`, `/refresh`, `/logout`; `GET /api/v1/me/orders`, `/me/warranties` | Cookie `HttpOnly` + CSRF; chỉ truy cập dữ liệu của chính user. |
| **Admin Orders** | `GET/POST /api/v1/admin/orders`, `PATCH /{id}/status`, `POST /{id}/fulfillments`, `POST /{id}/returns` | RBAC + Branch scope + `AuditLog`. |
| **Admin Catalog & Inventory** | `CRUD /api/v1/admin/products`, `/variants`, `/price-lists`, `/inventory/movements`, `/transfers`, `/stocktakes` | RBAC + chống tồn âm + optimistic lock. |
| **Admin Purchasing** | `CRUD /api/v1/admin/suppliers`, `/purchase-orders`, `/purchase-receipts`, `/supplier-returns` | RBAC + tách đặt mua / nhận kho / công nợ. |
| **Admin CRM & Promo** | `CRUD /api/v1/admin/customers`, `/customer-groups`, `/promotions` | RBAC + kiểm soát consent & giới hạn lượt dùng. |
| **Admin Finance & Reports** | `CRUD /api/v1/admin/cashbook`; `GET /api/v1/admin/debt`, `/reports/*`, `/reports/export` | Quyền tài chính riêng (STAFF thường không thấy lợi nhuận/export); export ghi `AuditLog`. |
| **Admin Settings** | `CRUD /api/v1/admin/branches`, `/staff`, `/roles`, `/templates`, `/settings`; `GET /audit-logs` | Chỉ `SUPER_ADMIN` / `ADMIN`. |
| **Webhooks** | `POST /api/v1/webhooks/payments/{provider}`, `POST /api/v1/webhooks/carriers/{provider}` | Xác thực chữ ký + `webhook_inbox` idempotency + rate limit. |

---

## 7. Lộ Trình Phát Triển 6 Phase (Hướng Đi Toàn Bộ Dự Án)

Áp dụng nguyên tắc **Ponytail (làm gọn lõi chạy được trước, mở rộng theo giá trị thực)**:

### Phase 1 — Nền tảng & 3 Ranh giới Độc lập (Tuần 1)
- **Mục tiêu**: Dựng monorepo `anh-huy-bed/` gồm `backend/`, `storefront/`, `admin/`, `docker-compose.dev.yml` (PostgreSQL 16 + Redis + MinIO), Flyway `V1`–`V2`, OpenAPI skeleton và CI workflow.
- **Tiêu chí hoàn thành (DoD)**: `storefront` (`:3000`) và `admin` (`:3001`) chạy hoàn toàn độc lập, gọi health/catalog API từ `backend` (`:8080`); không có secret nào trong Git.

### Phase 2 — Bảo mật Admin, RBAC & Design System (Tuần 2)
- **Mục tiêu**: Hoàn thiện `auth` (Login, BCrypt 12, JWT + HttpOnly refresh cookie, CSRF, rate limit, lockout 5 lần), `Role`/`Permission`/`Branch`, `AuditLog` và khởi tạo `docs/design-system/MASTER.md` + `tokens.css` cho cả 2 frontend.
- **Tiêu chí hoàn thành (DoD)**: Integration test chứng minh API `/api/v1/admin/**` trả `401/403` khi thiếu quyền hoặc truy cập sai chi nhánh; mọi thao tác quản trị đều có dòng `audit_logs`.

### Phase 3 — Core Commerce MVP: Catalog, Tồn kho lõi & Đặt hàng (Tuần 3–4)
- **Mục tiêu**:
  - Backend: CRUD sản phẩm/SKU/giá/tồn (`InventoryLedgerService` chống tồn âm), giỏ hàng, `Quote`, `Order` (snapshot `OrderLine`, `Idempotency-Key`), tách `OrderStatus`/`PaymentStatus`, tra cứu đơn.
  - Storefront: Trang chủ, lọc đa chiều, PDP (chọn size 1m6/1m8/2m2, màu đổi ảnh thật, cấu trúc tầng nệm), Giỏ hàng, Checkout Guest/Member, Tra cứu đơn.
  - Admin: Quản lý Sản phẩm/SKU, Tồn kho cơ bản, Danh sách & Chi tiết đơn hàng.
- **Tiêu chí hoàn thành (DoD)**: Đặt đơn thật end-to-end không bao giờ bán âm tồn (có test concurrency); giá đơn cũ không đổi khi admin sửa giá sản phẩm; Lighthouse Mobile ≥ 85.

### Phase 4 — Kho nâng cao, Mua hàng, Đóng gói, Giao vận & Hoàn trả (Tuần 5–6)
- **Mục tiêu**:
  - Backend + Admin: Quản lý lô/HSD, vị trí kho, chuyển kho, kiểm kê; Nhà cung cấp, PO, nhận hàng, trả NCC; Luồng quét mã soạn hàng/đóng gói/bàn giao; Luồng quét hoàn hàng (nhập kho/không nhập kho) & tạo Refund.
- **Tiêu chí hoàn thành (DoD)**: Mọi movement kho đối soát khớp 100% với số tồn hiện tại; quy trình quét mã đóng gói & hoàn hàng chạy mượt trên màn hình Admin.

### Phase 5 — Tích hợp Thanh toán, Hãng vận chuyển & Thông báo (Tuần 7)
- **Mục tiêu**:
  - Payment Adapters: COD, VietQR động, VNPay, MoMo + `PaymentWebhookController` + `webhook_inbox` idempotent.
  - Carrier Adapters: tạo vận đơn, nhận tracking webhook.
  - Outbox Worker: gửi Email/SMS/Telegram xác nhận đơn & cảnh báo lỗi đối soát.
- **Tiêu chí hoàn thành (DoD)**: Test gửi lặp cùng 1 webhook 5 lần chỉ cập nhật thanh toán đúng 1 lần; lỗi mạng cổng thanh toán không làm treo transaction DB và có cơ chế retry.

### Phase 6 — Phân hệ Mở rộng, Tài chính, CMS & Go-live (Tuần 8)
- **Mục tiêu**:
  - CRM (nhóm khách tự động/thủ công, consent), Khuyến mại nâng cao.
  - Tài chính: Sổ quỹ thu/chi/chuyển quỹ, Công nợ khách/NCC, Báo cáo doanh thu/lợi nhuận/kho/hoàn (export có audit).
  - CMS & Hậu mãi: 7 trang chính sách, SEO, bài viết, mẫu in hóa đơn/tem, Quiz chọn nệm, Bảo hành điện tử, Đặt lịch nằm thử showroom.
  - Triển khai production trên VPS + Cloudflare + Caddy + Backup/Restore test.
- **Tiêu chí hoàn thành (DoD)**: Hoàn tất 100% checklist go-live (đối soát doanh thu = 0 chênh lệch, restore backup thành công, quét bảo mật không còn lỗi High/Critical).

---

## 8. Phân Công Nhóm Đề Xuất (5–7 Thành Viên)

- **Backend Lead (1 người)**: Kiến trúc Modular Monolith, `SecurityConfig`/RBAC/`AuditLog`, Flyway migrations, `Idempotency`/`Outbox`, review PR.
- **Backend Commerce & Warehouse (2 người)**: Catalog/SKU/PriceList, Inventory Ledger, Purchasing, Order/Quote, Fulfillment & Returns.
- **Backend Integrations & Finance (1 người)**: Payment/Carrier/Notification Adapters, Webhook Inbox, Cashbook/Debt/Reports.
- **Frontend Storefront (1–2 người)**: Next.js `storefront/`, Design Tokens, ảnh thật WebP chuẩn `design-taste-frontend`, SEO/JSON-LD, Checkout & Hậu mãi.
- **Frontend Admin + QA/DevOps (1–2 người)**: Next.js `admin/` (10 phân hệ vận hành, bảng dữ liệu, luồng quét mã), Docker/Caddy/CI-CD, Test E2E & đối soát.

---

## 9. Quy Ước Bắt Đầu Code Ngay

1. **Chốt nghiệp vụ trước khi mở Phase 3**:
   - Chính sách bán âm tồn (mặc định: **chặn tuyệt đối**).
   - Chính sách hoàn tiền & nhập kho hoàn (tự động hay cần duyệt theo role).
   - Quy tắc tính doanh thu thuần & thuế VAT để báo cáo khớp kế toán.
   - Bắt buộc đăng nhập khi checkout hay cho phép Guest Checkout (mặc định: **cho phép Guest** theo UML).
2. **Quy tắc Git**: Nhánh `main` (production) ← `develop` (staging) ← `feat/<scope>-<name>`. Không commit `.env`, key cổng thanh toán hay dữ liệu khách hàng thật.
3. **Bước tiếp theo**: Khởi tạo khung thư mục `anh-huy-bed/` (Phase 1) với `docker-compose.dev.yml`, `contracts/openapi-v1.yaml`, cấu trúc `backend/`, `storefront/`, `admin/` và các file migration `V1`–`V2` đầu tiên.

---

## 10. Hướng Dẫn Chạy Môi Trường Phát Triển Cục Bộ (Local Dev)

1. **Khởi động PostgreSQL 16, Redis 7, MinIO và Mailpit:**
   ```powershell
   docker compose -f docker-compose.dev.yml up -d
   ```
2. **Chạy Backend (`http://localhost:8080/api/v1/health`):**
   ```powershell
   cd backend
   $env:SPRING_PROFILES_ACTIVE="dev"
   mvn spring-boot:run
   ```
3. **Chạy Storefront độc lập (`http://localhost:3000`):**
   ```powershell
   cd storefront
   Copy-Item .env.example .env.local
   npm install
   npm run dev
   ```
4. **Chạy Admin OMS/ERP độc lập (`http://localhost:3001`):**
   ```powershell
   cd admin
   Copy-Item .env.example .env.local
   npm install
   npm run dev
   ```

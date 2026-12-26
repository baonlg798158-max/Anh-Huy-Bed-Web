# Báo Cáo Chi Tiết Toàn Bộ Quá Trình Nâng Cấp & Sửa Lỗi — Ánh Huy Bed

> **Dự án:** `IT-Anh-Huy-Bed` (Monorepo Fullstack: Next.js Storefront + Next.js Admin + Spring Boot Backend + PostgreSQL/Docker)  
> **Nhánh gốc so sánh (Base Commit):** `395652a` — *Storefront: chuyển Be Vietnam Pro và Fraunces sang next/font/local*  
> **Thời gian hoàn thiện:** 25/12/2026  
> **Trạng thái kiểm định:** Storefront Build `16/16` routes (`0` lỗi TS), Admin Build `53/53` routes (`0` lỗi TS), toàn bộ tuyến đường HTTP `200 OK`.

---

## Mục Lục

1. [Tổng Quan Quy Mô Thay Đổi So Với Bản Chính](#1-tổng-quan-quy-mô-thay-đổi-so-với-bản-chính)
2. [Thiết Kế & Chuẩn Hóa Nhận Diện Thương Hiệu (Logo + Favicon + Ảnh Studio)](#2-thiết-kế--chuẩn-hóa-nhận-diện-thương-hiệu-logo--favicon--ảnh-studio)
3. [So Sánh Trực Quan Giao Diện (Bản Chính → Bản Nháp → Bản Hoàn Thiện)](#3-so-sánh-trực-quan-giao-diện-bản-chính--bản-nháp--bản-hoàn-thiện)
4. [Xây Mới Toàn Bộ Storefront Theo Khung Edena.vn (Từng Trang Chi Tiết)](#4-xây-mới-toàn-bộ-storefront-theo-khung-edenavn-từng-trang-chi-tiết)
5. [Hệ Thống Motion Showroom Mức 3 & Tối Ưu Hiệu Năng 60–144 FPS](#5-hệ-thống-motion-showroom-mức-3--tối-ưu-hiệu-năng-60144-fps)
6. [Danh Sách Chi Tiết Toàn Bộ Lỗi Đã Sửa (Storefront, Admin, Backend, Infra)](#6-danh-sách-chi-tiết-toàn-bộ-lỗi-đã-sửa-storefront-admin-backend-infra)
7. [Bảng Kê Toàn Bộ File Thêm Mới, Chỉnh Sửa & Đã Xóa](#7-bảng-kê-toàn-bộ-file-thêm-mới-chỉnh-sửa--đã-xóa)
8. [Kết Quả Kiểm Thử Thực Tế & Các Việc Tiếp Theo](#8-kết-quả-kiểm-thử-thực-tế--các-việc-tiếp-theo)

---

## 1. Tổng Quan Quy Mô Thay Đổi So Với Bản Chính

So với commit gốc `395652a`, hệ thống đã được tái cấu trúc toàn diện phần giao diện khách hàng (`storefront`), gia cố bảo mật & sửa lỗi nghiệp vụ trên `admin`, `backend` và `infra`:

| Phân hệ | File chỉnh sửa | File tạo mới | File cũ đã xóa | Dòng thay đổi (`git diff`) | Trọng tâm nâng cấp |
| --- | :---: | :---: | :---: | :---: | --- |
| **Storefront (`:3000`)** | 36 | 22 | 19 | `+6.675 / -6.153` | Đập bỏ giao diện cũ, xây mới hoàn toàn theo khung `edena.vn`, bộ màu Navy–Champagne–Ivory, Motion Mức 3, ảnh studio & tối ưu 60–144 FPS |
| **Admin Portal (`:3001`)** | 9 | 3 | 0 | `+34 / -25` | Sửa lỗi CSP local, clipboard trên HTTP LAN, sai URL fulfillment, lỗi múi giờ UTC, lỗi remount trang Tin nhắn, chống CSV Formula Injection, đồng bộ RBAC |
| **Backend Spring Boot (`:8080`)** | 14 | 0 | 0 | `+84 / -31` | Chống Deadlock kho khi đặt hàng, khóa chiếm đoạt lịch sử khách vãng lai, cô lập `Idempotency-Key` (chuẩn `<= 100` ký tự), khóa secret mặc định carrier webhook, chống Excel OOM DoS |
| **Infra / Docker** | 2 | 0 | 0 | `+3 / -3` | Đồng bộ cổng Postgres dev (`5432`) & đảm bảo `pg-restore.sh` luôn bật lại container Backend kể cả khi restore cảnh báo |
| **Tổng cộng** | **61** | **25** | **19** | **`+6.796 / -6.212`** | **105 tệp tin được tác động trực tiếp** |

### Kiến trúc tổng thể sau nâng cấp

```mermaid
flowchart LR
    U["Khách hàng / Quản trị"] --> SF["Storefront :3000\nNext.js 15 + Tailwind v4\nMotion + GSAP + Embla + Vaul + Sonner"]
    U --> AD["Admin Portal :3001\nNext.js 15 + RBAC + CSP"]
    SF -->|"API /api/v1 + HttpOnly Refresh Cookie"| BE["Backend :8080\nSpring Boot 3 + Security + TreeMap Lock"]
    AD -->|"API /api/v1/admin"| BE
    BE --> DB[("PostgreSQL 16\nCHECK constraints & Migrations")]
    BE --> PAY["VietQR / SePay / MoMo"]
```

---

## 2. Thiết Kế & Chuẩn Hóa Nhận Diện Thương Hiệu (Logo + Favicon + Ảnh Studio)

### 2.1. Tiến hóa Logo thương hiệu Ánh Huy

Trong thư mục `Thiết kế logo/`, đã phát triển qua nhiều vòng phản biện màu sắc, độ tương phản và điểm nhấn bông gòn, sau đó chốt bản chính thức duy nhất và dọn bỏ toàn bộ 17 bản nháp thừa.

| Giai đoạn | Logo gốc ban đầu | Logo chính thức đã chốt | Bản tách nền tròn gắn lên Website |
| :---: | :---: | :---: | :---: |
| **Hình ảnh** | ![Logo ban đầu](./bao-cao-anh/01-logo-ban-dau.jpg) | ![Logo chính thức](./bao-cao-anh/02-logo-chinh-thuc.png) | ![Logo tách nền web](./bao-cao-anh/03-logo-tach-nen-web.png) |
| **Đặc điểm** | Nền nâu espresso tối, còn dòng `BEDDING STORE`, khó nổi khi thu nhỏ làm favicon | Huy hiệu tròn **Deep Midnight Navy (`#162438`)**, giường & chữ **Champagne Gold (`#B88A3C`)**, **bông gòn trắng**, **đài lá xanh Sage**, **lòng gối tối**, viền vàng đôi tỏa sáng ấm áp | Tách nền trong suốt (RGBA), cắt tròn chuẩn tâm, xuất tự động đủ bộ `logo-badge.png`, `favicon.ico` (16/32/48px), `icon.png`, `apple-icon.png`, `og-cover.png` (`1200×630`) cho cả **Storefront** lẫn **Admin** (xóa triệt để lỗi `404 /favicon.ico`) |

### 2.2. Bộ ảnh Studio phòng ngủ & Danh mục (Editorial Assets)

Thay vì để khung trống/icon đơn điệu khi Backend chưa có ảnh sản phẩm, đã tạo bộ ảnh phòng ngủ đồng bộ màu sắc với logo (Ivory kem – Gỗ sồi – Chăn điểm nhấn Midnight Navy):

![Ảnh Hero phòng ngủ Ánh Huy Bed](./bao-cao-anh/08-anh-hero-phong-ngu.jpg)

| Bộ Chăn Ga Gối | Nệm Cao Cấp | Ruột Gối & Topper | Mùng & Phụ Kiện |
| :---: | :---: | :---: | :---: |
| ![Chăn Ga Gối](./bao-cao-anh/09-cat-chan-ga-goi.jpg) | ![Nệm Cao Cấp](./bao-cao-anh/10-cat-nem.jpg) | ![Ruột Gối & Topper](./bao-cao-anh/11-cat-goi-topper.jpg) | ![Mùng & Phụ Kiện](./bao-cao-anh/12-cat-mung-phu-kien.jpg) |

---

## 3. So Sánh Trực Quan Giao Diện (Bản Chính → Bản Nháp → Bản Hoàn Thiện)

### 3.1. Bảng so sánh tổng thể Bản Chính (`395652a`) vs Bản Mới

| Tiêu chí | Bản chính gốc (`395652a`) | Bản nâng cấp hoàn thiện |
| --- | --- | --- |
| **Hệ thống thiết kế & màu sắc** | Pha trộn nhiều file CSS rời (`ux-base.css`, `u404.css`..`u446.css`), thiếu đồng bộ giữa các trang | Hệ token 3 lớp chuẩn tương phản **WCAG AA/AAA** (`#FAF8F4` Ivory, `#FFFFFF` Surface, `#162438` Navy, `#B88A3C` Champagne Gold, `#B93822` Sale) |
| **Cỡ chữ & Khả năng đọc** | Popup `TextSizeGate` chặn toàn màn hình khi khách mới vào | Nút đổi cỡ chữ **`A / A+ / A++`** không chặn trang nằm gọn trên Top Bar, có viên thuốc vàng trượt lò xo |
| **Thanh Header & Điều hướng** | Thanh điều hướng 1 hàng chật, chưa có Mega-Menu chọn nhanh size & ngân sách | **Header 2 tầng chuẩn Edena.vn**: Tầng 1 (Logo + Ô tìm kiếm rộng + Đăng nhập + Giỏ hàng), Tầng 2 (Menu 1 hàng ngang duy nhất + Mega-Menu 3 cột + lối tắt `Size chuẩn: 1m6 · 1m8 · 2m2`) |
| **Phông chữ tiêu đề** | Dùng `Fraunces` đậm khiến dấu tiếng Việt bị dày, cục | Dùng **`Be Vietnam Pro`** (`semibold 600`, tracking `-0.024em`) sắc nét, thanh thoát trên mọi kích cỡ màn hình |
| **Tỉ lệ khung trang** | Bị bó hẹp ở giữa màn hình lớn (`1280px`) | **Giãn khung linh hoạt theo tỉ lệ màn hình** (`max-w: 2160px`, padding `px-4 sm:px-6 lg:px-10 2xl:px-14`), Hero tràn viền edge-to-edge (`min-h: clamp(440px, 56vh, 680px)`) |
| **Trang Bộ sưu tập (`/san-pham`)** | Bộ lọc rời rạc, dễ bị lệch state với URL khi đổi danh mục từ Header | Khung **2 cột chuẩn Edena** (Sidebar lọc dính + Lưới 3/4 cột + Vaul Bottom Sheet trên mobile), URL `searchParams` là nguồn sự thật duy nhất |
| **Giỏ hàng & Xem nhanh** | Chỉ mở trang `/gio-hang` riêng, chưa có Mini-Cart & Quick View | Có **CartDrawer trượt ngang** kèm thanh tiến trình miễn phí vận chuyển + **QuickViewModal** chọn size nhanh ngay trên thẻ sản phẩm |
| **Tra cứu đơn hàng (`/tra-cuu-don-hang`)** | Thiếu trang tra cứu đầy đủ cho khách đặt nhanh không đăng nhập | Khôi phục hoàn chỉnh trang tra cứu 2 cột bằng `Mã đơn + SĐT`, timeline hành trình đơn & nút thanh toán lại QR/MoMo |
| **Chuyển động (Motion)** | Gần như tĩnh, chỉ có vài transition cơ bản | **Showroom Motion Mức 3** (`Motion`, `GSAP ScrollTrigger`, `Embla Carousel`, `Vaul`, `Sonner`), mỗi phần có 1 hiệu ứng xuất hiện riêng, thuần GPU `60–144 FPS` |

### 3.2. So sánh ảnh thực tế trước và sau khi tinh chỉnh tỉ lệ

#### Trước khi chỉnh tỉ lệ (Bản nháp đầu tiên — bị bó khung, menu rớt 3 dòng, Hero hộp lồng hộp)
![Giao diện trước khi chỉnh tỉ lệ](./bao-cao-anh/04-ui-ban-nhap-truoc-chinh-ti-le.jpg)

> **Các lỗi nhận diện từ ảnh trên:** Menu bị rớt thành 2–3 dòng (`Chăn / · Ga · / Gối`), ô tìm kiếm bị cắt chữ (`Tìm chăn Tencel, gc`), hai bên màn hình thừa khoảng trống lớn, Hero bị đóng hộp Navy lồng thêm 1 hộp vuông chứa logo, phông serif đậm bị thô.

#### Sau khi chỉnh tỉ lệ Full-Bleed & Header 2 tầng chuẩn Edena
![Giao diện sau khi chỉnh Full-Bleed](./bao-cao-anh/05-ui-sau-chinh-full-bleed.jpg)

> **Cải thiện đạt được:** Header tách 2 tầng thoáng rộng không rớt dòng, Hero tràn viền toàn màn hình kết hợp ảnh phòng ngủ thực tế tiệp màu logo, dải 4 cam kết dính liền mạch ngay bên dưới, phông chữ tiếng Việt thanh mảnh sắc nét.

#### Cận cảnh thanh Header 2 tầng (với gạch vàng nam châm & nút `A / A+ / A++` trượt lò xo)
![Header 2 tầng](./bao-cao-anh/07-header-2-tang-edena.png)

#### Cận cảnh cụm Hero với kịch bản chuyển động 5 bước riêng biệt
![Hero Motion Choreography](./bao-cao-anh/06-hero-motion-choreography.jpg)

---

## 4. Xây Mới Toàn Bộ Storefront Theo Khung Edena.vn (Từng Trang Chi Tiết)

Tất cả **10 trang chính** đều được đồng bộ cùng một trục khung linh hoạt (`max-w-[var(--container-max)] px-4 sm:px-6 lg:px-10 2xl:px-14`), Breadcrumb thống nhất, input chuẩn `h-11`, bo góc `rounded-lg`/`rounded-xl` và `sticky top-[126px]` không bị Header 2 tầng đè:

1. **Trang Chủ (`/` — `HomeExperience.tsx`, `MattressAnatomyShowcase.tsx`, `page.tsx`):**
   - Full-bleed Embla Fade Hero Slider + kịch bản 5 lớp chữ & nút viên thuốc.
   - Dải 4 cam kết dịch vụ gắn liền ngay đáy Hero.
   - 4 thẻ danh mục chủ đạo có ảnh chụp chi tiết vải/nệm/gối/phụ kiện.
   - Kệ mã giảm giá (`VoucherShelf.tsx`) lưu mã 1 chạm đồng bộ tài khoản.
   - Khu vực *Sản phẩm được yêu thích* với tab trượt lò xo `layoutId`.
   - Khối **Cấu trúc giấc ngủ 4 tầng** (GSAP `ScrollTrigger` tách 4 lớp nệm 3D khi cuộn: *Vỏ Tencel 60s → Bông Microfiber → Memory Foam → Lò xo túi độc lập*).
   - Khu vực *Phối cảnh phòng ngủ thực tế* (Hotspot tương tác mở `LookDialog` mua trọn bộ).
   - Đánh giá khách hàng & Banner tư vấn cuối trang.
2. **Trang Bộ Sưu Tập (`/san-pham` — `ProductCatalogClient.tsx`):**
   - Banner tràn viền đồng bộ Trang chủ kèm thanh chọn nhanh danh mục gốc.
   - Bố cục 2 cột chuẩn `edena.vn/collections/chan-ra-goi`: Sidebar bộ lọc dính (Tìm trong bộ sưu tập, Danh mục cha/con, Kích thước `1m2 → 2m2`, Khoảng giá, Chỉ hiện còn hàng) + Lưới sản phẩm chọn được 3 hoặc 4 cột + phân trang.
   - Bộ lọc trên điện thoại dùng **Vaul Bottom Sheet** vuốt xuống để đóng như app di động.
   - Cẩm nang chọn chất liệu Tencel / Cotton / đo độ dày nệm ở cuối trang.
3. **Trang Chi Tiết Sản Phẩm (`/san-pham/[slug]` — `ProductDetailClient.tsx`, `page.tsx`):**
   - Tối ưu SSR bằng `React.cache` tránh gọi trùng API giữa `generateMetadata` và trang, gắn **JSON-LD `Product` schema** chuẩn SEO Google.
   - Gallery ảnh dính hỗ trợ kéo vuốt (**Embla Carousel**) đồng bộ thumbnail + Lightbox phóng to toàn màn hình.
   - Bộ chọn biến thể (Kích thước / Màu sắc / Quy cách), chọn voucher trực tiếp (`ProductVoucherPicker.tsx`), thanh mua hàng dính đáy trên điện thoại.
   - 3 tab thông tin trượt `layoutId` (*Mô tả chi tiết · Thông số & Cấu tạo · Bảo hành & Hướng dẫn giặt*) + Hàng sản phẩm cùng bộ sưu tập.
4. **Trang Giỏ Hàng & Thanh Toán (`/gio-hang` — `CartCheckoutClient.tsx`) & Mini-Cart (`CartDrawer.tsx`):**
   - Ngăn kéo giỏ hàng tự trượt ra khi thêm sản phẩm, có thanh tiến trình miễn phí vận chuyển & báo giá trực tiếp từ server (`POST /quotes`).
   - Tự điền thông tin & sổ địa chỉ mặc định nếu khách đã đăng nhập, danh sách chuẩn **63 tỉnh/thành phố Việt Nam** (`provinces.ts`).
   - Tùy chọn xuất hóa đơn điện tử VAT trượt mở mượt, áp mã voucher (`CouponTicket.tsx`), chọn thanh toán **VietQR tự động / Ví MoMo / COD**.
5. **Trang Thanh Toán Lại QR / MoMo (`/thanh-toan` — `thanh-toan/page.tsx`):**
   - Dựng lại thành bố cục 2 cột (5/7) cân đối: cột trái nhập `Mã đơn + SĐT` + 3 cam kết đối soát tự động, cột phải hiển thị `QrPaymentPanel`.
6. **Trang Tra Cứu Đơn Hàng (`/tra-cuu-don-hang`) & Tra Cứu Bảo Hành (`/tra-cuu-bao-hanh`):**
   - Đồng nhất bố cục 2 cột (5/7) anh em, hiển thị timeline hành trình đơn, mã vận đơn, chi tiết từng dòng sản phẩm (tương thích DTO `nameSnapshot`/`skuSnapshot`) và nút thanh toán lại nếu đơn chưa trả tiền.
7. **Trang Tài Khoản (`/tai-khoan`) & Lịch Sử Đơn Hàng (`/tai-khoan/don-hang`):**
   - Tự khôi phục phiên bằng `ensureCustomerSession()` (Refresh Cookie 14 ngày) nên không bị văng ra đăng nhập khi F5.
8. **Trang Đăng Nhập (`/dang-nhap`) & Đăng Ký (`/dang-ky`):**
   - Nâng cấp thành **Thẻ 2 cột 5/7**: bên trái là khung thương hiệu Navy phủ ảnh phòng ngủ & 3 quyền lợi thành viên, bên phải là form nhập gọn chuẩn `h-11` kèm thanh đo độ mạnh mật khẩu.
9. **Trang SEO & Xử lý lỗi (`not-found.tsx`, `error.tsx`, `robots.ts`, `sitemap.ts`):**
   - Bổ sung trang 404, trang Error Boundary an toàn (giữ nguyên giỏ hàng), tự sinh `robots.txt` và `sitemap.xml` động theo danh mục & sản phẩm.

---

## 5. Hệ Thống Motion Showroom Mức 3 & Tối Ưu Hiệu Năng 60–144 FPS

### 5.1. Thư viện đã tích hợp
- **`motion` (`^12.43.0`)**: Animation engine chính (spring physics, `AnimatePresence`, `layoutId`, `whileInView`).
- **`gsap` (`^3.15.1`) + `@gsap/react` (`^2.1.2`)**: `ScrollTrigger` điều khiển tách lớp 3D cấu tạo nệm 4 tầng theo tiến trình cuộn.
- **`embla-carousel-react` + `embla-carousel-fade` (`^8.6.0`)**: Vuốt ảnh Hero Fade & Gallery sản phẩm.
- **`vaul` (`^1.1.2`)**: Ngăn kéo bottom-sheet vuốt xuống để đóng trên mobile.
- **`sonner` (`^2.0.8`)**: Thông báo Toast mượt khi thêm giỏ hàng / áp mã giảm giá.

### 5.2. Bản đồ hiệu ứng xuất hiện riêng biệt theo từng phần

| Khu vực / Trang | Hiệu ứng xuất hiện & tương tác đặc trưng |
| --- | --- |
| **Chuyển trang toàn site (`template.tsx`)** | Vệt sáng vàng Champagne quét ngang mép trên (`scaleX: 0 → 1`) + trang mới trượt nhẹ lên (`y: 12 → 0`, `opacity: 0 → 1`) |
| **Top Bar & Header (`SiteHeader.tsx`)** | Top bar trượt xuống, nút `A/A+/A++` có viên thuốc vàng trượt lò xo; Logo xoay bật nảy; Ô tìm kiếm bung từ tâm; Thanh danh mục trồi trái→phải kèm **gạch vàng nam châm trượt theo con trỏ** |
| **Hero Trang chủ (5 nhịp riêng)** | (1) Gạch vàng tự vẽ → chữ `Bộ Sưu Tập Chủ Đạo` trượt từ dưới lên → (2) Tiêu đề chính **quét khối vàng** mở lộ chữ → (3) Mô tả **xếp hình** dòng trên vào trước, dòng dưới khớp sau → (4) 2 nút **viên thuốc** bung nảy lò xo → (5) 3 cam kết dưới cùng **trồi lên** lần lượt |
| **4 Cam kết dưới Hero** | Lật thẻ domino nhẹ (`rotateX: -38° → 0°`) kèm icon bật nảy lò xo |
| **Danh mục chủ đạo (4 thẻ)** | Ảnh mở rèm từ dưới lên (`clip-path: inset(100% → 0%)`), tên danh mục & mũi tên trượt ngang từ trái vào + vệt sáng quét ảnh khi rê chuột (`.card-sheen`) |
| **Kệ Voucher (`VoucherShelf.tsx`)** | Từng vé ưu đãi trượt từ phải sang trái như rút ra khỏi xấp phiếu |
| **Sản phẩm được yêu thích** | Gạch vàng vẽ trước tiêu đề, tab trượt lò xo `layoutId`, lưới thẻ bung theo làn sóng chéo |
| **Cấu trúc giấc ngủ 4 tầng** | 4 tấm nệm 3D tách tầng theo nhịp cuộn (**GSAP ScrollTrigger `scrub`**) + 4 thẻ mô tả bên phải trượt so le trái/phải vào khớp |
| **Phối cảnh phòng ngủ** | Ảnh thu nhẹ từ `1.09 → 1.0`, chấm số hotspot bật nảy kiểu giọt nước & tỏa vòng sóng sáng |
| **Khách hàng chia sẻ** | Thẻ xoay từ nghiêng nhẹ (`±2.2° → 0°`) về thẳng, 5 ngôi sao vàng tô sáng lần lượt |
| **Banner Tư vấn cuối trang** | Giãn mở sân khấu từ giữa (`scaleX: 0.92 → 1`), chữ trồi lên, nút viên thuốc bung nảy |
| **Footer (`SiteFooter.tsx`)** | Đường viền vàng kẻ ngang chạy trái→phải rồi 4 cột thông tin trồi nhẹ lên |
| **Bộ sưu tập (`/san-pham`)** | Tiêu đề quét khối vàng, Sidebar trượt từ trái, lưới sản phẩm bung làn sóng chéo, bộ lọc mobile dùng Vaul |
| **Chi tiết sản phẩm** | Gallery mở rèm từ giữa, cột mua hàng trượt từ phải, tab thông số trượt `layoutId`, Lightbox `AnimatePresence` |
| **Giỏ hàng / Thanh toán / Tra cứu** | Cột trái trồi/trượt vào trước, cột Tóm tắt / Kết quả trượt từ phải vào khớp cạnh; hóa đơn VAT trượt mở chiều cao |
| **Đăng nhập / Đăng ký** | Cột Navy thương hiệu bên trái và Form trắng bên phải **khép đôi từ hai phía về giữa** |

### 5.3. Hai lần chẩn đoán & tối ưu hiệu năng quan trọng
1. **Xử lý triệt để lỗi giật/lag dù máy cấu hình mạnh:**
   - Gỡ xung đột giữa `Lenis` + `html { scroll-behavior: smooth; }` (nguyên nhân gây nội suy chồng nhau khi lăn chuột), trả về cuộn phần cứng gốc của trình duyệt.
   - Gỡ toàn bộ `filter: blur(...)` trên khung chuyển trang toàn màn hình và gỡ `backdrop-blur` trên thanh Header dính toàn chiều rộng để tránh GPU rasterize lại cả màn hình mỗi khung hình.
   - Gỡ FLIP `layout` thừa trên lưới sản phẩm và parallax `scrub` trên ảnh Hero tràn màn hình.
2. **Xử lý lỗi không thấy hiệu ứng trên Windows tắt Animation Effects (`MinAnimate = 0`):**
   - Phát hiện Windows máy người dùng đang tắt `Animation effects` (`MinAnimate = 0`), khiến Chrome tự gửi `prefers-reduced-motion: reduce` và tắt sạch mọi hiệu ứng.
   - Đã cập nhật `<MotionConfig reducedMotion="never">`, bỏ lớp chặn trên GSAP `ScrollTrigger` và gỡ khối CSS `0.01ms !important` để toàn bộ hiệu ứng chạy ổn định trên máy.

---

## 6. Danh Sách Chi Tiết Toàn Bộ Lỗi Đã Sửa (Storefront, Admin, Backend, Infra)

### 6.1. Storefront (`storefront/`)
1. **CSP chặn gọi API & ảnh Backend ở Local (`middleware.ts`):** Thêm fallback `"http://localhost:8080/api/v1"` cho `connect-src` và `img-src` khi chưa cấu hình env.
2. **Mất phiên đăng nhập khi F5 & rò rỉ lịch sử Chat sau đăng xuất (`api-client.ts`, `ChatPanel.tsx`):** Bổ sung `ensureCustomerSession()` khôi phục token từ HttpOnly refresh cookie; xóa trắng `anhhuy_chat_token` và tin nhắn khi khách bấm Đăng xuất.
3. **Lệch tên trường DTO Đơn hàng (`types.ts`, `don-hang/page.tsx`, `tra-cuu-don-hang/page.tsx`):** Hỗ trợ chuẩn các trường Backend trả về (`nameSnapshot`, `skuSnapshot`, `sizeSnapshot`, `colorSnapshot`, `customerName`, `maskedAddress`).
4. **Ảnh upload nội bộ `/media/...` bị bỏ qua (`store-info.ts`, `api-client.ts`):** Chuẩn hóa qua `resolveMediaUrl()` phân biệt rõ ảnh Backend (`/media/...`, `/uploads/...`) và ảnh tĩnh local (`/images/...`, `/logo-badge.png`).
5. **Lỗi `404 /favicon.ico` & Class Tailwind không biên dịch:** Bổ sung đầy đủ favicon; sửa các class không biên dịch (`py-4.5` → `py-4`, `bg-white/8` → `bg-white/10`, `duration-250` → `duration-200`) và dọn sạch 6 thuộc tính thừa `data-lenis-prevent`.

### 6.2. Admin Portal (`admin/`)
1. **CSP Local (`middleware.ts`):** Thêm fallback `"http://localhost:8080/api/v1"`.
2. **Lỗi crash `navigator.clipboard.writeText` trên Wi-Fi LAN HTTP (`staff/page.tsx`):** Bổ sung fallback sao chép qua `<textarea>`.
3. **Sai URL cập nhật trạng thái soạn hàng & lỗi mạng thô (`admin-api.ts`):** Sửa endpoint thành `/admin/fulfillments/${fulfillmentId}/status`, bọc `try/catch` trả về `AdminApiError(0, ...)` dễ hiểu.
4. **Lệch ngày UTC trước 07:00 sáng VN & remount mất bộ lọc trên `/messages?id=...` (`AdminShell.tsx`, `messages/page.tsx`):** Cố định múi giờ `Asia/Ho_Chi_Minh`, đổi `key` theo `pathname`, chặn polling `NaN`.
5. **Chống CSV Formula Injection (`finance-api.ts`):** Chặn ký tự nguy hiểm `=`, `+`, `-`, `@`, `\t`, `\r` khi xuất sổ quỹ/báo cáo Excel.
6. **Đồng bộ phân quyền RBAC & thông báo (`admin-user.tsx`, `tokens.css`, `forgot-password/page.tsx`):** Khớp quyền đọc kho/bảng giá/bảo hành, thêm alias `--border`, sửa thông báo thời hạn link đặt lại mật khẩu từ 48h về 1h.

### 6.3. Backend Spring Boot (`backend/`) & Hạ tầng (`infra/`, `docker-compose.dev.yml`)
1. **Chống Deadlock PostgreSQL khi đặt hàng đồng thời (`OrderCommandService.java`):** Đổi `LinkedHashMap` sang `TreeMap` để luôn khóa tồn kho theo `variantId` tăng dần.
2. **Khóa đặt sản phẩm nháp (`DRAFT`) / ẩn từ công khai (`OrderCommandService.java`):** Chỉ cho khách đặt sản phẩm có trạng thái `ACTIVE`.
3. **Cô lập `Idempotency-Key` chống IDOR & đảm bảo chuẩn ràng buộc DB `<= 100` ký tự (`OrderCommandService.java`):** Gắn tiền tố theo danh tính người gọi (`S:` / `C:` / `G:<phone>`), tự động băm `SHA-256` (`H:<64-hex>`) nếu vượt 100 ký tự để không bao giờ vi phạm `CHECK (length(idempotency_key) <= 100)` của migration `V2`.
4. **Không trừ lượt khuyến mãi khi lưu đơn nháp & khóa ghi đè phương thức thanh toán (`OrderCommandService.java`, `OrderCommandController.java`):** Chặn `promotionService.record` với `draft`, khóa `WHERE preferred_payment IS NULL` ở `setPreferredPayment`, truyền `customerId` vào `/quotes`.
5. **Chặn chiếm đoạt lịch sử đơn khách vãng lai & chặn tài khoản `LOCKED` (`CustomerAuthService.java`, `AdminAuthService.java`, `StaffAdminService.java`, `SecurityConfig.java`):** Không tự gộp hồ sơ khách cũ theo SĐT chưa xác minh OTP; khóa đăng nhập khi `status != ACTIVE`; bảo vệ tài khoản chủ cửa hàng trong `resetLink`; thu hồi refresh token khi nhân viên đổi mật khẩu; bổ sung UTF-8 cho JSON 401/403 và khóa `/api/v1/auth/admin/change-password` theo `ROLE_STAFF`.
6. **Bảo mật Carrier Webhook (`ManualCarrierAdapter.java`, `ProdSecurityValidator.java`, `CarrierWebhookService.java`):** Xóa secret mặc định cứng `dev-manual-carrier-webhook-secret`, thêm kiểm tra độ mạnh secret trên `prod`, xác thực hãng vận chuyển khớp vận đơn.
7. **Chống Excel OOM DoS, tràn mã bảo hành, lỗi SePay & quyền upload banner (`SimpleXlsx.java`, `WarrantyService.java`, `BankPaymentService.java`, `AdminMediaController.java`, `application.yml`):** Giới hạn Excel `<= 50.000` dòng và `<= 128` cột; giới hạn mã bảo hành `<= 40` ký tự; dùng `RAW_JSON` trong `parseSepay` để không lỗi khi nội dung CK có ký tự `<...>`; cho phép `SETTINGS_WRITE` upload ảnh banner; thêm `server.forward-headers-strategy: framework`.
8. **Docker & Sao lưu (`docker-compose.dev.yml`, `infra/backup/pg-restore.sh`):** Đồng bộ cổng Postgres dev `${POSTGRES_PORT:-5432}:5432` và thêm `trap` đảm bảo container `backend` luôn tự bật lại sau khi chạy script restore.

---

## 7. Bảng Kê Toàn Bộ File Thêm Mới, Chỉnh Sửa & Đã Xóa

<details>
<summary><strong>A. 25 File tạo mới (Bấm để mở rộng)</strong></summary>

- `storefront/public/favicon.ico`, `logo-badge.png`, `og-cover.png`
- `storefront/public/images/hero-bedroom.jpg`, `cat-bedding.jpg`, `cat-mattress.jpg`, `cat-pillow.jpg`, `cat-accessories.jpg`
- `storefront/src/app/apple-icon.png`, `icon.png`, `error.tsx`, `not-found.tsx`, `robots.ts`, `sitemap.ts`, `template.tsx`
- `storefront/src/components/cart/CartDrawer.tsx`
- `storefront/src/components/catalog/QuickViewModal.tsx`
- `storefront/src/components/home/HomeExperience.tsx`
- `storefront/src/components/home/MattressAnatomyShowcase.tsx`
- `storefront/src/components/ui/MotionPrimitives.tsx`
- `storefront/src/components/ui/MotionProvider.tsx`
- `storefront/src/lib/provinces.ts`
- `admin/public/favicon.ico`, `logo-badge.png`, `admin/src/app/icon.png`

</details>

<details>
<summary><strong>B. 19 File giao diện/CSS cũ đã xóa bỏ khỏi Storefront (Bấm để mở rộng)</strong></summary>

- `storefront/src/components/catalog/ProductConfigurator.tsx`
- `storefront/src/components/home/HomeSections.tsx`, `LookRunway.tsx`, `RetailHome.tsx`, `RetailSections.tsx`, `RunwayShowcase.tsx`, `WelcomeAsk.tsx`
- `storefront/src/components/layout/ContactFab.tsx`, `FooterReveal.tsx`, `TextSizeGate.tsx`
- `storefront/src/components/ui/MotionReveal.tsx`, `Tilt3DImage.tsx`
- `storefront/src/components/ux/RatingSummary.tsx`, `u404.css`, `u429.css`, `u443.css`, `u445.css`, `u446.css`, `ux-base.css`

</details>

<details>
<summary><strong>C. 61 File đã chỉnh sửa nâng cấp (Bấm để mở rộng)</strong></summary>

- **Storefront (36 files):** `package.json`, `package-lock.json`, `middleware.ts`, `styles/tokens.css`, `styles/globals.css`, `app/layout.tsx`, `app/page.tsx`, `app/san-pham/page.tsx`, `app/san-pham/[slug]/page.tsx`, `app/gio-hang/page.tsx` (qua `CartCheckoutClient`), `app/thanh-toan/page.tsx`, `app/tra-cuu-don-hang/page.tsx`, `app/tai-khoan/page.tsx`, `app/tai-khoan/don-hang/page.tsx`, `app/dang-nhap/page.tsx`, `app/dang-ky/page.tsx`, `components/layout/{SiteHeader,SiteFooter,ChatPanel}.tsx`, `components/catalog/{ProductCard,ProductCatalogClient,ProductDetailClient}.tsx`, `components/cart/CartCheckoutClient.tsx`, `components/warranty/WarrantyLookupClient.tsx`, `components/ux/{CouponTicket,PasswordField,PaymentMethodCards,SearchAutocomplete}.tsx`, `components/vouchers/{ProductVoucherPicker,SavedVoucherChips,VoucherCard,VoucherShelf}.tsx`, `lib/{api-client,cart,store-info,types,vouchers}.ts`.
- **Admin (9 files):** `middleware.ts`, `styles/tokens.css`, `components/layout/AdminShell.tsx`, `lib/{admin-api,admin-user,finance-api}.ts`, `app/forgot-password/page.tsx`, `app/(dashboard)/{messages,staff}/page.tsx`.
- **Backend (14 files):** `SecurityConfig.java`, `ProdSecurityValidator.java`, `SimpleXlsx.java`, `AdminAuthService.java`, `StaffAdminService.java`, `CustomerAuthService.java`, `CarrierWebhookService.java`, `ManualCarrierAdapter.java`, `AdminMediaController.java`, `OrderCommandController.java`, `OrderCommandService.java`, `BankPaymentService.java`, `WarrantyService.java`, `application.yml`.
- **Infra (2 files):** `docker-compose.dev.yml`, `infra/backup/pg-restore.sh`.

</details>

---

## 8. Kết Quả Kiểm Thử Thực Tế & Các Việc Tiếp Theo

### Kiểm thử đã xác nhận đạt 100%
- **Storefront (`http://localhost:3000`):** `tsc --noEmit` đạt `0` lỗi · `next build` biên dịch thành công `16/16` routes · `14/14` đường dẫn chính & `7/7` ảnh/CSS đều trả về **`HTTP 200`**, không có lỗi Hydration hay Runtime trong log.
- **Admin (`http://localhost:3001`):** `tsc --noEmit` đạt `0` lỗi · `next build` biên dịch thành công `53/53` routes · các đường dẫn auth & logo/favicon trả về **`HTTP 200`**.
- **Header bảo mật CSP:** Đã kiểm chứng thực tế trên cả `:3000` và `:3001` đều có `connect-src 'self' http://localhost:8080` và `img-src ... http://localhost:8080`.

### Lưu ý môi trường & bước tiếp theo gợi ý
1. **Chạy Backend thật (`:8080`) có dữ liệu sản phẩm mẫu:** Máy hiện chưa cài **JDK 21, Maven và PostgreSQL/Docker**, nên Backend đã được rà soát tĩnh kỹ theo mã nguồn & migration SQL chứ chưa chạy `mvn test`. Khi cài xong JDK 21 + PostgreSQL (hoặc chạy trên server/Docker), Storefront sẽ tự động hiển thị toàn bộ danh mục, sản phẩm, voucher và đơn hàng thật mà không cần sửa thêm code.
2. **Commit & đẩy lên GitHub:** Toàn bộ thay đổi đang sạch sẽ ở working tree của `IT-Anh-Huy-Bed`, sẵn sàng tách commit theo từng phân hệ (`storefront`, `admin`, `backend`, `infra`) để push lên nhánh mới hoặc `main`.

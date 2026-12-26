# Triển khai Ánh Huy Bed lên suckhoegiacngu-anhhuy.com

Cập nhật: 15/12/2026. Hiện tại dự án chạy trên laptop Windows; tài liệu này dùng khi hoàn thành và đưa lên Internet.

## 1. Kiến trúc

| Phần | Chạy ở đâu | Địa chỉ |
|---|---|---|
| Website bán hàng (`storefront/`, Next.js) | Vercel, vùng Singapore `sin1` | https://suckhoegiacngu-anhhuy.com (www tự chuyển về) |
| Trang quản trị (`admin/`, Next.js) | Vercel, project riêng | https://admin.suckhoegiacngu-anhhuy.com |
| API (`backend/`, Spring Boot) + PostgreSQL | VPS tại Việt Nam, Docker Compose | https://api.suckhoegiacngu-anhhuy.com |
| Ảnh sản phẩm, file sao lưu DB | Cloudflare R2 | https://media.suckhoegiacngu-anhhuy.com |

Vì sao không đưa cả backend lên Vercel: Vercel chỉ chạy được Next.js/serverless, không chạy được Spring Boot (Java) chạy liên tục và không giữ PostgreSQL. Nên backend + DB vẫn cần 1 VPS. PostgreSQL không mở cổng ra Internet, chỉ backend truy cập được.

## 2. Chi phí dự kiến / tháng

| Hạng mục | Gói gợi ý | Giá |
|---|---|---|
| Vercel | **Pro** (1 thành viên) | 20 USD ≈ 530.000đ (chưa thuế) |
| VPS | BizFly Cloud VPS 2 vCPU / 8 GB RAM / 40 GB SSD | 340.000đ + 10% VAT ≈ 374.000đ |
| Cloudflare R2 | 10 GB đầu miễn phí, không tính phí băng thông | ~0đ lúc đầu |
| **Tổng** | | **≈ 900.000đ** |

Lưu ý: gói Vercel **Hobby (miễn phí) chỉ cho dùng cá nhân, phi thương mại**; website bán hàng là mục đích thương mại nên cần Pro.
Nếu muốn tiết kiệm (~400.000đ/tháng), phương án thay thế là chạy cả storefront và admin trên chính VPS (nâng lên 4 vCPU / 8 GB, 460.000đ + VAT) — cấu hình Docker cho Next.js vẫn còn trong `storefront/Dockerfile`, `admin/Dockerfile`.

## 3. Bản ghi DNS

Khuyến nghị: chuyển nameserver của tên miền từ Mắt Bão sang **Cloudflare (miễn phí)**, vì R2 chỉ gắn được tên miền riêng (media.) khi tên miền nằm trên Cloudflare. Vẫn giữ đăng ký tên miền ở Mắt Bão.
Nếu chuyển sang Cloudflare, các bản ghi trỏ về Vercel và VPS để **DNS only (mây xám)**.

| Loại | Tên | Giá trị | Ghi chú |
|---|---|---|---|
| A | `@` | IP Vercel hiển thị trong project storefront > Settings > Domains | Vercel cho giá trị riêng từng project, copy đúng từ màn hình |
| CNAME | `www` | Giá trị CNAME Vercel hiển thị (dạng `xxxx.vercel-dns-0xx.com`) | Vercel tự chuyển www về tên miền chính |
| CNAME | `admin` | Giá trị CNAME Vercel hiển thị trong project admin | |
| A | `api` | IP công khai của VPS | |
| (tự tạo) | `media` | Cloudflare tự tạo khi gắn custom domain cho bucket R2 | Chỉ khi DNS ở Cloudflare |
| TXT | `_vercel` | Chỉ khi Vercel yêu cầu xác minh | |

Xoá các bản ghi A/CNAME mặc định cũ của Mắt Bão cho `@` và `www` (nếu có) để tránh xung đột. TTL 300 giây khi mới cấu hình.

## 4. Các bước triển khai

### 4.1 Cloudflare R2
1. Cloudflare Dashboard > R2 > tạo 2 bucket: `anhhuy-media` (ảnh) và `anhhuy-backups` (sao lưu, KHÔNG công khai).
2. `anhhuy-media` > Settings > Custom Domains > thêm `media.suckhoegiacngu-anhhuy.com`.
3. R2 > Manage API tokens > tạo token quyền Object Read & Write, giới hạn 2 bucket trên. Ghi lại Access Key ID, Secret, Account ID vào `.env` trên VPS.

### 4.2 VPS (backend + DB)
1. Mua VPS Ubuntu 24.04, đặt SSH key.
2. Chạy 1 lần bằng root: `bash infra/server/setup-vps.sh deploy "<ssh-public-key>"` (cài Docker, tường lửa chỉ mở 22/80/443, swap 4 GB, tắt đăng nhập root/mật khẩu, múi giờ VN).
3. Copy mã nguồn vào `/opt/anhhuy` (git clone sau khi push, hoặc `scp` từ laptop).
4. `cp .env.prod.example .env && nano .env && chmod 600 .env` — điền mật khẩu ngẫu nhiên (`openssl rand -base64 48`).
5. Trỏ DNS `api` về IP VPS, đợi phân giải xong, rồi chạy:
   `docker compose -f docker-compose.prod.yml --env-file .env up -d --build`
6. Kiểm tra: `curl https://api.suckhoegiacngu-anhhuy.com/actuator/health` → `{"status":"UP"}`.
7. Lần chạy đầu, backend gửi tới `OWNER_EMAIL` một liên kết đặt mật khẩu dùng 1 lần (nếu để trống `BOOTSTRAP_ADMIN_PASSWORD`). Đặt mật khẩu rồi đăng nhập https://admin.suckhoegiacngu-anhhuy.com.

### 4.3 Vercel (storefront + admin)
Tạo **2 project** từ cùng mã nguồn:

| Project | Root Directory | Biến môi trường (Production) |
|---|---|---|
| `anhhuy-storefront` | `storefront` | `NEXT_PUBLIC_API_URL=https://api.suckhoegiacngu-anhhuy.com/api/v1`, `NEXT_PUBLIC_SITE_URL=https://suckhoegiacngu-anhhuy.com` |
| `anhhuy-admin` | `admin` | `NEXT_PUBLIC_API_URL=https://api.suckhoegiacngu-anhhuy.com/api/v1` |

Hai cách đưa code lên:
- **Từ GitHub** (sau khi push 1 lần khi hoàn thành): Vercel > Add New Project > chọn repo > đặt Root Directory như bảng. Mỗi lần push sau này tự deploy.
- **Từ laptop, chưa cần GitHub**: `npm i -g vercel`, rồi trong `storefront\` chạy `vercel link` và `vercel --prod`; làm tương tự trong `admin\`.

Sau đó: project > Settings > Domains thêm `suckhoegiacngu-anhhuy.com` + `www.suckhoegiacngu-anhhuy.com` (storefront) và `admin.suckhoegiacngu-anhhuy.com` (admin), rồi copy giá trị DNS Vercel hiển thị vào bảng mục 3.
`vercel.json` trong mỗi thư mục đã đặt vùng chạy `sin1` (Singapore, gần VN nhất).

Biến `NEXT_PUBLIC_*` được đóng vào code lúc build: đổi giá trị thì phải Redeploy.

### 4.4 Email thông báo đơn mới
Bật Xác minh 2 bước cho anhhuythebeadshop@gmail.com, tạo **Mật khẩu ứng dụng**, điền vào `SMTP_PASSWORD` trong `.env`. Email nhận thông báo đơn mới đổi được trong Admin > Cài đặt.

## 5. Sao lưu và khôi phục
- Cấu hình rclone 1 lần: `rclone config` → New remote tên `r2`, loại `s3`, provider `Cloudflare`, nhập Access Key/Secret, endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
- Cron hằng đêm 2h: `0 2 * * * /opt/anhhuy/infra/backup/pg-backup.sh >> /var/log/anhhuy-backup.log 2>&1`
  Giữ 7 bản trên VPS, 30 ngày trên R2.
- Khôi phục: `./infra/backup/pg-restore.sh backups/<file>.dump` (hỏi xác nhận trước khi ghi đè).
- Nên thử khôi phục 1 lần mỗi tháng để chắc bản sao lưu dùng được.

## 6. Cập nhật phiên bản mới
- Frontend: push GitHub (hoặc `vercel --prod`) → Vercel tự build; quay lại bản cũ bằng nút Promote/Rollback trên Vercel.
- Backend: trên VPS `git pull && docker compose -f docker-compose.prod.yml up -d --build backend`. Flyway tự chạy migration mới; luôn chạy `pg-backup.sh` trước khi cập nhật.

## 7. Phiên bản PostgreSQL
Laptop đang dùng PostgreSQL 19, VPS dùng image `postgres:17-alpine` (bản ổn định, Flyway đi kèm Spring Boot 3.4 hỗ trợ đầy đủ). Dữ liệu thật sẽ nhập trên production nên không cần chuyển DB từ laptop. Nếu cần chuyển, dùng `pg_dump --no-owner` dạng SQL rồi nạp vào VPS.

## 8. Ghi chú
- Nếu chưa điền R2, ảnh được lưu trên ổ VPS (volume `media`) và phục vụ qua `https://api.suckhoegiacngu-anhhuy.com/media/...`. Điền R2 xong thì ảnh mới lên R2.
- Giới hạn upload: 60 MB mỗi lần (Caddy cho phép 64 MB).

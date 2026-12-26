# Hướng dẫn deploy Ánh Huy Bed (từng bước)

Cập nhật: 16/12/2026. Tài liệu này là bản "làm theo thứ tự" để đưa dự án từ laptop lên Internet.
Thông tin chi tiết hơn (chi phí, lý do chọn kiến trúc) xem thêm [DEPLOY.md](DEPLOY.md).

> **Muốn tiết kiệm chi phí?** Xem phương án chạy tất cả (website, admin, API, DB) trên 1 VPS, không cần Vercel: [HUONG-DAN-VPS-1-MAY.md](HUONG-DAN-VPS-1-MAY.md) (ước tính khoảng 370.000đ/tháng so với khoảng 900.000đ/tháng khi dùng Vercel Pro).

---

## 0. Tổng quan

| Thành phần | Mã nguồn | Chạy ở đâu | Địa chỉ |
|---|---|---|---|
| Website bán hàng | `storefront/` (Next.js) | Vercel, vùng `sin1` (Singapore) | https://suckhoegiacngu-anhhuy.com |
| Trang quản trị | `admin/` (Next.js) | Vercel, project riêng | https://admin.suckhoegiacngu-anhhuy.com |
| API | `backend/` (Spring Boot, Java 21) | VPS tại Việt Nam, Docker Compose | https://api.suckhoegiacngu-anhhuy.com |
| Cơ sở dữ liệu | PostgreSQL 17 | Cùng VPS, **không mở cổng ra ngoài** | (nội bộ) |
| HTTPS cho API | Caddy (`infra/caddy/Caddyfile`) | Cùng VPS, tự xin chứng chỉ Let's Encrypt | |
| Ảnh sản phẩm + bản sao lưu DB | Cloudflare R2 | Cloudflare | https://media.suckhoegiacngu-anhhuy.com |
| Thanh toán QR tự động | SePay webhook → backend | SePay | `https://api.suckhoegiacngu-anhhuy.com/api/v1/webhooks/sepay` |

```
Khách / Nhân viên
   │
   ├── suckhoegiacngu-anhhuy.com ───────► Vercel (storefront)
   ├── admin.suckhoegiacngu-anhhuy.com ─► Vercel (admin)
   │                                        │ gọi API
   ▼                                        ▼
api.suckhoegiacngu-anhhuy.com ─► VPS: Caddy :443 ─► backend :8080 ─► PostgreSQL
                                                         │
SePay (tiền vào tài khoản) ── webhook ───────────────────┘
                                                         └─► Cloudflare R2 (ảnh, backup)
```

### Cần chuẩn bị trước
- Tài khoản: GitHub (repo `huy2006-del/IT-Anh-Huy-Bed`), Vercel (gói **Pro** vì là web bán hàng), Cloudflare, SePay, nhà cung cấp VPS.
- Tên miền `suckhoegiacngu-anhhuy.com` (đang đăng ký ở Mắt Bão).
- Gmail `anhhuythebeadshop@gmail.com` đã bật Xác minh 2 bước (để tạo Mật khẩu ứng dụng gửi email).
- Máy có `ssh` và `git`.

> **Quy tắc vàng:** mọi mật khẩu, khoá bí mật chỉ nằm trong file `.env` trên VPS hoặc trong mục Environment Variables của Vercel. **Không bao giờ commit `.env`, `local/local.env` lên GitHub.**

---

## 1. DNS (chuyển sang Cloudflare)

1. Cloudflare Dashboard > **Add a site** > nhập `suckhoegiacngu-anhhuy.com` > chọn gói Free.
2. Cloudflare đưa 2 nameserver; vào trang quản lý tên miền ở Mắt Bão, thay nameserver bằng 2 giá trị đó. Chờ vài giờ để có hiệu lực (Cloudflare báo "Active").
3. Tạo các bản ghi sau, tất cả để **DNS only (mây xám)** (trừ `media` do Cloudflare tự tạo):

| Loại | Tên | Giá trị |
|---|---|---|
| A | `@` | IP do Vercel hiển thị ở project storefront > Settings > Domains |
| CNAME | `www` | CNAME do Vercel hiển thị (dạng `xxxx.vercel-dns-0xx.com`) |
| CNAME | `admin` | CNAME do Vercel hiển thị ở project admin |
| A | `api` | IP công khai của VPS |
| (tự tạo) | `media` | Cloudflare tự tạo khi gắn tên miền cho bucket R2 |

Để mây xám cho `api` vì Caddy trên VPS tự xin chứng chỉ HTTPS; nếu bật proxy (mây cam) thì bước xin chứng chỉ có thể lỗi.

---

## 2. Cloudflare R2 (ảnh + sao lưu)

1. Cloudflare > **R2** > tạo 2 bucket:
   - `anhhuy-media`: ảnh sản phẩm (công khai qua tên miền riêng).
   - `anhhuy-backups`: bản sao lưu DB (**không** công khai).
2. Bucket `anhhuy-media` > Settings > **Custom Domains** > thêm `media.suckhoegiacngu-anhhuy.com`.
3. R2 > **Manage API tokens** > Create token: quyền *Object Read & Write*, chỉ cho 2 bucket trên.
4. Ghi lại 3 giá trị **Account ID**, **Access Key ID**, **Secret Access Key** để điền vào `.env` ở bước 3.4. (Secret chỉ hiện 1 lần.)

Nếu chưa làm R2, hệ thống vẫn chạy: ảnh lưu trên ổ VPS (volume `media`) và phục vụ qua `https://api.suckhoegiacngu-anhhuy.com/media/...`.

---

## 3. VPS: backend + PostgreSQL + Caddy

### 3.1 Mua VPS
- Ubuntu 24.04, tối thiểu **2 vCPU / 4 GB RAM** (khuyên 8 GB), 40 GB SSD, đặt tại Việt Nam.
- Khi tạo, thêm SSH public key của bạn.

### 3.2 Cài đặt máy chủ (chạy 1 lần)
```bash
ssh root@<IP_VPS>
apt update && apt install -y git
git clone https://github.com/huy2006-del/IT-Anh-Huy-Bed.git /opt/anhhuy
cd /opt/anhhuy
bash infra/server/setup-vps.sh deploy "<nội dung file ~/.ssh/id_ed25519.pub>"
chown -R deploy:deploy /opt/anhhuy
```
Script sẽ: cài Docker, tạo user `deploy`, tường lửa chỉ mở 22/80/443, thêm swap 4 GB, tắt đăng nhập root và mật khẩu, đặt múi giờ Việt Nam.
Từ đây đăng nhập bằng `ssh deploy@<IP_VPS>`.

> Nếu repo để chế độ **Private**, `git clone` cần quyền: tạo *Deploy key* (GitHub > repo > Settings > Deploy keys) bằng SSH key của VPS, rồi clone bằng địa chỉ `git@github.com:huy2006-del/IT-Anh-Huy-Bed.git`.

### 3.3 Trỏ DNS `api`
Tạo bản ghi `A api → <IP_VPS>` (bước 1), kiểm tra: `nslookup api.suckhoegiacngu-anhhuy.com` trả đúng IP.

### 3.4 Tạo file `.env`
```bash
cd /opt/anhhuy
cp .env.prod.example .env
nano .env
chmod 600 .env
```
Tạo chuỗi ngẫu nhiên cho mật khẩu / khoá:
```bash
openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48
```

| Biến | Điền gì |
|---|---|
| `POSTGRES_PASSWORD` | Chuỗi ngẫu nhiên |
| `JWT_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự (yếu thì backend từ chối khởi động) |
| `APP_CARRIER_MANUAL_WEBHOOK_SECRET` | Chuỗi ngẫu nhiên |
| `OWNER_EMAIL` | Email chủ cửa hàng (tài khoản SUPER_ADMIN) |
| `BOOTSTRAP_ADMIN_PASSWORD` | **Để trống** (backend gửi email liên kết đặt mật khẩu) |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Lấy từ bước 2 |
| `SMTP_PASSWORD` | Mật khẩu ứng dụng Gmail (https://myaccount.google.com/apppasswords) |

Các biến tên miền (`STOREFRONT_DOMAIN`, `ADMIN_DOMAIN`, `API_DOMAIN`) đã điền sẵn đúng.

### 3.5 Chạy
```bash
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
docker compose -f docker-compose.prod.yml logs -f backend    # Ctrl+C để thoát
```
Lần đầu build backend mất vài phút. Flyway tự tạo toàn bộ bảng (thư mục `backend/src/main/resources/db/migration`).

### 3.6 Kiểm tra
```bash
curl https://api.suckhoegiacngu-anhhuy.com/actuator/health
# Kết quả mong đợi: {"status":"UP"}
```
Kiểm tra email `OWNER_EMAIL`: có thư chứa liên kết đặt mật khẩu dùng 1 lần cho tài khoản quản trị.

---

## 4. Vercel: storefront + admin

Tạo **2 project** trên Vercel, cùng trỏ về repo GitHub `huy2006-del/IT-Anh-Huy-Bed`:

1. Vercel > **Add New… > Project** > Import repo.
2. Đặt **Root Directory** và **Environment Variables** (môi trường Production) như bảng:

| Project | Root Directory | Biến môi trường |
|---|---|---|
| `anhhuy-storefront` | `storefront` | `NEXT_PUBLIC_API_URL=https://api.suckhoegiacngu-anhhuy.com/api/v1`<br>`NEXT_PUBLIC_SITE_URL=https://suckhoegiacngu-anhhuy.com` |
| `anhhuy-admin` | `admin` | `NEXT_PUBLIC_API_URL=https://api.suckhoegiacngu-anhhuy.com/api/v1` |

3. Bấm **Deploy**. `vercel.json` trong mỗi thư mục đã đặt vùng `sin1`.
4. Mỗi project > **Settings > Domains**:
   - storefront: thêm `suckhoegiacngu-anhhuy.com` và `www.suckhoegiacngu-anhhuy.com`.
   - admin: thêm `admin.suckhoegiacngu-anhhuy.com`.
5. Copy giá trị A/CNAME mà Vercel hiển thị vào Cloudflare DNS (bước 1). Vercel tự cấp HTTPS khi DNS đúng.
6. **Settings > Git > Production Branch** đặt là `main`: từ đó mỗi lần push lên `main` là tự deploy.

> Biến `NEXT_PUBLIC_*` được đóng vào code lúc build. Đổi giá trị thì phải vào Deployments > **Redeploy**.

---

## 5. Thanh toán QR tự động qua SePay

Luồng: khách chọn "Chuyển khoản QR" → web hiện mã VietQR kèm nội dung là mã đơn → khách chuyển khoản → SePay thấy tiền vào và gọi webhook → backend khớp mã đơn, ghi nhận thanh toán và (nếu bật) tự xác nhận đơn.

1. Đăng nhập admin > **Thanh toán QR** (menu tài chính, đường dẫn `/finance/bank-payments`).
2. Ở thẻ **Cài đặt**:
   - Kiểm tra tài khoản nhận (số tài khoản, tên, mã BIN ngân hàng) đã đúng.
   - Chọn **Kiểu xác thực**: `APIKEY` (đơn giản, khuyên dùng) hoặc `HMAC`.
   - Bấm nút tạo khoá ngẫu nhiên (biểu tượng chìa khoá) rồi **Lưu**. Chưa có khoá thì mọi webhook đều bị từ chối.
   - Copy **Địa chỉ webhook**: `https://api.suckhoegiacngu-anhhuy.com/api/v1/webhooks/sepay`.
3. Trên **my.sepay.vn**:
   - Liên kết tài khoản ngân hàng nhận tiền.
   - Vào **WebHooks > Thêm webhook**: sự kiện *Có tiền vào*, URL là địa chỉ ở trên, kiểu chứng thực *API Key* và dán đúng khoá vừa tạo trong admin.
4. Bật 2 lựa chọn trong admin: *Cho khách chọn "Chuyển khoản QR"* và *Tự xác nhận đơn khi đã nhận đủ tiền*.
5. Thử: dùng thẻ **Giả lập tiền vào** trong admin (nhập mã đơn + số tiền), rồi thử 1 giao dịch thật nhỏ. Giao dịch hiện ở tab "Đã khớp đủ" là thành công. Giao dịch không khớp mã đơn nằm ở tab "Chưa khớp" để xử lý tay.

Backend luôn trả `{"success": true}` cho webhook hợp lệ; nếu SePay báo lỗi 401 thì khoá ở hai bên chưa trùng nhau.

---

## 6. Sao lưu và khôi phục DB

1. Trên VPS, cấu hình rclone 1 lần (script ở bước 3.2 đã cài sẵn rclone):
   ```bash
   rclone config   # New remote: tên "r2", loại "s3", provider "Cloudflare",
                   # nhập Access Key / Secret, endpoint https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   ```
2. Lịch sao lưu hằng đêm lúc 2 giờ (`crontab -e`):
   ```
   0 2 * * * /opt/anhhuy/infra/backup/pg-backup.sh >> /var/log/anhhuy-backup.log 2>&1
   ```
   Giữ 7 bản trên VPS (thư mục `backups/`, không commit) và 30 ngày trên R2.
3. Khôi phục: `./infra/backup/pg-restore.sh backups/<file>.dump` (script hỏi xác nhận trước khi ghi đè).
4. Mỗi tháng thử khôi phục 1 lần để chắc bản sao lưu dùng được.

---

## 7. Cập nhật phiên bản mới

**Frontend (storefront, admin):** push lên nhánh `main` → Vercel tự build và deploy. Bản lỗi thì vào Deployments chọn bản cũ > **Promote to Production**.

**Backend:**
```bash
ssh deploy@<IP_VPS>
cd /opt/anhhuy
./infra/backup/pg-backup.sh                # luôn sao lưu trước
git pull
docker compose -f docker-compose.prod.yml --env-file .env up -d --build backend
docker compose -f docker-compose.prod.yml logs -f backend
```
Flyway tự chạy migration mới. **Không sửa file migration đã chạy** (`V1__…` đến `V18__…`); thay đổi DB thì tạo file mới `V19__…`.

---

## 8. Danh sách kiểm tra trước khi mở bán

- [ ] `https://api.suckhoegiacngu-anhhuy.com/actuator/health` trả `UP`.
- [ ] Website và admin mở được bằng HTTPS, `www` tự chuyển về tên miền chính.
- [ ] Đăng nhập admin bằng tài khoản chủ; đổi mật khẩu mạnh.
- [ ] Tải 1 ảnh sản phẩm: ảnh có địa chỉ `media.suckhoegiacngu-anhhuy.com` (nếu đã bật R2).
- [ ] Đặt thử 1 đơn: nhận được email thông báo đơn mới.
- [ ] Thanh toán QR thật 1 giao dịch nhỏ: đơn tự chuyển sang đã thanh toán.
- [ ] Đã có ít nhất 1 bản sao lưu trên R2 (`rclone ls r2:anhhuy-backups`).
- [ ] Xoá sản phẩm mẫu (slug có đuôi `-mau`) nếu đã nạp dữ liệu demo.

---

## 9. Sự cố thường gặp

| Triệu chứng | Cách xử lý |
|---|---|
| Backend không khởi động, log báo JWT yếu | `JWT_SECRET` phải ≥ 32 ký tự và không chứa `dev-only` |
| Caddy không xin được HTTPS | DNS `api` chưa trỏ đúng IP, hoặc Cloudflare đang bật mây cam; cổng 80/443 phải mở |
| Website báo lỗi CORS khi gọi API | Kiểm tra `STOREFRONT_DOMAIN` / `ADMIN_DOMAIN` trong `.env`, rồi `up -d backend` |
| Web vẫn gọi API cũ sau khi đổi biến | Biến `NEXT_PUBLIC_*` cần **Redeploy** trên Vercel |
| SePay báo webhook lỗi 401 | Khoá API trong admin và trên SePay chưa trùng nhau |
| Không nhận email | Kiểm tra `SMTP_PASSWORD` là Mật khẩu ứng dụng (16 ký tự), không phải mật khẩu Gmail |
| Hết RAM | Xem `docker stats`; VPS 4 GB nên có swap (script đã tạo 4 GB) |

Xem log: `docker compose -f docker-compose.prod.yml logs --tail 200 backend` (hoặc `caddy`, `postgres`).

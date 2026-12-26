# Hướng dẫn deploy Ánh Huy Bed trên 1 VPS (tiết kiệm chi phí)

Cập nhật: 16/12/2026.

Đây là phương án **mọi thứ chạy trên một VPS**: PostgreSQL, API (Spring Boot), website bán hàng và trang quản trị (Next.js), với Caddy lo HTTPS. Cloudflare chỉ dùng cho DNS và lưu ảnh/bản sao lưu (R2).
Phương án cũ (website + admin trên Vercel, API trên VPS) vẫn giữ ở [HUONG-DAN-DEPLOY.md](HUONG-DAN-DEPLOY.md). Hai phương án dùng chung phần lớn các bước; tài liệu này ghi rõ chỗ khác nhau.

---

## 0. Tổng quan

| Thành phần | Mã nguồn | Container | Địa chỉ |
|---|---|---|---|
| Website bán hàng | `storefront/` (Next.js) | `storefront` (cổng nội bộ 3000) | https://suckhoegiacngu-anhhuy.com |
| Trang quản trị | `admin/` (Next.js) | `admin` (cổng nội bộ 3001) | https://admin.suckhoegiacngu-anhhuy.com |
| API | `backend/` (Spring Boot, Java 21) | `backend` (cổng nội bộ 8080) | https://api.suckhoegiacngu-anhhuy.com |
| Cơ sở dữ liệu | PostgreSQL 17 | `postgres` (**không mở cổng ra ngoài**) | (nội bộ) |
| HTTPS + chuyển tiếp | Caddy (`infra/caddy/Caddyfile.vps`) | `caddy` (cổng 80/443, duy nhất mở ra Internet) | |
| DNS | Cloudflare | | |
| Ảnh sản phẩm + bản sao lưu DB | Cloudflare R2 | | https://media.suckhoegiacngu-anhhuy.com |

```
Khách / Nhân viên
   │  suckhoegiacngu-anhhuy.com, admin., api.  (Cloudflare DNS, mây xám)
   ▼
VPS Ubuntu 24.04 ── Caddy :80/:443 ──┬─► storefront :3000 ─┐
                                     ├─► admin      :3001 ─┼─► backend :8080 ─► PostgreSQL
                                     └─► backend    :8080 ─┘          │
                                                                      └─► Cloudflare R2 (ảnh, backup)
```

File dùng cho phương án này:
- `docker-compose.prod.yml`: postgres + backend + caddy (dùng chung với phương án Vercel).
- `docker-compose.vps.yml`: **thêm** `storefront`, `admin` và đổi Caddy sang `Caddyfile.vps`.
- `infra/caddy/Caddyfile.vps`: HTTPS cho cả 3 tên miền, `www` tự chuyển về tên miền chính.
- `infra/server/setup-vps.sh`, `infra/backup/pg-backup.sh`, `infra/backup/pg-restore.sh`: như phương án cũ.

Mọi lệnh `docker compose` bên dưới đều dùng **cả hai file**. Cho gọn, đặt biến một lần (thêm vào `~/.bashrc` của user `deploy`):
```bash
alias dc='docker compose -f docker-compose.prod.yml -f docker-compose.vps.yml --env-file .env'
```

---

## 1. Chi phí hằng tháng (ƯỚC TÍNH)

> Các con số dưới đây là **giá tham khảo tại thời điểm viết (12/2026), chỉ mang tính ước lượng**. Giá thật phụ thuộc nhà cung cấp, khuyến mãi, chu kỳ thanh toán và tỷ giá. Kiểm tra lại trên trang của nhà cung cấp trước khi mua.

| Khoản | Phương án 1 VPS | Phương án VPS + Vercel Pro |
|---|---|---|
| VPS 2 vCPU / 8 GB (ví dụ BizFly, khoảng 340.000đ + VAT) | khoảng 370.000đ | khoảng 370.000đ |
| Vercel Pro (khoảng 20 USD/người/tháng) | 0đ | khoảng 500.000đ trở lên |
| Cloudflare DNS (gói Free) | 0đ | 0đ |
| Cloudflare R2 (miễn phí trong hạn mức nhỏ, vượt thì tính theo dung lượng) | gần 0đ lúc đầu | gần 0đ lúc đầu |
| UptimeRobot (gói miễn phí) | 0đ | 0đ |
| **Tổng (chưa gồm tên miền gia hạn hằng năm)** | **khoảng 370.000đ** | **khoảng 900.000đ** |

Đánh đổi của phương án 1 VPS: website/admin không có CDN toàn cầu và tính năng xem thử từng nhánh của Vercel; khi VPS hỏng thì cả 3 phần cùng ngừng (vì vậy cần sao lưu + theo dõi ở mục 7, 9). Với cửa hàng bán trong nước, lượng truy cập vừa phải, phương án này đủ dùng và rẻ hơn rõ rệt.

---

## 2. Cần chuẩn bị

- Tài khoản: GitHub (repo `huy2006-del/IT-Anh-Huy-Bed`), Cloudflare, nhà cung cấp VPS, UptimeRobot, (tuỳ chọn) SePay.
- Tên miền `suckhoegiacngu-anhhuy.com` (đang đăng ký ở Mắt Bão).
- Gmail của cửa hàng đã bật Xác minh 2 bước (để tạo Mật khẩu ứng dụng gửi email).
- Máy tính có `ssh` (Windows 10/11 có sẵn trong PowerShell) và một SSH key: `ssh-keygen -t ed25519`.

> **Quy tắc vàng:** mật khẩu, khoá bí mật chỉ nằm trong file `.env` **trên VPS** (quyền `600`). Không bao giờ commit `.env`, `local/local.env`, file `.dump` hay bản sao lưu lên GitHub. Repo đã có `.gitignore` cho các file này.

---

## 3. Mua và cài VPS

### 3.1 Cấu hình đề nghị
- **Ubuntu 24.04 LTS**, khoảng **2 vCPU / 8 GB RAM**, SSD từ 40 GB trở lên, đặt tại Việt Nam.
- Khi tạo máy, dán SSH public key (`~/.ssh/id_ed25519.pub`).

8 GB RAM vì cùng lúc chạy Postgres (giới hạn 1,5 GB), backend (giới hạn 2 GB), 2 ứng dụng Next.js (mỗi cái giới hạn 768 MB) và còn chỗ để **build** Next.js ngay trên VPS (bước build tốn RAM nhất).

### 3.2 Cài đặt máy chủ (chạy 1 lần)
```bash
ssh root@<IP_VPS>
apt update && apt install -y git
git clone https://github.com/huy2006-del/IT-Anh-Huy-Bed.git /opt/anhhuy
cd /opt/anhhuy
bash infra/server/setup-vps.sh deploy "<nội dung file ~/.ssh/id_ed25519.pub>"
chown -R deploy:deploy /opt/anhhuy
```
Script `setup-vps.sh` sẽ: cài Docker, tạo user `deploy`, bật tường lửa, thêm swap 4 GB, tắt đăng nhập root và đăng nhập bằng mật khẩu, cài `rclone` + `fail2ban` + cập nhật bảo mật tự động, đặt múi giờ Việt Nam.
Từ đây đăng nhập bằng `ssh deploy@<IP_VPS>`.

> Repo để **Private** thì `git clone` cần quyền: tạo *Deploy key* (GitHub > repo > Settings > Deploy keys) bằng SSH key của VPS, rồi clone bằng `git@github.com:huy2006-del/IT-Anh-Huy-Bed.git`.

### 3.3 Tường lửa: chỉ mở 22, 80, 443
Kiểm tra:
```bash
sudo ufw status verbose
```
Kết quả đúng: chỉ có `22/tcp` (OpenSSH), `80/tcp`, `443/tcp` và `443/udp` (HTTP/3 của Caddy). Mặc định chặn mọi kết nối vào khác.

Lưu ý: Docker tự mở cổng cho container có dòng `ports:` và **bỏ qua ufw**. Vì vậy trong các file compose chỉ `caddy` có `ports:`. Không bao giờ thêm `ports: "5432:5432"` cho Postgres hay `8080`, `3000`, `3001` cho các app. Kiểm tra từ máy khác:
```bash
nc -zv <IP_VPS> 5432    # phải báo lỗi / không kết nối được
```

### 3.4 Tự chạy lại khi VPS khởi động lại hoặc app bị lỗi
- Docker được bật cùng hệ thống (`sudo systemctl is-enabled docker` phải trả `enabled`; nếu không: `sudo systemctl enable --now docker`).
- Mọi container có `restart: unless-stopped`: app chết thì Docker tự chạy lại, VPS khởi động lại thì tất cả tự lên, trừ khi chính bạn đã `dc stop`.
- Thử: `sudo reboot`, chờ 1–2 phút, rồi `dc ps` thấy đủ 5 container `Up`.

---

## 4. Cloudflare: DNS và R2

### 4.1 Chuyển DNS sang Cloudflare
1. Cloudflare Dashboard > **Add a site** > `suckhoegiacngu-anhhuy.com` > gói Free.
2. Vào trang quản lý tên miền ở Mắt Bão, thay nameserver bằng 2 nameserver Cloudflare đưa. Chờ đến khi Cloudflare báo "Active" (vài giờ).
3. Tạo bản ghi, **tất cả để DNS only (mây xám)**:

| Loại | Tên | Giá trị |
|---|---|---|
| A | `@` | IP VPS |
| A | `www` | IP VPS |
| A | `admin` | IP VPS |
| A | `api` | IP VPS |
| (tự tạo) | `media` | Cloudflare tự tạo khi gắn tên miền cho bucket R2 |

Để mây xám vì Caddy trên VPS tự xin chứng chỉ HTTPS; bật mây cam (proxy) có thể làm bước xin chứng chỉ lỗi. Kiểm tra: `nslookup admin.suckhoegiacngu-anhhuy.com` trả đúng IP VPS.

### 4.2 R2 (ảnh + sao lưu)
1. Cloudflare > **R2** > tạo 2 bucket: `anhhuy-media` (ảnh, công khai qua tên miền riêng) và `anhhuy-backups` (bản sao lưu DB, **không** công khai).
2. Bucket `anhhuy-media` > Settings > **Custom Domains** > thêm `media.suckhoegiacngu-anhhuy.com`.
3. R2 > **Manage API tokens** > tạo token quyền *Object Read & Write*, chỉ cho 2 bucket trên.
4. Ghi lại **Account ID**, **Access Key ID**, **Secret Access Key** (Secret chỉ hiện 1 lần) để điền vào `.env` ở bước 5.

Chưa làm R2 thì hệ thống vẫn chạy: ảnh lưu trên ổ VPS (volume `media`), nhưng khi đó ảnh không nằm trong bản sao lưu DB. Nên làm R2 trước khi mở bán.

---

## 5. File `.env` trên VPS (không bao giờ nằm trong git)

```bash
cd /opt/anhhuy
cp .env.prod.example .env
nano .env
chmod 600 .env
```
Tạo chuỗi ngẫu nhiên cho mật khẩu/khoá:
```bash
openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48
```

| Biến | Điền gì |
|---|---|
| `STOREFRONT_DOMAIN`, `ADMIN_DOMAIN`, `API_DOMAIN` | Đã điền sẵn đúng 3 tên miền |
| `ACME_EMAIL` | Email nhận thông báo chứng chỉ HTTPS |
| `POSTGRES_PASSWORD` | Chuỗi ngẫu nhiên |
| `JWT_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự (yếu thì backend từ chối khởi động) |
| `APP_CARRIER_MANUAL_WEBHOOK_SECRET` | Chuỗi ngẫu nhiên |
| `OWNER_EMAIL` | Email chủ cửa hàng (tài khoản SUPER_ADMIN) |
| `BOOTSTRAP_ADMIN_PASSWORD` | **Để trống** (backend gửi email liên kết đặt mật khẩu) |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Lấy từ bước 4.2 |
| `SMTP_PASSWORD` | Mật khẩu ứng dụng Gmail (https://myaccount.google.com/apppasswords) |

Sao lưu riêng file `.env` này (ví dụ vào trình quản lý mật khẩu). Mất `.env` thì vẫn khôi phục được dữ liệu, nhưng phải tạo lại các khoá.

---

## 6. Chạy lần đầu

```bash
cd /opt/anhhuy
dc up -d --build
dc ps
dc logs -f backend        # Ctrl+C để thoát
```
Lần đầu build backend + 2 app Next.js mất khoảng 5–15 phút. Flyway tự tạo toàn bộ bảng (thư mục `backend/src/main/resources/db/migration`).

Đường dẫn API được **đóng vào** website/admin lúc build (`NEXT_PUBLIC_API_URL=https://api.<tên miền>/api/v1`, lấy từ `API_DOMAIN` trong `.env`). Đổi tên miền thì phải build lại: `dc up -d --build storefront admin`.

Kiểm tra:
```bash
curl https://api.suckhoegiacngu-anhhuy.com/actuator/health     # {"status":"UP"}
curl -I https://suckhoegiacngu-anhhuy.com                       # HTTP/2 200
curl -I https://admin.suckhoegiacngu-anhhuy.com                 # HTTP/2 200 (hoặc chuyển tới /login)
curl -I https://www.suckhoegiacngu-anhhuy.com                   # 301 về tên miền chính
```
Kiểm tra hộp thư `OWNER_EMAIL`: có thư chứa liên kết đặt mật khẩu dùng 1 lần cho tài khoản quản trị.

---

## 7. Sao lưu hằng đêm lên R2 và **thử khôi phục**

### 7.1 Cấu hình rclone (1 lần)
```bash
rclone config
# New remote: tên "r2", loại "s3", provider "Cloudflare",
# nhập Access Key / Secret ở bước 4.2, endpoint https://<ACCOUNT_ID>.r2.cloudflarestorage.com
rclone lsd r2:          # thấy bucket anhhuy-backups là đúng
```

### 7.2 Lịch sao lưu 2 giờ sáng
```bash
crontab -e
```
Thêm dòng:
```
0 2 * * * /opt/anhhuy/infra/backup/pg-backup.sh >> /home/deploy/anhhuy-backup.log 2>&1
```
Script `pg-backup.sh`: `pg_dump` dạng nén, kiểm tra file đọc được, giữ 7 bản ở `backups/` trên VPS, đẩy lên `r2:anhhuy-backups/postgres/`, xoá bản trên R2 cũ hơn `BACKUP_KEEP_DAYS` (mặc định 30 ngày).

Chạy tay lần đầu để chắc chắn: `./infra/backup/pg-backup.sh` rồi `rclone ls r2:anhhuy-backups/postgres/`.

### 7.3 Thử khôi phục (làm ngay sau lần sao lưu đầu, rồi mỗi tháng 1 lần)
Bản sao lưu chưa thử khôi phục thì chưa thể coi là có. Thử vào một **database tạm**, không đụng dữ liệu thật:
```bash
cd /opt/anhhuy && set -a && . ./.env && set +a
F=$(ls -1t backups/anhhuy_bed-*.dump | head -1)        # hoặc tải từ R2: rclone copy r2:anhhuy-backups/postgres/<file> backups/
dc exec -T postgres createdb -U "$POSTGRES_USER" restore_test
dc exec -T postgres pg_restore -U "$POSTGRES_USER" -d restore_test --no-owner < "$F"
dc exec -T postgres psql -U "$POSTGRES_USER" -d restore_test -c "select count(*) as don_hang from orders;" -c "select count(*) as san_pham from products;"
dc exec -T postgres dropdb -U "$POSTGRES_USER" restore_test
```
Số đơn hàng / sản phẩm gần bằng trên admin là bản sao lưu dùng được.

### 7.4 Khôi phục thật (khi có sự cố)
```bash
./infra/backup/pg-restore.sh backups/<file>.dump    # hỏi gõ YES trước khi ghi đè
```
Mất cả VPS: mua VPS mới, làm lại bước 3, 5, 6, tải bản sao lưu mới nhất từ R2 về `backups/` rồi chạy lệnh trên.

---

## 8. Cập nhật phiên bản mới

```bash
ssh deploy@<IP_VPS>
cd /opt/anhhuy
./infra/backup/pg-backup.sh          # luôn sao lưu trước
git pull
dc up -d --build                     # build lại phần nào đổi rồi thay container
dc ps && dc logs --tail 100 backend
```
Chỉ đổi giao diện: `dc up -d --build storefront admin`. Chỉ đổi API: `dc up -d --build backend`.
Flyway tự chạy migration mới. **Không sửa file migration đã chạy** (`V1__…` đến `V20__…`); thay đổi DB thì tạo file số tiếp theo.

Quay lại bản trước nếu bản mới lỗi: `git log --oneline` tìm mã commit cũ, `git checkout <mã>` rồi `dc up -d --build`. Nếu bản lỗi đã chạy migration mới thì khôi phục DB từ bản sao lưu vừa tạo (mục 7.4).

Dọn ảnh Docker cũ cho đỡ đầy ổ (mỗi tháng): `docker image prune -f`.

---

## 9. Theo dõi bằng UptimeRobot

Tạo tài khoản ở https://uptimerobot.com (gói miễn phí; xem điều khoản hiện hành của họ). Tạo 3 monitor kiểu **HTTP(s)**:

| Tên | URL | Ghi chú |
|---|---|---|
| API | `https://api.suckhoegiacngu-anhhuy.com/actuator/health` | Thêm *Keyword* `UP` nếu gói cho phép |
| Website | `https://suckhoegiacngu-anhhuy.com` | |
| Admin | `https://admin.suckhoegiacngu-anhhuy.com/login` | |

Đặt cảnh báo gửi về email chủ cửa hàng (hoặc ứng dụng di động của UptimeRobot). UptimeRobot cũng báo trước khi chứng chỉ HTTPS sắp hết hạn nếu gói có tính năng này.

Nên theo dõi thêm trên VPS (mỗi tuần nhìn qua):
```bash
df -h /            # ổ đĩa còn trống > 20%
free -h            # RAM
docker stats --no-stream
tail -n 20 ~/anhhuy-backup.log     # dòng cuối có "OK ..." của đêm qua
```

---

## 10. Thanh toán QR tự động (SePay)

Giống phương án cũ, xem [HUONG-DAN-DEPLOY.md, mục 5](HUONG-DAN-DEPLOY.md#5-thanh-toán-qr-tự-động-qua-sepay). Địa chỉ webhook vẫn là `https://api.suckhoegiacngu-anhhuy.com/api/v1/webhooks/sepay`.

---

## 11. Danh sách kiểm tra trước khi mở bán

- [ ] `dc ps` thấy đủ `caddy`, `postgres`, `backend`, `storefront`, `admin` đều `Up`.
- [ ] 3 tên miền mở được bằng HTTPS; `www` chuyển về tên miền chính.
- [ ] `sudo ufw status` chỉ có 22, 80, 443; `nc -zv <IP_VPS> 5432` không kết nối được.
- [ ] Khởi động lại VPS thử 1 lần: mọi thứ tự lên.
- [ ] Đăng nhập admin bằng tài khoản chủ; đặt mật khẩu mạnh.
- [ ] Tải 1 ảnh sản phẩm: ảnh có địa chỉ `media.suckhoegiacngu-anhhuy.com` (đã bật R2).
- [ ] Đặt thử 1 đơn trên website: nhận được email thông báo đơn mới.
- [ ] Đã có bản sao lưu trên R2 **và đã thử khôi phục** (mục 7.3).
- [ ] UptimeRobot đã có 3 monitor và đã nhận thử 1 cảnh báo.
- [ ] Xoá sản phẩm mẫu (slug có đuôi `-mau`) nếu đã nạp dữ liệu demo.

---

## 12. Sự cố thường gặp

| Triệu chứng | Cách xử lý |
|---|---|
| Caddy không xin được HTTPS | DNS chưa trỏ đúng IP, hoặc Cloudflare đang bật mây cam; cổng 80/443 phải mở. Xem `dc logs caddy` |
| Website mở được nhưng không có sản phẩm / lỗi mạng | `API_DOMAIN` sai lúc build: sửa `.env` rồi `dc up -d --build storefront admin` |
| Lỗi CORS khi gọi API | Kiểm tra `STOREFRONT_DOMAIN` / `ADMIN_DOMAIN` trong `.env`, rồi `dc up -d backend` |
| Build Next.js bị dừng giữa chừng (`Killed`) | Thiếu RAM: kiểm tra swap (`swapon --show`), build từng app: `dc build storefront` rồi `dc build admin` |
| Backend không khởi động, log báo JWT yếu | `JWT_SECRET` phải ≥ 32 ký tự và không chứa `dev-only` |
| Không nhận email | `SMTP_PASSWORD` phải là Mật khẩu ứng dụng (16 ký tự), không phải mật khẩu Gmail |
| Ổ đĩa đầy | `docker image prune -f`, `docker builder prune -f`; xem `du -sh /opt/anhhuy/backups` |

Xem log: `dc logs --tail 200 <tên>` với tên là `backend`, `storefront`, `admin`, `caddy`, `postgres`.

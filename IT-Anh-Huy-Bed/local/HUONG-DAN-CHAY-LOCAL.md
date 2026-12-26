# Chạy thử Ánh Huy Bed trên laptop

Cần có: Java 21, Node.js 20+, PostgreSQL đang chạy (db `anhhuy_bed`, user `anhhuy_user`).

1. Bấm đúp `local\start-local.bat`.
   - Lần đầu sẽ cài thư viện và build (5–10 phút). Các lần sau chỉ mất khoảng 30 giây.
   - Bảng dữ liệu được tạo tự động (Flyway), không cần tạo tay.
2. Trình duyệt tự mở:
   - Website: http://localhost:3000
   - Admin: http://localhost:3001. Đăng nhập bằng email chủ cửa hàng và mật khẩu `BOOTSTRAP_ADMIN_PASSWORD` trong `local\local.env`. Đổi mật khẩu ngay ở Cài đặt chung.
3. Trên Desktop có 2 lối tắt: "Ánh Huy Bed - Chạy" và "Ánh Huy Bed - Dừng".

Ảnh tải lên khi chạy local được lưu ở `local\media`. Trên máy chủ thật, ảnh lưu lên Cloudflare R2.
Muốn nhận email đơn mới, điền `SMTP_USERNAME` và `SMTP_PASSWORD` (mật khẩu ứng dụng Gmail) vào `local\local.env`.
Nếu có lỗi, xem các file log: `local\backend.log`, `local\admin.log`, `local\storefront.log`.

# ADR-001: Kiến trúc Độc Lập 3 Ranh Giới (Modular Monolith + 2 Next.js Apps)

- **Trạng thái**: Accepted (13/12/2026)
- **Nguồn**: `UML_ThietKe_DocLap_SucKhoeGiacNgu_AnhHuy.docx`

## Bối cảnh
Hai codebase thử nghiệm trước đó gặp vấn đề lớn: `bedding-ecommerce` gộp `/admin` chung với storefront và dùng HTTP Basic/demo state; `sleep-shop` phụ thuộc Haravan làm nguồn sự thật.

## Quyết định
1. Tách hoàn toàn 3 ứng dụng: `storefront/` (port 3000), `admin/` (port 3001), `backend/` (port 8080).
2. Backend xây dựng theo **Modular Monolith** (Spring Boot 3.4 + Java 21 + PostgreSQL 16 + Flyway + Redis) — đủ ranh giới module sạch mà không gánh chi phí vận hành của Microservices.
3. PostgreSQL 16 là nguồn sự thật duy nhất. Payment, Carrier và Notification chỉ kết nối qua Adapter + `webhook_inbox` idempotent.
4. Tách biệt tuyệt đối 4 trục trạng thái: `OrderStatus`, `PaymentStatus`, `FulfillmentStatus`, `ReturnStatus`.

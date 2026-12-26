# Design System — MASTER.md (Ánh Huy Bed)

> Chuẩn hóa theo `ui-ux-pro-max` (10 lớp ưu tiên UX) và `design-taste-frontend` (Product & Place, anti-AI-slop).

## 1. Phân tách 2 ngôn ngữ giao diện

| Tiêu chí | `storefront/` (Khách mua hàng) | `admin/` (Vận hành OMS/ERP) |
| :--- | :--- | :--- |
| **Mục tiêu** | Tạo cảm giác tin cậy, êm dịu giấc ngủ, dễ chọn size/chất liệu | Mật độ thông tin cao, thao tác nhanh, hỗ trợ quét mã vạch |
| **Nền chính** | Warm Linen `#F8F6F1` / Surface `#FFFFFF` | Cool Neutral `#F4F6F8` / Sidebar `#0F1C26` |
| **Màu chủ đạo** | Deep Sleep Slate `#162B3A`, Accent Clay `#A85B32` | Operational Teal-Blue `#145374`, Danger `#B91C1C` |
| **Cỡ chữ cơ bản** | `16px`, `line-height: 1.55` | `14px`, `line-height: 1.5` (bảng dữ liệu rõ hàng/cột) |
| **Ảnh & Visual** | 100% ảnh thật sản phẩm/phòng ngủ (WebP 4:3 / 1:1); không shader/WebGL trang trí | Chỉ dùng icon SVG (`lucide-react`), badge trạng thái có nhãn chữ (không chỉ dùng màu) |

## 2. Quy tắc bắt buộc (Pre-Delivery Checklist)
1. **Accessibility (WCAG AA)**: Tương phản chữ ≥ 4.5:1, icon/border ≥ 3:1; giữ `focus-visible` rõ ràng; mọi nút icon đều có `aria-label`.
2. **Touch & Interaction**: Vùng bấm tối thiểu `44×44px` trên Storefront; trạng thái hover/press/loading rõ ràng.
3. **Performance**: Dùng `next/image` (WebP/AVIF), đặt sẵn kích thước khung để CLS < 0.1.
4. **Reduced Motion**: Tôn trọng `@media (prefers-reduced-motion: reduce)`.
5. **Forms**: Nhãn luôn hiển thị phía trên ô nhập, báo lỗi sát trường nhập liệu.

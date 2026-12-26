# Hợp Đồng Webhook Vận Chuyển & Thông Báo Đơn Hàng (BE5 — Weeks 1–4)

## 1. Carrier Tracking Webhook (`POST /api/v1/webhooks/carriers/{provider}`)

- **Header xác thực**: `X-Carrier-Signature: <hex-hmac-sha256>` (so sánh constant-time với secret của provider).
- **Idempotency**: Khóa duy nhất `(provider, eventId)` lưu trong bảng `webhook_inbox`. Nếu `eventId` đã tồn tại, trả `200 OK` và bỏ qua không cập nhật lặp.

### Payload mẫu
```json
{
  "eventId": "ghn-evt-20261213-998811",
  "trackingNumber": "GHN-AHB-0001",
  "status": "IN_TRANSIT",
  "description": "Đơn hàng đã rời kho phân loại Tân Bình",
  "location": "Kho Tân Bình, TP.HCM",
  "occurredAt": "2026-12-13T14:30:00Z"
}
```

### Ánh xạ trạng thái Shipment -> Order.fulfillmentStatus
| `ShipmentStatus` | `Order.fulfillmentStatus` |
| :--- | :--- |
| `READY_TO_SHIP` | `HANDED_OVER` |
| `IN_TRANSIT` / `OUT_FOR_DELIVERY` | `IN_TRANSIT` |
| `DELIVERED` | `DELIVERED` |
| `RETURNING` | `RETURNING` |
| `RETURNED` | `RETURNED` |

---

## 2. Hợp đồng Thông báo Xác nhận Đơn hàng (`OrderConfirmedNotification`)

```json
{
  "eventType": "ORDER_CONFIRMED",
  "orderCode": "AHB-20261213-0001",
  "customerName": "Nguyễn Minh Anh",
  "recipientPhone": "0909111222",
  "recipientEmail": "khachhang@anhhuybed.local",
  "totalVnd": 9180000,
  "paymentStatus": "PAID",
  "occurredAt": "2026-12-13T10:00:00Z"
}
```

## 3. Hợp đồng Thông báo Trạng thái Vận chuyển (`ShipmentStatusNotification`)

```json
{
  "eventType": "SHIPMENT_STATUS_CHANGED",
  "orderCode": "AHB-20261213-0001",
  "carrierCode": "MANUAL",
  "trackingNumber": "AHB-TRK-0001",
  "shipmentStatus": "IN_TRANSIT",
  "description": "Đơn hàng đang trên đường giao đến bạn",
  "recipientPhone": "0909111222",
  "occurredAt": "2026-12-13T14:30:00Z"
}
```

> **Quy tắc bảo mật log**: Khi ghi log nội bộ, mọi số điện thoại và email bắt buộc đi qua `PiiMaskingUtil` (ví dụ `090****222`).

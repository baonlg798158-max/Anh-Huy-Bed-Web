-- Orders marked PAID before "Nhận tiền" existed have no payment rows; book the remainder so the cashbook shows the money.
INSERT INTO order_payments (order_id, amount_vnd, method, note, received_at)
SELECT o.id, o.total_vnd - COALESCE(p.paid, 0),
       CASE WHEN o.channel = 'SHOWROOM' THEN 'CASH' ELSE 'BANK_TRANSFER' END,
       'Ghi nhận tự động từ trạng thái Đã thanh toán', o.updated_at
FROM orders o
LEFT JOIN (SELECT order_id, SUM(amount_vnd) AS paid FROM order_payments GROUP BY order_id) p ON p.order_id = o.id
WHERE o.payment_status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED') AND o.total_vnd - COALESCE(p.paid, 0) > 0;

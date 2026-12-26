-- Guests order with name + phone + address only. Group earlier guest orders by phone into customer records
-- (no password) so the admin customer list shows every buyer and their order history.
INSERT INTO customers (phone, full_name, status)
SELECT DISTINCT ON (o.customer_phone) o.customer_phone, left(o.customer_name, 150), 'ACTIVE'
FROM orders o
WHERE o.customer_id IS NULL AND o.customer_phone IS NOT NULL AND length(o.customer_phone) <= 20
ORDER BY o.customer_phone, o.created_at DESC
ON CONFLICT (phone) DO NOTHING;

UPDATE orders o SET customer_id = c.id
FROM customers c
WHERE o.customer_id IS NULL AND c.phone = o.customer_phone;

INSERT INTO customer_addresses (customer_id, recipient_name, phone, street_address, is_default)
SELECT DISTINCT ON (o.customer_id) o.customer_id, left(o.customer_name, 150), o.customer_phone, o.shipping_address, TRUE
FROM orders o
WHERE o.customer_id IS NOT NULL AND o.shipping_address IS NOT NULL AND o.shipping_address <> 'Nhận tại showroom'
  AND NOT EXISTS (SELECT 1 FROM customer_addresses a WHERE a.customer_id = o.customer_id)
ORDER BY o.customer_id, o.created_at DESC;

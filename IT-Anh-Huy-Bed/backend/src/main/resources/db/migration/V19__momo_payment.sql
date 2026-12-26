-- Khách có thể chọn chuyển qua ví MoMo (nhân viên xác nhận đã nhận tiền).
ALTER TABLE orders DROP CONSTRAINT orders_preferred_payment_check;
ALTER TABLE orders ADD CONSTRAINT orders_preferred_payment_check CHECK (preferred_payment IN ('QR', 'COD', 'MOMO'));

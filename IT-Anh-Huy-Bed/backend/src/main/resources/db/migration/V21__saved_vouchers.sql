-- Voucher khách đã lưu (tài khoản). Khách vãng lai lưu ở trình duyệt.
CREATE TABLE customer_saved_vouchers (
    customer_id  BIGINT      NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    promotion_id BIGINT      NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
    saved_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (customer_id, promotion_id)
);
CREATE INDEX idx_saved_vouchers_promotion ON customer_saved_vouchers(promotion_id);

-- Thanh toán QR tự xác nhận: giao dịch ngân hàng nhận qua webhook (SePay) và khớp với đơn theo nội dung chuyển khoản.

-- Mã thanh toán = mã đơn bỏ ký tự đặc biệt (ngân hàng thường xóa dấu gạch trong nội dung chuyển khoản).
ALTER TABLE orders ADD COLUMN payment_ref TEXT GENERATED ALWAYS AS (regexp_replace(upper(order_code), '[^A-Z0-9]', '', 'g')) STORED;
CREATE INDEX idx_orders_payment_ref ON orders (payment_ref);
-- Khách chọn trên web: QR (chuyển khoản) hoặc COD.
ALTER TABLE orders ADD COLUMN preferred_payment TEXT CHECK (preferred_payment IN ('QR', 'COD'));

CREATE TABLE bank_transactions (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider         TEXT NOT NULL CHECK (provider IN ('SEPAY', 'TEST')),
    provider_txn_id  TEXT NOT NULL CHECK (length(provider_txn_id) <= 80),
    gateway          TEXT CHECK (length(gateway) <= 80),
    account_number   TEXT CHECK (length(account_number) <= 40),
    transfer_type    TEXT NOT NULL CHECK (transfer_type IN ('IN', 'OUT')),
    amount_vnd       BIGINT NOT NULL CHECK (amount_vnd >= 0),
    content          TEXT CHECK (length(content) <= 1000),
    payment_code     TEXT CHECK (length(payment_code) <= 80),
    reference_code   TEXT CHECK (length(reference_code) <= 80),
    txn_time         TIMESTAMPTZ NOT NULL,
    status           TEXT NOT NULL CHECK (status IN ('MATCHED', 'PARTIAL', 'OVERPAID', 'UNMATCHED', 'IGNORED', 'OUTGOING')),
    order_id         BIGINT REFERENCES orders(id) ON DELETE SET NULL,
    applied_vnd      BIGINT NOT NULL DEFAULT 0,
    note             TEXT CHECK (length(note) <= 500),
    matched_by       BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    raw_json         JSONB,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_txn_id)
);
CREATE INDEX idx_bank_txn_status ON bank_transactions (status, txn_time DESC);
CREATE INDEX idx_bank_txn_order ON bank_transactions (order_id);

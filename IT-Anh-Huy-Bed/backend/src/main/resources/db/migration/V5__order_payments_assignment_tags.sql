-- Sapo-style order handling: manual partial payments ("Nhận tiền"), assigned staff, delivery appointment, tags, archive.
CREATE TABLE order_payments (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id      BIGINT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    amount_vnd    BIGINT NOT NULL CHECK (amount_vnd > 0),
    method        TEXT NOT NULL CHECK (method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'COD', 'EWALLET', 'OTHER')),
    reference     TEXT CHECK (reference IS NULL OR length(reference) <= 120),
    note          TEXT CHECK (note IS NULL OR length(note) <= 500),
    received_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by    BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_order_payments_order_id ON order_payments(order_id);

ALTER TABLE orders
    ADD COLUMN assigned_to    BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    ADD COLUMN delivery_date  DATE,
    ADD COLUMN tags           TEXT CHECK (tags IS NULL OR length(tags) <= 300),
    ADD COLUMN archived_at    TIMESTAMPTZ;

INSERT INTO app_settings (setting_key, value_text) VALUES
    ('payment.bank_bin', ''),
    ('payment.bank_account', ''),
    ('payment.bank_account_name', '')
ON CONFLICT (setting_key) DO NOTHING;

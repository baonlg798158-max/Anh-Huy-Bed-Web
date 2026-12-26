-- Sổ quỹ: manual receipts/payments. Money from orders, refunds and supplier payments is read from
-- their own tables and shown alongside, so nothing is entered twice.
CREATE TABLE cash_entries (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    direction     TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
    fund          TEXT NOT NULL CHECK (fund IN ('CASH', 'BANK')),
    amount_vnd    BIGINT NOT NULL CHECK (amount_vnd > 0),
    category      TEXT NOT NULL CHECK (length(category) <= 80),
    counterparty  TEXT CHECK (length(counterparty) <= 200),
    note          TEXT CHECK (length(note) <= 1000),
    occurred_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    cancelled_at  TIMESTAMPTZ,
    created_by    BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_cash_entries_occurred ON cash_entries(occurred_at DESC);

-- Cost of goods per order line, captured from the variant's average cost when the order is created
-- and again when it completes (stock leaves the warehouse), so profit reports use the cost at sale time.
ALTER TABLE order_lines ADD COLUMN cost_vnd BIGINT NOT NULL DEFAULT 0 CHECK (cost_vnd >= 0);
UPDATE order_lines l SET cost_vnd = v.cost_vnd FROM product_variants v WHERE v.id = l.variant_id;

INSERT INTO app_settings (setting_key, value_text) VALUES ('cash.opening_cash', '0'), ('cash.opening_bank', '0')
ON CONFLICT (setting_key) DO NOTHING;

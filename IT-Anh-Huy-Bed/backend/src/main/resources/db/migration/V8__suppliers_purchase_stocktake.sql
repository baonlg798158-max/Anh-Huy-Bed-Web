-- Sapo-style warehouse documents: suppliers, purchase orders (phiếu nhập), supplier payments, stocktakes (kiểm kho).
CREATE TABLE suppliers (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    name        TEXT NOT NULL CHECK (length(name) <= 200),
    phone       TEXT CHECK (length(phone) <= 20),
    email       TEXT CHECK (length(email) <= 160),
    address     TEXT CHECK (length(address) <= 500),
    tax_code    TEXT CHECK (length(tax_code) <= 20),
    note        TEXT CHECK (length(note) <= 1000),
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE purchase_orders (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    supplier_id   BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    warehouse_id  BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    status        TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'RECEIVED', 'CANCELLED')),
    subtotal_vnd  BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_vnd >= 0),
    discount_vnd  BIGINT NOT NULL DEFAULT 0 CHECK (discount_vnd >= 0),
    total_vnd     BIGINT NOT NULL DEFAULT 0 CHECK (total_vnd >= 0),
    note          TEXT CHECK (length(note) <= 1000),
    expected_on   DATE,
    received_at   TIMESTAMPTZ,
    created_by    BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (discount_vnd <= subtotal_vnd)
);
CREATE INDEX idx_purchase_orders_supplier ON purchase_orders(supplier_id);
CREATE INDEX idx_purchase_orders_status ON purchase_orders(status, created_at DESC);

CREATE TABLE purchase_order_lines (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    variant_id        BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    quantity          INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost_vnd     BIGINT NOT NULL CHECK (unit_cost_vnd >= 0),
    line_total_vnd    BIGINT NOT NULL CHECK (line_total_vnd >= 0),
    lot_code          TEXT CHECK (length(lot_code) <= 64),
    expires_on        DATE
);
CREATE INDEX idx_purchase_order_lines_po ON purchase_order_lines(purchase_order_id);

CREATE TABLE supplier_payments (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
    amount_vnd        BIGINT NOT NULL CHECK (amount_vnd > 0),
    method            TEXT NOT NULL CHECK (method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'EWALLET', 'OTHER')),
    reference         TEXT CHECK (length(reference) <= 120),
    note              TEXT CHECK (length(note) <= 500),
    paid_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by        BIGINT REFERENCES staff_users(id) ON DELETE SET NULL
);
CREATE INDEX idx_supplier_payments_po ON supplier_payments(purchase_order_id);

CREATE TABLE stocktakes (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    warehouse_id  BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    status        TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'BALANCED', 'CANCELLED')),
    note          TEXT CHECK (length(note) <= 1000),
    balanced_at   TIMESTAMPTZ,
    created_by    BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stocktake_lines (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    stocktake_id  BIGINT NOT NULL REFERENCES stocktakes(id) ON DELETE CASCADE,
    variant_id    BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    system_qty    INTEGER NOT NULL,
    counted_qty   INTEGER CHECK (counted_qty IS NULL OR counted_qty >= 0),
    reason        TEXT CHECK (length(reason) <= 200),
    UNIQUE (stocktake_id, variant_id)
);
CREATE INDEX idx_stocktake_lines_st ON stocktake_lines(stocktake_id);

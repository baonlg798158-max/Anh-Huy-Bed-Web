-- V2: Core Commerce Domain — Catalog, Variants/SKU, Inventory Ledger, Orders (Snapshot), Payments & Webhook Inbox
-- Invariants:
--   1. OrderStatus, PaymentStatus, FulfillmentStatus are strictly separated
--   2. OrderLine snapshots SKU, name, unit_price, discount, tax at order time
--   3. Inventory uses append-only ledger (inventory_movements) + balance guard (available = on_hand - reserved >= 0)
--   4. webhook_inbox enforces UNIQUE(provider, event_id) for idempotency

CREATE TABLE categories (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    parent_id   BIGINT REFERENCES categories(id) ON DELETE SET NULL,
    name        TEXT NOT NULL CHECK (length(name) <= 120),
    slug        TEXT NOT NULL UNIQUE CHECK (length(slug) <= 140),
    sort_order  INTEGER NOT NULL DEFAULT 0,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_categories_parent_id ON categories(parent_id);

CREATE TABLE products (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id     BIGINT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    name            TEXT NOT NULL CHECK (length(name) <= 200),
    slug            TEXT NOT NULL UNIQUE CHECK (length(slug) <= 220),
    brand           TEXT CHECK (length(brand) <= 100),
    summary         TEXT,
    description     TEXT,
    specs_json      JSONB NOT NULL DEFAULT '{}'::jsonb,
    layers_json     JSONB NOT NULL DEFAULT '[]'::jsonb,
    status          TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT', 'ACTIVE', 'ARCHIVED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_products_category_id ON products(category_id);
CREATE INDEX idx_products_status ON products(status) WHERE status = 'ACTIVE';

CREATE TABLE product_variants (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id        BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku               TEXT NOT NULL UNIQUE CHECK (length(sku) <= 64),
    barcode           TEXT UNIQUE CHECK (length(barcode) <= 64),
    size_label        TEXT CHECK (length(size_label) <= 40),
    color_label       TEXT CHECK (length(color_label) <= 40),
    price_vnd         BIGINT NOT NULL CHECK (price_vnd >= 0),
    compare_at_vnd    BIGINT CHECK (compare_at_vnd IS NULL OR compare_at_vnd >= 0),
    cost_vnd          BIGINT NOT NULL DEFAULT 0 CHECK (cost_vnd >= 0),
    image_url         TEXT,
    weight_grams      INTEGER CHECK (weight_grams IS NULL OR weight_grams >= 0),
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    version           BIGINT NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_product_variants_product_id ON product_variants(product_id);

CREATE TABLE inventory_balances (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warehouse_id  BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    variant_id    BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    on_hand       INTEGER NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
    reserved      INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
    version       BIGINT NOT NULL DEFAULT 0,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (warehouse_id, variant_id),
    CHECK (on_hand >= reserved)
);
CREATE INDEX idx_inventory_balances_variant_id ON inventory_balances(variant_id);

CREATE TABLE inventory_movements (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warehouse_id    BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    variant_id      BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    movement_type   TEXT NOT NULL CHECK (movement_type IN (
                        'PURCHASE_IN', 'RESERVE', 'RELEASE_RESERVE',
                        'FULFILL_OUT', 'TRANSFER_IN', 'TRANSFER_OUT',
                        'STOCKTAKE_ADJUST', 'RETURN_RESTOCK'
                    )),
    quantity_delta  INTEGER NOT NULL CHECK (quantity_delta <> 0),
    reference_type  TEXT CHECK (length(reference_type) <= 64),
    reference_id    TEXT CHECK (length(reference_id) <= 80),
    note            TEXT,
    actor_id        BIGINT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_inventory_movements_wh_var ON inventory_movements(warehouse_id, variant_id, created_at DESC);

CREATE TABLE orders (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_code          TEXT NOT NULL UNIQUE CHECK (length(order_code) <= 32),
    idempotency_key     TEXT UNIQUE CHECK (length(idempotency_key) <= 100),
    branch_id           BIGINT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    customer_id         BIGINT,
    customer_name       TEXT NOT NULL CHECK (length(customer_name) <= 150),
    customer_phone      TEXT NOT NULL CHECK (length(customer_phone) <= 20),
    customer_email      TEXT CHECK (length(customer_email) <= 160),
    shipping_address    TEXT NOT NULL,
    channel             TEXT NOT NULL DEFAULT 'WEB' CHECK (channel IN ('WEB', 'POS', 'PHONE', 'ZALO')),
    order_status        TEXT NOT NULL DEFAULT 'PENDING_CONFIRMATION' CHECK (order_status IN (
                            'DRAFT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'COMPLETED', 'CANCELLED'
                        )),
    payment_status      TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN (
                            'UNPAID', 'PENDING', 'PARTIALLY_PAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED'
                        )),
    fulfillment_status  TEXT NOT NULL DEFAULT 'UNFULFILLED' CHECK (fulfillment_status IN (
                            'UNFULFILLED', 'PICKING', 'PACKED', 'HANDED_OVER', 'IN_TRANSIT', 'DELIVERED', 'RETURNING', 'RETURNED'
                        )),
    subtotal_vnd        BIGINT NOT NULL CHECK (subtotal_vnd >= 0),
    discount_vnd        BIGINT NOT NULL DEFAULT 0 CHECK (discount_vnd >= 0),
    shipping_fee_vnd    BIGINT NOT NULL DEFAULT 0 CHECK (shipping_fee_vnd >= 0),
    tax_vnd             BIGINT NOT NULL DEFAULT 0 CHECK (tax_vnd >= 0),
    total_vnd           BIGINT NOT NULL CHECK (total_vnd >= 0),
    note                TEXT,
    version             BIGINT NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_orders_branch_status ON orders(branch_id, order_status, created_at DESC);
CREATE INDEX idx_orders_phone ON orders(customer_phone);

CREATE TABLE order_lines (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id        BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    variant_id      BIGINT REFERENCES product_variants(id) ON DELETE SET NULL,
    sku_snapshot    TEXT NOT NULL CHECK (length(sku_snapshot) <= 64),
    name_snapshot   TEXT NOT NULL CHECK (length(name_snapshot) <= 220),
    size_snapshot   TEXT CHECK (length(size_snapshot) <= 40),
    color_snapshot  TEXT CHECK (length(color_snapshot) <= 40),
    quantity        INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_vnd  BIGINT NOT NULL CHECK (unit_price_vnd >= 0),
    discount_vnd    BIGINT NOT NULL DEFAULT 0 CHECK (discount_vnd >= 0),
    tax_vnd         BIGINT NOT NULL DEFAULT 0 CHECK (tax_vnd >= 0),
    line_total_vnd  BIGINT NOT NULL CHECK (line_total_vnd >= 0)
);
CREATE INDEX idx_order_lines_order_id ON order_lines(order_id);

CREATE TABLE payment_attempts (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id        BIGINT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    method          TEXT NOT NULL CHECK (method IN ('COD', 'VIETQR', 'VNPAY', 'MOMO', 'CASH')),
    status          TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'REFUNDED')),
    amount_vnd      BIGINT NOT NULL CHECK (amount_vnd >= 0),
    provider_ref    TEXT CHECK (length(provider_ref) <= 120),
    payment_url     TEXT,
    raw_metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_attempts_order_id ON payment_attempts(order_id);
CREATE INDEX idx_payment_attempts_provider_ref ON payment_attempts(provider_ref) WHERE provider_ref IS NOT NULL;

CREATE TABLE webhook_inbox (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider        TEXT NOT NULL CHECK (length(provider) <= 40),
    event_id        TEXT NOT NULL CHECK (length(event_id) <= 120),
    event_type      TEXT CHECK (length(event_type) <= 80),
    payload_json    JSONB NOT NULL,
    status          TEXT NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED')),
    error_message   TEXT,
    received_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at    TIMESTAMPTZ,
    UNIQUE (provider, event_id)
);
CREATE INDEX idx_webhook_inbox_status ON webhook_inbox(status) WHERE status IN ('RECEIVED', 'FAILED');

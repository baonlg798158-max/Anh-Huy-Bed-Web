-- V4: Owner answers 2026-12-15
--   * category images, VAT-inclusive prices, warranty months per product
--   * owner-managed attribute values (size / color / thickness / material)
--   * price lists per customer group
--   * sales channels FB / showroom / Zalo / Shopee, manual admin orders, invoice info
--   * inventory lots + expiry
--   * app settings, promotions, shipping carriers & rates, warranties, staff password reset

ALTER TABLE categories
    ADD COLUMN image_url   TEXT,
    ADD COLUMN description TEXT;

ALTER TABLE products
    ADD COLUMN vat_rate        INTEGER NOT NULL DEFAULT 10 CHECK (vat_rate BETWEEN 0 AND 100),
    ADD COLUMN warranty_months INTEGER NOT NULL DEFAULT 0 CHECK (warranty_months BETWEEN 0 AND 600);

ALTER TABLE product_variants
    ADD COLUMN thickness_label TEXT CHECK (thickness_label IS NULL OR length(thickness_label) <= 40),
    ADD COLUMN material_label  TEXT CHECK (material_label IS NULL OR length(material_label) <= 80);

CREATE TABLE attribute_values (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    attribute_type  TEXT NOT NULL CHECK (attribute_type IN ('SIZE', 'COLOR', 'THICKNESS', 'MATERIAL')),
    value           TEXT NOT NULL CHECK (length(value) <= 80),
    color_hex       TEXT CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$'),
    sort_order      INTEGER NOT NULL DEFAULT 0,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (attribute_type, value)
);

INSERT INTO attribute_values (attribute_type, value, sort_order) VALUES
    ('SIZE', '1m2x2m', 1), ('SIZE', '1m4x2m', 2), ('SIZE', '1m6x2m', 3),
    ('SIZE', '1m8x2m', 4), ('SIZE', '2m2x2m', 5);

CREATE TABLE price_list_items (
    customer_group_id BIGINT NOT NULL REFERENCES customer_groups(id) ON DELETE CASCADE,
    variant_id        BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    price_vnd         BIGINT NOT NULL CHECK (price_vnd >= 0),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (customer_group_id, variant_id)
);
CREATE INDEX idx_price_list_items_variant_id ON price_list_items(variant_id);

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_channel_check;
ALTER TABLE orders
    ADD CONSTRAINT orders_channel_check CHECK (channel IN ('WEB', 'POS', 'PHONE', 'ZALO', 'FACEBOOK', 'SHOWROOM', 'SHOPEE')),
    ADD COLUMN customer_group_id  BIGINT REFERENCES customer_groups(id) ON DELETE SET NULL,
    ADD COLUMN promotion_code     TEXT CHECK (promotion_code IS NULL OR length(promotion_code) <= 40),
    ADD COLUMN carrier_code       TEXT CHECK (carrier_code IS NULL OR length(carrier_code) <= 40),
    ADD COLUMN stock_state        TEXT NOT NULL DEFAULT 'NONE' CHECK (stock_state IN ('NONE', 'RESERVED', 'DEDUCTED', 'RELEASED')),
    ADD COLUMN invoice_requested  BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN invoice_company    TEXT CHECK (invoice_company IS NULL OR length(invoice_company) <= 200),
    ADD COLUMN invoice_tax_code   TEXT CHECK (invoice_tax_code IS NULL OR length(invoice_tax_code) <= 20),
    ADD COLUMN invoice_address    TEXT,
    ADD COLUMN invoice_email      TEXT CHECK (invoice_email IS NULL OR length(invoice_email) <= 160),
    ADD COLUMN created_by         BIGINT,
    ADD COLUMN cancel_reason      TEXT;

CREATE TABLE order_status_history (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id      BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    field         TEXT NOT NULL CHECK (field IN ('ORDER', 'PAYMENT', 'FULFILLMENT')),
    from_status   TEXT,
    to_status     TEXT NOT NULL,
    note          TEXT,
    actor_type    TEXT NOT NULL CHECK (actor_type IN ('STAFF', 'CUSTOMER', 'SYSTEM', 'WEBHOOK')),
    actor_id      BIGINT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_order_status_history_order_id ON order_status_history(order_id, created_at);

ALTER TABLE inventory_movements
    ADD COLUMN lot_code TEXT CHECK (lot_code IS NULL OR length(lot_code) <= 60);

CREATE TABLE inventory_lots (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warehouse_id     BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    variant_id       BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    lot_code         TEXT NOT NULL CHECK (length(lot_code) <= 60),
    manufactured_on  DATE,
    expires_on       DATE,
    quantity         INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (warehouse_id, variant_id, lot_code)
);
CREATE INDEX idx_inventory_lots_variant_id ON inventory_lots(variant_id);
CREATE INDEX idx_inventory_lots_expires_on ON inventory_lots(expires_on) WHERE quantity > 0;

CREATE TABLE app_settings (
    setting_key  TEXT PRIMARY KEY CHECK (length(setting_key) <= 80),
    value_text   TEXT NOT NULL,
    updated_by   BIGINT,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO app_settings (setting_key, value_text) VALUES
    ('store.name', 'Ánh Huy Bed'),
    ('store.phone', ''),
    ('store.address', ''),
    ('store.tax_code', ''),
    ('notify.order_email', 'anhhuythebeadshop@gmail.com'),
    ('inventory.low_stock_threshold', '2'),
    ('warranty.policy_text', '');

CREATE TABLE promotions (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code               TEXT UNIQUE CHECK (code IS NULL OR length(code) <= 40),
    name               TEXT NOT NULL CHECK (length(name) <= 150),
    promo_type         TEXT NOT NULL CHECK (promo_type IN ('ORDER_PERCENT', 'ORDER_AMOUNT', 'FREESHIP')),
    value              BIGINT NOT NULL DEFAULT 0 CHECK (value >= 0),
    min_order_vnd      BIGINT NOT NULL DEFAULT 0 CHECK (min_order_vnd >= 0),
    max_discount_vnd   BIGINT CHECK (max_discount_vnd IS NULL OR max_discount_vnd >= 0),
    usage_limit        INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
    used_count         INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    customer_group_id  BIGINT REFERENCES customer_groups(id) ON DELETE SET NULL,
    channels           TEXT NOT NULL DEFAULT '' CHECK (length(channels) <= 200),
    starts_at          TIMESTAMPTZ,
    ends_at            TIMESTAMPTZ,
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    note               TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (promo_type <> 'ORDER_PERCENT' OR value <= 100),
    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE TABLE shipping_carriers (
    id                     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code                   TEXT NOT NULL UNIQUE CHECK (length(code) <= 40),
    name                   TEXT NOT NULL CHECK (length(name) <= 120),
    tracking_url_template  TEXT,
    is_active              BOOLEAN NOT NULL DEFAULT TRUE,
    note                   TEXT,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO shipping_carriers (code, name, tracking_url_template) VALUES
    ('SELF', 'Cửa hàng tự giao', NULL),
    ('GHN', 'Giao Hàng Nhanh', 'https://donhang.ghn.vn/?order_code={code}'),
    ('GHTK', 'Giao Hàng Tiết Kiệm', 'https://i.ghtk.vn/{code}'),
    ('VTP', 'Viettel Post', 'https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/?code={code}'),
    ('JT', 'J&T Express', 'https://jtexpress.vn/vi/tracking?type=track&billcode={code}');

CREATE TABLE shipping_rates (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name           TEXT NOT NULL CHECK (length(name) <= 120),
    carrier_id     BIGINT REFERENCES shipping_carriers(id) ON DELETE SET NULL,
    province       TEXT CHECK (province IS NULL OR length(province) <= 100),
    min_order_vnd  BIGINT NOT NULL DEFAULT 0 CHECK (min_order_vnd >= 0),
    fee_vnd        BIGINT NOT NULL DEFAULT 0 CHECK (fee_vnd >= 0),
    sort_order     INTEGER NOT NULL DEFAULT 0,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE warranties (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warranty_code   TEXT NOT NULL UNIQUE CHECK (length(warranty_code) <= 40),
    order_id        BIGINT REFERENCES orders(id) ON DELETE SET NULL,
    order_line_id   BIGINT REFERENCES order_lines(id) ON DELETE SET NULL,
    variant_id      BIGINT REFERENCES product_variants(id) ON DELETE SET NULL,
    product_name    TEXT NOT NULL CHECK (length(product_name) <= 220),
    sku             TEXT CHECK (sku IS NULL OR length(sku) <= 64),
    customer_name   TEXT NOT NULL CHECK (length(customer_name) <= 150),
    customer_phone  TEXT NOT NULL CHECK (length(customer_phone) <= 20),
    starts_on       DATE NOT NULL,
    ends_on         DATE NOT NULL,
    status          TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOID')),
    note            TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (ends_on >= starts_on)
);
CREATE INDEX idx_warranties_phone ON warranties(customer_phone);
CREATE INDEX idx_warranties_order_id ON warranties(order_id);

CREATE TABLE warranty_claims (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warranty_id  BIGINT NOT NULL REFERENCES warranties(id) ON DELETE CASCADE,
    issue        TEXT NOT NULL,
    resolution   TEXT,
    status       TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED')),
    created_by   BIGINT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_warranty_claims_warranty_id ON warranty_claims(warranty_id);

CREATE TABLE staff_password_tokens (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    staff_user_id  BIGINT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
    token_hash     TEXT NOT NULL UNIQUE CHECK (length(token_hash) <= 128),
    expires_at     TIMESTAMPTZ NOT NULL,
    used_at        TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_staff_password_tokens_staff ON staff_password_tokens(staff_user_id);

CREATE SEQUENCE order_code_seq;

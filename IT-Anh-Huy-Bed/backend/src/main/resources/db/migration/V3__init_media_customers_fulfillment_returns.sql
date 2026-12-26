-- V3: Product Media, Refresh Tokens, Customers & Groups, Fulfillments, Shipments, Tracking Events & Returns
-- Follows PostgreSQL best practices: BIGINT GENERATED ALWAYS AS IDENTITY, TIMESTAMPTZ, TEXT + CHECK, explicit FK indexes

-- Normalize audit_logs.ip_address to TEXT for clean Hibernate 6 ddl-auto: validate mapping
ALTER TABLE audit_logs
    ALTER COLUMN ip_address TYPE TEXT USING host(ip_address);
ALTER TABLE audit_logs
    ADD CONSTRAINT chk_audit_logs_ip_length CHECK (ip_address IS NULL OR length(ip_address) <= 45);

CREATE TABLE product_images (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id  BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id  BIGINT REFERENCES product_variants(id) ON DELETE SET NULL,
    image_url   TEXT NOT NULL,
    alt_text    TEXT CHECK (alt_text IS NULL OR length(alt_text) <= 200),
    sort_order  INTEGER NOT NULL DEFAULT 0,
    is_primary  BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_product_images_product_id ON product_images(product_id, sort_order);
CREATE INDEX idx_product_images_variant_id ON product_images(variant_id);

CREATE TABLE refresh_tokens (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_type  TEXT NOT NULL CHECK (actor_type IN ('STAFF', 'CUSTOMER')),
    actor_id    BIGINT NOT NULL,
    token_hash  TEXT NOT NULL UNIQUE CHECK (length(token_hash) <= 128),
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_tokens_actor ON refresh_tokens(actor_type, actor_id);

CREATE TABLE customer_groups (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        TEXT NOT NULL UNIQUE CHECK (length(code) <= 40),
    name        TEXT NOT NULL CHECK (length(name) <= 120),
    description TEXT,
    group_type  TEXT NOT NULL DEFAULT 'MANUAL' CHECK (group_type IN ('MANUAL', 'AUTO')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE customers (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email               TEXT UNIQUE CHECK (email IS NULL OR length(email) <= 160),
    phone               TEXT NOT NULL UNIQUE CHECK (length(phone) <= 20),
    password_hash       TEXT,
    full_name           TEXT NOT NULL CHECK (length(full_name) <= 150),
    status              TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED', 'DISABLED')),
    marketing_consent   BOOLEAN NOT NULL DEFAULT FALSE,
    note                TEXT,
    failed_login_count  INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
    locked_until        TIMESTAMPTZ,
    last_login_at       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_customers_email_lower ON customers (lower(email));

CREATE TABLE customer_group_members (
    customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    group_id    BIGINT NOT NULL REFERENCES customer_groups(id) ON DELETE CASCADE,
    PRIMARY KEY (customer_id, group_id)
);
CREATE INDEX idx_customer_group_members_group_id ON customer_group_members(group_id);

CREATE TABLE customer_addresses (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id     BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    recipient_name  TEXT NOT NULL CHECK (length(recipient_name) <= 150),
    phone           TEXT NOT NULL CHECK (length(phone) <= 20),
    province        TEXT CHECK (province IS NULL OR length(province) <= 100),
    district        TEXT CHECK (district IS NULL OR length(district) <= 100),
    ward            TEXT CHECK (ward IS NULL OR length(ward) <= 100),
    street_address  TEXT NOT NULL,
    is_default      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_customer_addresses_customer_id ON customer_addresses(customer_id);

ALTER TABLE orders
    ADD CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX idx_orders_customer_id ON orders(customer_id, created_at DESC);

CREATE TABLE fulfillments (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id          BIGINT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    warehouse_id      BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    fulfillment_code  TEXT NOT NULL UNIQUE CHECK (length(fulfillment_code) <= 40),
    status            TEXT NOT NULL DEFAULT 'PICKING' CHECK (status IN ('PICKING', 'PACKED', 'HANDED_OVER', 'CANCELLED')),
    packed_by         BIGINT,
    note              TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fulfillments_order_id ON fulfillments(order_id);
CREATE INDEX idx_fulfillments_warehouse_id ON fulfillments(warehouse_id);

CREATE TABLE shipments (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id          BIGINT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    fulfillment_id    BIGINT REFERENCES fulfillments(id) ON DELETE SET NULL,
    carrier_code      TEXT NOT NULL CHECK (length(carrier_code) <= 40),
    tracking_number   TEXT CHECK (tracking_number IS NULL OR length(tracking_number) <= 80),
    status            TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN (
                          'PENDING', 'READY_TO_SHIP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY',
                          'DELIVERED', 'FAILED_DELIVERY', 'RETURNING', 'RETURNED', 'CANCELLED'
                      )),
    shipping_fee_vnd  BIGINT NOT NULL DEFAULT 0 CHECK (shipping_fee_vnd >= 0),
    cod_amount_vnd    BIGINT NOT NULL DEFAULT 0 CHECK (cod_amount_vnd >= 0),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_shipments_order_id ON shipments(order_id);
CREATE INDEX idx_shipments_tracking_number ON shipments(tracking_number) WHERE tracking_number IS NOT NULL;

CREATE TABLE tracking_events (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    shipment_id  BIGINT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    status       TEXT NOT NULL CHECK (length(status) <= 40),
    description  TEXT,
    location     TEXT CHECK (location IS NULL OR length(location) <= 200),
    occurred_at  TIMESTAMPTZ NOT NULL,
    raw_payload  JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tracking_events_shipment_id ON tracking_events(shipment_id, occurred_at DESC);

CREATE TABLE return_requests (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    return_code       TEXT NOT NULL UNIQUE CHECK (length(return_code) <= 40),
    order_id          BIGINT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    status            TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN (
                          'REQUESTED', 'APPROVED', 'RECEIVED', 'INSPECTED',
                          'RESTOCKED', 'DISCARDED', 'REFUNDED', 'REJECTED', 'CLOSED'
                      )),
    reason            TEXT NOT NULL,
    restock_decision  TEXT CHECK (restock_decision IS NULL OR restock_decision IN ('RESTOCK', 'DISCARD', 'PARTIAL')),
    refund_amount_vnd BIGINT NOT NULL DEFAULT 0 CHECK (refund_amount_vnd >= 0),
    note              TEXT,
    created_by        BIGINT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_return_requests_order_id ON return_requests(order_id);

CREATE TABLE return_items (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    return_request_id  BIGINT NOT NULL REFERENCES return_requests(id) ON DELETE CASCADE,
    order_line_id      BIGINT NOT NULL REFERENCES order_lines(id) ON DELETE RESTRICT,
    quantity           INTEGER NOT NULL CHECK (quantity > 0),
    condition_note     TEXT,
    restock            BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_return_items_return_request_id ON return_items(return_request_id);

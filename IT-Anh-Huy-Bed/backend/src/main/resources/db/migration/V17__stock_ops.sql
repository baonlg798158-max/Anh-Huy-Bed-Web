-- Kho kiểu Sapo: trả hàng nhập (trả lại nhà cung cấp), chuyển kho, vị trí lưu kho.

ALTER TABLE inventory_movements DROP CONSTRAINT IF EXISTS inventory_movements_movement_type_check;
ALTER TABLE inventory_movements ADD CONSTRAINT inventory_movements_movement_type_check CHECK (movement_type IN (
    'PURCHASE_IN', 'RESERVE', 'RELEASE_RESERVE', 'FULFILL_OUT', 'TRANSFER_IN', 'TRANSFER_OUT', 'STOCKTAKE_ADJUST', 'RETURN_RESTOCK',
    'SUPPLIER_RETURN'));

-- Trả hàng nhập: xuất kho trả NCC theo một phiếu nhập đã nhập kho. Giá trị trả trừ vào công nợ NCC; NCC có thể hoàn tiền.
CREATE TABLE supplier_returns (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code               TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    purchase_order_id  BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
    supplier_id        BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    warehouse_id       BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    total_vnd          BIGINT NOT NULL DEFAULT 0 CHECK (total_vnd >= 0),
    reason             TEXT CHECK (reason IS NULL OR length(reason) <= 500),
    created_by         BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_supplier_returns_po ON supplier_returns(purchase_order_id);
CREATE INDEX idx_supplier_returns_supplier ON supplier_returns(supplier_id);

CREATE TABLE supplier_return_lines (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supplier_return_id BIGINT NOT NULL REFERENCES supplier_returns(id) ON DELETE CASCADE,
    po_line_id         BIGINT NOT NULL REFERENCES purchase_order_lines(id) ON DELETE RESTRICT,
    variant_id         BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    quantity           INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost_vnd      BIGINT NOT NULL CHECK (unit_cost_vnd >= 0),
    line_total_vnd     BIGINT NOT NULL CHECK (line_total_vnd >= 0),
    lot_code           TEXT
);

CREATE TABLE supplier_refunds (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supplier_return_id BIGINT NOT NULL REFERENCES supplier_returns(id) ON DELETE RESTRICT,
    amount_vnd         BIGINT NOT NULL CHECK (amount_vnd > 0),
    method             TEXT NOT NULL CHECK (method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'EWALLET', 'OTHER')),
    reference          TEXT CHECK (reference IS NULL OR length(reference) <= 120),
    note               TEXT CHECK (note IS NULL OR length(note) <= 500),
    received_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by         BIGINT REFERENCES staff_users(id) ON DELETE SET NULL
);
CREATE INDEX idx_supplier_refunds_return ON supplier_refunds(supplier_return_id);

-- Chuyển kho: Nháp → Đang chuyển (xuất kho nguồn) → Đã nhận (nhập kho đích); hủy khi đang chuyển thì trả hàng về kho nguồn.
CREATE TABLE stock_transfers (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code               TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    from_warehouse_id  BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    to_warehouse_id    BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    status             TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SHIPPING', 'RECEIVED', 'CANCELLED')),
    note               TEXT CHECK (note IS NULL OR length(note) <= 1000),
    created_by         BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    shipped_at         TIMESTAMPTZ,
    received_at        TIMESTAMPTZ,
    cancelled_at       TIMESTAMPTZ,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (from_warehouse_id <> to_warehouse_id)
);
CREATE INDEX idx_stock_transfers_status ON stock_transfers(status, created_at DESC);

CREATE TABLE stock_transfer_lines (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transfer_id        BIGINT NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
    variant_id         BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    quantity           INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 100000),
    UNIQUE (transfer_id, variant_id)
);

-- Vị trí lưu kho (kệ / ngăn) và sản phẩm đặt ở vị trí nào.
CREATE TABLE storage_locations (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warehouse_id       BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    code               TEXT NOT NULL CHECK (length(code) BETWEEN 1 AND 40),
    name               TEXT CHECK (name IS NULL OR length(name) <= 150),
    note               TEXT CHECK (note IS NULL OR length(note) <= 500),
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (warehouse_id, code)
);

CREATE TABLE storage_location_items (
    location_id        BIGINT NOT NULL REFERENCES storage_locations(id) ON DELETE CASCADE,
    variant_id         BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (location_id, variant_id)
);
CREATE INDEX idx_storage_location_items_variant ON storage_location_items(variant_id);

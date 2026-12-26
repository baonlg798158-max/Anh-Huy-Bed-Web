-- Bảng giá kiểu Sapo: áp dụng cho tất cả / theo chi nhánh / theo nhóm khách / theo kênh bán.
-- Giá của bảng = giá riêng từng phiên bản nếu có, nếu không thì giá bán lẻ điều chỉnh theo % hoặc số tiền.
-- Giá nhóm khách cũ (price_list_items) chuyển thành bảng giá theo nhóm (group_id).

CREATE SEQUENCE price_list_code_seq;

CREATE TABLE price_lists (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          TEXT NOT NULL UNIQUE CHECK (length(code) BETWEEN 1 AND 40),
    name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
    scope_type    TEXT NOT NULL CHECK (scope_type IN ('ALL', 'BRANCH', 'GROUP', 'CHANNEL')),
    adjust_type   TEXT NOT NULL DEFAULT 'NONE'
                  CHECK (adjust_type IN ('NONE', 'DECREASE_PERCENT', 'INCREASE_PERCENT', 'DECREASE_AMOUNT', 'INCREASE_AMOUNT')),
    adjust_value  BIGINT NOT NULL DEFAULT 0 CHECK (adjust_value >= 0),
    rounding      INTEGER NOT NULL DEFAULT 0 CHECK (rounding IN (0, 100, 1000, 10000)),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    group_id      BIGINT UNIQUE REFERENCES customer_groups(id) ON DELETE CASCADE,
    note          TEXT CHECK (note IS NULL OR length(note) <= 500),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (adjust_type NOT IN ('DECREASE_PERCENT', 'INCREASE_PERCENT') OR adjust_value <= 100)
);

-- Đối tượng áp dụng: id chi nhánh, id nhóm khách hoặc mã kênh (WEB, SHOWROOM, ...), lưu dạng chữ.
CREATE TABLE price_list_targets (
    price_list_id BIGINT NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
    target        TEXT NOT NULL CHECK (length(target) BETWEEN 1 AND 40),
    PRIMARY KEY (price_list_id, target)
);

CREATE TABLE price_list_prices (
    price_list_id BIGINT NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
    variant_id    BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    price_vnd     BIGINT NOT NULL CHECK (price_vnd >= 0),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (price_list_id, variant_id)
);
CREATE INDEX idx_price_list_prices_variant ON price_list_prices(variant_id);

INSERT INTO price_lists (code, name, scope_type, group_id)
SELECT 'BGN' || lpad(g.id::text, 4, '0'), left('Giá ' || g.name, 150), 'GROUP', g.id
FROM customer_groups g WHERE EXISTS (SELECT 1 FROM price_list_items i WHERE i.customer_group_id = g.id);

INSERT INTO price_list_targets (price_list_id, target)
SELECT pl.id, pl.group_id::text FROM price_lists pl WHERE pl.group_id IS NOT NULL;

INSERT INTO price_list_prices (price_list_id, variant_id, price_vnd, updated_at)
SELECT pl.id, i.variant_id, i.price_vnd, i.updated_at
FROM price_list_items i JOIN price_lists pl ON pl.group_id = i.customer_group_id;

DROP TABLE price_list_items;

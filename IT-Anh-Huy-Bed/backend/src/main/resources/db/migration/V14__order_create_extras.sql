-- Sapo-like order creation: order date, delivery method & package, delivery requirement, manual discount.
ALTER TABLE orders
    ADD COLUMN ordered_at            TIMESTAMPTZ,
    ADD COLUMN shipping_method       TEXT NOT NULL DEFAULT 'CARRIER' CHECK (shipping_method IN ('CARRIER', 'SELF', 'DELIVERED', 'LATER')),
    ADD COLUMN planned_cod_vnd       BIGINT CHECK (planned_cod_vnd IS NULL OR planned_cod_vnd >= 0),
    ADD COLUMN package_weight_g      INTEGER CHECK (package_weight_g IS NULL OR package_weight_g BETWEEN 1 AND 1000000),
    ADD COLUMN package_length_cm     INTEGER CHECK (package_length_cm IS NULL OR package_length_cm BETWEEN 1 AND 1000),
    ADD COLUMN package_width_cm      INTEGER CHECK (package_width_cm IS NULL OR package_width_cm BETWEEN 1 AND 1000),
    ADD COLUMN package_height_cm     INTEGER CHECK (package_height_cm IS NULL OR package_height_cm BETWEEN 1 AND 1000),
    ADD COLUMN delivery_requirement  TEXT CHECK (delivery_requirement IS NULL OR delivery_requirement IN ('VIEW_NO_TRY', 'TRY_ALLOWED', 'NO_VIEW')),
    ADD COLUMN shipping_note         TEXT CHECK (shipping_note IS NULL OR length(shipping_note) <= 255),
    ADD COLUMN manual_discount_vnd   BIGINT NOT NULL DEFAULT 0 CHECK (manual_discount_vnd >= 0);

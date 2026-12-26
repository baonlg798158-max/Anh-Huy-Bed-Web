-- Khuyến mại kiểu Sapo: 4 loại (giảm giá đơn hàng, giảm giá sản phẩm, mua X tặng Y, miễn phí vận chuyển),
-- dùng mã hoặc tự áp dụng (chương trình), điều kiện, phạm vi khách / chi nhánh / tỉnh, giới hạn và kết hợp.

ALTER TABLE promotions DROP CONSTRAINT IF EXISTS promotions_promo_type_check;
ALTER TABLE promotions ADD CONSTRAINT promotions_promo_type_check CHECK (promo_type IN (
    'ORDER_PERCENT', 'ORDER_AMOUNT', 'PRODUCT_PERCENT', 'PRODUCT_AMOUNT', 'PRODUCT_FIXED', 'BUY_X_GET_Y', 'FREESHIP'));
ALTER TABLE promotions ADD CONSTRAINT promotions_product_percent_check CHECK (promo_type <> 'PRODUCT_PERCENT' OR value <= 100);

ALTER TABLE promotions
    ADD COLUMN apply_mode         TEXT NOT NULL DEFAULT 'CODE' CHECK (apply_mode IN ('CODE', 'AUTO')),
    ADD COLUMN condition_type     TEXT NOT NULL DEFAULT 'NONE' CHECK (condition_type IN ('NONE', 'MIN_ORDER', 'MIN_QTY')),
    ADD COLUMN min_qty            INTEGER CHECK (min_qty IS NULL OR min_qty > 0),
    ADD COLUMN customer_scope     TEXT NOT NULL DEFAULT 'ALL' CHECK (customer_scope IN ('ALL', 'GROUPS', 'CUSTOMERS')),
    ADD COLUMN product_scope      TEXT NOT NULL DEFAULT 'ALL' CHECK (product_scope IN ('ALL', 'PRODUCTS', 'VARIANTS', 'CATEGORIES')),
    ADD COLUMN provinces          TEXT NOT NULL DEFAULT '' CHECK (length(provinces) <= 2000),
    ADD COLUMN once_per_customer  BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN combine_order      BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN combine_product    BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN combine_ship       BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN buy_qty            INTEGER CHECK (buy_qty IS NULL OR buy_qty > 0),
    ADD COLUMN get_qty            INTEGER CHECK (get_qty IS NULL OR get_qty > 0),
    ADD COLUMN get_percent        INTEGER CHECK (get_percent IS NULL OR get_percent BETWEEN 1 AND 100),
    ADD COLUMN max_apply_per_order INTEGER CHECK (max_apply_per_order IS NULL OR max_apply_per_order > 0);

-- Đối tượng áp dụng: nhóm khách, khách cụ thể, chi nhánh, sản phẩm / phiên bản / danh mục, và hàng mua / hàng tặng của Mua X tặng Y.
CREATE TABLE promotion_targets (
    promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
    role         TEXT NOT NULL CHECK (role IN ('GROUP', 'CUSTOMER', 'BRANCH', 'PRODUCT', 'VARIANT', 'CATEGORY',
                                               'BUY_PRODUCT', 'BUY_VARIANT', 'GET_PRODUCT', 'GET_VARIANT')),
    target_id    BIGINT NOT NULL,
    PRIMARY KEY (promotion_id, role, target_id)
);

-- Khuyến mại đã áp vào từng đơn (một đơn có thể có mã + chương trình tự động).
CREATE TABLE order_promotions (
    id                     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id               BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    promotion_id           BIGINT REFERENCES promotions(id) ON DELETE SET NULL,
    code                   TEXT,
    name                   TEXT NOT NULL,
    promo_type             TEXT NOT NULL,
    discount_vnd           BIGINT NOT NULL DEFAULT 0,
    shipping_discount_vnd  BIGINT NOT NULL DEFAULT 0,
    customer_id            BIGINT,
    customer_phone         TEXT,
    released               BOOLEAN NOT NULL DEFAULT FALSE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_order_promotions_order ON order_promotions(order_id);
CREATE INDEX idx_order_promotions_promo ON order_promotions(promotion_id) WHERE NOT released;

-- Dữ liệu cũ: nhóm khách đơn lẻ -> phạm vi nhóm; giá trị tối thiểu -> điều kiện.
INSERT INTO promotion_targets (promotion_id, role, target_id)
SELECT id, 'GROUP', customer_group_id FROM promotions WHERE customer_group_id IS NOT NULL;
UPDATE promotions SET customer_scope = 'GROUPS' WHERE customer_group_id IS NOT NULL;
UPDATE promotions SET condition_type = 'MIN_ORDER' WHERE min_order_vnd > 0;

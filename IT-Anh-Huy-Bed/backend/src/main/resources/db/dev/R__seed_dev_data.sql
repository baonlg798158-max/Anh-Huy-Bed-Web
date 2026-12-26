-- Repeatable dev seed data (only loaded under SPRING_PROFILES_ACTIVE=dev)

-- 1. Branches & Warehouses
INSERT INTO branches (code, name, phone, address, is_default) VALUES
    ('HCM-01', 'Showroom Chính Ánh Huy Bed TP.HCM', '0901234501', 'Quận Tân Bình, TP. Hồ Chí Minh', TRUE),
    ('HN-01', 'Showroom Ánh Huy Bed Hà Nội', '0901234502', 'Quận Cầu Giấy, Hà Nội', FALSE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO warehouses (branch_id, code, name)
SELECT id, 'WH-HCM-01', 'Kho Trung Tâm TP.HCM' FROM branches WHERE code = 'HCM-01'
ON CONFLICT (code) DO NOTHING;

INSERT INTO warehouses (branch_id, code, name)
SELECT id, 'WH-HN-01', 'Kho Miền Bắc Hà Nội' FROM branches WHERE code = 'HN-01'
ON CONFLICT (code) DO NOTHING;

-- 2. Roles
INSERT INTO roles (code, name, description, is_system) VALUES
    ('SUPER_ADMIN', 'Quản trị toàn hệ thống', 'Toàn quyền cấu hình, phân quyền, tài chính và vận hành', TRUE),
    ('BRANCH_MANAGER', 'Quản lý chi nhánh', 'Quản lý đơn hàng, kho và nhân sự trong chi nhánh', TRUE),
    ('WAREHOUSE_STAFF', 'Nhân viên kho & đóng gói', 'Soạn hàng, quét mã, bàn giao vận chuyển, kiểm kê', TRUE),
    ('SALES_STAFF', 'Nhân viên bán hàng', 'Tạo đơn, tư vấn khách hàng, tra cứu tồn kho', TRUE)
ON CONFLICT (code) DO NOTHING;

-- 3. Categories
INSERT INTO categories (name, slug, sort_order) VALUES
    ('Nệm', 'nem', 1),
    ('Gối', 'goi', 2),
    ('Chăn', 'chan', 3),
    ('Ga trải giường', 'ga-trai-giuong', 4),
    ('Mùng chống muỗi', 'mung-chong-muoi', 5)
ON CONFLICT (slug) DO NOTHING;

-- 4. Products (5 ACTIVE + 1 DRAFT to verify public catalog visibility)
INSERT INTO products (category_id, name, slug, brand, summary, description, specs_json, layers_json, status)
SELECT c.id,
       'Nệm Cao Su Thiên Nhiên Ánh Huy Classic',
       'nem-cao-su-thien-nhien-anh-huy-classic',
       'Ánh Huy Bed',
       'Nệm cao su thiên nhiên 100% thoáng khí hai mặt, nâng đỡ cột sống chuẩn y khoa.',
       'Thiết kế hàng nghìn lỗ thông hơi giúp tản nhiệt nhanh, hạn chế hầm lưng và giữ tư thế cột sống tự nhiên suốt đêm.',
       '{"material":"Cao su thiên nhiên 100%","firmness":"Trung bình - Vững","warrantyYears":10,"thicknessCm":15}'::jsonb,
       '[{"name":"Áo nệm vải Tencel kháng khuẩn","thickness":"1cm"},{"name":"Lõi cao su thiên nhiên nguyên khối","thickness":"14cm"}]'::jsonb,
       'ACTIVE'
FROM categories c WHERE c.slug = 'nem'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (category_id, name, slug, brand, summary, description, specs_json, layers_json, status)
SELECT c.id,
       'Nệm Foam Đa Tầng Orthopedic Relief',
       'nem-foam-da-tang-orthopedic-relief',
       'Ánh Huy Bed',
       'Nệm memory foam kết hợp gel làm mát giảm áp lực vai và hông.',
       'Phù hợp người hay đau mỏi lưng vai gáy, cách ly chuyển động hiệu quả cho cặp đôi.',
       '{"material":"Memory Foam + HR Foam","firmness":"Êm vừa","warrantyYears":7,"thicknessCm":20}'::jsonb,
       '[{"name":"Vỏ gấm lạnh Cooling Knit","thickness":"1.5cm"},{"name":"Memory Foam gel làm mát","thickness":"4.5cm"},{"name":"HR Foam nâng đỡ nền","thickness":"14cm"}]'::jsonb,
       'ACTIVE'
FROM categories c WHERE c.slug = 'nem'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (category_id, name, slug, brand, summary, description, specs_json, layers_json, status)
SELECT c.id,
       'Gối Công Thái Học Đốt Sống Cổ Contour',
       'goi-cong-thai-hoc-dot-song-co-contour',
       'Ánh Huy Bed',
       'Thiết kế lượn sóng ôm sát đường cong cổ, giảm tình trạng ngủ dậy mỏi gáy.',
       'Lõi cao su non đàn hồi chậm kết hợp vỏ gối cotton thoáng khí có khóa kéo tháo giặt.',
       '{"material":"Cao su non nguyên khối","firmness":"Êm nâng đỡ","warrantyYears":3}'::jsonb,
       '[]'::jsonb,
       'ACTIVE'
FROM categories c WHERE c.slug = 'goi'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (category_id, name, slug, brand, summary, description, specs_json, layers_json, status)
SELECT c.id,
       'Bộ Chăn Ga Tencel 60s Bốn Mùa',
       'bo-chan-ga-tencel-60s-bon-mua',
       'Ánh Huy Bed',
       'Chất liệu sợi gỗ bạch đàn Tencel 60s mềm mịn, thấm hút mồ hôi vượt trội.',
       'An toàn cho da nhạy cảm, ít nhăn, giữ màu bền đẹp sau nhiều lần giặt.',
       '{"material":"Tencel 60s","threadCount":600,"itemsIncluded":4}'::jsonb,
       '[]'::jsonb,
       'ACTIVE'
FROM categories c WHERE c.slug = 'ga-trai-giuong'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (category_id, name, slug, brand, summary, description, specs_json, layers_json, status)
SELECT c.id,
       'Mùng Khung Inox Chống Muỗi Gấp Gọn',
       'mung-khung-inox-chong-muoi-gap-gon',
       'Ánh Huy Bed',
       'Khung inox 304 chắc chắn, lưới tuyn mắt nhỏ chống muỗi tối đa.',
       'Lắp đặt dễ dàng trong 5 phút, cửa khóa kéo hai chiều tiện lợi.',
       '{"material":"Khung Inox 304 + Lưới Tuyn","heightCm":170}'::jsonb,
       '[]'::jsonb,
       'ACTIVE'
FROM categories c WHERE c.slug = 'mung-chong-muoi'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (category_id, name, slug, brand, summary, description, specs_json, layers_json, status)
SELECT c.id,
       'Nệm Lò Xo Túi Độc Lập Prototype (Nháp)',
       'nem-lo-xo-tui-doc-lap-prototype',
       'Ánh Huy Bed',
       'Sản phẩm bản nháp chỉ hiển thị trong Admin, không công khai trên Storefront.',
       'Dùng để kiểm chứng quy tắc phân tách trạng thái DRAFT và ACTIVE.',
       '{"material":"Lò xo túi độc lập"}'::jsonb,
       '[]'::jsonb,
       'DRAFT'
FROM categories c WHERE c.slug = 'nem'
ON CONFLICT (slug) DO NOTHING;

-- 5. Product Variants (SKUs & Barcodes)
INSERT INTO product_variants (product_id, sku, barcode, size_label, color_label, price_vnd, compare_at_vnd, cost_vnd, image_url)
SELECT p.id, 'AH-NEM-CS-160', '8938501001601', '1m6x2m', 'Trắng kem', 8990000, 10500000, 5800000, '/images/nem-classic-160.webp'
FROM products p WHERE p.slug = 'nem-cao-su-thien-nhien-anh-huy-classic'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO product_variants (product_id, sku, barcode, size_label, color_label, price_vnd, compare_at_vnd, cost_vnd, image_url)
SELECT p.id, 'AH-NEM-CS-180', '8938501001809', '1m8x2m', 'Trắng kem', 9990000, 11800000, 6400000, '/images/nem-classic-180.webp'
FROM products p WHERE p.slug = 'nem-cao-su-thien-nhien-anh-huy-classic'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO product_variants (product_id, sku, barcode, size_label, color_label, price_vnd, compare_at_vnd, cost_vnd, image_url)
SELECT p.id, 'AH-NEM-FM-160', '8938502001608', '1m6x2m', 'Xám nhạt', 5490000, 6490000, 3200000, '/images/nem-foam-160.webp'
FROM products p WHERE p.slug = 'nem-foam-da-tang-orthopedic-relief'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO product_variants (product_id, sku, barcode, size_label, color_label, price_vnd, compare_at_vnd, cost_vnd, image_url)
SELECT p.id, 'AH-NEM-FM-180', '8938502001806', '1m8x2m', 'Xám nhạt', 6190000, 7290000, 3650000, '/images/nem-foam-180.webp'
FROM products p WHERE p.slug = 'nem-foam-da-tang-orthopedic-relief'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO product_variants (product_id, sku, barcode, size_label, color_label, price_vnd, compare_at_vnd, cost_vnd, image_url)
SELECT p.id, 'AH-GOI-CT-STD', '8938503000017', '40x60cm', 'Trắng sữa', 690000, 850000, 340000, '/images/goi-contour.webp'
FROM products p WHERE p.slug = 'goi-cong-thai-hoc-dot-song-co-contour'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO product_variants (product_id, sku, barcode, size_label, color_label, price_vnd, compare_at_vnd, cost_vnd, image_url)
SELECT p.id, 'AH-GA-TC-160-BE', '8938504001602', '1m6x2m', 'Be cát', 1890000, 2290000, 980000, '/images/ga-tencel-be.webp'
FROM products p WHERE p.slug = 'bo-chan-ga-tencel-60s-bon-mua'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO product_variants (product_id, sku, barcode, size_label, color_label, price_vnd, compare_at_vnd, cost_vnd, image_url)
SELECT p.id, 'AH-GA-TC-180-XN', '8938504001800', '1m8x2m', 'Xanh navy', 2090000, 2490000, 1080000, '/images/ga-tencel-navy.webp'
FROM products p WHERE p.slug = 'bo-chan-ga-tencel-60s-bon-mua'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO product_variants (product_id, sku, barcode, size_label, color_label, price_vnd, compare_at_vnd, cost_vnd, image_url)
SELECT p.id, 'AH-MUNG-IX-180', '8938505001807', '1m8x2m', 'Trắng', 790000, 950000, 410000, '/images/mung-inox-180.webp'
FROM products p WHERE p.slug = 'mung-khung-inox-chong-muoi-gap-gon'
ON CONFLICT (sku) DO NOTHING;

-- 6. Inventory Balances (Warehouse HCM-01)
INSERT INTO inventory_balances (warehouse_id, variant_id, on_hand, reserved)
SELECT w.id, v.id, 18, 2
FROM warehouses w
CROSS JOIN product_variants v
WHERE w.code = 'WH-HCM-01'
ON CONFLICT (warehouse_id, variant_id) DO NOTHING;

-- 7. Customer Groups & Sample Customer (password: Customer@123 hashed via BCrypt 12)
INSERT INTO customer_groups (code, name, description, group_type) VALUES
    ('KHACH_MOI', 'Khách hàng mới', 'Nhóm mặc định khi khách đăng ký tài khoản', 'AUTO'),
    ('VIP', 'Khách hàng thân thiết VIP', 'Khách có tổng chi tiêu trên 15 triệu đồng', 'MANUAL')
ON CONFLICT (code) DO NOTHING;

INSERT INTO customers (email, phone, password_hash, full_name, status, marketing_consent) VALUES
    ('khachhang@anhhuybed.local', '0909111222', '$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW', 'Nguyễn Minh Anh', 'ACTIVE', TRUE)
ON CONFLICT (phone) DO NOTHING;

INSERT INTO customer_addresses (customer_id, recipient_name, phone, province, district, ward, street_address, is_default)
SELECT c.id, 'Nguyễn Minh Anh', '0909111222', 'TP. Hồ Chí Minh', 'Quận Tân Bình', 'Phường 13', '128 Cộng Hòa', TRUE
FROM customers c
WHERE c.phone = '0909111222'
  AND NOT EXISTS (SELECT 1 FROM customer_addresses a WHERE a.customer_id = c.id);

-- 8. Sample Order, OrderLines & Shipment
INSERT INTO orders (
    order_code, branch_id, customer_id, customer_name, customer_phone, customer_email,
    shipping_address, channel, order_status, payment_status, fulfillment_status,
    subtotal_vnd, discount_vnd, shipping_fee_vnd, tax_vnd, total_vnd, note
)
SELECT
    'AHB-20261213-0001',
    b.id,
    c.id,
    c.full_name,
    c.phone,
    c.email,
    '128 Cộng Hòa, Phường 13, Quận Tân Bình, TP. Hồ Chí Minh',
    'WEB',
    'PROCESSING',
    'PAID',
    'PACKED',
    9680000,
    500000,
    0,
    0,
    9180000,
    'Giao giờ hành chính, gọi trước 30 phút'
FROM branches b
JOIN customers c ON c.phone = '0909111222'
WHERE b.code = 'HCM-01'
ON CONFLICT (order_code) DO NOTHING;

INSERT INTO order_lines (order_id, variant_id, sku_snapshot, name_snapshot, size_snapshot, color_snapshot, quantity, unit_price_vnd, discount_vnd, tax_vnd, line_total_vnd)
SELECT o.id, v.id, v.sku, p.name, v.size_label, v.color_label, 1, v.price_vnd, 500000, 0, v.price_vnd - 500000
FROM orders o
JOIN product_variants v ON v.sku = 'AH-NEM-CS-160'
JOIN products p ON p.id = v.product_id
WHERE o.order_code = 'AHB-20261213-0001'
  AND NOT EXISTS (SELECT 1 FROM order_lines ol WHERE ol.order_id = o.id AND ol.sku_snapshot = 'AH-NEM-CS-160');

INSERT INTO order_lines (order_id, variant_id, sku_snapshot, name_snapshot, size_snapshot, color_snapshot, quantity, unit_price_vnd, discount_vnd, tax_vnd, line_total_vnd)
SELECT o.id, v.id, v.sku, p.name, v.size_label, v.color_label, 1, v.price_vnd, 0, 0, v.price_vnd
FROM orders o
JOIN product_variants v ON v.sku = 'AH-GOI-CT-STD'
JOIN products p ON p.id = v.product_id
WHERE o.order_code = 'AHB-20261213-0001'
  AND NOT EXISTS (SELECT 1 FROM order_lines ol WHERE ol.order_id = o.id AND ol.sku_snapshot = 'AH-GOI-CT-STD');

-- Sapo-style automatic customer groups (by total spend / number of completed orders) and richer customer profile.
ALTER TABLE customer_groups
    ADD COLUMN rule_min_spent_vnd BIGINT CHECK (rule_min_spent_vnd IS NULL OR rule_min_spent_vnd >= 0),
    ADD COLUMN rule_min_orders    INTEGER CHECK (rule_min_orders IS NULL OR rule_min_orders >= 0);

ALTER TABLE customers
    ADD COLUMN tags             TEXT CHECK (tags IS NULL OR length(tags) <= 300),
    ADD COLUMN invoice_company  TEXT CHECK (invoice_company IS NULL OR length(invoice_company) <= 200),
    ADD COLUMN invoice_tax_code TEXT CHECK (invoice_tax_code IS NULL OR length(invoice_tax_code) <= 20),
    ADD COLUMN invoice_address  TEXT CHECK (invoice_address IS NULL OR length(invoice_address) <= 500);

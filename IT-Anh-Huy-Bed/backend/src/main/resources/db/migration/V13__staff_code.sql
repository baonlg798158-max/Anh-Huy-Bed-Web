-- Employee code (mã nhân viên): auto NV0001... or set by the owner; staff can sign in with it instead of email.
CREATE SEQUENCE staff_code_seq;
ALTER TABLE staff_users ADD COLUMN staff_code TEXT CHECK (staff_code ~ '^[A-Z0-9_-]{2,20}$');
UPDATE staff_users SET staff_code = 'NV' || lpad(id::text, 4, '0');
CREATE UNIQUE INDEX ux_staff_users_staff_code ON staff_users (staff_code);
SELECT setval('staff_code_seq', greatest(1, (SELECT coalesce(max(id), 0) FROM staff_users)), (SELECT count(*) > 0 FROM staff_users));
ALTER TABLE staff_users ALTER COLUMN staff_code SET NOT NULL;

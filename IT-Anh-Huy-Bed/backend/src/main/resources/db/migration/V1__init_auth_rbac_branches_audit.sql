-- V1: Auth, RBAC (Roles/Permissions), Branches/Warehouses & Immutable Audit Logs
-- Conventions: BIGINT GENERATED ALWAYS AS IDENTITY, TIMESTAMPTZ, TEXT + CHECK, explicit FK indexes

CREATE TABLE branches (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    name        TEXT NOT NULL CHECK (length(name) <= 150),
    phone       TEXT CHECK (length(phone) <= 20),
    address     TEXT,
    is_default  BOOLEAN NOT NULL DEFAULT FALSE,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE warehouses (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id   BIGINT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    code        TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    name        TEXT NOT NULL CHECK (length(name) <= 150),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_warehouses_branch_id ON warehouses(branch_id);

CREATE TABLE roles (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        TEXT NOT NULL UNIQUE CHECK (length(code) <= 64),
    name        TEXT NOT NULL CHECK (length(name) <= 120),
    description TEXT,
    is_system   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE permissions (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        TEXT NOT NULL UNIQUE CHECK (length(code) <= 100),
    module      TEXT NOT NULL CHECK (length(module) <= 64),
    description TEXT
);

CREATE TABLE role_permissions (
    role_id       BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);
CREATE INDEX idx_role_permissions_perm_id ON role_permissions(permission_id);

CREATE TABLE staff_users (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email               TEXT NOT NULL UNIQUE CHECK (length(email) <= 160),
    password_hash       TEXT NOT NULL,
    full_name           TEXT NOT NULL CHECK (length(full_name) <= 150),
    phone               TEXT CHECK (length(phone) <= 20),
    status              TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED', 'DISABLED')),
    failed_login_count  INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
    locked_until        TIMESTAMPTZ,
    last_login_at       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_staff_users_email_lower ON staff_users (lower(email));

CREATE TABLE staff_user_roles (
    staff_user_id BIGINT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
    role_id       BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    branch_id     BIGINT REFERENCES branches(id) ON DELETE CASCADE,
    UNIQUE NULLS NOT DISTINCT (staff_user_id, role_id, branch_id)
);
CREATE INDEX idx_staff_user_roles_role_id ON staff_user_roles(role_id);
CREATE INDEX idx_staff_user_roles_branch_id ON staff_user_roles(branch_id);

CREATE TABLE audit_logs (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_type   TEXT NOT NULL CHECK (actor_type IN ('STAFF', 'CUSTOMER', 'SYSTEM', 'WEBHOOK')),
    actor_id     BIGINT,
    branch_id    BIGINT REFERENCES branches(id) ON DELETE SET NULL,
    action       TEXT NOT NULL CHECK (length(action) <= 100),
    entity_type  TEXT NOT NULL CHECK (length(entity_type) <= 80),
    entity_id    TEXT CHECK (length(entity_id) <= 80),
    before_json  JSONB,
    after_json   JSONB,
    ip_address   INET,
    request_id   TEXT CHECK (length(request_id) <= 64),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_type, actor_id, created_at DESC);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);

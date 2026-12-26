-- Sapo-style packing & shipping: packing queue with scan, printed slips, handover batches to carriers,
-- shipment timeline and COD reconciliation.
CREATE SEQUENCE IF NOT EXISTS fulfillment_code_seq;

ALTER TABLE fulfillments
    ADD COLUMN packed_at        TIMESTAMPTZ,
    ADD COLUMN printed_at       TIMESTAMPTZ,
    ADD COLUMN handed_over_at   TIMESTAMPTZ,
    ADD COLUMN scan_verified    BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN weight_g         INTEGER CHECK (weight_g IS NULL OR weight_g >= 0);

CREATE TABLE handover_batches (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          TEXT NOT NULL UNIQUE CHECK (length(code) <= 32),
    carrier_code  TEXT NOT NULL CHECK (length(carrier_code) <= 40),
    note          TEXT CHECK (note IS NULL OR length(note) <= 500),
    created_by    BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE shipments
    ADD COLUMN handover_batch_id  BIGINT REFERENCES handover_batches(id) ON DELETE SET NULL,
    ADD COLUMN picked_up_at       TIMESTAMPTZ,
    ADD COLUMN delivered_at       TIMESTAMPTZ,
    ADD COLUMN note               TEXT CHECK (note IS NULL OR length(note) <= 500),
    ADD COLUMN cod_settled_at     TIMESTAMPTZ,
    ADD COLUMN cod_settle_ref     TEXT CHECK (cod_settle_ref IS NULL OR length(cod_settle_ref) <= 120);
CREATE INDEX idx_shipments_status ON shipments(status, created_at DESC);
CREATE INDEX idx_shipments_cod_pending ON shipments(status) WHERE cod_amount_vnd > 0 AND cod_settled_at IS NULL;
CREATE INDEX idx_fulfillments_status ON fulfillments(status, created_at DESC);

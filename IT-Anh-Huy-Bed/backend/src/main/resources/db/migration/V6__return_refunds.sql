-- Returns: money actually refunded per return slip (Sapo "Hoàn tiền").
ALTER TABLE return_requests
    ADD COLUMN refunded_vnd  BIGINT NOT NULL DEFAULT 0 CHECK (refunded_vnd >= 0),
    ADD COLUMN refund_method TEXT CHECK (refund_method IS NULL OR refund_method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'EWALLET', 'OTHER')),
    ADD COLUMN refunded_at   TIMESTAMPTZ;

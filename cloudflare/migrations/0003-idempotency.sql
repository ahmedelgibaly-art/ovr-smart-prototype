-- OVR Smart migration 0003: duplicate-submit protection (test DB first, fictitious data only).
ALTER TABLE reports ADD COLUMN idempotency_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_idempotency ON reports(idempotency_hash) WHERE idempotency_hash IS NOT NULL;

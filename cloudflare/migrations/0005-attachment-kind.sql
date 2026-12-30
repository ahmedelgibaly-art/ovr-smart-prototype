-- Central before/after attachments (2026-12-30). Test DB ovr-smart-test-db
-- only until institutional approval. Check PRAGMA table_info(attachments)
-- first; do not re-apply if kind already exists.
ALTER TABLE attachments ADD COLUMN kind TEXT NOT NULL DEFAULT 'before' CHECK (kind IN ('before','after'));
CREATE INDEX IF NOT EXISTS idx_attachments_owner ON attachments(owner_kind,owner_id,kind);

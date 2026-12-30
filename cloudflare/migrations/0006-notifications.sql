-- Central in-app notifications (test environment first; fictitious data only).
-- Apply ONLY to ovr-smart-test-db after inspecting existing tables.
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('report_created','report_assigned','attachment_added','attachment_deleted','task_assigned')),
  report_id TEXT REFERENCES reports(id) ON DELETE CASCADE,
  report_ref TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id,read_at,created_at);

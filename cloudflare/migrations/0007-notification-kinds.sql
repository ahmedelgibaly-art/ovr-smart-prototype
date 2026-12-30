-- Expand central notification kinds for triage decisions + stage changes (v117).
-- Apply ONLY to ovr-smart-test-db after inspecting existing tables.
CREATE TABLE IF NOT EXISTS notifications_v117 (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('report_created','report_assigned','attachment_added','attachment_deleted','task_assigned','triage_decision','stage_changed')),
  report_id TEXT REFERENCES reports(id) ON DELETE CASCADE,
  report_ref TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL
);
INSERT OR IGNORE INTO notifications_v117 SELECT id,user_id,kind,report_id,report_ref,message,read_at,created_at FROM notifications;
DROP TABLE notifications;
ALTER TABLE notifications_v117 RENAME TO notifications;
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id,read_at,created_at);

-- Central inspection + department requests (v119). Apply ONLY to
-- ovr-smart-test-db after inspecting existing tables. Fictitious data only.
CREATE TABLE IF NOT EXISTS inspections (
  id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE, department TEXT NOT NULL,
  inspector_id TEXT NOT NULL REFERENCES users(id),
  compliance_pct REAL NOT NULL CHECK (compliance_pct BETWEEN 0 AND 100),
  criteria_json TEXT NOT NULL, scheduled_for TEXT, submitted_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS department_requests (
  id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('maintenance','equipment','supply','other')),
  from_department TEXT NOT NULL, to_department TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','high','urgent')),
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received','forwarded','in_progress','done','closed')),
  created_by TEXT REFERENCES users(id), assigned_to TEXT REFERENCES users(id),
  due_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dept_requests_status ON department_requests(status);
CREATE INDEX IF NOT EXISTS idx_dept_requests_from ON department_requests(from_department);
CREATE INDEX IF NOT EXISTS idx_dept_requests_to ON department_requests(to_department);
CREATE TABLE IF NOT EXISTS notifications_v119 (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('report_created','report_assigned','attachment_added','attachment_deleted','task_assigned','triage_decision','stage_changed','inspection_done','request_created','request_forwarded','request_status')),
  report_id TEXT REFERENCES reports(id) ON DELETE CASCADE,
  report_ref TEXT NOT NULL DEFAULT '', message TEXT NOT NULL,
  read_at TEXT, created_at TEXT NOT NULL
);
INSERT OR IGNORE INTO notifications_v119 SELECT id,user_id,kind,report_id,report_ref,message,read_at,created_at FROM notifications;
DROP TABLE notifications;
ALTER TABLE notifications_v119 RENAME TO notifications;
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id,read_at,created_at);

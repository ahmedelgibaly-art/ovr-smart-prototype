-- OVR Smart — Cloudflare D1 schema (Tanta Cancer Center, Quality Department)
-- Apply: wrangler d1 execute ovr-smart-db --remote --file=cloudflare/schema.sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN
    ('admin','director','quality','assistant','employee','reporter','supervisor')),
  password_hash TEXT NOT NULL,          -- PBKDF2-SHA256, salted, never plaintext
  active INTEGER NOT NULL DEFAULT 1,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS assistant_departments (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  department TEXT NOT NULL,
  PRIMARY KEY (user_id, department)
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,          -- SHA-256 of the cookie token only
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  subcategory TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL,
  subdepartment TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  immediate_action TEXT NOT NULL DEFAULT '',
  immediate_danger TEXT NOT NULL CHECK (immediate_danger IN ('yes','no','unsure')),
  event_occurred TEXT NOT NULL CHECK (event_occurred IN ('yes','no','unknown')),
  patient_related TEXT NOT NULL CHECK (patient_related IN ('yes','no','unknown')),
  severity TEXT NOT NULL DEFAULT '',
  harm TEXT NOT NULL DEFAULT '',
  sentinel INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL DEFAULT '{}',
  investigation_json TEXT NOT NULL DEFAULT '{}',
  capa_json TEXT NOT NULL DEFAULT '{}',
  effectiveness_json TEXT NOT NULL DEFAULT '{}',
  escalation_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN
    ('new','triage','investigation','capa','effectiveness_check',
     'awaiting_info','merged','out_of_scope','closed')),
  reporter_id TEXT REFERENCES users(id),   -- NULL = quick no-account report
  tracking_hash TEXT,                       -- hash of tracking code, never the code
  assignee_id TEXT REFERENCES users(id),
  idempotency_hash TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_dept ON reports(department);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_idempotency ON reports(idempotency_hash) WHERE idempotency_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS inspections (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL,
  inspector_id TEXT NOT NULL REFERENCES users(id),
  compliance_pct REAL NOT NULL CHECK (compliance_pct BETWEEN 0 AND 100),
  criteria_json TEXT NOT NULL,          -- [{key, rating 1..10}]
  scheduled_for TEXT,
  submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS defects (
  id TEXT PRIMARY KEY,
  inspection_id TEXT REFERENCES inspections(id),
  department TEXT NOT NULL,
  criterion TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 10),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','fixed','verified','closed')),
  owner_id TEXT REFERENCES users(id),
  due_at TEXT,
  created_at TEXT NOT NULL,
  verified_at TEXT,
  verified_by TEXT REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id),
  assigned_by TEXT NOT NULL REFERENCES users(id),
  department TEXT NOT NULL DEFAULT '',
  due_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','verified','overdue')),
  report_id TEXT REFERENCES reports(id),
  created_at TEXT NOT NULL,
  completed_at TEXT,
  evidence_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('report','inspection','defect')),
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'before' CHECK (kind IN ('before','after')),
  r2_key TEXT NOT NULL,                 -- object in R2 bucket, face-covered copy only
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  uploaded_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attachments_owner ON attachments(owner_kind,owner_id,kind);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('report_created','report_assigned','attachment_added','attachment_deleted','task_assigned','triage_decision','stage_changed','inspection_done','request_created','request_forwarded','request_status')),
  report_id TEXT REFERENCES reports(id) ON DELETE CASCADE,
  report_ref TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id,read_at,created_at);

CREATE TABLE IF NOT EXISTS department_requests (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('maintenance','equipment','supply','other')),
  from_department TEXT NOT NULL,
  to_department TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','high','urgent')),
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received','forwarded','in_progress','done','closed')),
  created_by TEXT REFERENCES users(id),
  assigned_to TEXT REFERENCES users(id),
  due_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dept_requests_status ON department_requests(status);
CREATE INDEX IF NOT EXISTS idx_dept_requests_from ON department_requests(from_department);
CREATE INDEX IF NOT EXISTS idx_dept_requests_to ON department_requests(to_department);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  prev_hash TEXT NOT NULL DEFAULT '',
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

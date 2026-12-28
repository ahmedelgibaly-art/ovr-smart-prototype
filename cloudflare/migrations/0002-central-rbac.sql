-- OVR Smart migration 0002: central report fields (apply BEFORE deploying
-- the 2026-12-28 worker; test database first, fictitious data only).
ALTER TABLE reports ADD COLUMN subcategory TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN subdepartment TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN severity TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN harm TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN sentinel INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reports ADD COLUMN payload_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE reports ADD COLUMN investigation_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE reports ADD COLUMN capa_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE reports ADD COLUMN effectiveness_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE reports ADD COLUMN escalation_json TEXT NOT NULL DEFAULT '{}';

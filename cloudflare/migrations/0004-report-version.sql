-- CASE-02 optimistic concurrency (plan 2026-12-29). Test DB only until approved.
ALTER TABLE reports ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

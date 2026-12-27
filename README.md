# OVR Smart — Tanta Cancer Center, Quality Department

Complete occurrence / patient-safety reporting program built to specification
v1.3 (see `SPEC-v1.3.md`), Arabic RTL first with complete English LTR.

## Contents

- `index.html` — approved homepage (doctor & child hero, OVR 360 wheel)
- `modules.html` — all modules page
- `login.html` — demo sign-in by role tree, quick no-account report,
  inspection & evaluation, offline queue, idle sign-out
- `account.html` — simple personal account (last sign-in, save-on-device
  checkbox, password change, personal note)
- `prototype.html` — earlier dummy-data prototype
- [docs/DEMO-GUIDE.md](docs/DEMO-GUIDE.md) — short Arabic presentation
  guide. Presentation account `admin` / `admin`, demo only with dummy
  data; must be changed before any production use. This public static
  site is not a real sign-in and holds no patient data.
- `server/server.mjs` — zero-dependency Node server: accounts, five roles
  enforced server-side, report lifecycle (triage → RCA → CAPA →
  effectiveness check → closure), notifications, indicators, CSV export,
  append-only audit with hash chain, security headers, atomic JSON storage
  with backups. Tested 60/60 API scenarios.
- `db/schema.sql` — PostgreSQL/Supabase equivalent with row-level security,
  reporter-identity separation, and append-only audit triggers.
- `docs/DEPLOYMENT.md` — step-by-step Arabic deployment guide.
- [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) — approved design system
  (TCC identity, colors, fonts, header title, hero rule, OVR 360 wheel,
  no-duplication rule, Arabic terminology). Live site:
  https://ahmedelgibaly-art.github.io/ovr-smart-prototype/
- `SPEC-v1.3.md` — governing specification including cybersecurity section.
- Project governance docs in `docs/`: [DECISION-LOG.md](docs/DECISION-LOG.md),
  [DATA-DICTIONARY.md](docs/DATA-DICTIONARY.md),
  [TEST-PLAN.md](docs/TEST-PLAN.md), [PILOT-PLAN.md](docs/PILOT-PLAN.md),
  [TRAINING-AND-SUPPORT.md](docs/TRAINING-AND-SUPPORT.md),
  [GO-LIVE-CHECKLIST.md](docs/GO-LIVE-CHECKLIST.md),
  [FIRST-MONTH-REPORT.md](docs/FIRST-MONTH-REPORT.md),
  [APPROVAL-PACKET.md](docs/APPROVAL-PACKET.md).

## Interface polish

Second visual pass applied from stored design skills: transparent TCC logo, one-screen phone login, unified line-icon navigation, work-list surfaces, three-step report progress, next-step case bar, single divided indicators board. Visual only; logic and permissions unchanged.

## Status

Draft — pending institutional clinical & quality approval. Taxonomy,
severity scale, sentinel list, and escalation deadlines are drafts until
approved by quality management. No real patient data before institutional
approval, hosting/retention decisions, and security testing.

# OVR Smart — P0/P1 Remediation (2026-12-27)

Demo/synthetic data only. Not production readiness. Taxonomy, severity,
escalation contacts/deadlines and privacy policy remain pending
institutional Quality approval. UI restrictions are not security;
server-side authorization is required in production.

## Modified files
- `lib/incidents/reporting-engine.js` (new shared domain module)
- `login.html` (quick + authenticated entry, escalation, success, tracking)
- `prototype.html` (uses shared classification engine)
- `index.html` (tracking opens `login.html#track` directly)
- `sw.js` (cache v20, engine in offline shell)
- `tests/reporting.test.mjs` (new), `AGENTS.md`, this document

## P0 matrix
| Item | Status |
|---|---|
| P0-01 Immediate risk & escalation | IMPLEMENTED AND VERIFIED |
| P0-02 Harm severity model | IMPLEMENTED AND VERIFIED |
| P0-03 Unified reporting engine | PARTIALLY IMPLEMENTED |
| P0-04 Privacy & storage | PARTIALLY IMPLEMENTED |
| P0-05 Contradictory data cleanup | IMPLEMENTED AND VERIFIED |
| P0-06 Submission reliability | IMPLEMENTED AND VERIFIED |
| P0-07 Derived classification | IMPLEMENTED AND VERIFIED |

P0-03 partial: shared engine drives classification/cleanup/validation/search
in login + prototype; authenticated form still has its own short UI.
P0-04 partial: accurate wording, identity-isolated session drafts, logout
cleanup, no identifiers in URLs; production authorization/encryption and
approved offline storage cannot be enforced in a static demo.

## P1 matrix
| Item | Status |
|---|---|
| P1-01 Independent success screen | IMPLEMENTED AND VERIFIED |
| P1-02 Event date/time | IMPLEMENTED AND VERIFIED |
| P1-03 Medication details & ADR | IMPLEMENTED AND VERIFIED |
| P1-04 Category completeness | IMPLEMENTED AND VERIFIED |
| P1-05 Reduce visual overload | IMPLEMENTED AND VERIFIED |
| P1-06 Search & fast selection | IMPLEMENTED AND VERIFIED |
| P1-07 Copy reference | IMPLEMENTED NOT VERIFIED |
| P1-08 Notification details | IMPLEMENTED AND VERIFIED |
| P1-09 Tracking experience | IMPLEMENTED AND VERIFIED |
| P1-10 Three-step UX | IMPLEMENTED AND VERIFIED |
| P1-11 Drafts & attachments | PARTIALLY IMPLEMENTED |
| P1-12 Validation & notifications | IMPLEMENTED AND VERIFIED |

P1-07: clipboard API + fallback implemented; real clipboard permission
not exercised in this environment. P1-11: count/size/type/signature,
preview/remove, face-cover editor and metadata re-encode pre-existed and
were kept; camera/real-device behavior not verified here.

## Tests executed
- `node tests/reporting.test.mjs` — 43 passed, 0 failed (TEST 01–42 + E2E).
- `node tests/smoke.mjs` — all passed.
- jsdom UI scenario (mandatory Near Miss): danger NO → Medication →
  Wrong dose → search department → Inpatient Chemotherapy Preparation →
  occurred/related/reached-NO → description → supervisor notified → submit.
  Result: classification Near Miss shown, 17 medication subcategories,
  independent success screen with a newly generated demo reference,
  empty form underneath, copy button present, tracking shows the report.
  Interactions: 12 to submit (typing/scrolling excluded); 14 counted in
  the harness including a guarded double-click attempt and Track tap.
  Before: ~45 choices visible on step 1 in the medication workflow and
  success message above a reset form. After: 6 common categories by
  default, success replaces the form.
- JS syntax check: login/index/prototype scripts parse.

## Not executed (reasons)
- Real phone/tablet/desktop visual + mobile keyboard: no real device here.
- Responsive pixel checks 320–2048px: no browser rendering here;
  existing responsive CSS preserved, not re-measured.
- Camera capture, clipboard permission, screen reader: device-dependent.
- Server acceptance, authorization, encryption: no production backend
  by design (institutional decision pending).

## Institutional decisions pending
System owner; anonymous/confidential policy; taxonomy & subcategories;
severity definitions; sentinel list; escalation contacts/deadlines;
hosting/retention/MFA; attachment storage/privacy; ADR integration;
indicators/denominators; pilot criteria. No real patient data before
decisions 1–5 are signed.

## Limitations
Static demo: sessions/drafts are device-local simulation, reference
tracking is demo-only, offline queue is on-device, and no clinical or
institutional approval is claimed.

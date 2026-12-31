#!/usr/bin/env node
/**
 * OVR Smart — production server package
 * Tanta Cancer Center (TCC) — Quality Department
 *
 * Zero external dependencies: node:http + node:crypto + node:fs only.
 * Multi-user JSON API + static file serving.
 *
 * Environment:
 *   PORT         listening port                (default 8080)
 *   HOST         bind address                  (default 127.0.0.1; put a
 *                reverse proxy / TLS terminator in front for network use)
 *   DATA_DIR     data directory                (default <package>/data)
 *   SESSION_TTL  session lifetime in hours     (default 8)
 *   COOKIE_SECURE=1  force Secure cookie flag  (set when behind HTTPS)
 *   MAX_BODY_KB  max JSON request body in KiB  (default 256)
 *
 * Storage: single JSON document written atomically (tmp + rename) with a
 * .bak copy and hourly rotating snapshots in DATA_DIR/backups/.
 * Audit trail: append-only, hash-chained, mirrored to DATA_DIR/audit.log.
 *
 * This server enforces RBAC server-side. The system_admin role manages
 * accounts only and can NEVER read report content (spec sections 4 & 17).
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = fs.existsSync(path.join(PKG_ROOT, 'public'))
  ? path.join(PKG_ROOT, 'public')
  : PKG_ROOT;

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(PKG_ROOT, 'data'));
const SESSION_TTL_MS = Number(process.env.SESSION_TTL || 8) * 3600 * 1000;
const MAX_BODY = Number(process.env.MAX_BODY_KB || 256) * 1024;
const COOKIE_SECURE = process.env.COOKIE_SECURE === '1';
const SETUP_TOKEN = process.env.SETUP_TOKEN || '';
const BACKUP_INTERVAL_MS = 3600 * 1000;
const BACKUP_KEEP = 24;

const TAXONOMY_VERSION = '1.0';
const FORM_VERSION = '1.0';
const SEVERITY_SCALE_VERSION = '1.0';

const ROLES = ['reporter', 'quality', 'supervisor', 'management', 'system_admin'];
const CATEGORIES = [
  'medication', 'patient_identification', 'falls', 'procedure_surgery',
  'blood_products', 'samples_labs', 'infection_control', 'devices_equipment',
  'catheters_tubes', 'oxygen_gases', 'communication_handover',
  'emergency_resuscitation', 'security_environment', 'complaints_rights',
  'unsure',
];
const REPORT_STATUSES = [
  'new', 'triage', 'investigation', 'capa', 'effectiveness_check',
  'awaiting_info', 'merged', 'out_of_scope', 'closed',
];
const HARM_SEVERITIES = ['none', 'mild', 'moderate', 'severe', 'death', 'unknown'];

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'backups'), { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'data.json');
const AUDIT_LOG = path.join(DATA_DIR, 'audit.log');

function emptyDb() {
  return {
    version: 1,
    counters: { report: 0 },
    users: [],        // {id, username, displayName, department, role, passwordHash, active, failedLogins, lockedUntil, createdAt}
    sessions: [],     // {tokenHash, userId, createdAt, expiresAt}
    reports: [],      // report content; reporter identity kept in reporterId only
    capas: [],
    notifications: [],
    audit: [],        // append-only, hash-chained, no clinical content
  };
}

let db;
if (fs.existsSync(DB_FILE)) {
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    const bak = DB_FILE + '.bak';
    if (!fs.existsSync(bak)) throw new Error('data.json is corrupt and no .bak exists');
    db = JSON.parse(fs.readFileSync(bak, 'utf8'));
    console.error('[ovr] data.json corrupt; recovered from data.json.bak');
  }
} else {
  db = emptyDb();
}

let lastBackupAt = 0;
function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
  if (fs.existsSync(DB_FILE)) fs.copyFileSync(DB_FILE, DB_FILE + '.bak');
  fs.renameSync(tmp, DB_FILE); // atomic on same filesystem
  const now = Date.now();
  if (now - lastBackupAt >= BACKUP_INTERVAL_MS) {
    lastBackupAt = now;
    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
    try {
      fs.copyFileSync(DB_FILE, path.join(DATA_DIR, 'backups', `data-${stamp}.json`));
      const files = fs.readdirSync(path.join(DATA_DIR, 'backups'))
        .filter((f) => f.startsWith('data-')).sort();
      for (const f of files.slice(0, Math.max(0, files.length - BACKUP_KEEP))) {
        fs.unlinkSync(path.join(DATA_DIR, 'backups', f));
      }
    } catch (e) {
      console.error('[ovr] backup snapshot failed:', e.message);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Audit (append-only, hash-chained, metadata only)                    */
/* ------------------------------------------------------------------ */

function audit(actor, action, target, detail = '') {
  const prev = db.audit.length ? db.audit[db.audit.length - 1].hash : 'GENESIS';
  const entry = {
    seq: db.audit.length + 1,
    at: new Date().toISOString(),
    actorId: actor?.id ?? null,
    actorRole: actor?.role ?? 'anonymous',
    action,
    target: String(target ?? ''),
    detail: String(detail).slice(0, 200),
    prevHash: prev,
  };
  entry.hash = crypto.createHash('sha256')
    .update(JSON.stringify({ ...entry })).digest('hex');
  db.audit.push(entry);
  try { fs.appendFileSync(AUDIT_LOG, JSON.stringify(entry) + '\n', { mode: 0o600 }); }
  catch (e) { console.error('[ovr] audit.log append failed:', e.message); }
  return entry;
}

/* ------------------------------------------------------------------ */
/* Passwords & sessions                                                */
/* ------------------------------------------------------------------ */

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [, salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length
    && crypto.timingSafeEqual(candidate, expected);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const uid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions.push({
    tokenHash: sha256(token),
    userId: user.id,
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  });
  return token;
}

function sessionUser(req) {
  const cookie = req.headers.cookie || '';
  const match = cookie.match(/(?:^|;\s*)ovr_session=([a-f0-9]{64})/);
  if (!match) return null;
  const tokenHash = sha256(match[1]);
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (Date.parse(session.expiresAt) < Date.now()) {
    db.sessions = db.sessions.filter((s) => s !== session);
    save();
    return null;
  }
  const user = db.users.find((u) => u.id === session.userId);
  return user && user.active ? user : null;
}

function sessionCookie(req, token, maxAgeSec) {
  const secure = COOKIE_SECURE || req.headers['x-forwarded-proto'] === 'https';
  return `ovr_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`
    + (secure ? '; Secure' : '');
}

/* Login rate limiting per IP (in-memory; lockout per account is persisted) */
const loginAttempts = new Map(); // ip -> [timestamps]
function loginRateLimited(ip) {
  const cutoff = Date.now() - 10 * 60 * 1000;
  const list = (loginAttempts.get(ip) || []).filter((t) => t > cutoff);
  loginAttempts.set(ip, list);
  return list.length >= 30;
}
function noteLoginAttempt(ip) {
  const list = loginAttempts.get(ip) || [];
  list.push(Date.now());
  loginAttempts.set(ip, list);
}

/* ------------------------------------------------------------------ */
/* HTTP helpers                                                        */
/* ------------------------------------------------------------------ */

function securityHeaders(res) {
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; "
    + "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    + "font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; "
    + "connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Cache-Control', 'no-store');
}

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

const fail = (res, status, error) => sendJson(res, status, { ok: false, error });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { tooLarge = true; return; } // drain, don't store
      chunks.push(c);
    });
    req.on('end', () => {
      if (tooLarge) {
        return reject(Object.assign(
          new Error('request body too large'), { status: 413 }));
      }
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

/** CSRF defence: SameSite cookie + Origin must match Host when present. */
function originOk(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; }
  catch { return false; }
}

/* ------------------------------------------------------------------ */
/* Validation helpers                                                  */
/* ------------------------------------------------------------------ */

const str = (v, max = 500) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max) : '';
const oneOf = (v, list) => (list.includes(v) ? v : null);
const validUsername = (u) => /^[a-zA-Z0-9._-]{3,40}$/.test(u);
const validPassword = (p) => typeof p === 'string' && p.length >= 10 && p.length <= 200;

function publicUser(u) {
  return {
    id: u.id, username: u.username, displayName: u.displayName,
    department: u.department, role: u.role, active: u.active,
  };
}

/* ------------------------------------------------------------------ */
/* Report domain logic (spec sections 2, 5.2, 7)                       */
/* ------------------------------------------------------------------ */

/**
 * Derive the displayed classification from independent fields.
 * Returns { outcome, reachedPatient } or { error } on inconsistency.
 */
function deriveOutcome(f) {
  let reached = f.reachedPatient;
  if (f.eventOccurred === 'no') {
    return { outcome: 'unsafe_condition', reachedPatient: 'not_applicable' };
  }
  if (f.patientRelated === 'no') {
    // e.g. staff injury / equipment failure: occurred, not patient-related
    reached = 'not_applicable';
    if (f.observedHarm === 'yes') return { outcome: 'harm_event', reachedPatient: reached };
    if (f.observedHarm === 'no') return { outcome: 'no_harm_event', reachedPatient: reached };
    return { outcome: 'unknown', reachedPatient: reached };
  }
  if (f.eventOccurred === 'unknown' || reached === 'unknown' || !reached) {
    return { outcome: 'unknown', reachedPatient: reached || 'unknown' };
  }
  if (reached === 'no') return { outcome: 'near_miss', reachedPatient: 'no' };
  if (reached === 'yes') {
    if (f.observedHarm === 'yes') return { outcome: 'harm_event', reachedPatient: 'yes' };
    if (f.observedHarm === 'no') return { outcome: 'no_harm_event', reachedPatient: 'yes' };
    return { outcome: 'unknown', reachedPatient: 'yes' };
  }
  return { error: 'reachedPatient must be yes/no/unknown when an event occurred' };
}

function validateReportInput(body, user) {
  const f = {
    immediateDanger: oneOf(body.immediateDanger, ['yes', 'no', 'unsure']),
    eventOccurred: oneOf(body.eventOccurred, ['yes', 'no', 'unknown']),
    patientRelated: oneOf(body.patientRelated, ['yes', 'no', 'unknown']),
    category: oneOf(body.category, CATEGORIES),
    subcategory: str(body.subcategory, 120),
    reachedPatient: oneOf(body.reachedPatient, ['yes', 'no', 'unknown', 'not_applicable']),
    observedHarm: oneOf(body.observedHarm, ['yes', 'no', 'unknown']),
    harmSeverity: oneOf(body.harmSeverity, HARM_SEVERITIES),
    description: str(body.description, 4000),
    immediateAction: str(body.immediateAction, 1000),
    interceptedBy: str(body.interceptedBy, 300),
    department: str(body.department, 120) || user.department || '',
    location: str(body.location, 200),
    eventTime: str(body.eventTime, 40),
    discoveredTime: str(body.discoveredTime, 40),
    mrn: str(body.mrn, 30),
    suspectedSentinel: body.suspectedSentinel === true,
  };
  const missing = [];
  if (!f.immediateDanger) missing.push('immediateDanger');
  if (!f.eventOccurred) missing.push('eventOccurred');
  if (!f.patientRelated) missing.push('patientRelated');
  if (!f.category) missing.push('category');
  if (!f.description) missing.push('description');
  if (!f.department) missing.push('department');
  if (f.eventOccurred === 'yes' && f.patientRelated !== 'no' && !f.reachedPatient) {
    missing.push('reachedPatient');
  }
  if ((f.immediateDanger === 'yes' || f.immediateDanger === 'unsure'
       || f.observedHarm === 'yes') && !f.immediateAction) {
    missing.push('immediateAction');
  }
  if (f.observedHarm === 'yes' && (!f.harmSeverity || f.harmSeverity === 'none')) {
    missing.push('harmSeverity');
  }
  if (f.eventTime && Date.parse(f.eventTime) > Date.now() + 5 * 60 * 1000) {
    return { error: 'eventTime cannot be in the future' };
  }
  if (missing.length) return { error: `missing or invalid fields: ${missing.join(', ')}` };
  const derived = deriveOutcome(f);
  if (derived.error) return derived;
  if (derived.outcome === 'near_miss' && !f.interceptedBy) {
    return { error: 'interceptedBy is required for a near miss (who/what intercepted it)' };
  }
  if (f.observedHarm === 'no') f.harmSeverity = 'none';
  return { fields: { ...f, ...derived } };
}

/** Who may see a report's content. system_admin and management: never. */
function canReadReport(user, report) {
  switch (user.role) {
    case 'quality': return true;
    case 'reporter': return report.reporterId === user.id;
    case 'supervisor':
      return report.reporterId === user.id
        || report.department === user.department
        || report.assigneeId === user.id;
    default: return false; // management (aggregates only), system_admin
  }
}

/** Strip reporter identity unless the viewer is the reporter or quality. */
function presentReport(user, report) {
  const copy = { ...report };
  if (user.role !== 'quality' && report.reporterId !== user.id) {
    delete copy.reporterId;
    delete copy.mrn;
    delete copy.assigneeId;
    copy.notes = (copy.notes || []).map((n) => ({ text: n.text, at: n.at }));
    if (copy.investigation) copy.investigation = { ...copy.investigation, by: undefined };
    if (copy.closure) copy.closure = { ...copy.closure, by: undefined };
  }
  copy.capas = db.capas.filter((c) => c.reportId === report.id);
  return copy;
}

function notify(userIds, type, reportRef) {
  for (const userId of [...new Set(userIds)]) {
    db.notifications.push({
      id: uid(), userId, type, reportRef, // case number only, no clinical content
      read: false, createdAt: nowIso(),
    });
  }
}
const qualityIds = () =>
  db.users.filter((u) => u.role === 'quality' && u.active).map((u) => u.id);

/* ------------------------------------------------------------------ */
/* Metrics (spec section 8: harm / reporting / learning kept apart)    */
/* ------------------------------------------------------------------ */

function computeMetrics(user) {
  let reports = db.reports;
  if (user.role === 'supervisor') {
    reports = reports.filter((r) => r.department === user.department);
  }
  const ids = new Set(reports.map((r) => r.id));
  const capas = db.capas.filter((c) => ids.has(c.reportId));
  const now = Date.now();
  const by = (list, key) => list.reduce((acc, x) => {
    acc[x[key]] = (acc[x[key]] || 0) + 1; return acc;
  }, {});

  const seriousHarm = reports.filter(
    (r) => r.outcome === 'harm_event' && ['severe', 'death'].includes(r.harmSeverity));
  const lastSerious = seriousHarm
    .map((r) => Date.parse(r.createdAt)).sort((a, b) => b - a)[0];
  const overdue = capas.filter(
    (c) => c.status !== 'closed' && Date.parse(c.dueDate) < now);
  const critical = ['immediateDanger', 'eventOccurred', 'patientRelated',
    'category', 'description', 'department'];
  const complete = reports.filter(
    (r) => critical.every((k) => r[k] && r[k] !== 'unknown' && r[k] !== 'unsure')).length;
  const triageHours = reports
    .filter((r) => r.triagedAt)
    .map((r) => (Date.parse(r.triagedAt) - Date.parse(r.createdAt)) / 3600000)
    .sort((a, b) => a - b);
  const median = triageHours.length
    ? triageHours[Math.floor(triageHours.length / 2)] : null;

  return {
    generatedAt: nowIso(),
    scope: user.role === 'supervisor' ? user.department : 'all',
    note: 'Counts only — no patient-days denominator supplied, not valid for department comparison or ranking.',
    harm: {
      harmEvents: reports.filter((r) => r.outcome === 'harm_event').length,
      seriousHarmEvents: seriousHarm.length,
      daysSinceLastSeriousHarm: lastSerious
        ? Math.floor((now - lastSerious) / 86400000) : null,
      bySeverity: by(reports.filter((r) => r.outcome === 'harm_event'), 'harmSeverity'),
    },
    reporting: {
      total: reports.length,
      nearMiss: reports.filter((r) => r.outcome === 'near_miss').length,
      unsafeCondition: reports.filter((r) => r.outcome === 'unsafe_condition').length,
      noHarm: reports.filter((r) => r.outcome === 'no_harm_event').length,
      unknownOutcome: reports.filter((r) => r.outcome === 'unknown').length,
      byCategory: by(reports, 'category'),
      byStatus: by(reports, 'status'),
      criticalFieldCompletenessPct: reports.length
        ? Math.round((complete / reports.length) * 1000) / 10 : null,
      unclassifiedPct: reports.length
        ? Math.round((reports.filter((r) => r.category === 'unsure').length
            / reports.length) * 1000) / 10 : null,
    },
    learning: {
      capasTotal: capas.length,
      capasOverdue: overdue.length,
      capasOverdueOver30Days: overdue.filter(
        (c) => now - Date.parse(c.dueDate) > 30 * 86400000).length,
      capasAwaitingEffectiveness: capas.filter(
        (c) => c.status === 'done' && !c.effectiveness).length,
      closedWithoutCapa: reports.filter(
        (r) => r.status === 'closed' && r.closure?.withoutCapa).length,
      medianHoursToTriage: median === null ? null : Math.round(median * 10) / 10,
    },
  };
}

/* ------------------------------------------------------------------ */
/* API routes                                                          */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, url) {
  const method = req.method;
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const route = parts.slice(1).join('/');

  if (method !== 'GET' && !originOk(req)) return fail(res, 403, 'origin not allowed');

  if (route === 'health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'ovr-smart', time: nowIso() });
  }
  if (route === 'setup/status' && method === 'GET') {
    return sendJson(res, 200, { ok: true, needsSetup: db.users.length === 0 });
  }

  let body = {};
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    body = await readBody(req);
  }

  /* First-run setup: creates the first system_admin, once only. */
  if (route === 'setup' && method === 'POST') {
    if (!SETUP_TOKEN) return fail(res, 503, 'SETUP_TOKEN not configured');
    if (req.headers['x-setup-token'] !== SETUP_TOKEN) return fail(res, 403, 'invalid setup token');
    if (db.users.length > 0) return fail(res, 409, 'setup already completed');
    const username = str(body.username, 40);
    if (!validUsername(username)) return fail(res, 400, 'invalid username');
    if (!validPassword(body.password)) {
      return fail(res, 400, 'password must be at least 10 characters');
    }
    const admin = {
      id: uid(), username,
      displayName: str(body.displayName, 120) || username,
      department: str(body.department, 120) || 'Quality',
      role: 'system_admin',
      passwordHash: hashPassword(body.password),
      active: true, failedLogins: 0, lockedUntil: null, createdAt: nowIso(),
    };
    db.users.push(admin);
    audit(admin, 'setup.first_admin', admin.username);
    save();
    return sendJson(res, 201, { ok: true, user: publicUser(admin) });
  }

  if (route === 'auth/login' && method === 'POST') {
    const ip = req.socket.remoteAddress || 'unknown';
    if (loginRateLimited(ip)) return fail(res, 429, 'too many login attempts');
    noteLoginAttempt(ip);
    const username = str(body.username, 40);
    const user = db.users.find((u) => u.username === username);
    const generic = 'invalid username or password';
    if (!user || !user.active) {
      audit(null, 'auth.login_failed', username);
      save();
      return fail(res, 401, generic);
    }
    if (user.lockedUntil && Date.parse(user.lockedUntil) > Date.now()) {
      return fail(res, 423, 'account temporarily locked after failed attempts');
    }
    if (!verifyPassword(String(body.password || ''), user.passwordHash)) {
      user.failedLogins = (user.failedLogins || 0) + 1;
      if (user.failedLogins >= 5) {
        user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        user.failedLogins = 0;
        audit(user, 'auth.account_locked', user.username);
      } else {
        audit(user, 'auth.login_failed', user.username);
      }
      save();
      return fail(res, 401, generic);
    }
    user.failedLogins = 0;
    user.lockedUntil = null;
    const token = createSession(user);
    audit(user, 'auth.login', user.username);
    save();
    return sendJson(res, 200, { ok: true, user: publicUser(user) },
      { 'Set-Cookie': sessionCookie(req, token, Math.floor(SESSION_TTL_MS / 1000)) });
  }

  /* Everything below requires a session. */
  const user = sessionUser(req);
  if (!user) return fail(res, 401, 'authentication required');

  if (route === 'auth/logout' && method === 'POST') {
    const match = (req.headers.cookie || '').match(/ovr_session=([a-f0-9]{64})/);
    if (match) db.sessions = db.sessions.filter((s) => s.tokenHash !== sha256(match[1]));
    audit(user, 'auth.logout', user.username);
    save();
    return sendJson(res, 200, { ok: true },
      { 'Set-Cookie': sessionCookie(req, '', 0) });
  }
  if (route === 'auth/me' && method === 'GET') {
    return sendJson(res, 200, { ok: true, user: publicUser(user) });
  }

  /* ---- User administration (system_admin only) ---- */
  if (route === 'users' && method === 'GET') {
    if (user.role !== 'system_admin') return fail(res, 403, 'forbidden');
    return sendJson(res, 200, { ok: true, users: db.users.map(publicUser) });
  }
  if (route === 'users' && method === 'POST') {
    if (user.role !== 'system_admin') return fail(res, 403, 'forbidden');
    const username = str(body.username, 40);
    const role = oneOf(body.role, ROLES);
    if (!validUsername(username)) return fail(res, 400, 'invalid username');
    if (!role) return fail(res, 400, `role must be one of ${ROLES.join(', ')}`);
    if (role === 'quality' && db.users.some((u) => u.role === 'quality')) return fail(res, 403, 'quality manager account is protected');
    if (!validPassword(body.password)) {
      return fail(res, 400, 'password must be at least 10 characters');
    }
    if (db.users.some((u) => u.username === username)) {
      return fail(res, 409, 'username already exists');
    }
    const created = {
      id: uid(), username,
      displayName: str(body.displayName, 120) || username,
      department: str(body.department, 120),
      role, passwordHash: hashPassword(body.password),
      active: true, failedLogins: 0, lockedUntil: null, createdAt: nowIso(),
    };
    db.users.push(created);
    audit(user, 'users.create', username, role);
    save();
    return sendJson(res, 201, { ok: true, user: publicUser(created) });
  }
  if (parts[1] === 'users' && parts[2] && method === 'PATCH') {
    if (user.role !== 'system_admin') return fail(res, 403, 'forbidden');
    const target = db.users.find((u) => u.id === parts[2]);
    if (!target) return fail(res, 404, 'user not found');
    if (target.id === user.id && (body.role !== undefined || body.active === false)) {
      return fail(res, 403, 'cannot change own role or deactivate self');
    }
    if (target.role === 'quality' && (body.role !== undefined || body.password !== undefined || body.active === false)) {
      return fail(res, 403, 'quality manager account is protected');
    }
    if (body.role === 'quality') return fail(res, 403, 'quality manager account is protected');
    if (body.role !== undefined) {
      const role = oneOf(body.role, ROLES);
      if (!role) return fail(res, 400, 'invalid role');
      target.role = role;
    }
    if (body.department !== undefined) target.department = str(body.department, 120);
    if (body.displayName !== undefined) target.displayName = str(body.displayName, 120);
    if (body.active !== undefined) {
      target.active = body.active === true;
      if (!target.active) {
        db.sessions = db.sessions.filter((s) => s.userId !== target.id);
      }
    }
    if (body.password !== undefined) {
      if (!validPassword(body.password)) {
        return fail(res, 400, 'password must be at least 10 characters');
      }
      target.passwordHash = hashPassword(body.password);
      db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    }
    audit(user, 'users.update', target.username);
    save();
    return sendJson(res, 200, { ok: true, user: publicUser(target) });
  }

  /* ---- Reports ---- */
  if (route === 'reports' && method === 'POST') {
    if (!['reporter', 'quality', 'supervisor'].includes(user.role)) {
      audit(user, 'reports.create_denied', user.role);
      save();
      return fail(res, 403, 'this role cannot create reports');
    }
    const { fields, error } = validateReportInput(body, user);
    if (error) return fail(res, 400, error);
    db.counters.report += 1;
    const ref = `OVR-${new Date().getFullYear()}-${String(db.counters.report).padStart(4, '0')}`;
    const report = {
      id: uid(), ref,
      ...fields,
      originalCategory: fields.category,
      status: 'new',
      reporterId: user.id, // identity separated from content views by role
      assigneeId: null,
      priority: null, potentialSeverity: null, recurrenceLikelihood: null,
      sentinelConfirmed: null, qualityValidation: null,
      contributingFactors: [], investigation: null, closure: null,
      notes: [],
      taxonomyVersion: TAXONOMY_VERSION,
      formVersion: FORM_VERSION,
      severityScaleVersion: SEVERITY_SCALE_VERSION,
      createdAt: nowIso(), updatedAt: nowIso(), triagedAt: null,
    };
    db.reports.push(report);
    const urgent = fields.immediateDanger !== 'no' || fields.suspectedSentinel
      || ['severe', 'death'].includes(fields.harmSeverity);
    notify(qualityIds(), urgent ? 'urgent_report' : 'new_report', ref);
    audit(user, 'reports.create', ref, fields.category);
    save();
    return sendJson(res, 201, { ok: true, report: presentReport(user, report) });
  }

  if (route === 'reports' && method === 'GET') {
    if (['system_admin', 'management'].includes(user.role)) {
      audit(user, 'reports.list_denied', user.role);
      save();
      return fail(res, 403, 'this role cannot read report content');
    }
    let list = db.reports.filter((r) => canReadReport(user, r));
    const status = url.searchParams.get('status');
    const category = url.searchParams.get('category');
    if (status) list = list.filter((r) => r.status === status);
    if (category) list = list.filter((r) => r.category === category);
    list = list.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sendJson(res, 200,
      { ok: true, reports: list.map((r) => presentReport(user, r)) });
  }

  const reportId = parts[1] === 'reports' ? parts[2] : null;
  const report = reportId ? db.reports.find((r) => r.id === reportId || r.ref === reportId) : null;

  if (reportId && !report && parts[1] === 'reports') {
    return fail(res, 404, 'report not found');
  }

  if (report && parts.length === 3 && method === 'GET') {
    if (!canReadReport(user, report)) {
      audit(user, 'reports.read_denied', report.ref, user.role);
      save();
      return fail(res, 403, 'forbidden');
    }
    if (user.role === 'quality') audit(user, 'reports.read', report.ref);
    save();
    return sendJson(res, 200, { ok: true, report: presentReport(user, report) });
  }

  /* Reporter adds information to own open report. */
  if (report && parts.length === 3 && method === 'PATCH') {
    if (report.reporterId !== user.id) return fail(res, 403, 'forbidden');
    if (['closed', 'merged'].includes(report.status)) {
      return fail(res, 409, 'report is closed');
    }
    const note = str(body.note, 2000);
    if (!note) return fail(res, 400, 'note is required');
    report.notes.push({ by: user.id, at: nowIso(), text: note });
    report.updatedAt = nowIso();
    notify(qualityIds(), 'report_updated', report.ref);
    audit(user, 'reports.add_info', report.ref);
    save();
    return sendJson(res, 200, { ok: true, report: presentReport(user, report) });
  }

  /* Triage — quality only (spec 7.2). */
  if (report && parts[3] === 'triage' && method === 'POST') {
    if (user.role !== 'quality') return fail(res, 403, 'quality role required');
    if (['closed', 'merged'].includes(report.status)) {
      return fail(res, 409, 'report is closed');
    }
    const status = oneOf(body.status,
      ['triage', 'investigation', 'awaiting_info', 'out_of_scope']);
    if (body.status !== undefined && !status) return fail(res, 400, 'invalid status');
    if (status === 'out_of_scope' && !str(body.reason, 500)) {
      return fail(res, 400, 'out_of_scope requires a reason');
    }
    if (body.category !== undefined) {
      const category = oneOf(body.category, CATEGORIES);
      if (!category) return fail(res, 400, 'invalid category');
      report.category = category; // originalCategory preserved
    }
    if (body.priority !== undefined) {
      report.priority = oneOf(body.priority, ['low', 'medium', 'high', 'urgent']);
      if (!report.priority) return fail(res, 400, 'invalid priority');
    }
    if (body.potentialSeverity !== undefined) {
      report.potentialSeverity = oneOf(body.potentialSeverity, HARM_SEVERITIES);
    }
    if (body.recurrenceLikelihood !== undefined) {
      report.recurrenceLikelihood = oneOf(body.recurrenceLikelihood,
        ['rare', 'unlikely', 'possible', 'likely', 'almost_certain']);
    }
    if (body.sentinelConfirmed !== undefined) {
      report.sentinelConfirmed = body.sentinelConfirmed === true;
    }
    if (body.qualityValidation !== undefined) {
      report.qualityValidation = oneOf(body.qualityValidation,
        ['accepted', 'reclassified', 'awaiting_info', 'merged', 'out_of_scope']);
    }
    if (body.assigneeId !== undefined) {
      const assignee = db.users.find((u) => u.id === body.assigneeId && u.active && ['quality','supervisor','reporter'].includes(u.role));
      if (!assignee) return fail(res, 400, 'assignee not found');
      report.assigneeId = assignee.id;
      notify([assignee.id], 'assigned', report.ref);
    }
    report.status = status || 'triage';
    if (!report.triagedAt) report.triagedAt = nowIso();
    report.updatedAt = nowIso();
    audit(user, 'reports.triage', report.ref, report.status);
    save();
    return sendJson(res, 200, { ok: true, report: presentReport(user, report) });
  }

  /* Investigation / RCA record — quality or assignee. */
  if (report && parts[3] === 'investigation' && method === 'POST') {
    if (user.role !== 'quality' && report.assigneeId !== user.id) {
      return fail(res, 403, 'forbidden');
    }
    if (['closed', 'merged'].includes(report.status)) {
      return fail(res, 409, 'report is closed');
    }
    const findings = str(body.findings, 8000);
    if (!findings) return fail(res, 400, 'findings are required');
    report.investigation = {
      level: oneOf(body.level, ['initial', 'concise', 'full_rca']) || 'initial',
      findings,
      rootCauses: str(body.rootCauses, 4000),
      by: user.id, at: nowIso(),
    };
    if (Array.isArray(body.contributingFactors)) {
      report.contributingFactors = body.contributingFactors
        .map((x) => str(x, 120)).filter(Boolean).slice(0, 20);
    }
    report.status = 'investigation';
    report.updatedAt = nowIso();
    audit(user, 'reports.investigation', report.ref, report.investigation.level);
    save();
    return sendJson(res, 200, { ok: true, report: presentReport(user, report) });
  }

  /* Duplicate merge — quality only, narratives preserved (spec 7.6). */
  if (report && parts[3] === 'duplicate' && method === 'POST') {
    if (user.role !== 'quality') return fail(res, 403, 'quality role required');
    const target = db.reports.find(
      (r) => r.id === body.duplicateOf || r.ref === body.duplicateOf);
    if (!target || target.id === report.id) return fail(res, 400, 'invalid duplicateOf');
    report.status = 'merged';
    report.duplicateOf = target.ref;
    report.updatedAt = nowIso();
    audit(user, 'reports.merged', report.ref, `into ${target.ref}`);
    save();
    return sendJson(res, 200, { ok: true, report: presentReport(user, report) });
  }

  /* CAPA creation — quality only (spec 7.5). */
  if (report && parts[3] === 'capa' && method === 'POST') {
    if (user.role !== 'quality') return fail(res, 403, 'quality role required');
    if (['closed', 'merged'].includes(report.status)) {
      return fail(res, 409, 'report is closed');
    }
    const action = str(body.action, 2000);
    const owner = db.users.find(
      (u) => (u.id === body.ownerId || u.username === body.ownerId)
        && u.active && ['quality','supervisor','reporter'].includes(u.role));
    const dueDate = str(body.dueDate, 40);
    const indicator = str(body.effectivenessIndicator, 1000);
    if (!action || !owner || !dueDate || Number.isNaN(Date.parse(dueDate)) || !indicator) {
      return fail(res, 400,
        'action, ownerId, dueDate and effectivenessIndicator are required');
    }
    const capa = {
      id: uid(), reportId: report.id, reportRef: report.ref,
      action, ownerId: owner.id, dueDate,
      effectivenessIndicator: indicator,
      followUpDays: Number(body.followUpDays) || 30,
      status: 'open', effectiveness: null,
      createdBy: user.id, createdAt: nowIso(), updatedAt: nowIso(),
    };
    db.capas.push(capa);
    report.status = 'capa';
    report.updatedAt = nowIso();
    notify([owner.id], 'capa_assigned', report.ref);
    audit(user, 'capa.create', report.ref, capa.id);
    save();
    return sendJson(res, 201, { ok: true, capa });
  }

  /* Closure — quality only; CAPA needs effectiveness check (spec 7.5/16.5). */
  if (report && parts[3] === 'close' && method === 'POST') {
    if (user.role !== 'quality') return fail(res, 403, 'quality role required');
    if (report.status === 'closed') return fail(res, 409, 'already closed');
    const capas = db.capas.filter((c) => c.reportId === report.id);
    const unchecked = capas.filter((c) => !c.effectiveness);
    if (unchecked.length) {
      return fail(res, 409,
        'cannot close: CAPA effectiveness check is required first');
    }
    const ineffective = capas.filter(
      (c) => c.effectiveness && c.effectiveness.result !== 'effective');
    if (ineffective.length) {
      return fail(res, 409,
        'cannot close: a CAPA was ineffective; create a further CAPA');
    }
    const justification = str(body.justification, 2000);
    if (!capas.length && !justification) {
      return fail(res, 400,
        'closing without CAPA requires a written justification');
    }
    for (const c of capas) { c.status = 'closed'; c.updatedAt = nowIso(); }
    report.status = 'closed';
    report.closure = {
      by: user.id, at: nowIso(), justification,
      withoutCapa: capas.length === 0,
    };
    report.updatedAt = nowIso();
    notify([report.reporterId], 'report_closed', report.ref);
    audit(user, 'reports.close', report.ref,
      capas.length ? 'with capa' : 'without capa (justified)');
    save();
    return sendJson(res, 200, { ok: true, report: presentReport(user, report) });
  }

  /* ---- CAPA item updates ---- */
  if (parts[1] === 'capa' && parts[2]) {
    const capa = db.capas.find((c) => c.id === parts[2]);
    if (!capa) return fail(res, 404, 'capa not found');
    const parent = db.reports.find((r) => r.id === capa.reportId);

    if (parts.length === 3 && method === 'PATCH') {
      if (user.role !== 'quality' && capa.ownerId !== user.id) {
        return fail(res, 403, 'forbidden');
      }
      const status = oneOf(body.status, ['open', 'in_progress', 'done']);
      if (!status) return fail(res, 400, 'status must be open/in_progress/done');
      capa.status = status;
      capa.updatedAt = nowIso();
      if (status === 'done' && parent && parent.status === 'capa') {
        parent.status = 'effectiveness_check';
        parent.updatedAt = nowIso();
      }
      notify(qualityIds(), 'capa_updated', capa.reportRef);
      audit(user, 'capa.update', capa.reportRef, status);
      save();
      return sendJson(res, 200, { ok: true, capa });
    }

    if (parts[3] === 'effectiveness' && method === 'POST') {
      if (user.role !== 'quality') return fail(res, 403, 'quality role required');
      if (capa.status !== 'done') {
        return fail(res, 409, 'CAPA must be done before effectiveness check');
      }
      const result = oneOf(body.result, ['effective', 'ineffective']);
      const notes = str(body.notes, 2000);
      if (!result || !notes) {
        return fail(res, 400, 'result (effective/ineffective) and notes are required');
      }
      capa.effectiveness = { result, notes, by: user.id, at: nowIso() };
      capa.updatedAt = nowIso();
      audit(user, 'capa.effectiveness', capa.reportRef, result);
      save();
      return sendJson(res, 200, { ok: true, capa });
    }
  }

  /* ---- Notifications (own only; case number + type only) ---- */
  if (route === 'notifications' && method === 'GET') {
    const list = db.notifications
      .filter((n) => n.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 200);
    return sendJson(res, 200, { ok: true, notifications: list });
  }
  if (parts[1] === 'notifications' && parts[3] === 'read' && method === 'POST') {
    const n = db.notifications.find(
      (x) => x.id === parts[2] && x.userId === user.id);
    if (!n) return fail(res, 404, 'notification not found');
    n.read = true;
    save();
    return sendJson(res, 200, { ok: true });
  }

  /* ---- Metrics: quality, management (aggregates), supervisor (own dept) ---- */
  if (route === 'metrics' && method === 'GET') {
    if (!['quality', 'management', 'supervisor'].includes(user.role)) {
      return fail(res, 403, 'forbidden');
    }
    return sendJson(res, 200, { ok: true, metrics: computeMetrics(user) });
  }

  /* ---- CSV export: quality only, no reporter identity, audited ---- */
  if (route === 'export.csv' && method === 'GET') {
    if (user.role !== 'quality') {
      audit(user, 'export.denied', user.role);
      save();
      return fail(res, 403, 'quality role required');
    }
    const cols = ['ref', 'createdAt', 'status', 'category', 'subcategory',
      'department', 'immediateDanger', 'eventOccurred', 'patientRelated',
      'reachedPatient', 'outcome', 'observedHarm', 'harmSeverity',
      'priority', 'potentialSeverity', 'sentinelConfirmed',
      'qualityValidation', 'taxonomyVersion'];
    const esc = (v) => {
      let s = v === null || v === undefined ? '' : String(v);
      if (/^[=+\-@]/.test(s)) s = "'" + s; // spreadsheet formula injection guard
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const csv = [cols.join(',')]
      .concat(db.reports.map((r) => cols.map((c) => esc(r[c])).join(',')))
      .join('\r\n');
    audit(user, 'export.csv', `${db.reports.length} reports`);
    save();
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="ovr-export.csv"',
    });
    return res.end('\uFEFF' + csv + '\r\n');
  }

  /* ---- Audit metadata: quality + system_admin (no clinical content) ---- */
  if (route === 'audit' && method === 'GET') {
    if (!['quality', 'system_admin'].includes(user.role)) {
      return fail(res, 403, 'forbidden');
    }
    const limit = Math.min(Number(url.searchParams.get('limit')) || 200, 1000);
    return sendJson(res, 200,
      { ok: true, audit: db.audit.slice(-limit).reverse() });
  }

  return fail(res, 404, 'not found');
}

/* ------------------------------------------------------------------ */
/* Static files                                                        */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};
/* Never serve server code, data, schema or docs from the package root. */
const BLOCKED_DIRS = ['server', 'data', 'db', 'docs', 'node_modules', 'cloudflare'];
const STATIC_ALLOW = new Set(['index.html','modules.html','login.html','account.html','prototype.html','sw.js']);

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';
  const rel = pathname.replace(/^\/+/, '');
  if (PUBLIC_DIR === PKG_ROOT
      && (BLOCKED_DIRS.includes(rel.split('/')[0]) || !STATIC_ALLOW.has(rel))) {
    return fail(res, 404, 'not found');
  }
  const filePath = path.resolve(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
    return fail(res, 403, 'forbidden');
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return fail(res, 404, 'not found');
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()]
        || 'application/octet-stream',
      'Content-Length': stat.size,
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  securityHeaders(res);
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      serveStatic(req, res, url);
    } else {
      fail(res, 405, 'method not allowed');
    }
  } catch (e) {
    if (!res.headersSent) fail(res, e.status || 500, e.message || 'server error');
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[ovr] OVR Smart server listening on http://${HOST}:${PORT}`);
  console.log(`[ovr] data dir: ${DATA_DIR} | static: ${PUBLIC_DIR}`);
  if (db.users.length === 0) {
    console.log('[ovr] first run: POST /api/setup to create the first system_admin');
  }
});

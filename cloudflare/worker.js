/**
 * OVR Smart — Cloudflare Worker API (D1 + optional R2)
 * Tanta Cancer Center — Quality Department
 *
 * ENVIRONMENT SEPARATION (2026-12-28):
 * - Default environment is "test". Production requires ENVIRONMENT=production.
 * - Demo/presentation credentials (admin/admin, quality_demo, ...) are NEVER
 *   accepted by this API, in any environment, even if such a user row exists.
 * - First production Admin setup additionally requires
 *   ALLOW_PRODUCTION_SETUP=1 + SETUP_TOKEN; it is disabled in test.
 * - Fictitious test users are seeded only in test via POST /api/test/seed
 *   guarded by the TEST_SEED_TOKEN secret; passwords come from the caller,
 *   never from code, and are never returned. Re-seeding existing test_*
 *   users updates their password_hash to the supplied password (test only)
 *   so live proof can be repeated without recovering an old password.
 * - No real patient data before signed institutional approval.
 *
 * RBAC is enforced here, server-side, for every operation and record scope:
 * admin/director never read report content; reporter/employee see only
 * their own reports; supervisor sees own department without reporter
 * identity; assistant only assigned departments; quality all reports.
 * Sessions: HttpOnly Secure cookies, only token hashes stored.
 * Cross-origin (Pages -> Workers) mutations require an allow-listed Origin
 * plus the X-OVR-Client header (CSRF defence for SameSite=None cookies).
 */
const ROLES = ['admin','director','quality','assistant','employee','reporter','supervisor'];
const DEMO_USERNAMES = new Set(['admin','director','quality','quality_demo','assistant','employee','reporter','supervisor']);
const SESSION_HOURS = 8, IDLE_MINUTES = 20, MAX_FAILS = 5, LOCK_MINUTES = 15;
const STATUSES = ['new','triage','investigation','capa','effectiveness_check','awaiting_info','merged','out_of_scope','closed'];
/* Server workflow states (v117): triage decision first, then investigation
   -> CAPA -> effectiveness -> closure. No skipping into closure. */
const TRANSITIONS = {new:['triage','investigation','awaiting_info','merged','out_of_scope'],
  awaiting_info:['triage','investigation','merged','out_of_scope'],
  triage:['investigation','awaiting_info','merged','out_of_scope'],
  investigation:['capa','effectiveness_check','awaiting_info'],
  capa:['effectiveness_check','investigation'],
  effectiveness_check:['closed','capa','investigation'],
  merged:[],out_of_scope:[],closed:[]};
const enc = new TextEncoder();
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const environment = env => env.ENVIRONMENT === 'production' ? 'production' : 'test';

async function sha256(s){ return b64(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function hashPassword(pw){
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  /* Cloudflare Workers WebCrypto caps PBKDF2 at 100000 iterations;
     210000 threw live (seed 500). verifyPassword reads iterations from
     the stored string, so older hashes still verify where supported. */
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2', salt, iterations:100000, hash:'SHA-256'}, key, 256);
  return `pbkdf2$100000$${b64(salt)}$${b64(bits)}`;
}
async function verifyPassword(pw, stored){
  const parts = String(stored||'').split('$'); if (parts.length !== 4) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {name:'PBKDF2', salt:unb64(parts[2]), iterations:Number(parts[1]), hash:'SHA-256'}, key, 256);
  const a = new Uint8Array(bits), b = unb64(parts[3]);
  if (a.length !== b.length) return false;
  let diff = 0; for (let i=0;i<a.length;i++) diff |= a[i]^b[i];
  return diff === 0;
}
const validPassword = pw => typeof pw==='string' && pw.length>=12 && /[A-Za-z]/.test(pw) && /\d/.test(pw) && pw!=='admin';
const validUsername = u => typeof u==='string' && /^[a-z][a-z0-9._-]{2,39}$/.test(u) && !DEMO_USERNAMES.has(u);
const str = (v,n) => typeof v==='string' ? v.trim().slice(0,n) : '';
const oneOf = (v,list) => list.includes(v) ? v : null;
const jsonField = v => { try { return typeof v==='string' ? JSON.parse(v||'{}') : (v||{}); } catch { return {}; } };
const safeJson = (v,n=8000) => { const s = JSON.stringify(v&&typeof v==='object'?v:{}); return s.length<=n ? s : null; };

function allowedOrigins(env){
  return String(env.ALLOWED_ORIGINS||'https://ovr-smart.pages.dev,https://ahmedelgibaly-art.github.io')
    .split(',').map(s=>s.trim()).filter(Boolean);
}
function corsHeaders(req, env){
  const origin = req.headers.get('Origin')||'';
  if (!allowedOrigins(env).includes(origin)) return {};
  return {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true',
    'Access-Control-Allow-Headers':'Content-Type,X-OVR-Client,Idempotency-Key,X-Test-Seed-Token','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS',
    'Vary':'Origin'};
}
function json(req, env, data, status=200, headers={}){
  return new Response(JSON.stringify(data), {status, headers:{
    'Content-Type':'application/json; charset=utf-8',
    'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-store',
    ...corsHeaders(req,env), ...headers}});
}
const fail = (req,env,status,error) => json(req,env,{ok:false,error,environment:environment(env)},status);

async function audit(db, actorId, action, target='', detail=''){
  const last = await db.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1').first();
  const prev = last ? last.hash : '';
  const created = now();
  const hash = await sha256([prev,actorId||'',action,target,detail,created].join('|'));
  await db.prepare('INSERT INTO audit_log(actor_id,action,target,detail,prev_hash,hash,created_at) VALUES(?,?,?,?,?,?,?)')
    .bind(actorId,action,target,detail,prev,hash,created).run();
}
/* In-app central notifications: own rows only, no reporter identity in
   message text. Best-effort insert so a pre-migration test DB never loses
   the underlying report; GET declares 503 until migration 0006 is applied. */
async function notify(env, userIds, kind, report, message, actorId=null){
  const targets=[...new Set((userIds||[]).filter(id=>id&&id!==actorId))];
  for(const userId of targets){
    try{
      await env.DB.prepare(`INSERT INTO notifications(id,user_id,kind,report_id,report_ref,message,created_at)
        VALUES(?,?,?,?,?,?,?)`).bind(uid(),userId,kind,report?.id||null,report?.ref||'',message,now()).run();
    }catch{ /* notifications table not migrated yet */ }
  }
}
async function qualityUserIds(env){
  try{
    const {results}=await env.DB.prepare("SELECT id FROM users WHERE role='quality' AND active=1").all();
    return results.map(r=>r.id);
  }catch{ return []; }
}
async function departmentSupervisorIds(env,department){
  try{
    const {results}=await env.DB.prepare(
      "SELECT id FROM users WHERE role='supervisor' AND department=? AND active=1").bind(department).all();
    return results.map(r=>r.id);
  }catch{ return []; }
}
async function currentUser(req, env){
  const cookie = req.headers.get('Cookie')||'';
  const m = cookie.match(/(?:^|;\s*)ovr_session=([^;]+)/); if (!m) return null;
  const th = await sha256(decodeURIComponent(m[1]));
  const row = await env.DB.prepare(
    `SELECT s.*, u.username,u.display_name,u.department,u.role,u.active
     FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`).bind(th).first();
  if (!row || !row.active || DEMO_USERNAMES.has(row.username)) return null;
  const t = Date.now();
  if (Date.parse(row.expires_at) < t || Date.parse(row.last_seen_at) + IDLE_MINUTES*60000 < t){
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(th).run();
    return null;
  }
  await env.DB.prepare('UPDATE sessions SET last_seen_at=? WHERE token_hash=?').bind(now(),th).run();
  const depts = row.role==='assistant'
    ? (await env.DB.prepare('SELECT department FROM assistant_departments WHERE user_id=?').bind(row.user_id).all())
        .results.map(r=>r.department) : [];
  return {id:row.user_id, username:row.username, displayName:row.display_name,
          department:row.department, role:row.role, departments:depts};
}
async function body(req, maxBytes=262144){
  const len = Number(req.headers.get('Content-Length')||0);
  if (len > maxBytes) throw new Error('too-large');
  try { return await req.json(); } catch { return {}; }
}
const publicUser = u => ({id:u.id, username:u.username, displayName:u.display_name||u.displayName,
  department:u.department, role:u.role, active:!!u.active, lastLoginAt:u.last_login_at||null});

/* ---- record-scope RBAC ---- */
function canReadReport(user, r){
  if (!r) return false;
  switch(user.role){
    case 'quality': return true;
    case 'assistant': return user.departments.includes(r.department);
    case 'supervisor': return r.department===user.department;
    case 'employee': case 'reporter': return r.reporter_id===user.id;
    default: return false; /* admin, director: no report content, ever */
  }
}
function presentReport(user, r){
  /* Role field allowlist: never pass raw payload (it may carry identifying
     free text) to supervisor/employee/reporter. Identity visibility awaits
     signed institutional policy (D-19); Quality/assistant-in-scope only. */
  const base = {id:r.id,ref:r.ref,category:r.category,subcategory:r.subcategory,
    department:r.department,subdepartment:r.subdepartment,description:r.description,
    immediate_action:r.immediate_action,immediate_danger:r.immediate_danger,
    event_occurred:r.event_occurred,patient_related:r.patient_related,
    severity:r.severity,harm:r.harm,sentinel:r.sentinel,status:r.status,
    assignee_id:r.assignee_id,version:r.version,created_at:r.created_at,updated_at:r.updated_at};
  if (user.role==='quality'||user.role==='assistant'){
    base.reporter_id=r.reporter_id;
    base.payload=jsonField(r.payload_json);
    base.investigation=jsonField(r.investigation_json);
    base.capa=jsonField(r.capa_json);
    base.effectiveness=jsonField(r.effectiveness_json);
    base.escalation=jsonField(r.escalation_json);
  }
  return base;
}
/* ---- central attachments (R2 + D1 metadata), fictitious test env first ---- */
const ATTACH_MAX_BYTES = 5*1024*1024, ATTACH_MAX_PER_KIND = 4;
function sniffImage(bytes){
  if (bytes.length>=3 && bytes[0]===0xFF && bytes[1]===0xD8 && bytes[2]===0xFF) return 'image/jpeg';
  if (bytes.length>=8 && [0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A].every((v,i)=>bytes[i]===v)) return 'image/png';
  if (bytes.length>=12 && String.fromCharCode(...bytes.slice(0,4))==='RIFF'
      && String.fromCharCode(...bytes.slice(8,12))==='WEBP') return 'image/webp';
  return null;
}
function decodeBase64(s){
  if (typeof s!=='string') return null;
  const raw = s.startsWith('data:') ? s.slice(s.indexOf(',')+1) : s;
  if (!raw || raw.length%4!==0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return null;
  try { return unb64(raw); } catch { return null; }
}
function presentAttachment(user, a){
  /* Never expose the R2 key; uploaded_by can identify the reporter, so it
     is quality/assistant-in-scope only (supervisor sees no identity). */
  const out = {id:a.id,kind:a.kind,contentType:a.content_type,sizeBytes:a.size_bytes,createdAt:a.created_at};
  if (user.role==='quality'||user.role==='assistant') out.uploadedBy=a.uploaded_by;
  return out;
}
function closureBlockers(r){
  const missing = [];
  const esc = jsonField(r.escalation_json), inv = jsonField(r.investigation_json),
        capa = jsonField(r.capa_json), eff = jsonField(r.effectiveness_json);
  const severePath = r.severity==='severe'||r.severity==='death'||!!r.sentinel||['severe','death'].includes(r.harm);
  if ((r.immediate_danger==='yes'||severePath) && !esc.resolved) missing.push('unresolved escalation');
  if (!(inv.timeline&&inv.factors&&inv.rootCause)) missing.push('documented investigation');
  if (!(capa.description&&capa.owner&&capa.dueDate&&capa.evidence)) missing.push('documented CAPA');
  if (!(eff.result==='effective'&&eff.evidence&&eff.date&&eff.by)) missing.push('effective effectiveness check');
  return missing;
}
async function insertReport(env, b, reporterId, idempotencyKey=''){
  const idemHash = idempotencyKey ? await sha256((reporterId||'anonymous')+'|'+idempotencyKey) : null;
  if (idemHash){
    const existing = await env.DB.prepare('SELECT id,ref FROM reports WHERE idempotency_hash=?').bind(idemHash).first();
    if (existing) return {id:existing.id,ref:existing.ref,duplicate:true};
  }
  const danger = oneOf(b.immediateDanger,['yes','no','unsure']);
  const occurred = oneOf(b.eventOccurred,['yes','no','unknown']);
  const related = oneOf(b.patientRelated,['yes','no','unknown']);
  if (!danger||!occurred||!related||!str(b.category,60)||!str(b.description,4000)||!str(b.department,120))
    return {error:'missing or invalid fields'};
  const sev=oneOf(b.severity,['near_miss','no_harm','mild','moderate','severe','death']);
  const harm=oneOf(b.harm,['none','mild','moderate','severe','death']);
  if (!sev||!harm) return {error:'severity and harm are required and must be valid'};
  if ((sev==='near_miss'||sev==='no_harm')&&harm!=='none') return {error:'contradictory severity and harm'};
  if (sev==='death'&&harm!=='death') return {error:'contradictory severity and harm'};
  const payload = safeJson(b.payload); if (payload===null) return {error:'payload too large'};
  const eventAt=b.payload?.eventAt||b.payload?.eventDateTime||b.eventAt;
  if (eventAt&&new Date(eventAt)>new Date()) return {error:'event date cannot be in the future'};
  /* FORM-01/02 (plan 2026-12-29): server never records a notification
     confirmation without who+when, nor a contradictory not-notified state.
     Urgent report may still submit with documentation gap declared. */
  const escIn = (b.payload&&typeof b.payload==='object'&&b.payload.escalation)||{};
  const notified = Array.isArray(b.payload?.notified)?b.payload.notified:[];
  const confirmed = escIn.status==='CONFIRMED'||b.payload?.notifiedYN==='YES'||b.payload?.notificationStatus==='CONFIRMED';
  const who = str(escIn.who,200), when = str(escIn.notifiedAt||b.payload?.notifiedAt||b.payload?.notificationTime,60);
  if (confirmed && (!who||!when)) return {error:'notification confirmation requires who and when'};
  if ((notified.includes('NOT_YET')&&notified.length>1)||
      (escIn.status==='NOT_NOTIFIED'&&(who||when))) return {error:'contradictory notification state'};
  const urgent = danger!=='no'||b.sentinel||['severe','death'].includes(b.severity)||['severe','death'].includes(b.harm);
  const escalation = urgent ? {status:confirmed?'CONFIRMED':'OPEN',who,notifiedAt:when,
    documentationGap:confirmed?null:'notification who/when not documented',resolved:false,
    openedAt:now()} : {};
  const ref = `OVR-${new Date().getFullYear()}-${uid().replaceAll('-','').slice(0,6).toUpperCase()}`;
  const id = uid();
  await env.DB.prepare(`INSERT INTO reports(id,ref,category,subcategory,department,subdepartment,description,immediate_action,
    immediate_danger,event_occurred,patient_related,severity,harm,sentinel,payload_json,escalation_json,reporter_id,idempotency_hash,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,ref,str(b.category,60),str(b.subcategory,120),
    str(b.department,120),str(b.subdepartment,120),str(b.description,4000),str(b.immediateAction,1000),
    danger,occurred,related,sev,harm,b.sentinel?1:0,payload,JSON.stringify(escalation),reporterId,idemHash,now(),now()).run();
  return {id,ref};
}

export default {
  async fetch(req, env){
    const url = new URL(req.url);
    const route = url.pathname.replace(/^\/api\//,'').replace(/\/$/,'');
    const method = req.method;
    const F = (s,e)=>fail(req,env,s,e);
    try {
      if (method==='OPTIONS'){
        const h = corsHeaders(req,env);
        return Object.keys(h).length ? new Response(null,{status:204,headers:h}) : F(403,'origin not allowed');
      }
      /* CSRF: cookie-authenticated mutations from a browser must carry the
         custom header and an allow-listed Origin when one is present. */
      const origin = req.headers.get('Origin');
      if (origin && !allowedOrigins(env).includes(origin)) return F(403,'origin not allowed');
      if (['POST','PATCH','DELETE'].includes(method) && origin && req.headers.get('X-OVR-Client')!=='1'
          && !['auth/login','reports/quick','reports/track','setup','test/seed'].includes(route))
        return F(403,'missing client header');

      if (route==='health' && method==='GET')
        return json(req,env,{ok:true,service:'ovr-smart',environment:environment(env),
          demoCredentialsAccepted:false,attachmentsConfigured:!!env.ATTACHMENTS,time:now()});

      if (route==='setup/status' && method==='GET'){
        const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
        return json(req,env,{ok:true,environment:environment(env),needsSetup:c.n===0,
          setupEnabled:environment(env)==='production'&&env.ALLOW_PRODUCTION_SETUP==='1'&&!!env.SETUP_TOKEN});
      }
      if (route==='setup' && method==='POST'){
        if (environment(env)!=='production'||env.ALLOW_PRODUCTION_SETUP!=='1')
          return F(403,'production setup is disabled (test environment or not approved)');
        if (!env.SETUP_TOKEN) return F(503,'setup token not configured');
        if (req.headers.get('X-Setup-Token') !== env.SETUP_TOKEN) return F(403,'invalid setup token');
        const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
        if (c.n>0) return F(409,'setup already completed');
        const b = await body(req);
        if (!validUsername(b.username)) return F(400,'invalid or reserved username');
        if (!validPassword(b.password)) return F(400,'password must be 12+ chars with letter and digit');
        const admin = {id:uid(), username:b.username, display_name:str(b.displayName,120)||'Admin',
          department:str(b.department,120)||'Quality', role:'admin'};
        await env.DB.prepare(`INSERT INTO users(id,username,display_name,department,role,password_hash,created_at)
          VALUES(?,?,?,?,?,?,?)`).bind(admin.id,admin.username,admin.display_name,admin.department,
          'admin', await hashPassword(b.password), now()).run();
        await audit(env.DB, admin.id, 'setup.first_admin', admin.username);
        return json(req,env,{ok:true,user:publicUser({...admin,active:1})},201);
      }

      /* Fictitious test seed: test environment + secret token only. */
      if (route==='test/seed' && method==='POST'){
        if (environment(env)!=='test') return F(403,'test seed is disabled in production');
        if (!env.TEST_SEED_TOKEN) return F(503,'test seed token not configured');
        if (req.headers.get('X-Test-Seed-Token') !== env.TEST_SEED_TOKEN) return F(403,'invalid test seed token');
        const b = await body(req);
        if (!validPassword(b.password)) return F(400,'seed password must be 12+ chars with letter and digit');
        const seed = [
          ['test_admin','admin','Quality'],['test_director','director','Management'],
          ['test_quality','quality','Quality'],['test_assistant','assistant','Quality'],
          ['test_employee','employee','Pharmacy'],['test_reporter','reporter','Pharmacy'],
          ['test_supervisor','supervisor','Pharmacy'],['test_other_supervisor','supervisor','Laboratory']];
        const created = [], updated = [];
        const passwordHash = await hashPassword(b.password);
        for (const [username,role,department] of seed){
          const exists = await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(username).first();
          if (exists){
            /* Test-only re-seed: rotate fictitious test_* password so live
               proof can repeat; also clear lockout from earlier attempts. */
            await env.DB.prepare('UPDATE users SET password_hash=?,failed_logins=0,locked_until=NULL WHERE id=?')
              .bind(passwordHash,exists.id).run();
            if (role==='assistant')
              await env.DB.prepare('INSERT OR IGNORE INTO assistant_departments(user_id,department) VALUES(?,?)')
                .bind(exists.id,'Pharmacy').run();
            updated.push(username);
            continue;
          }
          const id = uid();
          await env.DB.prepare(`INSERT INTO users(id,username,display_name,department,role,password_hash,created_at)
            VALUES(?,?,?,?,?,?,?)`).bind(id,username,`Fictitious ${role}`,department,role,
            passwordHash,now()).run();
          if (role==='assistant')
            await env.DB.prepare('INSERT OR IGNORE INTO assistant_departments(user_id,department) VALUES(?,?)')
              .bind(id,'Pharmacy').run();
          created.push(username);
        }
        await audit(env.DB,null,'test.seed',`created:${created.join(',')} updated:${updated.join(',')}`);
        return json(req,env,{ok:true,environment:'test',created,updated,usernames:seed.map(s=>s[0])},201);
      }

      /* Anonymous quick report + tracking (central, no identity stored). */
      if (route==='reports/quick' && method==='POST'){
        const b = await body(req);
        const r = await insertReport(env,b,null,str(req.headers.get('Idempotency-Key'),120));
        if (r.error) return F(400,r.error);
        if (r.duplicate) return json(req,env,{ok:true,ref:r.ref,duplicate:true,note:'Already saved; tracking code is not shown again.'},200);
        const code = uid().replaceAll('-','').slice(0,10).toUpperCase();
        await env.DB.prepare('UPDATE reports SET tracking_hash=? WHERE id=?')
          .bind(await sha256(code),r.id).run();
        await audit(env.DB,null,'reports.quick_create',r.ref);
        await notify(env,await qualityUserIds(env),'report_created',r,`بلاغ مركزي جديد ${r.ref} بانتظار الفرز`);
        return json(req,env,{ok:true,ref:r.ref,trackingCode:code,
          note:'Keep the tracking code; it is shown once.'},201);
      }
      if (route==='reports/track' && method==='POST'){
        const b = await body(req);
        const r = await env.DB.prepare('SELECT ref,category,department,status,created_at,updated_at,tracking_hash FROM reports WHERE ref=?')
          .bind(str(b.ref,40)).first();
        if (!r||!r.tracking_hash||r.tracking_hash!==await sha256(str(b.trackingCode,40).toUpperCase()))
          return F(404,'report not found');
        delete r.tracking_hash;
        return json(req,env,{ok:true,report:r});
      }

      if (route==='auth/login' && method==='POST'){
        const b = await body(req);
        if (DEMO_USERNAMES.has(str(b.username,40))||b.password==='admin')
          return F(401,'demo credentials are not accepted by the central API');
        const u = await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(str(b.username,40)).first();
        const locked = u && u.locked_until && Date.parse(u.locked_until) > Date.now();
        if (!u || !u.active || locked || !(await verifyPassword(String(b.password||''), u.password_hash))){
          if (u && !locked){
            const fails = (u.failed_logins||0)+1;
            await env.DB.prepare('UPDATE users SET failed_logins=?, locked_until=? WHERE id=?')
              .bind(fails, fails>=MAX_FAILS ? new Date(Date.now()+LOCK_MINUTES*60000).toISOString() : null, u.id).run();
          }
          return F(401,'invalid credentials');
        }
        await env.DB.prepare('UPDATE users SET failed_logins=0, locked_until=NULL, last_login_at=? WHERE id=?')
          .bind(now(),u.id).run();
        const token = b64(crypto.getRandomValues(new Uint8Array(32))).replaceAll('+','-').replaceAll('/','_');
        await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,created_at,expires_at,last_seen_at) VALUES(?,?,?,?,?)')
          .bind(await sha256(token), u.id, now(),
                new Date(Date.now()+SESSION_HOURS*3600000).toISOString(), now()).run();
        await audit(env.DB, u.id, 'auth.login', u.username);
        return json(req,env,{ok:true,user:publicUser(u),environment:environment(env)},200,{
          'Set-Cookie':`ovr_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${SESSION_HOURS*3600}`});
      }

      const user = await currentUser(req, env);
      if (!user) return F(401,'authentication required');

      if (route==='auth/me' && method==='GET') return json(req,env,{ok:true,user,environment:environment(env)});
      if (route==='auth/logout' && method==='POST'){
        const m = (req.headers.get('Cookie')||'').match(/ovr_session=([^;]+)/);
        if (m) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?')
          .bind(await sha256(decodeURIComponent(m[1]))).run();
        return json(req,env,{ok:true},200,{'Set-Cookie':'ovr_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0'});
      }

      if (route==='users' && method==='GET'){
        if (!['admin','quality'].includes(user.role)) return F(403,'forbidden');
        const {results} = await env.DB.prepare(
          'SELECT id,username,display_name,department,role,active,last_login_at FROM users ORDER BY role,username').all();
        return json(req,env,{ok:true,users:results.map(publicUser)});
      }
      if (route==='users' && method==='POST'){
        if (!['admin','quality'].includes(user.role)) return F(403,'forbidden');
        const b = await body(req);
        if (b.role==='quality') return F(403,'quality manager account is protected and created once by secure setup');
        if (user.role==='quality' && !['assistant','employee','reporter','supervisor'].includes(b.role))
          return F(403,'quality manager creates her team only');
        if (!validUsername(b.username) || !oneOf(b.role,ROLES)) return F(400,'invalid or reserved username or role');
        if (!validPassword(b.password)) return F(400,'password must be 12+ chars with letter and digit');
        const employeeName=str(b.employeeName||b.displayName,120);
        if (!employeeName) return F(400,'employeeName is required (separate from username)');
        const id = uid();
        try {
          await env.DB.prepare(`INSERT INTO users(id,username,display_name,department,role,password_hash,created_at,created_by)
            VALUES(?,?,?,?,?,?,?,?)`).bind(id,b.username,employeeName,
            str(b.department,120),b.role,await hashPassword(b.password),now(),user.id).run();
        } catch { return F(409,'username already exists'); }
        for (const d of (Array.isArray(b.departments)?b.departments.slice(0,20):[]))
          await env.DB.prepare('INSERT OR IGNORE INTO assistant_departments(user_id,department) VALUES(?,?)')
            .bind(id,str(d,120)).run();
        await audit(env.DB,user.id,'users.create',b.username,b.role);
        return json(req,env,{ok:true,id},201);
      }
      const userMatch = route.match(/^users\/([0-9a-f-]{36})$/);
      if (userMatch && method==='PATCH'){
        if (user.role!=='admin') return F(403,'only admin manages accounts');
        const target = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(userMatch[1]).first();
        if (!target) return F(404,'user not found');
        if (target.role==='quality') return F(403,'quality manager account is protected');
        const b = await body(req);
        if (b.role!==undefined && (b.role==='quality'||!oneOf(b.role,ROLES))) return F(403,'role change forbidden');
        await env.DB.prepare('UPDATE users SET active=?,department=?,display_name=?,role=? WHERE id=?')
          .bind(b.active===undefined?target.active:(b.active?1:0),
                b.department===undefined?target.department:str(b.department,120),
                b.displayName===undefined?target.display_name:str(b.displayName,120),
                b.role===undefined?target.role:b.role,target.id).run();
        if (b.active===false)
          await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(target.id).run();
        await audit(env.DB,user.id,'users.update',target.username);
        return json(req,env,{ok:true});
      }

      if (route==='reports' && method==='POST'){
        if (['admin','director'].includes(user.role)) return F(403,'this role cannot create reports');
        const r = await insertReport(env, await body(req), user.id, str(req.headers.get('Idempotency-Key'),120));
        if (r.error) return F(400,r.error);
        await audit(env.DB,user.id,'reports.create',r.ref);
        if(!r.duplicate) await notify(env,await qualityUserIds(env),'report_created',r,`بلاغ مركزي جديد ${r.ref} بانتظار الفرز`,user.id);
        return json(req,env,{ok:true,ref:r.ref,id:r.id,duplicate:!!r.duplicate},r.duplicate?200:201);
      }
      if (route==='reports' && method==='GET'){
        if (['admin','director'].includes(user.role)) return F(403,'this role cannot read report content');
        let sql = 'SELECT id,ref,category,subcategory,department,status,severity,harm,sentinel,assignee_id,version,created_at,updated_at FROM reports';
        const binds = [];
        if (user.role==='reporter'||user.role==='employee'){ sql+=' WHERE reporter_id=?'; binds.push(user.id); }
        if (user.role==='supervisor'){ sql+=' WHERE department=?'; binds.push(user.department); }
        if (user.role==='assistant'){
          sql+=' WHERE department IN (SELECT department FROM assistant_departments WHERE user_id=?)';
          binds.push(user.id);
        }
        sql += ' ORDER BY created_at DESC LIMIT 200';
        const {results} = await env.DB.prepare(sql).bind(...binds).all();
        return json(req,env,{ok:true,reports:results});
      }
      const reportMatch = route.match(/^reports\/([0-9a-f-]{36})$/);
      if (reportMatch && (method==='GET'||method==='PATCH')){
        const r = await env.DB.prepare('SELECT * FROM reports WHERE id=?').bind(reportMatch[1]).first();
        if (!r) return F(404,'report not found');
        if (!canReadReport(user,r)) return F(403,'forbidden for this role or scope');
        if (method==='GET') return json(req,env,{ok:true,report:presentReport(user,r)});
        const b = await body(req);
        if (r.status==='closed') return F(409,'closed report is read-only; reopening requires an approved policy path');
        if (b.expectedVersion!==undefined && Number(b.expectedVersion)!==Number(r.version||1))
          return json(req,env,{ok:false,error:'version conflict',currentVersion:Number(r.version||1),
            updatedAt:r.updated_at,report:presentReport(user,r)},409);
        const merged = {...r};
        const setJson = (key,col)=>{ if (b[key]!==undefined){ const s=safeJson(b[key]);
          if (s===null) return false; merged[col]=s; } return true; };
        if (user.role==='quality'||user.role==='assistant'){
          if (b.status!==undefined){ if (!oneOf(b.status,STATUSES)) return F(400,'invalid status');
            if (b.status==='closed'&&user.role!=='quality') return F(403,'only quality manager closes');
            merged.status=b.status; }
          if (b.assigneeId!==undefined){ merged.assignee_id=str(b.assigneeId,60)||null;
            if (merged.assignee_id){ const a=await env.DB.prepare('SELECT id FROM users WHERE id=? AND active=1').bind(merged.assignee_id).first();
              if (!a) return F(400,'assignee is not an active user'); } }
          for (const [k,c] of [['investigation','investigation_json'],['capa','capa_json'],
              ['effectiveness','effectiveness_json'],['escalation','escalation_json']])
            if (!setJson(k,c)) return F(400,'field too large');
          if (b.triage!==undefined){
            const decision=oneOf(b.triage&&b.triage.decision,['accept','request_info','reclassify','merge','out_of_scope']);
            if (!decision) return F(400,'invalid triage decision');
            const payload=jsonField(r.payload_json);
            payload.triage={decision,priority:oneOf(b.triage.priority,['normal','high','urgent'])||'normal',
              note:str(b.triage.note,1000),decidedBy:user.username,decidedAt:now()};
            const ps=safeJson(payload,16000); if (ps===null) return F(400,'field too large');
            merged.payload_json=ps;
          }
        } else if (user.role==='supervisor'){
          if (b.immediateAction!==undefined) merged.immediate_action=str(b.immediateAction,1000);
          if (b.status!==undefined&&b.status!=='awaiting_info') return F(403,'supervisor cannot change workflow status');
          if (b.status!==undefined) merged.status=b.status;
        } else { /* own report, before triage only */
          if (r.status!=='new') return F(403,'report already in triage');
          if (b.description!==undefined) merged.description=str(b.description,4000);
          if (b.immediateAction!==undefined) merged.immediate_action=str(b.immediateAction,1000);
        }
        /* Material investigation/CAPA change invalidates prior effectiveness. */
        if ((b.investigation!==undefined&&merged.investigation_json!==r.investigation_json)||
            (b.capa!==undefined&&merged.capa_json!==r.capa_json)){
          const eff=jsonField(r.effectiveness_json);
          if (eff.result&&b.effectiveness===undefined)
            merged.effectiveness_json=JSON.stringify({history:[...(eff.history||[]),{...eff,invalidatedAt:now(),reason:'investigation or CAPA changed'}]});
        }
        if (merged.status==='closed'&&r.status!=='closed'){
          const missing = closureBlockers(merged);
          if (missing.length) return json(req,env,{ok:false,error:'closure blocked',missing},409);
        }
        if ((user.role==='quality'||user.role==='assistant')&&merged.status!==r.status&&
            !(TRANSITIONS[r.status]||[]).includes(merged.status))
          return json(req,env,{ok:false,error:'invalid status transition',from:r.status,to:merged.status},409);
        const upd = await env.DB.prepare(`UPDATE reports SET status=?,description=?,immediate_action=?,assignee_id=?,
          investigation_json=?,capa_json=?,effectiveness_json=?,escalation_json=?,payload_json=?,updated_at=?,version=version+1
          WHERE id=? AND version=?`)
          .bind(merged.status,merged.description,merged.immediate_action,merged.assignee_id||null,
            merged.investigation_json||'{}',merged.capa_json||'{}',merged.effectiveness_json||'{}',
            merged.escalation_json||'{}',merged.payload_json||r.payload_json||'{}',now(),r.id,Number(r.version||1)).run();
        if (upd.meta && upd.meta.changes===0)
          return json(req,env,{ok:false,error:'version conflict',currentVersion:null},409);
        await audit(env.DB,user.id,'reports.update',r.ref,merged.status);
        if(merged.assignee_id && merged.assignee_id!==r.assignee_id)
          await notify(env,[merged.assignee_id],'report_assigned',r,`أُسند إليك البلاغ المركزي ${r.ref}`,user.id);
        if(b.triage!==undefined||merged.status!==r.status)
          await notify(env,[...(await qualityUserIds(env)),merged.assignee_id,r.reporter_id],
            b.triage!==undefined?'triage_decision':'stage_changed',r,
            b.triage!==undefined?`قرار فرز للبلاغ المركزي ${r.ref}: ${merged.status}`
              :`تغيرت مرحلة البلاغ المركزي ${r.ref} إلى ${merged.status}`,user.id);
        const fresh = await env.DB.prepare('SELECT * FROM reports WHERE id=?').bind(r.id).first();
        return json(req,env,{ok:true,report:presentReport(user,fresh)});
      }

      if (route==='inspections' && method==='POST'){
        if (!['quality','assistant'].includes(user.role)) return F(403,'forbidden');
        const b = await body(req);
        if (user.role==='assistant'&&!user.departments.includes(str(b.department,120)))
          return F(403,'department not assigned to this assistant');
        const criteria = Array.isArray(b.criteria)?b.criteria.slice(0,40):[];
        if (!str(b.department,120)||!criteria.length||
            criteria.some(c=>!str(c&&c.key,120)||!(Number(c.rating)>=1&&Number(c.rating)<=10)))
          return F(400,'department and criteria rated 1-10 required');
        const pct = Math.round(criteria.reduce((s,c)=>s+Number(c.rating),0)/(criteria.length*10)*100);
        const ref = `INSP-${new Date().getFullYear()}-${uid().replaceAll('-','').slice(0,6).toUpperCase()}`;
        const id = uid();
        await env.DB.prepare(`INSERT INTO inspections(id,ref,department,inspector_id,compliance_pct,criteria_json,scheduled_for,submitted_at)
          VALUES(?,?,?,?,?,?,?,?)`).bind(id,ref,str(b.department,120),user.id,pct,
          JSON.stringify(criteria),str(b.scheduledFor,40)||null,now()).run();
        for (const crit of criteria.filter(x=>Number(x.rating)<=4))
          await env.DB.prepare(`INSERT INTO defects(id,inspection_id,department,criterion,rating,owner_id,created_at)
            VALUES(?,?,?,?,?,?,?)`).bind(uid(),id,str(b.department,120),str(crit.key,120),
            Number(crit.rating),user.id,now()).run();
        await audit(env.DB,user.id,'inspections.create',ref,String(pct));
        await notify(env,[...(await qualityUserIds(env)),
          ...(await departmentSupervisorIds(env,str(b.department,120)))],
          'inspection_done',{ref},`تفتيش مركزي ${ref} لقسم ${str(b.department,120)} بنسبة مطابقة ${pct}%`,user.id);
        return json(req,env,{ok:true,ref,id,department:str(b.department,120),compliancePct:pct},201);
      }
      if (route==='inspections' && method==='GET'){
        if (!['quality','assistant','supervisor'].includes(user.role))
          return F(403,'forbidden; director sees aggregates only, admin no content');
        let sql='SELECT id,ref,department,compliance_pct,criteria_json,submitted_at FROM inspections', binds=[];
        if (user.role==='assistant'){
          sql+=' WHERE department IN (SELECT department FROM assistant_departments WHERE user_id=?)';
          binds.push(user.id);
        }
        if (user.role==='supervisor'){ sql+=' WHERE department=?'; binds.push(user.department); }
        const {results} = await env.DB.prepare(sql+' ORDER BY submitted_at DESC LIMIT 200').bind(...binds).all();
        return json(req,env,{ok:true,inspections:results.map(x=>({id:x.id,ref:x.ref,
          department:x.department,compliancePct:x.compliance_pct,
          criteria:jsonField(x.criteria_json),submittedAt:x.submitted_at}))});
      }
      if (route==='defects' && method==='GET'){
        if (!['quality','assistant','supervisor'].includes(user.role)) return F(403,'forbidden');
        let sql='SELECT * FROM defects', binds=[];
        if (user.role==='assistant'){ sql+=' WHERE department IN (SELECT department FROM assistant_departments WHERE user_id=?)'; binds.push(user.id); }
        if (user.role==='supervisor'){ sql+=' WHERE department=?'; binds.push(user.department); }
        const {results} = await env.DB.prepare(sql+' ORDER BY created_at DESC LIMIT 200').bind(...binds).all();
        return json(req,env,{ok:true,defects:results});
      }
      const defectMatch = route.match(/^defects\/([0-9a-f-]{36})$/);
      if (defectMatch && method==='PATCH'){
        const d = await env.DB.prepare('SELECT * FROM defects WHERE id=?').bind(defectMatch[1]).first();
        if (!d) return F(404,'defect not found');
        const inScope = user.role==='quality'||(user.role==='assistant'&&user.departments.includes(d.department))
          ||(user.role==='supervisor'&&user.department===d.department);
        if (!inScope) return F(403,'forbidden for this role or scope');
        const b = await body(req);
        const status = oneOf(b.status,['open','fixed','verified','closed']);
        if (!status) return F(400,'invalid status');
        if (['verified','closed'].includes(status)&&user.role==='supervisor')
          return F(403,'repair verification belongs to quality');
        await env.DB.prepare('UPDATE defects SET status=?,verified_at=?,verified_by=? WHERE id=?')
          .bind(status,['verified','closed'].includes(status)?now():d.verified_at,
                ['verified','closed'].includes(status)?user.id:d.verified_by,d.id).run();
        await audit(env.DB,user.id,'defects.update',d.id,status);
        return json(req,env,{ok:true});
      }

      /* Department requests (v119): head/employee -> Quality -> responsible
         department/person. Scope: quality all, assistant assigned departments
         (from or to), supervisor own department (from or to), employee own;
         director aggregates only, admin no content. */
      const presentRequest = x => ({id:x.id,ref:x.ref,type:x.type,
        fromDepartment:x.from_department,toDepartment:x.to_department,
        description:x.description,priority:x.priority,status:x.status,
        assignedTo:x.assigned_to,dueAt:x.due_at,createdAt:x.created_at,updatedAt:x.updated_at});
      const canReadRequest = x => user.role==='quality'
        || (user.role==='assistant'&&(user.departments.includes(x.from_department)||user.departments.includes(x.to_department)))
        || (user.role==='supervisor'&&(x.from_department===user.department||x.to_department===user.department))
        || ((user.role==='employee'||user.role==='reporter')&&x.created_by===user.id);
      if (route==='department-requests' && method==='POST'){
        if (!['supervisor','employee','reporter','quality'].includes(user.role))
          return F(403,'forbidden for this role');
        const b = await body(req);
        const type=oneOf(b.type,['maintenance','equipment','supply','other']);
        const toDept=str(b.toDepartment,120), desc=str(b.description,2000);
        if (!type||!toDept||!desc) return F(400,'type, toDepartment and description required');
        const fromDept = user.role==='quality' ? (str(b.fromDepartment,120)||user.department) : user.department;
        if (!fromDept) return F(400,'fromDepartment required');
        const ref=`REQ-${new Date().getFullYear()}-${uid().replaceAll('-','').slice(0,6).toUpperCase()}`;
        const id=uid();
        try{
          await env.DB.prepare(`INSERT INTO department_requests(id,ref,type,from_department,to_department,
            description,priority,created_by,due_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
            .bind(id,ref,type,fromDept,toDept,desc,
              oneOf(b.priority,['normal','high','urgent'])||'normal',user.id,
              str(b.dueAt,40)||null,now(),now()).run();
        }catch{ return F(503,'department requests are not migrated yet (migration 0008)'); }
        await audit(env.DB,user.id,'department_requests.create',ref,type);
        await notify(env,await qualityUserIds(env),'request_created',{ref},
          `طلب قسم مركزي جديد ${ref} من ${fromDept} إلى ${toDept}`,user.id);
        const row=await env.DB.prepare('SELECT * FROM department_requests WHERE id=?').bind(id).first();
        return json(req,env,{ok:true,request:presentRequest(row)},201);
      }
      if (route==='department-requests' && method==='GET'){
        if (['admin','director'].includes(user.role)) return F(403,'aggregates only for this role');
        let sql='SELECT * FROM department_requests', binds=[];
        if (user.role==='assistant'){
          sql+=' WHERE from_department IN (SELECT department FROM assistant_departments WHERE user_id=?)'
              +' OR to_department IN (SELECT department FROM assistant_departments WHERE user_id=?)';
          binds.push(user.id,user.id);
        } else if (user.role==='supervisor'){
          sql+=' WHERE from_department=? OR to_department=?'; binds.push(user.department,user.department);
        } else if (user.role!=='quality'){
          sql+=' WHERE created_by=?'; binds.push(user.id);
        }
        let results;
        try{ results=(await env.DB.prepare(sql+' ORDER BY created_at DESC LIMIT 200').bind(...binds).all()).results; }
        catch{ return F(503,'department requests are not migrated yet (migration 0008)'); }
        return json(req,env,{ok:true,requests:results.map(presentRequest)});
      }
      const reqMatch = route.match(/^department-requests\/([0-9a-f-]{36})$/);
      if (reqMatch && method==='PATCH'){
        let x;
        try{ x=await env.DB.prepare('SELECT * FROM department_requests WHERE id=?').bind(reqMatch[1]).first(); }
        catch{ return F(503,'department requests are not migrated yet (migration 0008)'); }
        if (!x) return F(404,'request not found');
        if (!canReadRequest(x)) return F(403,'forbidden for this role or scope');
        if (x.status==='closed') return F(409,'closed request is read-only');
        const b=await body(req);
        const status=oneOf(b.status,['forwarded','in_progress','done','closed']);
        if (!status) return F(400,'invalid status');
        const ORDER=['received','forwarded','in_progress','done','closed'];
        if (ORDER.indexOf(status)<ORDER.indexOf(x.status))
          return F(409,'request status cannot move backwards');
        let assignedTo=x.assigned_to, toDept=x.to_department;
        if (status==='forwarded'){
          if (user.role!=='quality') return F(403,'only quality forwards department requests');
          if (b.toDepartment!==undefined) toDept=str(b.toDepartment,120)||toDept;
          if (b.assignedTo!==undefined){
            assignedTo=str(b.assignedTo,60)||null;
            if (assignedTo){
              const a=await env.DB.prepare('SELECT id FROM users WHERE id=? AND active=1').bind(assignedTo).first();
              if (!a) return F(400,'assignee is not an active user');
            }
          }
        } else if (['in_progress','done'].includes(status)){
          const executor = user.role==='quality'||x.assigned_to===user.id
            ||(user.role==='supervisor'&&x.to_department===user.department)
            ||(user.role==='assistant'&&user.departments.includes(x.to_department));
          if (!executor) return F(403,'only the responsible department/person executes');
        } else if (status==='closed'){
          if (!(user.role==='quality'||x.created_by===user.id
              ||(user.role==='supervisor'&&x.from_department===user.department)))
            return F(403,'only quality or the requesting department closes');
          if (x.status!=='done'&&user.role!=='quality')
            return F(409,'request must be done before the requesting department closes it');
        }
        await env.DB.prepare('UPDATE department_requests SET status=?,to_department=?,assigned_to=?,updated_at=? WHERE id=?')
          .bind(status,toDept,assignedTo,now(),x.id).run();
        await audit(env.DB,user.id,'department_requests.update',x.ref,status);
        if (status==='forwarded')
          await notify(env,[assignedTo,...(await departmentSupervisorIds(env,toDept))],
            'request_forwarded',{ref:x.ref},`حُوّل إليكم طلب القسم المركزي ${x.ref}`,user.id);
        else
          await notify(env,[...(await qualityUserIds(env)),x.created_by],
            'request_status',{ref:x.ref},`تغيرت حالة طلب القسم المركزي ${x.ref} إلى ${status}`,user.id);
        const fresh=await env.DB.prepare('SELECT * FROM department_requests WHERE id=?').bind(x.id).first();
        return json(req,env,{ok:true,request:presentRequest(fresh)});
      }

      if (route==='tasks' && method==='POST'){
        if (user.role!=='quality') return F(403,'quality manager assigns tasks');
        const b = await body(req);
        if (!str(b.title,200)||!str(b.ownerId,60)) return F(400,'title and ownerId required');
        const owner = await env.DB.prepare('SELECT id FROM users WHERE id=? AND active=1').bind(str(b.ownerId,60)).first();
        if (!owner) return F(400,'owner not found');
        const id = uid();
        await env.DB.prepare(`INSERT INTO tasks(id,title,owner_id,assigned_by,department,due_at,created_at)
          VALUES(?,?,?,?,?,?,?)`).bind(id,str(b.title,200),str(b.ownerId,60),user.id,
          str(b.department,120),str(b.dueAt,40)||null,now()).run();
        await audit(env.DB,user.id,'tasks.create',id);
        await notify(env,[str(b.ownerId,60)],'task_assigned',null,`مهمة مركزية جديدة: ${str(b.title,200)}`,user.id);
        return json(req,env,{ok:true,id},201);
      }
      if (route==='tasks' && method==='GET'){
        if (['admin','director'].includes(user.role)) return F(403,'aggregates only for this role');
        const sql = user.role==='quality'
          ? 'SELECT * FROM tasks ORDER BY created_at DESC LIMIT 200'
          : 'SELECT * FROM tasks WHERE owner_id=? ORDER BY created_at DESC LIMIT 200';
        const stmt = env.DB.prepare(sql);
        const {results} = await (user.role==='quality'?stmt:stmt.bind(user.id)).all();
        return json(req,env,{ok:true,tasks:results});
      }
      const taskMatch = route.match(/^tasks\/([0-9a-f-]{36})$/);
      if (taskMatch && method==='PATCH'){
        const t = await env.DB.prepare('SELECT * FROM tasks WHERE id=?').bind(taskMatch[1]).first();
        if (!t) return F(404,'task not found');
        if (user.role!=='quality'&&t.owner_id!==user.id) return F(403,'forbidden');
        const b = await body(req);
        const status = oneOf(b.status,['open','done','verified','overdue']);
        if (!status) return F(400,'invalid status');
        if (status==='verified'&&user.role!=='quality') return F(403,'only quality verifies');
        await env.DB.prepare('UPDATE tasks SET status=?,completed_at=?,evidence_note=? WHERE id=?')
          .bind(status,status==='done'?now():t.completed_at,
                b.evidenceNote===undefined?t.evidence_note:str(b.evidenceNote,1000),t.id).run();
        await audit(env.DB,user.id,'tasks.update',t.id,status);
        return json(req,env,{ok:true});
      }

      /* Report attachments: same record scope as reading the report itself.
         Bytes live in R2 (env.ATTACHMENTS), metadata in D1 attachments.
         Face-covered copies only; no real patient data before approval. */
      const attListMatch = route.match(/^reports\/([0-9a-f-]{36})\/attachments$/);
      if (attListMatch && (method==='GET'||method==='POST')){
        const r = await env.DB.prepare('SELECT * FROM reports WHERE id=?').bind(attListMatch[1]).first();
        if (!r) return F(404,'report not found');
        if (!canReadReport(user,r)) return F(403,'forbidden for this role or scope');
        if (method==='GET'){
          const {results} = await env.DB.prepare(
            "SELECT * FROM attachments WHERE owner_kind='report' AND owner_id=? ORDER BY kind,created_at")
            .bind(r.id).all();
          return json(req,env,{ok:true,attachments:results.map(a=>presentAttachment(user,a)),
            attachmentsConfigured:!!env.ATTACHMENTS});
        }
        if (!env.ATTACHMENTS) return F(503,'attachment storage is not configured; nothing was uploaded');
        if (r.status==='closed') return F(409,'closed report is read-only');
        const b = await body(req, 7600000); /* 5MB image as base64 + JSON */
        const kind = oneOf(b.kind,['before','after']);
        if (!kind) return F(400,'kind must be before or after');
        if (!oneOf(b.contentType,['image/jpeg','image/png','image/webp']))
          return F(400,'contentType must be image/jpeg, image/png or image/webp');
        const bytes = decodeBase64(b.dataBase64);
        if (!bytes || !bytes.length) return F(400,'dataBase64 is not valid base64');
        if (bytes.length > ATTACH_MAX_BYTES) return F(413,'image larger than 5MB');
        if (sniffImage(bytes) !== b.contentType)
          return F(400,'image bytes do not match declared contentType');
        const cnt = await env.DB.prepare(
          "SELECT COUNT(*) AS n FROM attachments WHERE owner_kind='report' AND owner_id=? AND kind=?")
          .bind(r.id,kind).first();
        if (cnt.n >= ATTACH_MAX_PER_KIND) return F(409,'maximum 4 photos per side (before/after)');
        const id = uid(), key = `reports/${r.id}/${kind}/${id}`;
        await env.ATTACHMENTS.put(key, bytes, {httpMetadata:{contentType:b.contentType}});
        try {
          await env.DB.prepare(`INSERT INTO attachments(id,owner_kind,owner_id,kind,r2_key,content_type,size_bytes,uploaded_by,created_at)
            VALUES(?,'report',?,?,?,?,?,?,?)`)
            .bind(id,r.id,kind,key,b.contentType,bytes.length,user.id,now()).run();
        } catch(e){ await env.ATTACHMENTS.delete(key); throw e; }
        await audit(env.DB,user.id,'attachments.create',r.ref,kind);
        await notify(env,[...(await qualityUserIds(env)),r.assignee_id],'attachment_added',r,
          `أُضيفت صورة ${kind==='before'?'قبل':'بعد'} إلى البلاغ المركزي ${r.ref}`,user.id);
        const row = await env.DB.prepare('SELECT * FROM attachments WHERE id=?').bind(id).first();
        return json(req,env,{ok:true,attachment:presentAttachment(user,row)},201);
      }
      const attMatch = route.match(/^attachments\/([0-9a-f-]{36})$/);
      if (attMatch && (method==='GET'||method==='DELETE')){
        const a = await env.DB.prepare('SELECT * FROM attachments WHERE id=?').bind(attMatch[1]).first();
        if (!a || a.owner_kind!=='report') return F(404,'attachment not found');
        const r = await env.DB.prepare('SELECT * FROM reports WHERE id=?').bind(a.owner_id).first();
        if (!r) return F(404,'report not found');
        if (!canReadReport(user,r)) return F(403,'forbidden for this role or scope');
        if (!env.ATTACHMENTS) return F(503,'attachment storage is not configured');
        if (method==='DELETE'){
          if (r.status==='closed') return F(409,'closed report is read-only');
          await env.ATTACHMENTS.delete(a.r2_key);
          await env.DB.prepare('DELETE FROM attachments WHERE id=?').bind(a.id).run();
          await audit(env.DB,user.id,'attachments.delete',r.ref,a.kind);
          await notify(env,[...(await qualityUserIds(env)),r.assignee_id],'attachment_deleted',r,
            `حُذفت صورة ${a.kind==='before'?'قبل':'بعد'} من البلاغ المركزي ${r.ref}`,user.id);
          return json(req,env,{ok:true,deleted:a.id});
        }
        const obj = await env.ATTACHMENTS.get(a.r2_key);
        if (!obj) return F(404,'attachment object not found');
        const ext = a.content_type==='image/png'?'png':a.content_type==='image/webp'?'webp':'jpg';
        return new Response(obj.body, {status:200, headers:{
          'Content-Type':a.content_type,'X-Content-Type-Options':'nosniff',
          'Cache-Control':'no-store',
          'Content-Disposition':`attachment; filename="${a.kind}-${a.id}.${ext}"`,
          ...corsHeaders(req,env)}});
      }
      if (route==='notifications' && method==='GET'){
        try{
          const {results}=await env.DB.prepare(
            'SELECT id,kind,report_id,report_ref,message,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100')
            .bind(user.id).all();
          return json(req,env,{ok:true,notifications:results,
            unread:results.filter(n=>!n.read_at).length});
        }catch{ return F(503,'notifications are not migrated yet (migration 0006)'); }
      }
      if (route==='notifications/read-all' && method==='POST'){
        try{
          await env.DB.prepare('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL')
            .bind(now(),user.id).run();
          return json(req,env,{ok:true});
        }catch{ return F(503,'notifications are not migrated yet (migration 0006)'); }
      }
      const notifMatch = route.match(/^notifications\/([0-9a-f-]{36})$/);
      if (notifMatch && method==='PATCH'){
        try{
          const n=await env.DB.prepare('SELECT id FROM notifications WHERE id=? AND user_id=?')
            .bind(notifMatch[1],user.id).first();
          if(!n) return F(404,'notification not found');
          await env.DB.prepare('UPDATE notifications SET read_at=? WHERE id=? AND user_id=?')
            .bind(now(),n.id,user.id).run();
          return json(req,env,{ok:true});
        }catch{ return F(503,'notifications are not migrated yet (migration 0006)'); }
      }
      if (route==='metrics' && method==='GET'){
        if (!['director','quality','admin'].includes(user.role)) return F(403,'forbidden');
        const r = await env.DB.prepare('SELECT status,COUNT(*) AS n FROM reports GROUP BY status').all();
        const i = await env.DB.prepare('SELECT department,AVG(compliance_pct) AS avg_pct,COUNT(*) AS n FROM inspections GROUP BY department').all();
        const d = await env.DB.prepare("SELECT COUNT(*) AS n FROM defects WHERE status='open'").first();
        let requestsByStatus=[];
        try{ requestsByStatus=(await env.DB.prepare(
          'SELECT status,COUNT(*) AS n FROM department_requests GROUP BY status').all()).results; }catch{}
        return json(req,env,{ok:true,reportsByStatus:r.results,inspectionsByDepartment:i.results,
          openDefects:d.n,requestsByStatus});
      }
      if (route==='audit' && method==='GET'){
        if (!['admin','quality'].includes(user.role)) return F(403,'forbidden');
        const {results} = await env.DB.prepare(
          'SELECT id,actor_id,action,target,created_at,hash FROM audit_log ORDER BY id DESC LIMIT 200').all();
        return json(req,env,{ok:true,audit:results});
      }
      return F(404,'not found');
    } catch (e){
      return F(e.message==='too-large'?413:500, e.message==='too-large'?'body too large':'internal error');
    }
  }
};
export { hashPassword, verifyPassword, validPassword, validUsername, canReadReport, closureBlockers, ROLES, DEMO_USERNAMES };

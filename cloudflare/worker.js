/**
 * OVR Smart — Cloudflare Worker API (D1 + optional R2)
 * Tanta Cancer Center — Quality Department
 *
 * Bindings (wrangler.toml): DB (D1), ATTACHMENTS (R2, optional)
 * Secrets: SETUP_TOKEN (one-time first-admin setup), never in code.
 * No published/weak password: first admin needs the setup token and a
 * 12+ character password. Sessions are HttpOnly Secure cookies; only
 * token hashes are stored. admin/director never read report content.
 */
const ROLES = ['admin','director','quality','assistant','employee','reporter','supervisor'];
const SESSION_HOURS = 8, IDLE_MINUTES = 20, MAX_FAILS = 5, LOCK_MINUTES = 15;
const enc = new TextEncoder();
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function sha256(s){ return b64(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function hashPassword(pw){
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2', salt, iterations:210000, hash:'SHA-256'}, key, 256);
  return `pbkdf2$210000$${b64(salt)}$${b64(bits)}`;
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
const validPassword = pw => typeof pw==='string' && pw.length>=12 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
const validUsername = u => typeof u==='string' && /^[a-z][a-z0-9._-]{2,39}$/.test(u);
const str = (v,n) => typeof v==='string' ? v.trim().slice(0,n) : '';
const oneOf = (v,list) => list.includes(v) ? v : null;

function json(data, status=200, headers={}){
  return new Response(JSON.stringify(data), {status, headers:{
    'Content-Type':'application/json; charset=utf-8',
    'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-store', ...headers}});
}
const fail = (status,error) => json({ok:false,error}, status);

async function audit(db, actorId, action, target='', detail=''){
  const last = await db.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1').first();
  const prev = last ? last.hash : '';
  const created = now();
  const hash = await sha256([prev,actorId||'',action,target,detail,created].join('|'));
  await db.prepare('INSERT INTO audit_log(actor_id,action,target,detail,prev_hash,hash,created_at) VALUES(?,?,?,?,?,?,?)')
    .bind(actorId,action,target,detail,prev,hash,created).run();
}
async function currentUser(req, env){
  const cookie = req.headers.get('Cookie')||'';
  const m = cookie.match(/(?:^|;\s*)ovr_session=([^;]+)/); if (!m) return null;
  const th = await sha256(decodeURIComponent(m[1]));
  const row = await env.DB.prepare(
    `SELECT s.*, u.username,u.display_name,u.department,u.role,u.active
     FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`).bind(th).first();
  if (!row || !row.active) return null;
  const t = Date.now();
  if (Date.parse(row.expires_at) < t || Date.parse(row.last_seen_at) + IDLE_MINUTES*60000 < t){
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(th).run();
    return null;
  }
  await env.DB.prepare('UPDATE sessions SET last_seen_at=? WHERE token_hash=?').bind(now(),th).run();
  return {id:row.user_id, username:row.username, displayName:row.display_name,
          department:row.department, role:row.role};
}
async function body(req){
  const len = Number(req.headers.get('Content-Length')||0);
  if (len > 262144) throw new Error('too-large');
  try { return await req.json(); } catch { return {}; }
}
const publicUser = u => ({id:u.id, username:u.username, displayName:u.display_name||u.displayName,
  department:u.department, role:u.role, active:!!u.active, lastLoginAt:u.last_login_at||null});

export default {
  async fetch(req, env){
    const url = new URL(req.url);
    const route = url.pathname.replace(/^\/api\//,'');
    const method = req.method;
    try {
      if (route==='health' && method==='GET') return json({ok:true,service:'ovr-smart',time:now()});

      if (route==='setup/status' && method==='GET'){
        const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
        return json({ok:true, needsSetup: c.n===0});
      }
      if (route==='setup' && method==='POST'){
        if (!env.SETUP_TOKEN) return fail(503,'setup token not configured');
        if (req.headers.get('X-Setup-Token') !== env.SETUP_TOKEN) return fail(403,'invalid setup token');
        const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
        if (c.n>0) return fail(409,'setup already completed');
        const b = await body(req);
        if (!validUsername(b.username)) return fail(400,'invalid username');
        if (!validPassword(b.password)) return fail(400,'password must be 12+ chars with letter and digit');
        const admin = {id:uid(), username:b.username, display_name:str(b.displayName,120)||'Admin',
          department:str(b.department,120)||'Quality', role:'admin'};
        await env.DB.prepare(`INSERT INTO users(id,username,display_name,department,role,password_hash,created_at)
          VALUES(?,?,?,?,?,?,?)`).bind(admin.id,admin.username,admin.display_name,admin.department,
          'admin', await hashPassword(b.password), now()).run();
        await audit(env.DB, admin.id, 'setup.first_admin', admin.username);
        return json({ok:true,user:publicUser({...admin,active:1})},201);
      }

      if (route==='auth/login' && method==='POST'){
        const b = await body(req);
        const u = await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(str(b.username,40)).first();
        const locked = u && u.locked_until && Date.parse(u.locked_until) > Date.now();
        if (!u || !u.active || locked || !(await verifyPassword(String(b.password||''), u.password_hash))){
          if (u && !locked){
            const fails = (u.failed_logins||0)+1;
            await env.DB.prepare('UPDATE users SET failed_logins=?, locked_until=? WHERE id=?')
              .bind(fails, fails>=MAX_FAILS ? new Date(Date.now()+LOCK_MINUTES*60000).toISOString() : null, u.id).run();
          }
          return fail(401,'invalid credentials');
        }
        await env.DB.prepare('UPDATE users SET failed_logins=0, locked_until=NULL, last_login_at=? WHERE id=?')
          .bind(now(),u.id).run();
        const token = b64(crypto.getRandomValues(new Uint8Array(32))).replaceAll('+','-').replaceAll('/','_');
        await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,created_at,expires_at,last_seen_at) VALUES(?,?,?,?,?)')
          .bind(await sha256(token), u.id, now(),
                new Date(Date.now()+SESSION_HOURS*3600000).toISOString(), now()).run();
        await audit(env.DB, u.id, 'auth.login', u.username);
        return json({ok:true,user:publicUser(u)},200,{
          'Set-Cookie':`ovr_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS*3600}`});
      }

      const user = await currentUser(req, env);
      if (!user) return fail(401,'authentication required');

      if (route==='auth/me' && method==='GET') return json({ok:true,user});
      if (route==='auth/logout' && method==='POST'){
        const m = (req.headers.get('Cookie')||'').match(/ovr_session=([^;]+)/);
        if (m) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?')
          .bind(await sha256(decodeURIComponent(m[1]))).run();
        return json({ok:true},200,{'Set-Cookie':'ovr_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'});
      }

      if (route==='users' && method==='GET'){
        if (!['admin','quality'].includes(user.role)) return fail(403,'forbidden');
        const {results} = await env.DB.prepare(
          'SELECT id,username,display_name,department,role,active,last_login_at FROM users ORDER BY role,username').all();
        return json({ok:true,users:results.map(publicUser)});
      }
      if (route==='users' && method==='POST'){
        if (!['admin','quality'].includes(user.role)) return fail(403,'forbidden');
        const b = await body(req);
        if (b.role==='admin' && user.role!=='admin') return fail(403,'only admin creates admin');
        if (b.role==='quality' && user.role==='admin') return fail(403,'quality manager account is protected');
        if (!validUsername(b.username) || !oneOf(b.role,ROLES)) return fail(400,'invalid username or role');
        if (!validPassword(b.password)) return fail(400,'password must be 12+ chars with letter and digit');
        const id = uid();
        try {
          await env.DB.prepare(`INSERT INTO users(id,username,display_name,department,role,password_hash,created_at,created_by)
            VALUES(?,?,?,?,?,?,?,?)`).bind(id,b.username,str(b.displayName,120)||b.username,
            str(b.department,120),b.role,await hashPassword(b.password),now(),user.id).run();
        } catch { return fail(409,'username already exists'); }
        for (const d of (Array.isArray(b.departments)?b.departments.slice(0,20):[]))
          await env.DB.prepare('INSERT OR IGNORE INTO assistant_departments(user_id,department) VALUES(?,?)')
            .bind(id,str(d,120)).run();
        await audit(env.DB,user.id,'users.create',b.username,b.role);
        return json({ok:true,id},201);
      }

      if (route==='reports' && method==='POST'){
        if (['admin','director'].includes(user.role)) return fail(403,'this role cannot create reports');
        const b = await body(req);
        const danger = oneOf(b.immediateDanger,['yes','no','unsure']);
        const occurred = oneOf(b.eventOccurred,['yes','no','unknown']);
        const related = oneOf(b.patientRelated,['yes','no','unknown']);
        if (!danger||!occurred||!related||!str(b.category,60)||!str(b.description,4000)||!str(b.department,120))
          return fail(400,'missing or invalid fields');
        const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM reports').first();
        const ref = `OVR-${new Date().getFullYear()}-${String(c.n+1).padStart(4,'0')}`;
        const id = uid();
        await env.DB.prepare(`INSERT INTO reports(id,ref,category,department,description,immediate_action,
          immediate_danger,event_occurred,patient_related,reporter_id,created_at,updated_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,ref,str(b.category,60),str(b.department,120),
          str(b.description,4000),str(b.immediateAction,1000),danger,occurred,related,user.id,now(),now()).run();
        await audit(env.DB,user.id,'reports.create',ref);
        return json({ok:true,ref,id},201);
      }
      if (route==='reports' && method==='GET'){
        if (['admin','director'].includes(user.role)) return fail(403,'this role cannot read report content');
        let sql = 'SELECT id,ref,category,department,status,created_at FROM reports';
        const binds = [];
        if (user.role==='reporter'||user.role==='employee'){ sql+=' WHERE reporter_id=?'; binds.push(user.id); }
        if (user.role==='supervisor'){ sql+=' WHERE department=?'; binds.push(user.department); }
        if (user.role==='assistant'){
          sql+=' WHERE department IN (SELECT department FROM assistant_departments WHERE user_id=?)';
          binds.push(user.id);
        }
        sql += ' ORDER BY created_at DESC LIMIT 200';
        const {results} = await env.DB.prepare(sql).bind(...binds).all();
        return json({ok:true,reports:results});
      }

      if (route==='inspections' && method==='POST'){
        if (!['quality','assistant'].includes(user.role)) return fail(403,'forbidden');
        const b = await body(req);
        const criteria = Array.isArray(b.criteria)?b.criteria.slice(0,40):[];
        if (!str(b.department,120)||!criteria.length||
            criteria.some(c=>!(Number(c.rating)>=1&&Number(c.rating)<=10)))
          return fail(400,'department and criteria rated 1-10 required');
        const pct = Math.round(criteria.reduce((s,c)=>s+Number(c.rating),0)/(criteria.length*10)*100);
        const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM inspections').first();
        const ref = `INSP-${new Date().getFullYear()}-${String(c.n+1).padStart(4,'0')}`;
        const id = uid();
        await env.DB.prepare(`INSERT INTO inspections(id,ref,department,inspector_id,compliance_pct,criteria_json,scheduled_for,submitted_at)
          VALUES(?,?,?,?,?,?,?,?)`).bind(id,ref,str(b.department,120),user.id,pct,
          JSON.stringify(criteria),str(b.scheduledFor,40)||null,now()).run();
        for (const crit of criteria.filter(x=>Number(x.rating)<=4))
          await env.DB.prepare(`INSERT INTO defects(id,inspection_id,department,criterion,rating,owner_id,created_at)
            VALUES(?,?,?,?,?,?,?)`).bind(uid(),id,str(b.department,120),str(crit.key,120),
            Number(crit.rating),user.id,now()).run();
        await audit(env.DB,user.id,'inspections.create',ref,String(pct));
        return json({ok:true,ref,id,compliancePct:pct},201);
      }
      if (route==='inspections' && method==='GET'){
        if (!['quality','assistant','director'].includes(user.role)) return fail(403,'forbidden');
        const {results} = await env.DB.prepare(
          'SELECT ref,department,compliance_pct,submitted_at FROM inspections ORDER BY submitted_at DESC LIMIT 200').all();
        return json({ok:true,inspections:results});
      }

      if (route==='tasks' && method==='POST'){
        if (user.role!=='quality') return fail(403,'quality manager assigns tasks');
        const b = await body(req);
        if (!str(b.title,200)||!str(b.ownerId,60)) return fail(400,'title and ownerId required');
        const id = uid();
        await env.DB.prepare(`INSERT INTO tasks(id,title,owner_id,assigned_by,department,due_at,created_at)
          VALUES(?,?,?,?,?,?,?)`).bind(id,str(b.title,200),str(b.ownerId,60),user.id,
          str(b.department,120),str(b.dueAt,40)||null,now()).run();
        await audit(env.DB,user.id,'tasks.create',id);
        return json({ok:true,id},201);
      }
      if (route==='tasks' && method==='GET'){
        const sql = user.role==='quality'
          ? 'SELECT * FROM tasks ORDER BY created_at DESC LIMIT 200'
          : 'SELECT * FROM tasks WHERE owner_id=? ORDER BY created_at DESC LIMIT 200';
        const stmt = env.DB.prepare(sql);
        const {results} = await (user.role==='quality'?stmt:stmt.bind(user.id)).all();
        return json({ok:true,tasks:results});
      }

      if (route==='metrics' && method==='GET'){
        if (!['director','quality','admin'].includes(user.role)) return fail(403,'forbidden');
        const r = await env.DB.prepare('SELECT status,COUNT(*) AS n FROM reports GROUP BY status').all();
        const i = await env.DB.prepare('SELECT department,AVG(compliance_pct) AS avg_pct,COUNT(*) AS n FROM inspections GROUP BY department').all();
        const d = await env.DB.prepare("SELECT COUNT(*) AS n FROM defects WHERE status='open'").first();
        return json({ok:true,reportsByStatus:r.results,inspectionsByDepartment:i.results,openDefects:d.n});
      }
      if (route==='audit' && method==='GET'){
        if (!['admin','quality'].includes(user.role)) return fail(403,'forbidden');
        const {results} = await env.DB.prepare(
          'SELECT id,actor_id,action,target,created_at,hash FROM audit_log ORDER BY id DESC LIMIT 200').all();
        return json({ok:true,audit:results});
      }
      return fail(404,'not found');
    } catch (e){
      return fail(e.message==='too-large'?413:500, e.message==='too-large'?'body too large':'internal error');
    }
  }
};
export { hashPassword, verifyPassword, validPassword, validUsername, ROLES };

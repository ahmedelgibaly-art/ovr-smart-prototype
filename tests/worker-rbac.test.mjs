/* Central Worker/D1 RBAC test — fictitious data only.
   Simulates D1 with node:sqlite and separate cookie jars ("devices"),
   then exercises the real worker fetch handler end to end. */
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../cloudflare/worker.js';

let pass=0, fail=0;
const T=(name,cond)=>{ console.log(cond?'PASS':'FAIL',name); cond?pass++:fail++; };

function makeEnv(extra={}){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../cloudflare/schema.sql',import.meta.url),'utf8'));
  const DB={ prepare(sql){ let binds=[];
    return { bind(...a){binds=a;return this;},
      async first(){ return db.prepare(sql).get(...binds) ?? null; },
      async all(){ return {results:db.prepare(sql).all(...binds)}; },
      async run(){ db.prepare(sql).run(...binds); return {success:true}; } }; } };
  return {DB, ENVIRONMENT:'test', TEST_SEED_TOKEN:'test-seed-secret-for-local-test',
          ALLOWED_ORIGINS:'https://ovr-smart.pages.dev', ...extra};
}
const env=makeEnv();
async function call(jar,method,path,body,headers={}){
  const req=new Request('https://api.test'+path,{method,
    headers:{'Content-Type':'application/json',Origin:'https://ovr-smart.pages.dev',
      'X-OVR-Client':'1',...(jar.cookie?{Cookie:jar.cookie}:{}),...headers},
    body:body===undefined?undefined:JSON.stringify(body)});
  const res=await worker.fetch(req,env);
  const set=res.headers.get('Set-Cookie');
  if(set){ const m=set.match(/ovr_session=([^;]*)/); jar.cookie=m&&m[1]?`ovr_session=${m[1]}`:''; }
  let data={}; try{ data=await res.json(); }catch{}
  return {status:res.status,data};
}
const PW='Fictitious-Test-2026';
const deviceA={}, deviceB={}, deviceC={}; /* separate devices/accounts */

/* environment separation */
let r=await call({},'GET','/api/health');
T('health declares test env + demo credentials rejected', r.data.environment==='test'&&r.data.demoCredentialsAccepted===false);
r=await call({},'POST','/api/setup',{username:'real_admin',password:PW},{'X-Setup-Token':'x'});
T('production setup disabled in test env (no prod Admin)', r.status===403);
r=await call({},'POST','/api/auth/login',{username:'admin',password:'admin'});
T('demo admin/admin rejected by central API', r.status===401);
r=await call({},'POST','/api/auth/login',{username:'quality_demo',password:'admin'});
T('demo quality_demo rejected by central API', r.status===401);
r=await call({},'POST','/api/test/seed',{password:PW});
T('test seed requires secret token', r.status===403);
r=await call({},'POST','/api/test/seed',{password:PW},{'X-Test-Seed-Token':'test-seed-secret-for-local-test'});
T('test seed creates fictitious role users', r.status===201&&r.data.usernames.length===8);
r=await call({},'POST','/api/test/seed',{password:PW},{'X-Test-Seed-Token':'test-seed-secret-for-local-test'});
T('test seed idempotent', r.status===201&&r.data.created.length===0&&r.data.updated.length===8);
const PW2='Fictitious-Test-2027';
r=await call({},'POST','/api/test/seed',{password:PW2});
T('test seed password rotation still requires secret token', r.status===403);
r=await call({},'POST','/api/test/seed',{password:PW2},{'X-Test-Seed-Token':'test-seed-secret-for-local-test'});
T('test re-seed updates existing test users', r.status===201&&r.data.created.length===0&&r.data.updated.length===8);
r=await call({},'POST','/api/auth/login',{username:'test_quality',password:PW});
T('old seed password no longer works after re-seed', r.status===401);
r=await call({},'POST','/api/auth/login',{username:'test_quality',password:PW2});
T('new seed password works after re-seed', r.status===200);
r=await call({},'POST','/api/test/seed',{password:PW},{'X-Test-Seed-Token':'test-seed-secret-for-local-test'});
T('test seed restored for following checks', r.status===201&&r.data.updated.length===8);

/* multi-device central save/retrieve */
const jars={};
for(const u of ['test_admin','test_director','test_quality','test_assistant','test_employee','test_reporter','test_supervisor','test_other_supervisor']){
  jars[u]={}; const lr=await call(jars[u],'POST','/api/auth/login',{username:u,password:PW});
  T(`login ${u}`, lr.status===200&&!!jars[u].cookie);
}
const reportBody={category:'medication',department:'Pharmacy',description:'Fictitious central test report',
  immediateDanger:'no',eventOccurred:'no',patientRelated:'unknown',severity:'near_miss',harm:'none'};
r=await call(jars.test_reporter,'POST','/api/reports',reportBody); /* device A */
T('reporter creates central report', r.status===201&&/^OVR-/.test(r.data.ref));
const reportId=r.data.id, reportRef=r.data.ref;
r=await call(jars.test_quality,'GET',`/api/reports/${reportId}`); /* device B, other account */
T('quality retrieves same report centrally (multi-device)', r.status===200&&r.data.report.ref===reportRef);
r=await call(jars.test_reporter,'GET','/api/reports');
T('reporter list contains own report', r.data.reports.some(x=>x.ref===reportRef));

/* RBAC matrix on report content */
for(const [u,expected] of [['test_admin',403],['test_director',403],['test_assistant',200],
    ['test_supervisor',200],['test_other_supervisor',403],['test_employee',403]]){
  r=await call(jars[u],'GET',`/api/reports/${reportId}`);
  T(`RBAC report read ${u} -> ${expected}`, r.status===expected);
  if(u==='test_supervisor') T('supervisor never sees reporter identity', !('reporter_id' in r.data.report));
}
r=await call(jars.test_admin,'POST','/api/reports',reportBody);
T('admin cannot create reports', r.status===403);
r=await call(jars.test_director,'GET','/api/reports');
T('director cannot list report content', r.status===403);
r=await call(jars.test_director,'GET','/api/metrics');
T('director sees aggregates only', r.status===200&&Array.isArray(r.data.reportsByStatus));
r=await call(jars.test_employee,'GET','/api/metrics');
T('employee cannot see metrics', r.status===403);
r=await call(jars.test_employee,'GET','/api/users');
T('employee cannot list users', r.status===403);
r=await call(jars.test_quality,'POST','/api/users',{username:'test_new_admin',role:'admin',password:PW});
T('quality cannot create admin', r.status===403);
r=await call(jars.test_admin,'POST','/api/users',{username:'test_new_quality',role:'quality',password:PW});
T('admin cannot create quality manager (protected)', r.status===403);
r=await call(jars.test_admin,'POST','/api/users',{username:'quality_demo',role:'employee',password:PW});
T('reserved demo username cannot be created centrally', r.status===400);

/* workflow + closure gate server-side */
r=await call(jars.test_quality,'PATCH',`/api/reports/${reportId}`,{status:'closed'});
T('closure blocked server-side when requirements missing', r.status===409&&r.data.missing.length>0);
r=await call(jars.test_assistant,'PATCH',`/api/reports/${reportId}`,{status:'closed'});
T('assistant cannot close', r.status===403);
r=await call(jars.test_supervisor,'PATCH',`/api/reports/${reportId}`,{status:'investigation'});
T('supervisor cannot change workflow status', r.status===403);
r=await call(jars.test_quality,'PATCH',`/api/reports/${reportId}`,{
  status:'investigation',investigation:{timeline:'t',factors:'f',rootCause:'r'}});
T('quality documents investigation centrally', r.status===200);
r=await call(jars.test_quality,'PATCH',`/api/reports/${reportId}`,{status:'closed'});
T('closure blocked without CAPA even with investigation (v117)', r.status===409&&r.data.missing.includes('documented CAPA'));
r=await call(jars.test_quality,'PATCH',`/api/reports/${reportId}`,{
  status:'capa',capa:{description:'c',owner:'test_assistant',dueDate:'2027-01-15',evidence:'done'}});
T('quality documents CAPA centrally', r.status===200);
r=await call(jars.test_quality,'PATCH',`/api/reports/${reportId}`,{
  status:'effectiveness_check',
  effectiveness:{result:'effective',evidence:'e',date:'2026-12-28',by:'test_quality'}});
T('quality documents effectiveness centrally', r.status===200);
r=await call(jars.test_quality,'PATCH',`/api/reports/${reportId}`,{status:'closed'});
T('closure allowed only after investigation+CAPA+effectiveness', r.status===200&&r.data.report.status==='closed');

/* anonymous quick report central save + tracking */
r=await call(deviceC,'POST','/api/reports/quick',{...reportBody,department:'Laboratory'});
T('anonymous quick report saved centrally', r.status===201&&!!r.data.trackingCode);
const qRef=r.data.ref,qCode=r.data.trackingCode;
r=await call(deviceC,'POST','/api/reports/track',{ref:qRef,trackingCode:qCode});
T('tracking retrieves status with code', r.status===200&&r.data.report.status==='new');
r=await call(deviceC,'POST','/api/reports/track',{ref:qRef,trackingCode:'WRONGCODE1'});
T('tracking rejects wrong code', r.status===404);
r=await call(jars.test_assistant,'GET','/api/reports');
T('assistant scope excludes unassigned Laboratory report', !r.data.reports.some(x=>x.ref===qRef));

/* duplicate-submit protection */
r=await call(deviceC,'POST','/api/reports/quick',{...reportBody,department:'Laboratory'},{'Idempotency-Key':'quick-dup-test-1'});
const dupRef=r.data.ref;
r=await call(deviceC,'POST','/api/reports/quick',{...reportBody,department:'Laboratory'},{'Idempotency-Key':'quick-dup-test-1'});
T('same idempotency key does not duplicate quick report', r.status===200&&r.data.duplicate===true&&r.data.ref===dupRef&&!r.data.trackingCode);
r=await call(jars.test_reporter,'POST','/api/reports',reportBody,{'Idempotency-Key':'auth-dup-test-1'});
const dupId=r.data.id;
r=await call(jars.test_reporter,'POST','/api/reports',reportBody,{'Idempotency-Key':'auth-dup-test-1'});
T('same idempotency key does not duplicate account report', r.status===200&&r.data.duplicate===true&&r.data.id===dupId);

/* inspections / tasks / defects RBAC */
r=await call(jars.test_assistant,'POST','/api/inspections',{department:'Laboratory',criteria:[{key:'a',rating:3}]});
T('assistant cannot inspect unassigned department', r.status===403);
r=await call(jars.test_assistant,'POST','/api/inspections',{department:'Pharmacy',criteria:[{key:'a',rating:3},{key:'b',rating:9}]});
T('assistant inspects assigned department', r.status===201&&r.data.compliancePct===60);
r=await call(jars.test_director,'GET','/api/inspections');
T('director cannot read inspection content', r.status===403);
r=await call(jars.test_quality,'GET','/api/users');
const empId=r.data.users.find(u=>u.username==='test_employee').id;
r=await call(jars.test_employee,'POST','/api/tasks',{title:'x',ownerId:empId});
T('employee cannot assign tasks', r.status===403);
r=await call(jars.test_quality,'POST','/api/tasks',{title:'Fictitious task',ownerId:empId});
T('quality assigns task', r.status===201);
const taskId=r.data.id;
r=await call(jars.test_reporter,'PATCH',`/api/tasks/${taskId}`,{status:'done'});
T('non-owner cannot update task', r.status===403);
r=await call(jars.test_employee,'PATCH',`/api/tasks/${taskId}`,{status:'verified'});
T('owner cannot self-verify task', r.status===403);
r=await call(jars.test_employee,'PATCH',`/api/tasks/${taskId}`,{status:'done',evidenceNote:'done'});
T('owner completes own task', r.status===200);
r=await call(jars.test_admin,'GET','/api/audit');
T('admin reads audit log', r.status===200&&r.data.audit.length>0);
r=await call(jars.test_employee,'GET','/api/audit');
T('employee cannot read audit log', r.status===403);
r=await call(jars.test_quality,'POST',`/api/reports/${reportId}/attachments`,
  {kind:'before',contentType:'image/jpeg',dataBase64:'/9j/AA=='});
T('attachments honestly 503 without R2 (nothing faked)', r.status===503);

/* FORM-01/02 + CASE-02 (plan 2026-12-29) */
r=await call(deviceC,'POST','/api/reports/quick',{...reportBody,immediateDanger:'yes',
  payload:{escalation:{status:'CONFIRMED',who:'',notifiedAt:''}}});
T('FORM-01 server rejects confirmation without who/when', r.status===400);
r=await call(deviceC,'POST','/api/reports/quick',{...reportBody,immediateDanger:'yes',
  payload:{notified:['NOT_YET','SUPERVISOR']}});
T('FORM-02 server rejects contradictory notification', r.status===400);
r=await call(deviceC,'POST','/api/reports/quick',{...reportBody,immediateDanger:'yes',payload:{}});
T('FORM-01 urgent submits with open escalation gap declared', r.status===201);
const urgentRef=r.data.ref;
r=await call(jars.test_quality,'GET','/api/reports');
const urgentId=r.data.reports.find(x=>x.ref===urgentRef).id;
r=await call(jars.test_quality,'GET',`/api/reports/${urgentId}`);
T('urgent escalation stored OPEN unresolved', r.data.report.escalation.status==='OPEN'&&r.data.report.escalation.resolved===false);
const v0=r.data.report.version;
r=await call(jars.test_quality,'PATCH',`/api/reports/${urgentId}`,{status:'triage',expectedVersion:v0});
T('CASE-02 first edit saves and increments version', r.status===200&&r.data.report.version===v0+1);
r=await call(jars.test_assistant,'PATCH',`/api/reports/${urgentId}`,{status:'investigation',expectedVersion:v0});
T('CASE-02 stale second edit conflicts, no silent overwrite', r.status===409&&r.data.currentVersion===v0+1);

/* central before/after attachments with simulated R2 (fictitious only) */
const r2store=new Map();
env.ATTACHMENTS={ async put(k,v){r2store.set(k,new Uint8Array(v));},
  async get(k){ const v=r2store.get(k); return v?{body:v,size:v.length}:null; },
  async delete(k){r2store.delete(k);} };
const jpegB64=Buffer.from([0xFF,0xD8,0xFF,0xE0,1,2,3,4]).toString('base64');
const pngB64=Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,1]).toString('base64');
r=await call(jars.test_quality,'POST',`/api/reports/${urgentId}/attachments`,
  {kind:'before',contentType:'image/jpeg',dataBase64:jpegB64});
T('quality uploads before photo centrally (R2+D1)', r.status===201&&r.data.attachment.kind==='before'&&r2store.size===1);
const attId=r.data.attachment.id;
T('attachment response never exposes R2 key', !('r2_key' in r.data.attachment)&&!JSON.stringify(r.data).includes('reports/'+urgentId));
r=await call(jars.test_supervisor,'GET',`/api/reports/${urgentId}/attachments`);
T('supervisor lists attachments without uploader identity',
  r.status===200&&r.data.attachments.length===1&&!('uploadedBy' in r.data.attachments[0]));
r=await call(jars.test_other_supervisor,'GET',`/api/reports/${urgentId}/attachments`);
T('other-department supervisor cannot list attachments', r.status===403);
r=await call(jars.test_admin,'GET',`/api/attachments/${attId}`);
T('admin cannot download attachment content', r.status===403);
r=await call(jars.test_director,'DELETE',`/api/attachments/${attId}`);
T('director cannot delete attachment', r.status===403);
r=await call(jars.test_employee,'POST',`/api/reports/${urgentId}/attachments`,
  {kind:'after',contentType:'image/jpeg',dataBase64:jpegB64});
T('employee outside report scope cannot upload', r.status===403);
r=await call(jars.test_quality,'POST',`/api/reports/${urgentId}/attachments`,
  {kind:'middle',contentType:'image/jpeg',dataBase64:jpegB64});
T('invalid attachment kind rejected', r.status===400);
r=await call(jars.test_quality,'POST',`/api/reports/${urgentId}/attachments`,
  {kind:'after',contentType:'image/png',dataBase64:jpegB64});
T('magic bytes must match declared contentType', r.status===400);
r=await call(jars.test_quality,'POST',`/api/reports/${urgentId}/attachments`,
  {kind:'after',contentType:'image/png',dataBase64:pngB64});
T('quality uploads after photo (png)', r.status===201&&r.data.attachment.kind==='after');
const afterId=r.data.attachment.id;
const dlReq=new Request('https://api.test/api/attachments/'+attId,
  {headers:{Origin:'https://ovr-smart.pages.dev',Cookie:jars.test_assistant.cookie}});
const dlRes=await worker.fetch(dlReq,env);
const dlBytes=new Uint8Array(await dlRes.arrayBuffer());
T('assistant in scope downloads exact bytes', dlRes.status===200&&dlBytes[0]===0xFF&&dlBytes.length===8
  &&dlRes.headers.get('Content-Type')==='image/jpeg');
for(let i=0;i<3;i++) await call(jars.test_quality,'POST',`/api/reports/${urgentId}/attachments`,
  {kind:'before',contentType:'image/jpeg',dataBase64:jpegB64});
r=await call(jars.test_quality,'POST',`/api/reports/${urgentId}/attachments`,
  {kind:'before',contentType:'image/jpeg',dataBase64:jpegB64});
T('fifth before photo exceeds 4-per-side limit', r.status===409);
r=await call(jars.test_quality,'DELETE',`/api/attachments/${afterId}`);
T('quality deletes attachment (R2 object removed)', r.status===200&&r2store.size===4);
r=await call(jars.test_quality,'GET',`/api/reports/${urgentId}/attachments`);
T('list reflects delete, before side intact',
  r.data.attachments.filter(a=>a.kind==='before').length===4&&!r.data.attachments.some(a=>a.id===afterId));

/* central in-app notifications (migration 0006 schema) */
r=await call(jars.test_quality,'GET','/api/notifications');
T('quality notified centrally on report creation', r.status===200&&r.data.notifications.some(n=>n.kind==='report_created'&&n.report_ref===reportRef));
T('notification carries no reporter identity', !JSON.stringify(r.data).includes('test_reporter'));
r=await call(jars.test_employee,'GET','/api/notifications');
T('employee sees only own notifications (task assigned)', r.status===200&&r.data.notifications.every(n=>n.kind==='task_assigned')&&r.data.unread>=1);
const empNotif=r.data.notifications[0];
r=await call(jars.test_reporter,'PATCH',`/api/notifications/${empNotif.id}`,{read:true});
T('cannot mark another user notification read', r.status===404);
r=await call(jars.test_employee,'PATCH',`/api/notifications/${empNotif.id}`,{read:true});
T('owner marks notification read', r.status===200);
r=await call(jars.test_quality,'GET','/api/users');
const asstId=r.data.users.find(u=>u.username==='test_assistant').id;
r=await call(jars.test_quality,'PATCH',`/api/reports/${urgentId}`,{assigneeId:asstId});
T('quality assigns report centrally', r.status===200&&r.data.report.assignee_id===asstId);
r=await call(jars.test_assistant,'GET','/api/notifications');
T('assignee notified on assignment + attachment delete in scope',
  r.data.notifications.some(n=>n.kind==='report_assigned'&&n.report_ref===urgentRef));
r=await call(jars.test_assistant,'GET',`/api/reports/${urgentId}/attachments`);
const delAtt=r.data.attachments[0].id;
r=await call(jars.test_assistant,'DELETE',`/api/attachments/${delAtt}`);
T('assistant in scope deletes attachment centrally', r.status===200);
r=await call(jars.test_quality,'GET','/api/notifications');
T('quality notified on attachment deletion by assistant',
  r.data.notifications.some(n=>n.kind==='attachment_deleted'&&n.report_ref===urgentRef));
r=await call(jars.test_assistant,'POST','/api/notifications/read-all',{});
T('read-all clears own unread', r.status===200);
r=await call(jars.test_assistant,'GET','/api/notifications');
T('unread zero after read-all', r.data.unread===0);
r=await call({},'GET','/api/notifications');
T('notifications require authentication', r.status===401);

/* v117 central role workspaces: triage -> investigation/RCA -> CAPA ->
   effectiveness -> guarded closure, notifications on decision/stage */
r=await call(jars.test_reporter,'POST','/api/reports',{...reportBody,description:'Fictitious v117 workflow report'});
T('v117 workflow report created', r.status===201);
const wfId=r.data.id, wfRef=r.data.ref;
r=await call(jars.test_quality,'PATCH',`/api/reports/${wfId}`,{status:'capa',expectedVersion:1});
T('v117 invalid transition new->capa refused server-side', r.status===409);
r=await call(jars.test_quality,'PATCH',`/api/reports/${wfId}`,
  {status:'awaiting_info',expectedVersion:1,triage:{decision:'request_info',priority:'high',note:'need batch'}});
T('v117 triage request-info saved in central payload', r.status===200&&r.data.report.status==='awaiting_info'&&
  r.data.report.payload.triage.decision==='request_info'&&r.data.report.payload.triage.priority==='high');
const wfV=r.data.report.version;
r=await call(jars.test_quality,'PATCH',`/api/reports/${wfId}`,
  {status:'triage',expectedVersion:wfV,assigneeId:asstId,triage:{decision:'accept',priority:'high',note:'accepted'}});
T('v117 triage accept + assign with expectedVersion', r.status===200&&r.data.report.status==='triage');
r=await call(jars.test_assistant,'PATCH',`/api/reports/${wfId}`,
  {status:'investigation',expectedVersion:wfV,investigation:{timeline:'t',factors:'f',rootCause:'r'}});
T('v117 stale investigation edit conflicts', r.status===409);
r=await call(jars.test_quality,'GET',`/api/reports/${wfId}`);
const wfV2=r.data.report.version;
r=await call(jars.test_assistant,'PATCH',`/api/reports/${wfId}`,
  {status:'investigation',expectedVersion:wfV2,investigation:{timeline:'t',factors:'f',rootCause:'r'}});
T('v117 assistant saves investigation/RCA centrally', r.status===200&&r.data.report.investigation.rootCause==='r');
r=await call(jars.test_assistant,'PATCH',`/api/reports/${wfId}`,
  {status:'capa',expectedVersion:r.data.report.version,
   capa:{description:'c',owner:'test_assistant',dueDate:'2027-01-15',evidence:'photo after'}});
T('v117 assistant saves CAPA centrally', r.status===200&&r.data.report.capa.description==='c');
r=await call(jars.test_assistant,'PATCH',`/api/reports/${wfId}`,
  {status:'effectiveness_check',expectedVersion:r.data.report.version,
   effectiveness:{result:'effective',evidence:'e',date:'2026-12-30',by:'test_assistant'}});
T('v117 effectiveness saved centrally', r.status===200);
r=await call(jars.test_assistant,'PATCH',`/api/reports/${wfId}`,{status:'closed',expectedVersion:r.data.report.version});
T('v117 assistant still cannot close', r.status===403);
r=await call(jars.test_quality,'GET',`/api/reports/${wfId}`);
r=await call(jars.test_quality,'PATCH',`/api/reports/${wfId}`,{status:'closed',expectedVersion:r.data.report.version});
T('v117 quality closes after full central workflow', r.status===200&&r.data.report.status==='closed');
r=await call(jars.test_assistant,'GET','/api/notifications');
T('v117 assignee notified on triage decision', r.data.notifications.some(n=>n.kind==='triage_decision'&&n.report_ref===wfRef));
r=await call(jars.test_reporter,'GET','/api/notifications');
T('v117 reporter notified on triage/stage without identity leak',
  r.data.notifications.some(n=>['triage_decision','stage_changed'].includes(n.kind)&&n.report_ref===wfRef));
r=await call(jars.test_quality,'GET','/api/reports');
T('v117 server list carries indicator fields in role scope',
  r.data.reports.some(x=>x.ref===wfRef&&x.status==='closed'&&'version' in x&&'assignee_id' in x));

/* V119 central inspection + department requests (fictitious only) */
r=await call(jars.test_assistant,'POST','/api/inspections',
  {department:'Pharmacy',criteria:[{key:'fridge_temp',rating:8},{key:'shelf_fefo',rating:3},{key:'documentation',rating:9}]});
T('v119 assistant creates central inspection with compliance pct', r.status===201&&r.data.compliancePct===67&&/^INSP-/.test(r.data.ref));
const inspRef=r.data.ref;
r=await call(jars.test_assistant,'POST','/api/inspections',
  {department:'Laboratory',criteria:[{key:'x',rating:8}]});
T('v119 assistant cannot inspect unassigned department', r.status===403);
r=await call(jars.test_supervisor,'GET','/api/inspections');
T('v119 supervisor sees own-department inspection', r.status===200&&r.data.inspections.some(x=>x.ref===inspRef&&x.compliancePct===67));
r=await call(jars.test_other_supervisor,'GET','/api/inspections');
T('v119 other supervisor sees no Pharmacy inspection', r.status===200&&!r.data.inspections.some(x=>x.ref===inspRef));
for(const u of ['test_admin','test_director','test_employee']){
  r=await call(jars[u],'GET','/api/inspections');
  T(`v119 inspection list ${u} -> 403`, r.status===403);
}
r=await call(jars.test_supervisor,'GET','/api/notifications');
T('v119 supervisor notified inspection_done', r.data.notifications.some(n=>n.kind==='inspection_done'&&n.report_ref===inspRef));
r=await call(jars.test_supervisor,'POST','/api/department-requests',
  {type:'maintenance',toDepartment:'Laboratory',description:'Fictitious request',priority:'high'});
T('v119 supervisor creates central department request', r.status===201&&/^REQ-/.test(r.data.request.ref)&&r.data.request.status==='received'&&r.data.request.fromDepartment==='Pharmacy');
const reqId=r.data.request.id, reqRef=r.data.request.ref;
r=await call(jars.test_quality,'GET','/api/notifications');
T('v119 quality notified request_created', r.data.notifications.some(n=>n.kind==='request_created'&&n.report_ref===reqRef));
r=await call(jars.test_supervisor,'PATCH',`/api/department-requests/${reqId}`,{status:'forwarded'});
T('v119 supervisor cannot forward (quality only)', r.status===403);
r=await call(jars.test_quality,'PATCH',`/api/department-requests/${reqId}`,{status:'forwarded'});
T('v119 quality forwards request centrally', r.status===200&&r.data.request.status==='forwarded');
r=await call(jars.test_other_supervisor,'GET','/api/notifications');
T('v119 receiving supervisor notified request_forwarded', r.data.notifications.some(n=>n.kind==='request_forwarded'&&n.report_ref===reqRef));
r=await call(jars.test_other_supervisor,'PATCH',`/api/department-requests/${reqId}`,{status:'in_progress'});
T('v119 receiving department starts execution', r.status===200&&r.data.request.status==='in_progress');
r=await call(jars.test_other_supervisor,'PATCH',`/api/department-requests/${reqId}`,{status:'done'});
T('v119 receiving department marks done', r.status===200&&r.data.request.status==='done');
r=await call(jars.test_supervisor,'PATCH',`/api/department-requests/${reqId}`,{status:'closed'});
T('v119 requesting department closes done request', r.status===200&&r.data.request.status==='closed');
r=await call(jars.test_supervisor,'PATCH',`/api/department-requests/${reqId}`,{status:'done'});
T('v119 closed request read-only', r.status===409);
for(const u of ['test_admin','test_director']){
  r=await call(jars[u],'GET','/api/department-requests');
  T(`v119 request list ${u} -> 403 aggregates only`, r.status===403);
}
r=await call(jars.test_director,'GET','/api/metrics');
T('v119 director aggregates include requests/inspections', r.status===200&&Array.isArray(r.data.requestsByStatus)&&r.data.inspectionsByDepartment.some(x=>x.department==='Pharmacy'));
r=await call(jars.test_employee,'GET','/api/department-requests');
T('v119 employee sees only own requests', r.status===200&&!r.data.requests.some(x=>x.ref===reqRef));


/* CSRF / origin */
r=await call(jars.test_quality,'PATCH',`/api/reports/${reportId}`,{status:'triage'},{'X-OVR-Client':''});
T('mutation without client header blocked (CSRF)', r.status===403);
const badOrigin=new Request('https://api.test/api/reports',{headers:{Origin:'https://evil.example'}});
const badRes=await worker.fetch(badOrigin,env);
T('foreign origin blocked', badRes.status===403);
r=await call({},'GET','/api/reports');
T('unauthenticated blocked', r.status===401);

console.log(`\nWorker RBAC total ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);

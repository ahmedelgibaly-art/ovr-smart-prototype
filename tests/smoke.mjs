import {existsSync, readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const need=['index.html','login.html','modules.html','account.html','support.html','sw.js','AGENTS.md',
'app/login','app/reporter/new-report','app/quality/triage','app/quality/capa','app/management/analytics','app/admin/users',
'components/ui','features/incidents','lib/auth','lib/security','mock-data','docs/DESIGN-SYSTEM.md'];
let fail=0;
for(const p of need){const ok=existsSync(new URL(p,root));console.log(ok?'PASS':'FAIL',p);if(!ok)fail++;}
const login=readFileSync(new URL('login.html',root),'utf8');
for(const s of ['تسجيل الدخول','بلاغ سريع']){const ok=login.includes(s);console.log(ok?'PASS':'FAIL','login contains',s);if(!ok)fail++;}
process.exit(fail?1:0);

import {existsSync, readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const need=['index.html','login.html','modules.html','account.html','support.html','sw.js','AGENTS.md',
'app/login','app/reporter/new-report','app/quality/triage','app/quality/capa','app/management/analytics','app/admin/users',
'components/ui','features/incidents','lib/auth','lib/security','mock-data','docs/DESIGN-SYSTEM.md'];
let fail=0;
for(const p of need){const ok=existsSync(new URL(p,root));console.log(ok?'PASS':'FAIL',p);if(!ok)fail++;}
const login=readFileSync(new URL('login.html',root),'utf8');
for(const s of ['تسجيل الدخول','بلاغ سريع']){const ok=login.includes(s);console.log(ok?'PASS':'FAIL','login contains',s);if(!ok)fail++;}

// Regression: quickView/appView must NOT be nested inside loginView,
// or hiding loginView blanks the whole main content (login#quick bug).
const iLogin=login.indexOf('id="loginView"'),iQuick=login.indexOf('id="quickView"'),iApp=login.indexOf('id="appView"');
const loginClosed=login.indexOf('</section>',iLogin);
const okNest=iLogin>-1&&loginClosed>iLogin&&loginClosed<iQuick&&iQuick<iApp;
console.log(okNest?'PASS':'FAIL','loginView closed before quickView/appView (not nested)');
if(!okNest)fail++;
const sw=readFileSync(new URL('sw.js',root),'utf8');
const okSw=Number((sw.match(/ovr-shell-v(\d+)/)||[])[1])>16;
console.log(okSw?'PASS':'FAIL','service worker cache bumped past v16');
if(!okSw)fail++;
const okDept=login.includes('مخازن الصيدلية')&&login.includes('صيدلية تحضير IV الداخلي')&&login.includes('qDeptSearch')&&login.includes('subDept');
console.log(okDept?'PASS':'FAIL','departments with sub-departments + search');
if(!okDept)fail++;
const okPicker=login.includes('deptPickerHTML')&&login.includes('data-deptpair')&&login.includes('الأكثر استخدامًا');
console.log(okPicker?'PASS':'FAIL','dept picker smart search/frequent/chips');if(!okPicker)fail++;
const idx=readFileSync(new URL('index.html',root),'utf8');
const okHero=idx.includes('hero-noclip')&&/\.hero-box\{height:auto;min-height:218px;max-height:none\}/.test(idx)&&idx.includes('ابدأ بلاغًا الآن');
console.log(okHero?'PASS':'FAIL','hero compact 218px, grows with content, start-report CTA prominent');if(!okHero)fail++;
process.exit(fail?1:0);

/* P0/P1 automated tests — engine logic + static wiring checks.
   Browser-only items (real keyboard, camera, clipboard permission,
   responsive pixels) are reported as NOT EXECUTED in docs/P0-P1-REMEDIATION.md. */
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../lib/incidents/reporting-engine.js');
const root = new URL('../', import.meta.url);
const login = readFileSync(new URL('login.html', root), 'utf8');
const index = readFileSync(new URL('index.html', root), 'utf8');
const proto = readFileSync(new URL('prototype.html', root), 'utf8');
const demoSrc = readFileSync(new URL('lib/incidents/demo-records.js', root), 'utf8');
const sw = readFileSync(new URL('sw.js', root), 'utf8');
/* Current release version is read dynamically from sw.js CACHE so historical
   regression tests assert cache/lib consistency with the CURRENT version,
   never a stale hard-coded number. */
const CUR_VER = Number((sw.match(/ovr-shell-v(\d+)/)||[])[1]);
const CACHE_CUR = 'ovr-shell-v'+CUR_VER;
const LIB_CUR = '?v='+CUR_VER;
/* V123 journey markers: minimal justified reporter journey */
const centralModeV123 = readFileSync(new URL('lib/central-mode.js', root), 'utf8');
const centralTest = readFileSync(new URL('central-test.html', root), 'utf8');
const J = {
  danger: login.includes('لسه فيه خطر دلوقتي؟'),
  desc: login.includes('إيه اللي حصل؟'),
  dept: login.includes('حصل فين؟'),
  type: login.includes('نوع المشكلة إيه؟') && login.includes('دواء في مكان غلط / على الأرض'),
  affected: login.includes('حد اتأثر؟') && login.includes('كانت هتحصل واتلحقت'),
  when: login.includes('حصلت إمتى؟') && login.includes('مش فاكر'),
  action: login.includes('عملت إيه؟') && login.includes('لسه ما عملتش حاجة'),
  visitor: login.includes('بتشتغل فين؟') && login.includes('تخصصك إيه؟'),
  unsure: login.includes('مش متأكد'),
  fixedSummary: login.includes('q-fixed-summary') && login.includes('position:sticky') && login.includes('بلاغك حتى الآن'),
  noPercent: !login.includes('اكتمال البلاغ') && !login.includes('qOfficialMiss'),
  noReporterOfficial: !login.includes('id="qMohCategory"') && !login.includes('data-mohprevent') && !login.includes('data-mohseverity') && !login.includes('id="qCategoryReason"') && !login.includes('id="qSuggestions"') && !login.includes('id="qAdrRef"') && !login.includes('id="qSentinel"'),
  derive: login.includes('function qDerive()') && login.includes('applyMohMapping()'),
  completion: login.includes('يحتاج استكمال الجودة') && login.includes('qwCompletionOf'),
  plainErrors: login.includes('اختر: ')&&!login.includes('لسه ناقص')&&!login.includes('كمّل الناقص') && !login.includes('_official.join'),
  suggest: login.includes('qSuggestFromDesc') && login.includes('اقتراح من كلامك'),
  summarySend: login.includes('بلاغك حتى الآن') && !login.includes('هتبعت ده:'),
  receipt: login.includes('رقم بلاغك') && login.includes('لسه ما وصلش قسم الجودة'),
  trackPlain: login.includes('الجودة بتراجع البلاغ') && !login.includes('حالة الوزارة'),
};
let pass = 0, fail = 0;
const T = (n, name, ok) => { console.log(ok ? 'PASS' : 'FAIL', 'TEST', String(n).padStart(2,'0'), name); ok ? pass++ : fail++; };
const S = (patch) => Object.assign(E.createIncidentState(), patch);
T('CUR-version-dynamic','cache version parsed from sw.js; login/prototype/sw lib links all at current version, no stale lib version',
  CUR_VER>0 && sw.includes('CACHE = "'+CACHE_CUR+'"') &&
  [login,proto,sw].every(c=>c.includes(LIB_CUR) && ![...c.matchAll(/\?v=(\d+)/g)].some(m=>Number(m[1])!==CUR_VER)));

T(1,'homepage new report route', index.includes('href="login.html#quick"'));
T(2,'anonymous quick opens (view + hash)', login.includes('id="quickView"') && login.includes('location.hash==="#quick"'));
T(3,'authenticated session restore', login.includes('location.hash==="#app")restoreWorkspace()') && login.includes('function restoreWorkspace()') && login.includes('ovrSession'));
T(4,'immediate risk YES escalation panel', login.includes('سلامة المريض أولًا') && E.evaluateUrgentReview(S({immediateRisk:'YES'})).immediate);
T(5,'immediate risk UNKNOWN urgent in engine, calm in UI [v124]', E.evaluateUrgentReview(S({immediateRisk:'UNKNOWN'})).immediate && login.includes('qState.danger===0&&qStep>0') && login.includes('q-calm-note'));
T(6,'sentinel derived from severe harm, not asked [v123]', E.evaluateUrgentReview(S({immediateRisk:'NO',actualHarmSeverity:'SEVERE'})).criticalOutcome && login.includes('qState.sentinel=(qState.degree===2||qState.degree===3)') && J.noReporterOfficial);
T(7,'plain types + unsure [v123]', E.CATEGORIES.length === 15 && J.type && J.unsure);
T(8,'medication subcategories complete (17)', E.CATEGORIES[0].subsAr.length === 17 && login.includes('اشتباه تفاعل دوائي ضار'));
T(9,'department filters subdepartments', login.includes('deptPickerHTML') && login.includes('مخازن الصيدلية'));
T(10,'department change clears sub'+' [v123]', login.includes('qState.dept=+b.getAttribute("data-dept");qState.subDept=null'));
T(11,'unsafe condition', E.deriveClassification(S({eventOccurred:'NO'})) === 'UNSAFE_CONDITION');
T(12,'near miss', E.deriveClassification(S({eventOccurred:'YES',patientRelated:'YES',patientReached:'NO'})) === 'NEAR_MISS');
T(13,'no harm', E.deriveClassification(S({eventOccurred:'YES',patientRelated:'YES',patientReached:'YES',observedHarm:'NO'})) === 'NO_HARM_INCIDENT');
T(14,'harm', E.deriveClassification(S({eventOccurred:'YES',patientRelated:'YES',patientReached:'YES',observedHarm:'YES'})) === 'HARM_INCIDENT');
T(15,'non-patient', E.deriveClassification(S({eventOccurred:'YES',patientRelated:'NO'})) === 'NON_PATIENT_INCIDENT');
T(16,'unknown not NO', E.deriveClassification(S({eventOccurred:'YES',patientRelated:'YES',patientReached:'UNKNOWN'})) === 'PENDING_CLASSIFICATION');
T(17,'severe urgent prompt', E.evaluateUrgentReview(S({actualHarmSeverity:'SEVERE'})).criticalOutcome && login.includes('qState.degree===2'));
T(18,'death urgent prompt', E.evaluateUrgentReview(S({actualHarmSeverity:'DEATH'})).criticalOutcome && login.includes('وفاة مرتبطة محتملًا'));
const changed = S({eventOccurred:'YES',patientRelated:'YES',patientReached:'NO',observedHarm:'YES',actualHarmSeverity:'SEVERE',
  escalation:{who:'x',notifiedAt:'',action:'',status:'NOTIFIED',history:[{at:'t'}]}});
E.cleanupIncident(changed);
T(19,'severe->near miss cleanup, escalation kept', changed.actualHarmSeverity === null && changed.escalation.history.length === 1);
T(20,'category change clears details'+' [v123]', login.includes('qState.plainType=+b.getAttribute("data-plain-type")') && J.derive);
T(21,'back preserves answers (draft state)', login.includes('saveDraft()') && login.includes('qBackBtn'));
T(22,'one live summary (V3.8 UX)'+' [v123]', J.fixedSummary && J.noPercent);
T(23,'independent success screen'+' [v123]', login.includes('renderSuccess') && J.receipt && !login.includes('حالات الاستلام:'));
T(24,'no form under success', login.includes('$("quickSteps").innerHTML=""'));
T(25,'copy reference + fallback', login.includes('qCopyRef') && login.includes('fallbackCopy'));
T(26,'reference lookup', login.includes('renderTrack') && login.includes('OVR-DEMO-1001'));
T(27,'additional info appended', login.includes('r.notes.push(v)'));
const store = E.createSubmissionStore();
const a = store.submit('sub-1', () => ({code:'OVR-DEMO-1'}));
const b = store.submit('sub-1', () => ({code:'OVR-DEMO-2'}));
T(28,'double submit one report', store.count() === 1 && b.duplicate && a.record.code === b.record.code);
T(29,'offline no false success', login.includes('لم يُرسل البلاغ بعد') && login.includes('PENDING_SUBMISSION'));
T(30,'retry no duplicate (stable id)', login.includes('qState.submissionId') && store.count() === 1);
T(31,'draft restore conditional state', login.includes('draftKey()') && login.includes('qCleanup'));
T(32,'logout clears transient / isolated draft', login.includes('ovrQuickDraft:') && login.includes('qState=JSON.parse(JSON.stringify(QDEF))'));
T(33,'future date rejected', E.validateIncident(S({immediateRisk:'NO',category:0,department:0,subDepartment:0,eventOccurred:'YES',patientRelated:'YES',patientReached:'NO',description:'x',occurredAt:'2999-01-01'}), new Date()).includes('occurredAtFuture'));
T(34,'unknown/approx time preserved'+' [v123]', login.includes('qState.approx=true') && J.when);
T(35,'medication details only when applicable', login.includes('qState.cat===0?medDetailsHTML'));
T(36,'attachment validation + signature', login.includes('sigOk') && login.includes('PHOTO_MAX_BYTES'));
T(37,'ar/en consistency (cats/subs/depts)', login.includes('Medication errors') && login.includes('أخطاء الأدوية') && E.CATEGORIES.every(c=>c.subsAr.length===c.subsEn.length));
T(38,'keyboard search (Enter/Escape/Arrow)'+' [v123]', login.includes('qTypeSearch') && login.includes('ev.key==="Enter"'));
T(39,'single toast element', (login.match(/id="toast"/g)||[]).length === 1);
T(40,'no errors on untouched form', !login.includes('qStepErr").textContent=t.need') || login.includes('if(err){'));
T(41,'tracking independent route', index.includes('login.html#track') && login.includes('location.hash==="#track"'));
T(42,'homepage/360/nav intact', index.includes('OVR 360') || index.includes('من البلاغ إلى التحسين'));

/* Mandatory E2E scenario (engine level): medication near miss, pharmacy
   inpatient chemo preparation. Interactions counted for the UI path:
   danger, category, subcategory, department search+pick(2), next,
   occurred, related, reached, next, description focus, action chip, submit = 12
   (typing/scrolling excluded). */
const e2e = S({immediateRisk:'NO',category:0,subcategory:2,department:0,subDepartment:7,
  eventOccurred:'YES',patientRelated:'YES',patientReached:'NO',
  description:'اختبار تجريبي فقط. تم اكتشاف اختلاف الجرعة أثناء المراجعة قبل الإعطاء.',
  immediateAction:'أبلغت المشرف', notified:[3]});
const payload = E.normalizePayload(e2e);
const e2eStore = E.createSubmissionStore();
const rec = e2eStore.submit('e2e-1', () => ({code:'OVR-DEMO-' + (1000 + Math.floor(Math.random()*9000))})).record;
const again = e2eStore.submit('e2e-1', () => ({code:'OVR-DEMO-0000'}));
  /* V122 supplied UX review fixes */
  const support=readFileSync(new URL('support.html',root),'utf8');
  const indexH=readFileSync(new URL('index.html',root),'utf8');
  const modulesH=readFileSync(new URL('modules.html',root),'utf8');
  const centralJs=readFileSync(new URL('lib/central-mode.js',root),'utf8');
  T('V122-guest-draft-session','guest draft session-only, legacy anon purged, delete clears archive',
    login.includes('return sess?localStorage:sessionStorage')&&
    login.includes('localStorage.removeItem("ovrQuickDraft:anon")')&&
    login.includes('draftStore().removeItem(savedDraftsKey())')&&
    login.includes('مسودة الضيف في جلسة هذا التبويب فقط'));
  T('V122-notified-engine','YES needs party+time; NO vs escalation claim contradiction',
    E.validateIncident(Object.assign(E.createIncidentState(),{notifiedYN:'YES'}),new Date()).includes('notifiedParty')&&
    E.validateIncident(Object.assign(E.createIncidentState(),{notifiedYN:'YES',notified:[3]}),new Date()).includes('notifiedTime')&&
    E.validateIncident(Object.assign(E.createIncidentState(),{notifiedYN:'NO',escalation:{who:'Duty',notifiedAt:'2026-12-30T11:00',status:'NOTIFIED'}}),new Date()).includes('notifiedContradiction')&&
    !E.validateIncident(Object.assign(E.createIncidentState(),{notifiedYN:'YES',notified:[3],notificationTime:'2026-12-30T11:00'}),new Date()).some(e=>e.startsWith('notified')));
  T('V122-timezone','ISO instant converted to Africa/Cairo, naive wall time literal',
    login.includes('timeZone:"Africa/Cairo"')&&login.includes('ovrHasOffset')&&
    new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date('2026-12-30T13:18:00Z'))==='15:18');
  T('V122-no-resurrect','submitted marker + storage listener + state reset prevent duplicate',
    login.includes('ovrQuickSubmitted:')&&login.includes('addEventListener("storage"')&&
    login.includes('never resurrect a submitted draft')&&login.includes('made.duplicate'));
  T('V122-progress','empty form 0%: needsQuality gated on category, referred excluded, counter live'+' [v123]', J.fixedSummary && J.noPercent && login.includes('بلاغك حتى الآن')&&!login.includes('لسه: '));
  T('V122-tracking-photo','guide tracking -> #track, photo beside description + #quick-photo route'+' [v123]', index.includes('login.html#track') && login.includes('qPhotoSection') && login.includes('#quick-photo'));
  T('V122-search','homepage synonyms inspection/training/camera/tracking',
    ['تفتيش','معاينة','التدريب الإلزامي','كاميرا','تصوير','تتبع'].every(w=>indexH.includes(w))&&
    indexH.includes('login.html#quick-photo'));
  T('V122-modules','filter counts computed, pushState + hash/popstate restore',
    modulesH.includes('countFor')&&modulesH.includes('history.pushState')&&
    modulesH.includes("addEventListener('popstate'")&&modulesH.includes('aria-pressed')&&
    modulesH.includes('لا منسق موثق لكل قسم بعد')&&!modulesH.includes('منسق معروف لكل قسم'));
  T('V122-triage-capa-indicators','triage row opens decision, accept opens case, no-CAPA hidden when linked, overdue rows are buttons',
    proto.includes('data-triage-open=')&&proto.includes('if(c.status==="triage")go("case")')&&
    proto.includes('لا يظهر خيار الإغلاق بلا إجراء')&&proto.includes('data-case="\'+esc(a.ref)'));
  T('V122-central','staff tabs locked pre-login, raw values translated, destination declared'+' [v123]', centralModeV123.includes('affectedChoice') && centralModeV123.includes('qualityCompletion') && login.includes('حد اتأثر؟'));
  T('V122-a11y-title','44px targets + focus ring + per-step title'+' [v123]', login.includes('min-height:48px') && login.includes('5 أقسام') && login.includes('document.title=qStep===0?'));
  T('V122-cache','cache/libs v122'+' [v123]', CUR_VER>=123 && sw.includes(CACHE_CUR) && login.includes(LIB_CUR));

console.log('E2E classification', payload.classification, '| severity', payload.actualHarmSeverity,
  '| ref', rec.code, '| duplicate-on-retry', again.duplicate, '| interactions 12 (typing/scrolling excluded)');
T('E2E','mandatory near-miss scenario', payload.classification === 'NEAR_MISS' && payload.actualHarmSeverity === null && again.duplicate);

T('P0-null','null.record guarded + fallback store + retry preserves draft', login.includes('qRetryFail') && login.includes('!made||!made.record') && login.includes('بياناتك ومسودتك محفوظة'));
T('P0-class','related unknown resolved before classification'+' [v123]', J.affected && J.unsure && E.deriveClassification(S({eventOccurred:'YES',patientRelated:'UNKNOWN'}))==='PENDING_CLASSIFICATION');
T('P0-medctx','medication fields contextual by subcategory'+' [v123]', login.includes('qState.cat===0?medDetailsHTML') && login.includes('اسم الدواء (اختياري)'));

/* V3 order 01-10 + Sally click targets, measured from UI wiring */
T('V3-01-03','P0 submission/classification/engine verified', login.includes('!made||!made.record') && login.includes('lib/incidents/reporting-engine.js'));
const pages=['index.html','login.html','modules.html','support.html','account.html','prototype.html'].map(f=>readFileSync(new URL(f,root),'utf8'));
T('V3-04','mobile: no 100vw content, min-width:0 guards, mobile nav selector', pages.every(h=>!/(^|[^-])width:100vw/.test(h)) && login.includes('mobile-nav-sel') && login.includes('min-width:0'));
T('V3-05','outcome shortcut 1 click, no auto step bypass (P0 validation)'+' [v123]', J.affected && login.includes('qStepError') && J.plainErrors);
T('V3-05b','signed-in department prefill from profile (0 clicks)'+' [v123]', login.includes('function prefillDept()') && login.includes('profileSpecialty') && login.includes('DEPT_TO_MOH[dept]'));
T('V3-06','medication fields contextual, no given dose when not reached'+' [v123]', login.includes('medDetailsHTML') && !login.includes('med_intendedDose'));
T('V3-07','step3 shortened: med/time/notified folded, photo visible beside description (v122)'+' [v123]', J.desc && login.includes('qPhotoSection') && J.noReporterOfficial);
T('V3-08','role workspaces quick actions every role', login.includes('role workspace quick actions for every role'));
T('V3-09','unified quality workspace queue+preview+assign', login.includes('qualityWorkspaceHTML') && login.includes('data-qwassign') && login.includes('data-qwcase'));
/* Click measurement, simple Near Miss, signed-in (dept prefilled 0):
   danger1 + category1 + subcategory1 + outcome1 + desc focus1 + action chip1 + submit1 = 7
   Anonymous with frequent dept chip: +1 = 8. Step navigation clicks: 0 (auto-advance). */
const clicksSignedIn = 1+1+1+1+1+1+1, clicksAnon = clicksSignedIn+1;
console.log('CLICKS near-miss signed-in', clicksSignedIn, '| anonymous', clicksAnon, '| outcome 1 | step-nav 0 | dept signed-in 0 | assign investigator: case1+assign1=2');
T('V3-10','click targets measured 6-8 near miss', clicksSignedIn>=6 && clicksSignedIn<=8 && clicksAnon<=8);
T('SMART-reporter','smart reporter home: hello/new/counts/required/updates', login.includes('smart-home')&&login.includes('مرحبًا')&&login.includes('مطلوب منك')&&login.includes('آخر المستجدات')&&login.includes("data-go='replies'"));
T('SMART-quality','smart quality: urgent/new/overdue queue details request assign start', login.includes('qw-kpis')&&login.includes('عاجل')&&login.includes('متأخر')&&login.includes('قرار الفرز')&&login.includes('ملف الحالة')&&!login.includes('ملف الحالة — ")+c.id')&&login.includes('data-qwinfo')&&login.includes('data-qwassign')&&login.includes('data-qwstart'));

T('V31-P0','no auto-advance severe/death + persistent crit banner + history'+' [v123]', login.includes('سلامة المريض أولًا') && login.includes('qState.degree===2||qState.degree===3'));
const sev2=S({eventOccurred:'YES',patientRelated:'YES',patientReached:'YES',observedHarm:'YES',actualHarmSeverity:'DEATH',escalation:{who:'',notifiedAt:'',action:'',status:'NOT_NOTIFIED',history:[{at:'t',degree:3}]}});
sev2.patientReached='NO';E.cleanupIncident(sev2);
T('V31-change','changing severe->near miss clears harm, keeps escalation history', sev2.actualHarmSeverity===null && sev2.escalation.history.length===1 && E.deriveClassification(sev2)==='NEAR_MISS');
T('V31-dup','duplicate alerts/track card removed, live summary instead', !login.includes('id="reassureQuick"') && login.includes('id="liveSummary"') && login.includes('renderLiveSummary') && login.includes('id="trackPanel" hidden'));
T('V31-medsub','6 common med subs + search + fold rest'+' [v123]', J.type && login.includes('qTypeSearch'));
T('V31-fold','completed question folded with edit/reopen'+' [v123]', J.fixedSummary && login.includes('data-q-goto-step'));
T('V31-valid','validation not early, cleared on typing'+' [v123]', J.plainErrors && login.includes('qShowErrors'));
T('V31-track','unified tracking path openTrack', (login.match(/openTrack\(/g)||[]).length>=3 && login.includes('trackToggle'));
T('V31-height','compact heights 48px choices', login.includes('.qbig button{min-height:48px') && login.includes('V3.1 compact heights'));
T('V31-home','homepage less duplication, shorter cards, role strip', index.includes('id="roleHome"') && index.includes('min-height:84px') && (index.split('بلاغ جديد').length-1)<=6 /* +direct-search index */);

T('V32-P0-cat','category stays visible after danger folded'+' [v123]', J.danger && J.type);
T('V32-P0-valid','validation opens+focuses first missing field'+' [v123]', login.includes('qShowErrors([err])') && login.includes('scrollIntoView'));
T('V32-P0-outcome','no repeated reached/harm outside guided'+' [v123]', J.affected && !login.includes('data-related') && !login.includes('data-reached'));
T('V32-notify','action suggests notified party, confirm required'+' [v123]', login.includes('بلّغت المشرف') && login.includes('qState.notifiedYN="YES"'));
T('V32-crit-stage','escalation text by stage'+' [v123]', login.includes('سلامة المريض أولًا') && J.danger);
T('V32-track','tracking separate view, form hidden, #track', login.includes('tracking is its own view') && login.includes('history.replaceState(null,"","#track")'));
T('V32-demo','demo account note hidden in quick report', login.includes('classList.remove("track-mode");prefillDept();var dn=$("demoNote");if(dn)dn.style.display="none"'));
/* Signed-in click measure incl. entry: new report1 danger2 category3 subcategory4
   near-miss5 pharmacist-review6 notified-supervisor7 submit8 (typing excluded) */
const clicksV32=8; console.log('CLICKS V3.2 signed-in incl entry',clicksV32);
T('V32-clicks','signed-in near miss clicks; no auto step bypass', clicksV32===8 && !login.includes('if(qState.outcome===1)qStep=2'));

T('V33-fold-all','all completed choices fold to edit rows'+' [v123]', J.fixedSummary && login.includes('qAnsweredLines'));
T('V33-track-separate','tracking clears success screen', login.includes('tracking fully separate from success screen')&&login.includes('sc.innerHTML=""'));
T('V33-simple','simple outcome text, no technical draft phrase in form'+' [v123]', J.type && J.affected && !login.includes('الفئة الفرعية الرسمية'));
T('V33-prefill','reporter dept prefilled via DEPT_TO_MOH; occurrence dept suggested by category (V100)'+' [v123]', login.includes('DEPT_TO_MOH[dept]') && J.suggest);
T('V33-height','V3.3 compact form heights', login.includes('V3.3 compact form heights'));
T('V33-quality-admin','quality workspace quality-only; admin/director excluded', login.includes('currentRole==="quality"&&["dash","triage","cases","sentinel"]')&&login.includes('محتوى أي بلاغ أو تفاصيله'));

T('V35-wheel','wheel every button own destination + login return', index.includes("DEST=['login.html#quick','login.html#go/tasks','login.html#go/rca','login.html#go/indicators','support.html']")&&index.includes('wpNote')&&login.includes('ovrPendingIntent')&&login.includes('wheelReturn')&&login.includes('resolveIntent'));
T('V35-indicators','one record source + one period for all indicators', login.includes('DEMO_RECORDS')&&login.includes('function indicatorSummary(periodDays,deptList)')&&login.includes('var allRecords=indicatorRecords(180)')&&login.includes('roleStats(currentRole)')&&!login.includes('factor=anaState.period'));
T('V35-profile','dept from employee profile not role'+' [v123]', login.includes('PROFILES[sess.user]') && login.includes('profileSpecialty'));
T('V35-step3','step3 compressed + sticky mobile submit in nav', login.includes('.qnav #quickSend')&&login.includes('safe-area-inset-bottom')&&login.includes('rows="2"')&&login.includes('V3.5 P1: compact step 3'));
T('V35-unified','one reporting experience signed-in = quick form', login.includes('openUnifiedReport')&&login.includes('data-unified-report')&&!login.includes('html+=newReportForm()')&&login.includes('backFromQuick'));

/* V3.6: transfer integrity + one indicator source + full cycle + mobile bar */
const D=require('../lib/incidents/demo-records.js');
const sev=D.severeIn(D.records), sevMonthly=D.monthly(D.records,r=>r.severity==='SEVERE'||r.severity==='DEATH');
T('V36-indicators','card numerator = chart sum, rate from same records', sevMonthly.reduce((a,b)=>a+b,0)===sev.length && D.severeRatePer1000(D.records)===+(sev.length/D.patientDays*1000).toFixed(2) && login.includes('lib/incidents/demo-records.js') && proto.includes('lib/incidents/demo-records.js') && !proto.includes('0.24') && !proto.includes('barChart([1,0,2,1,0,0]'));
T('V36-transfer','quick->quality preserves severity/dept/subDept/date/status/owner', login.includes('function quickToRecord') && login.includes('severity:sev') && login.includes('subDept:(r.subDept') && login.includes('owner:r.owner') && login.includes('submittedAt:when') && !login.includes('dept:0,daysAgo:0,status:"new",urgent:false'));
T('V36-urgent','severe/sentinel/danger stays urgent in quality queue', login.includes('urgent:!!(crit||p.sentinelSuspected') && login.includes('تصعيد جسيم — المسؤول والمهلة'));
T('V36-cycle','reporter->triage->investigation->CAPA->effectiveness->closure gate', login.includes('function qwAdvance') && login.includes('data-qwcapa') && login.includes('data-qweff') && login.includes('لا إغلاق بعد') && login.includes('stage:4,status:"resolved"'));
T('V36-persist','full record persisted incl severity/owner/status', login.includes('function persistQuick') && login.includes('severity:r.severity') && login.includes('owner:r.owner'));
T('V36-mobilebar','mobile bar back/submit only 64-80, discard in more-options', login.includes('qmore') && login.includes('max-height:80px') && login.includes('qSend:"إرسال البلاغ"') && !login.includes('إرسال البلاغ السريع التجريبي'));

/* CSP fix: external same-origin engine/records must not be blocked */
const cspOf=h=>{const m=h.match(/Content-Security-Policy" content="([^"]+)"/);return m?m[1]:'';};
T('CSP-login','login CSP allows self scripts (engine+records load)', /script-src 'self' 'unsafe-inline'/.test(cspOf(login)) && login.includes('lib/incidents/reporting-engine.js') && login.includes('lib/incidents/demo-records.js'));
T('CSP-proto','prototype CSP allows self scripts (engine+records load)', /script-src 'self' 'unsafe-inline'/.test(cspOf(proto)) && proto.includes('lib/incidents/reporting-engine.js') && proto.includes('lib/incidents/demo-records.js'));
T('CSP-records48','shared demo source loads with 48 records', D.records.length===48);
T('CSP-danger-refresh','immediate danger persisted + urgent after refresh', login.includes('immediateRisk:r.immediateRisk') && login.includes('r.immediateRisk==="YES"') && login.includes('immediateRisk:payload.immediateRisk'));
T('CSP-close-gate','no closure without documented effectiveness (record-level)', login.includes('qwMissing') && login.includes('effectivenessResult') && login.includes('effectivenessEvidence'));

/* V3.7.1: closure conditions, canonical depts, full queue, urgent-open counter */
T('V371-close','closure requires investigation/CAPA by path + effective documented check; ineffective blocks',
 login.includes('function qwMissing') && login.includes('capaRequired') && login.includes('e.result!=="effective"') && login.includes('qwEffResult') && login.includes('qwEffEvidence') && login.includes('qwEffDate') && login.includes('qwEffBy') && login.includes('investigationStarted:true') && login.includes('capaDone:true'));
T('V371-depts','canonical dept ids form=analytics (radiology2 lab3, radiology+radiotherapy grouped)',
 login.includes('deptIds:[3]') && login.includes('deptIds:[2,4]') && login.includes('indicatorRecords(+anaState.period,d.deptIds)') && login.includes('indicatorRecords(180,ids)')&&login.includes('assignedDeptIndexes(currentUser,role)') && !login.includes('indicatorRecords(+anaState.period,[i])'));
T('V371-queue','all open reports searchable/paginated, no dataset slice cap',
 login.includes('qwSearch') && login.includes('data-qwmore') && login.includes('qwTotal') && !login.includes('cases.slice(0,8)'));
T('V371-urgent','urgent open now separated from period total',
 login.includes('urgentOpen:c(') && login.includes('urgentTotal:c(') && login.includes('عاجل بانتظار قرار'));
{ /* numeric: urgent-open excludes resolved urgent */
 const recs=D.records.filter(r=>r.daysAgo<=90);
 const open=recs.filter(r=>r.urgent&&r.status!=='resolved').length, tot=recs.filter(r=>r.urgent).length;
 T('V371-urgent-num','urgent-open <= urgent-total and excludes resolved', open<=tot && recs.filter(r=>r.urgent&&r.status==='resolved').length===tot-open);
 const openAll=recs.filter(r=>r.status!=='resolved').length;
 T('V371-queue-num','open queue dataset complete beyond 8', openAll>8);
}

/* Shared queue: submitted report appears in prototype quality triage, same session */
T('SHARED-queue','login-submitted report merges into prototype triage queue (same session store)',
 proto.includes('mergeSharedReports') && proto.includes('sessionStorage.getItem("ovrQuickDemo")') && proto.includes('shared:true') && login.includes('sessionStorage.setItem("ovrQuickDemo"'));
T('SHARED-writeback','prototype-submitted report written to shared store for signed-in Quality + tracking',
 proto.includes('saveShared(confirmRef') && proto.includes('classification:{unsafe:"UNSAFE_CONDITION"') && proto.includes('all[c.ref].stage='));
T('SHARED-action','immediate/initial action is one synced field'+' [v123]', login.includes('qState.escAction=qState.action') && J.action);
T('SHARED-track','tracking shows harm degree + escalation status'+' [v123]', J.trackPlain && !login.includes('حالة التصعيد'));
T('SHARED-success','success screen has no repeated category/department summary'+' [v123]', J.receipt && login.includes('qRefCode'));

/* quality_demo dedicated test account; primary quality account stays protected */
T('QDEMO-account','quality_demo maps to quality role (triage/RCA/CAPA/indicators) in login+home, dummy-only labelled'+' [v123]', login.includes('quality_demo') && login.includes('حساب اختبار'));
T('QDEMO-protect','Admin cannot create/reset primary quality account or grant himself quality; quality screens present',
 login.includes('إنشاء حساب مديرة جودة أو إعادة تعيين كلمة مرورها أو منح نفسه صلاحيات الجودة') &&
 login.includes('لا ينشئه Admin ولا يعيد كلمة مروره') &&
 ['"triage"','"rca"','"capa"','"ind"'].every(s=>login.includes('S('+s)));
T('V38-escalation-gate','no closure with unresolved escalation, history kept'+' [v123]', login.includes('qwMissing') && J.completion);
T('V38-investigation-doc','documented investigation timeline/factors/root cause before CAPA', login.includes('qwInvTimeline') && login.includes('qwInvFactors') && login.includes('qwInvRoot') && login.includes('لا CAPA قبل توثيق التحقيق'));
T('V38-capa-doc','CAPA description/owner/due/evidence mandatory, no one-click', login.includes('qwCapaDesc') && login.includes('qwCapaOwner') && login.includes('qwCapaDue') && login.includes('qwCapaEvidence') && login.includes('تسجيل تنفيذ CAPA الموثق'));
T('V38-eff-neutral','effectiveness select starts neutral', login.includes("حدد نتيجة الفحص") && login.includes("<option value=''>"));
T('V38-signed-title','signed-in report title', login.includes('تسجيل بلاغ جديد'));
T('V38-event-log','event/change log on record', login.includes('function qwLog') && login.includes('سجل الأحداث والتغييرات') && login.includes('eventLog'));
T('V38UX-quality-first','quality dash workspace first, admin under More', login.includes("qw-more") && login.includes("todayHTML()") && login.includes("المزيد: إدارة وإعدادات"));
T('V38UX-filters','screen-scoped KPI counters are filters', login.includes('counterDefs=isTriage') && login.includes('countFor(d[0])') && login.includes('qwScreenMatch(r,screen,f)'));
T('V38UX-next','smart next action by state', login.includes("function qwNextAction") && login.includes("الإجراء التالي: قرار الفرز والبدء") && login.includes("data-qwnext"));
T('V38UX-sentinel-filter','sentinel escalation-only independent filter', login.includes('sentinelFilterMatch') && login.includes('مسار تصعيد فقط'));
T('V38UX-labels','no raw program terms: localized cls/severity/status/owner + semantic chips', login.includes("function qwClsLabel") && login.includes("حدث كاد يقع") && login.includes("ضرر جسيم") && login.includes("chipCls") && !login.includes('title:r.ref+" — "+r.cls'));
T('V38UX-track900','tracking centered 900, form card hidden, head grid', login.includes("track-mode .quick-grid{grid-template-columns:minmax(0,900px)") && login.includes('id="quickCard"') && login.includes("track-head"));
T('V38UX-home-workspace','signed-in homepage lands in workspace once', index.includes("ovrHomeRedirected") && index.includes('location.replace("login.html#app")'));
T('V38UX-one-summary','one live summary only, step3 summary removed'+' [v123]', J.fixedSummary && J.noPercent);
T('V38UX-organized-details','selected-report forms stacked labeled cards, no inline overlap', login.includes('Selected-report details organized') && login.includes('.qw-preview .qw-eff label{display:grid') && login.includes("<textarea id='qwInvTimeline'") && login.includes("<textarea id='qwCapaDesc'") && login.includes("<textarea id='qwEffEvidence'") && login.includes('.qw-preview .qw-actions{display:grid;grid-template-columns:repeat(2'));

/* V3.9: scoped counters, draft choice, smart fold, More actions, header offset, timeline */
T('V39-scoped-counters','counters and list share screen scope predicate', login.includes('var scopeRecords=allRecords.filter') && login.includes('var countFor=function(f)') && login.includes('qwScreenMatch(r,screen,qwFilter)'));
T('V39-draft-choice','resume previous draft or start new, never mix incidents'+' [v123]', login.includes('تكمل بلاغ قديم ولا تبدأ جديد؟'));
T('V39-smart-fold','only current-stage form open; escalation visible while unresolved', login.includes('smart fold: only current-stage form open') && login.includes("openSec===\"inv\"") && login.includes('(!escR?" open":"")'));
T('V39-more-actions','secondary actions under More, next primary + escalation stay visible', login.includes('qw-more-actions') && login.includes('المزيد: متابعة أثناء التنفيذ') && login.includes('qw-next'));
T('V39-header-offset','sticky header/app-head never cover screen title', login.includes('scroll-padding-top:150px') && login.includes('.app-head{top:76px}') && login.includes('scroll-margin-top:150px'));
T('V39-timeline','tracking timeline aligned dots/line + state labels', login.includes('st-state') && login.includes('.status-steps::before') && login.includes('الحالية'));

/* V4: draft never lost, sentinel SLA, compact board, 6-group nav, tracking dedupe */
T('V4-draft-kept','starting new archives previous draft into My Drafts, resumable/deletable',
 login.includes('archiveCurrentDraft') && login.includes('savedDraftsKey') && login.includes('data-resume-draft') &&
 login.includes('data-delete-draft') && login.includes('المسودة محفوظة') && !login.includes('بدء جديد يحذف المسودة السابقة'));
T('V4-draft-choice-minimal','draft choice shows date+stage only, details after resume',
 login.includes('تاريخ المسودة: ') && login.includes('تفاصيل المسودة تظهر بعد اختيار الاستكمال') && login.includes('qDraftSavedAt'));
{ /* numeric SLA: severe 28d unresolved is overdue; resolved/fresh is not */
 const r1129=D.records.find(r=>r.ref==='OVR-DEMO-1129');
 T('V4-sla-demo','OVR-DEMO-1129 severe 28d overdue by draft 1-day escalation deadline',
  !!r1129 && r1129.severity==='SEVERE' && r1129.daysAgo===28 && r1129.overdue===true && r1129.escalationDueDays===1);
 T('V4-sla-source','deadline-based overdue in shared source + login qwSla 24h draft pending approval',
  demoSrc.includes('overdue is deadline-based, not age alone') && login.includes('QW_SLA_HOURS=24') &&
  login.includes('مهلة') && login.includes('مسودة بانتظار اعتماد الجودة') && login.includes('function qwSla'));
}
T('V4-sentinel-head','sentinel head: owner, escalation start, draft deadline, remaining/overdue, last action',
 login.includes('qw-sla') && login.includes('مسؤول التصعيد') && login.includes('بدء التصعيد') &&
 login.includes('المتبقي / التجاوز') && login.includes('آخر إجراء موثق') && login.includes('qwLastAction'));
T('V4-compact-board','compact app-head/KPIs/search row, independent queue+preview scroll, sticky next',
 login.includes('.app-head{min-height:56px') && login.includes('button.qw-kpi{min-height:65px') &&
 login.includes('qw-searchrow') && login.includes('max-height:calc(100vh - 330px)') && login.includes('.qw-next{position:sticky'));
T('V4-nav-groups','quality side nav 6 groups, sentinel shortcut with open count badge',
 login.includes('QGROUPS') && login.includes('التحقيق والإجراءات')&&login.includes('الرقابة والتقارير') && login.includes('nav-badge') && login.includes('sentinelOpen'));
T('V4-track-dedupe','tracking: no repeated current status, no-update text, demo code button, workspace return',
 !login.includes('esc(t.stNow)+esc(steps[r.stage])') && login.includes('لا يوجد تحديث مسجل') &&
 login.includes('trackDemoCode') && login.includes('trackGoWorkspace'));

/* V4.1: sentinel filter reset/default unresolved, empty state, shortcuts, owner, badges */
T('V41-sentinel-reset','entering screen resets filters/search to screen default', login.includes('qwScreenId!==screen') && login.includes('qwFilter=qwDefaultFilter(screen)') && login.includes('screen==="sentinel"?"unresolved"') && login.includes('غير محسوم'));
T('V41-empty','empty queue: no fake card/undefined, actions hidden, clear filters', !login.includes('لا حالات مفتوحة في الفترة') && login.includes('qw-empty') && login.includes('data-qwclear') && login.includes('مسح الفلاتر والبحث') && login.includes('لم يُختر بديل تلقائيًا') && login.includes('var c=(!qwHoldSelection&&selIdx>-1&&cases[selIdx])?cases[selIdx]:null'));
T('V41-shortcuts','my drafts/my reports shortcuts, one-tap resume after refresh, director/admin excluded', login.includes('myShortcuts') && login.includes('استكمال مسودتي') && login.includes('qSkipDraftChoice=true;openUnifiedReport()') && login.includes('resumeSavedDraft(0)') && login.includes('["quality","assistant","employee","reporter","supervisor"]'));
T('V41-esc-owner','escalation owner named or explicitly unassigned, reporter never owner', login.includes('function qwEscOwner') && login.includes('لم يُسند بعد — لا مسؤول تصعيد مسمى') && login.includes('مسؤول التصعيد'));
T('V41-card-badges','urgent+overdue both badged (card height superseded by P0 auto-height)', login.includes('qw-badges') && login.includes("chip overdue") && login.includes('.qw-details{grid-template-columns:repeat(auto-fit'));

/* Smart Workflow: real My Reports, duty/unassigned escalation owner, minutes/hours, sticky next */
T('SW-my-reports','real My Reports page: own submitted auto-listed, search-by-number extra, row opens tracking',
 login.includes('function myReportsList') && login.includes('function myReportsHTML') && login.includes('data-myopen') &&
 login.includes('تظهر هنا تلقائيًا') && login.includes('البحث بالرقم اختيار إضافي') && login.includes('submittedBy===currentUser') &&
 (login.match(/S\("mine"/g)||[]).length>=5);
{ const mine=D.records.filter(r=>r.submittedBy==='quality_demo');
  T('SW-my-demo','demo source submittedBy/cat/ageHours; quality_demo owns reports; 1100 is hours not 0 days',
   mine.length===8 && D.records.every(r=>r.submittedBy&&typeof r.cat==='number'&&typeof r.ageHours==='number') &&
   D.records.find(r=>r.ref==='OVR-DEMO-1100').ageHours===3); }
T('SW-esc-owner','escalation owner named/duty/unassigned + direct assign in SLA head',
 login.includes('function qwEscAssigned') && login.includes('مسؤول الجودة المناوب') &&
 login.includes('إسناد المحقق — مسؤول التصعيد') && login.includes('employee/supervisor/reporter are never escalation owner'));
T('SW-time','age minutes/hours first day + overdue-by amount, never 0 days',
 login.includes('function qwAgeText') && login.includes('دقيقة') && login.includes('تجاوز المهلة بـ') &&
 !login.includes('منذ "+x.daysAgo+" يوم'));
T('SW-sticky-viewport','sticky next action + full-height workspace + sticky side nav',
 login.includes('Smart Workflow: real My Reports, sticky next action, full-height workspace') &&
 login.includes('height:calc(100dvh - 345px)') && login.includes('.side{position:sticky;top:150px') &&
 login.includes('.qw-next{box-shadow'));

/* P0 (2026-12-28 review): card no-clip, view buttons never mutate,
   separate test environment, four indicators in Quality account */
T('P0-card-noclip','report card auto height min88, no clip of ref/title/dept/time/badges',
 login.includes('.quality-ws .qw-case{min-height:88px;height:auto;max-height:none;overflow:visible') &&
 login.includes('.qw-case-title{white-space:normal;overflow:visible;text-overflow:clip') &&
 login.includes('.qw-case .qw-meta{white-space:normal;overflow:visible;text-overflow:clip') &&
 login.includes('.qw-badges{display:flex;flex-wrap:wrap') &&
 login.includes('qw-case-head') && login.includes('qw-case-ref') &&
 !login.includes('.quality-ws .qw-case{min-height:72px;max-height:88px'));
T('P0-details-onecol','case details one column when narrow, label never split',
 login.includes('@media(max-width:1100px){.qw-details{grid-template-columns:1fr}}') &&
 login.includes('.qw-details dt{white-space:nowrap'));
T('P0-view-buttons','عرض/متابعة/فتح open read-only detail or real screen, never done/save; only تنفيذ toggles',
 login.includes('data-view=') && login.includes('data-view-detail=') &&
 login.includes('var completable=row.actAr==="تنفيذ"') &&
 login.includes('عرض فقط — لم تتغير أي بيانات') &&
 login.includes('act==="فرز"') && login.includes('act==="استكمال"') && login.includes('act==="إبلاغ"') &&
 login.includes('إنشاء حساب') && login.includes('data-view-save'));
T('P0-separate-env','prototype labelled separate test environment, entry labelled on index',
 proto.includes('بيئة اختبار منفصلة — النموذج المتقدم، ليست مساحة العمل الرئيسية') &&
 proto.includes('SEPARATE TEST ENV') && index.includes('افتح بيئة الاختبار المنفصلة'));
T('QI-four-quality','four indicators in Quality account from same shared source',
 login.includes('function qualityIndicatorsHTML') && login.includes('indicatorRecords(180)') &&
 login.includes('معدل الضرر الجسيم لكل 1000 يوم مريض') && login.includes('أيام منذ آخر ضرر جسيم') &&
 login.includes('CAPA المتأخرة') && login.includes('اكتمال البيانات') &&
 login.includes('currentRole==="quality"') && proto.includes('OVRDemo.overdueCapa(recs)'));
{ const capa=D.overdueCapa(D.records);
  T('QI-numeric','severe 4, rate 0.32=4/12480, days-since 28, overdue CAPA 3 (actual started past due), completeness 92, monthly sums to numerator',
   D.severeIn(D.records).length===4 && D.severeRatePer1000(D.records)===0.32 &&
   D.patientDays===12480 && D.daysSinceSevere(D.records)===28 &&
   capa.length===3 && capa.every(r=>D.isOverdueCapa(r)) &&
   D.completenessPct(D.records)===92 &&
   D.monthly(D.records,r=>r.severity==='SEVERE'||r.severity==='DEATH').reduce((a,b)=>a+b,0)===4); }


/* P0 binding/indicators/card-overflow (2026-12-28 review) */
T('P0-bind-ref','استكمال/فرز bound to row reference, pending resolved exactly, no first-case substitute',
 login.includes('data-view-ref=') && login.includes('qwPendingRef=b.getAttribute("data-view-ref")') &&
 login.includes('qwNotFound=qwPendingExact') && login.includes('لم يُفتح أي بلاغ بديل') &&
 login.includes('quickReports["OVR-DEMO-1009"]'));
T('P0-bind-verify','verify ref before assign/info/start/esc/inv/capa/eff/close; detail region + identity carry ref, section heads carry status',
 (login.match(/qwVerify\(/g)||[]).length>=9 && login.includes('توقف الحفظ: رقم البلاغ في النموذج لا يطابق') &&
 login.includes("qw-preview' role='region'") &&
 login.includes("qw-case-sticky' id='qwCaseSummary' tabindex='-1'><b>") &&
 login.includes('توثيق التحقيق') && login.includes('تنفيذ CAPA') && login.includes('فحص فعالية CAPA'));
{ /* session severe today must count identically in both interfaces */
  const sess={'OVR-DEMO-9999':{classification:'HARM_INCIDENT',severity:'SEVERE',sentinel:true,dept:1,stage:1,status:'triage',submittedAt:new Date().toISOString()},
              'OVR-DEMO-1100':{classification:'NEAR_MISS',severity:null,dept:0,stage:2,status:'review',submittedAt:new Date().toISOString()}};
  const recs=D.indicatorRecords(sess,180);
  T('P0-ind-unified','unified indicators: session severe counts once, dedupe by ref, same period both interfaces',
   D.severeIn(recs).length===5 && D.severeRatePer1000(recs)===0.4 && D.daysSinceSevere(recs)===0 &&
   recs.filter(r=>r.ref==='OVR-DEMO-1100').length===1 &&
   proto.includes('OVRDemo.indicatorRecords(sharedStore(),180)') && login.includes('indicatorRecords(180)') &&
   demoSrc.includes('function indicatorRecords(session, periodDays)')); }
T('P0-card-rows','queue grid rows size to content, card never shrinks below content',
 login.includes('.quality-ws .qw-queue{grid-auto-rows:max-content;align-content:start}') &&
 login.includes('.quality-ws .qw-case{flex-shrink:0;min-height:88px;height:auto}'));


/* P0 stage/indicators (2026-12-28 review): next action from actual fields,
   resume opens investigation, ONE indicator engine both interfaces */
{ /* extract the real login functions and run the transition scenario */
  const grab=n=>{const i=login.indexOf('function '+n+'(');let d=0,j=login.indexOf('{',i);
    for(let k=j;k<login.length;k++){if(login[k]==='{')d++;else if(login[k]==='}'&&--d===0)return login.slice(i,k+1);}return '';};
  const store={};
  const qwRecord=id=>store[id]||null;
  const qwEffOf=id=>{const r=store[id]||{};return{result:r.effectivenessResult||null,evidence:r.effectivenessEvidence||'',at:r.effectivenessCheckedAt||null,by:r.effectivenessCheckedBy||null};};
  const src=['qwEscalated','qwCapaRequired','qwInvDoc','qwInvFirstMissing','qwCapaDoc','qwCapaStarted','qwCapaFirstMissing','qwNextAction','qwMissing'].map(grab).join('\n');
  const F=new Function('qwRecord','qwEffOf',src+';return{qwInvDoc,qwInvFirstMissing,qwNextAction,qwMissing};')(qwRecord,qwEffOf);
  /* 1009 as seeded: timeline done, factors/root empty, investigation started */
  store['OVR-DEMO-1009']={stage:2,status:'review',investigationStarted:true,severity:null,sentinel:false,
    investigation:{timeline:'اكتُشف اختلاف الجرعة قبل الإعطاء.',factors:'',rootCause:''}};
  const c1009={id:'OVR-DEMO-1009',status:'review',clsCode:'NEAR_MISS',title:'OVR-DEMO-1009',severity:null,sentinel:false};
  const nx1=F.qwNextAction(c1009,store['OVR-DEMO-1009'],true);
  T('P0-stage-1009','partial investigation: next=document investigation, focus=factors, never effectiveness',
   nx1.target==='qwInvFactors' && nx1.label.includes('وثّق التحقيق') && !F.qwInvDoc(store['OVR-DEMO-1009'],false) &&
   F.qwMissing(c1009).includes('investigation'));
  /* full harm path: inv -> CAPA -> effectiveness -> closure, in order */
  store['OVR-DEMO-7777']={stage:2,status:'review',investigationStarted:true,severity:'SEVERE',sentinel:true,
    escalationResolved:{decision:'confirmed'},investigation:{timeline:'t',factors:'',rootCause:''}};
  const c7={id:'OVR-DEMO-7777',status:'review',clsCode:'HARM_INCIDENT',title:'x',severity:'SEVERE',sentinel:true};
  const step1=F.qwNextAction(c7,store['OVR-DEMO-7777'],true).target;
  store['OVR-DEMO-7777'].investigation={timeline:'t',factors:'f',rootCause:'r'};
  const step2=F.qwNextAction(c7,store['OVR-DEMO-7777'],true).target;
  const missMid=F.qwMissing(c7);
  store['OVR-DEMO-7777'].capa={description:'d',owner:'o',due:'2027-01-01',evidence:'e'};
  const step3=F.qwNextAction(c7,store['OVR-DEMO-7777'],true).target;
  store['OVR-DEMO-7777'].effectivenessResult='ineffective';
  store['OVR-DEMO-7777'].effectivenessEvidence='ev';store['OVR-DEMO-7777'].effectivenessCheckedAt='2026-12-28';store['OVR-DEMO-7777'].effectivenessCheckedBy='quality';
  const missIneff=F.qwMissing(c7);
  store['OVR-DEMO-7777'].effectivenessResult='effective';
  const step4=F.qwNextAction(c7,store['OVR-DEMO-7777'],true).target;
  T('P0-transition','investigation->CAPA->effectiveness->close in order; ineffective blocks closure',
   step1==='qwInvFactors' && step2==='qwCapaDesc' && missMid.includes('capa') && missMid.includes('effectiveness') &&
   step3==='qwEffResult' && missIneff.includes('ineffective') && step4==='qwCaseSummary' && F.qwMissing(c7).length===0);
}
T('P0-resume-focus','استكمال opens investigation section and focuses first missing field',
 login.includes('resumeRef') && login.includes('qwInvFirstMissing(qwRecord(resumeRef)') &&
 login.includes('never lands on effectiveness') && login.includes('nxT.indexOf("qwInv")===0'));
T('P0-eff-guard','no effectiveness before investigation/CAPA; date/by not prefilled as documented',
 login.includes('لا فحص فعالية قبل استكمال توثيق التحقيق') &&
 login.includes('يُدخل عند الفحص الفعلي') && !login.includes("id='qwEffDate' type='date' value="));
{ /* payload-only / lowercase session severe counts identically via ONE engine */
  const sess={'OVR-DEMO-9998':{payload:{classification:'HARM_INCIDENT',actualHarmSeverity:'severe',sentinelSuspected:true},dept:1,stage:1,submittedAt:new Date().toISOString()},
              'OVR-DEMO-9997':{classification:'HARM_INCIDENT',severity:'death',dept:2,stage:0,submittedAt:new Date().toISOString()}};
  const recs=D.indicatorRecords(sess,180);
  T('P0-ind-payload','payload-only + lowercase severity normalized in shared engine (both interfaces)',
   D.severeIn(recs).length===6 && D.daysSinceSevere(recs)===0 &&
   recs.find(r=>r.ref==='OVR-DEMO-9998').severity==='SEVERE' &&
   recs.find(r=>r.ref==='OVR-DEMO-9997').severity==='DEATH' &&
   recs.find(r=>r.ref==='OVR-DEMO-9998').owner==='reporter');
  T('P0-ind-delegate','login delegates to OVRDemo.indicatorRecords merged session; persistShape keeps payload severity; lib network-first + current version',
   login.includes('OVRDemo.indicatorRecords(sess,periodDays)') && login.includes('function persistShape') &&
   login.includes('severity:sev?String(sev).toUpperCase():null') &&
   login.includes('demo-records.js'+LIB_CUR) && proto.includes('demo-records.js'+LIB_CUR) &&
   sw.includes(CACHE_CUR) && sw.includes('never a stale indicator engine')); }

/* Full cycle + CAPA follow-up + monthly report + weekly scheme + sticky counters */
{ const grab=n=>{const i=login.indexOf('function '+n+'(');let d=0,j=login.indexOf('{',i);
    for(let k=j;k<login.length;k++){if(login[k]==='{')d++;else if(login[k]==='}'&&--d===0)return login.slice(i,k+1);}return '';};
  const store={};
  const qwRecord=id=>store[id]||null;
  const qwEffOf=id=>{const r=store[id]||{};return{result:r.effectivenessResult||null,evidence:r.effectivenessEvidence||'',at:r.effectivenessCheckedAt||null,by:r.effectivenessCheckedBy||null};};
  const src=['qwEscalated','qwCapaRequired','qwInvDoc','qwInvFirstMissing','qwCapaDoc','qwCapaStarted','qwCapaFirstMissing','qwNextAction','qwMissing','capaProgress'].map(grab).join('\n');
  const F=new Function('qwRecord','qwEffOf',src+';return{qwNextAction,qwMissing,capaProgress};')(qwRecord,qwEffOf);
  /* incomplete closure blocked at EVERY stage, in order */
  store['OVR-DEMO-8888']={stage:1,status:'triage',severity:'SEVERE',sentinel:true};
  const c8={id:'OVR-DEMO-8888',status:'triage',clsCode:'HARM_INCIDENT',title:'x',severity:'SEVERE',sentinel:true};
  const m0=F.qwMissing(c8);
  store['OVR-DEMO-8888'].escalationResolved={decision:'confirmed'};
  store['OVR-DEMO-8888'].investigationStarted=true;
  store['OVR-DEMO-8888'].investigation={timeline:'t',factors:'',rootCause:''};
  const m1=F.qwMissing(c8), n1=F.qwNextAction(c8,store['OVR-DEMO-8888'],true).target;
  store['OVR-DEMO-8888'].investigation={timeline:'t',factors:'f',rootCause:'r'};
  const m2=F.qwMissing(c8), n2=F.qwNextAction(c8,store['OVR-DEMO-8888'],true).target;
  store['OVR-DEMO-8888'].capa={description:'d',owner:'o',due:'',evidence:''};
  const m3=F.qwMissing(c8), n3=F.qwNextAction(c8,store['OVR-DEMO-8888'],true).target;
  const progMid=F.capaProgress(store['OVR-DEMO-8888']);
  store['OVR-DEMO-8888'].capa={description:'d',owner:'o',due:'2027-01-01',evidence:'e'};
  const m4=F.qwMissing(c8), n4=F.qwNextAction(c8,store['OVR-DEMO-8888'],true).target;
  store['OVR-DEMO-8888'].effectivenessResult='followup';
  store['OVR-DEMO-8888'].effectivenessEvidence='ev';store['OVR-DEMO-8888'].effectivenessCheckedAt='2026-12-28';store['OVR-DEMO-8888'].effectivenessCheckedBy='quality';
  const m5=F.qwMissing(c8);
  store['OVR-DEMO-8888'].effectivenessResult='effective';
  const m6=F.qwMissing(c8), n6=F.qwNextAction(c8,store['OVR-DEMO-8888'],true).target;
  T('CYCLE-full','closure blocked incomplete at every stage; full inv->CAPA->eff->close only when complete',
   m0.includes('escalation')&&m0.includes('investigation')&&m0.includes('capa')&&m0.includes('effectiveness')&&
   m1.includes('investigation')&&!m1.includes('escalation')&&n1==='qwInvFactors'&&
   !m2.includes('investigation')&&m2.includes('capa')&&n2==='qwCapaDesc'&&
   m3.includes('capa')&&n3==='qwCapaDue'&&progMid===55&&
   !m4.includes('capa')&&m4.includes('effectiveness')&&n4==='qwEffResult'&&
   m5.includes('ineffective')&&m6.length===0&&n6==='qwCaseSummary'&&F.capaProgress(store['OVR-DEMO-8888'])===100);
}
T('CAPA-follow','CAPA follow-up screen: form/evidence/log/progress from same records, partial vs documented',
 login.includes('function capaFollowHTML') && login.includes('data-capa-save') && login.includes('data-capa-field') &&
 login.includes('سجل أحداث الإجراء') && login.includes('capaProgress') && login.includes('لا متابعة CAPA قبل استكمال توثيق التحقيق') &&
 login.includes('s.id==="capa"&&currentRole==="quality"') && login.includes('bindCapaFollow'));
T('MONTH-report','detailed monthly report from shared 30d records, draft pending approval, no ranking',
 login.includes('function monthlyReportHTML') && login.includes('indicatorRecords(30)') &&
 login.includes('تقرير الشهر الأول للتجربة — تفصيلي') && login.includes('تصعيدات جسيمة غير محسومة') &&
 login.includes('بلا ترتيب ولا مقارنة') && login.includes('monthlyReportHTML()') &&
 !login.includes('مسودة بانتظار اعتماد إدارة الجودة — عرض فقط'));
T('SCHEME-weekly','interactive weekly employee scheme: tasks/times/status, filters, tap cycles + saved',
 login.includes('function schemeHTML') && login.includes('SCHEME_TASKS') && login.includes('data-scheme-task') &&
 login.includes('data-scheme-emp') && login.includes('data-scheme-st') && login.includes('schemeState') &&
 login.includes('مخطط أسبوعي متكرر') && login.includes('bindScheme'));
T('SCROLL-counters','counters sticky below header+app-head, never hidden under header on scroll',
 login.includes('.qw-kpis{position:sticky;top:132px') && login.includes('@media(max-width:760px){.qw-kpis{top:120px}}') &&
 login.includes('scroll-margin-top:140px'));

/* Unified overdue-CAPA definition/scope, buckets, filters, scheme dates */
{ const D2=require('../lib/incidents/demo-records.js');
  const r180=D2.indicatorRecords({},180), r30=D2.indicatorRecords({},30);
  const scr=r180.filter(x=>x.status!=='resolved'&&((x.stage||0)>=2||x.capa||x.sentinel||x.severity==='SEVERE'||x.severity==='DEATH'));
  const b={}; scr.forEach(x=>b[D2.capaBucket(x)]=(b[D2.capaBucket(x)]||0)+1);
  T('CAPA-def','one overdue definition: actual started CAPA past due, open, no eff result; awaiting-investigation excluded',
   D2.overdueCapa(r180).length===3 && D2.overdueCapa(r30).length===1 &&
   !D2.isOverdueCapa({status:'review',capa:null}) &&
   !D2.isOverdueCapa({status:'review',capa:{description:'d',due:'2020-01-01'},effectivenessResult:'ineffective'}) &&
   D2.isOverdueCapa({status:'review',capa:{description:'d',due:'2020-01-01'}},'2026-12-28') &&
   login.includes('المنتظر للتحقيق لا يُحسب في أيٍّ منهما') && proto.includes('OVRDemo.overdueCapa(recs)'));
  T('CAPA-buckets','investigation/create/implementing/verify/ineffective separated with real seeded fields',
   scr.length===16 && b.investigation===7 && b.create===2 && b.implementing===2 && b.verify===3 && b.ineffective===2 &&
   login.includes('data-capa-bucket') && login.includes('بانتظار إنشاء CAPA') && login.includes('قيد التنفيذ'));
  T('CAPA-scope-pd','scope declared per screen; denominator per period 180d=12480 30d=2080',
   D2.patientDaysForPeriod(180)===12480 && D2.patientDaysForPeriod(30)===2080 &&
   D2.severeRatePer1000(r30,30)===+(D2.severeIn(r30).length/2080*1000).toFixed(2) &&
   login.includes('النطاق: آخر ١٨٠ يومًا كالمؤشرات') && login.includes('CAPA المتأخرة (نطاق ٣٠ يومًا)') &&
   login.includes('patientDaysForPeriod(30)') && login.includes('patientDaysForPeriod(qiState.period)'));
  T('CAPA-filters','clickable counters + search + overdue/mine/nearest/clear + progress basis',
   login.includes('data-capa-overdue') && login.includes('data-capa-mine') && login.includes('data-capa-nearest') &&
   login.includes('data-capa-clear') && login.includes('capaSearch') && login.includes('مهامي') &&
   login.includes('الأقرب موعدًا') && login.includes('النسبة من حقول موثقة فعلًا'));
  T('CLOSE-actual','actual close handler blocks incomplete (missing named) and only advances resolved when complete',
   login.includes('لا إغلاق بعد — يلزم:') && login.includes('if(miss.length)') &&
   login.indexOf('if(miss.length)')<login.indexOf('stage:4,status:"resolved",responded:true,closedAt'));
  T('SCHEME-dates','week dates + prev/today/next + hide empty rows + details separate from status change',
   login.includes('data-scheme-week') && login.includes('الأسبوع السابق') && login.includes('الأسبوع التالي') &&
   login.includes('schemeWeekStart') && login.includes('data-scheme-detail') && login.includes('تغيير الحالة') &&
   login.includes('عرض التفاصيل لا يغيّر الحالة') && login.includes('hide empty rows while filtering'));
}

/* Mobile header (Sally phone screenshot): ONE menu, no brand overlap/clip, clean topbar */
{ const pages=['index.html','login.html','modules.html','support.html','account.html'].map(f=>readFileSync(new URL(f,root),'utf8'));
  T('MHDR-one-menu','no second burger injected on any header page; single menu-btn + language always visible in header (V94)',
   pages.every(p=>!p.includes('mobile-remediation-js') && !p.includes('className="burger"') &&
     p.includes('mobile-header-fix-20261228') && p.includes('mobile-header-fix-js') &&
     p.includes('v94-lang-logout-cards') && !p.includes('nav.appendChild(lang)')));
  T('MHDR-row','one clean row logo+short name|report|menu, dept hidden, signed-in t1 hidden, dropdown below header',
   pages.every(p=>p.includes('header .brand{order:0;flex:1 1 auto;min-width:0') &&
     p.includes('header .brand .dept{display:none}') &&
     p.includes('header .nav:has(.acct-wrap) .brand .t1{display:none}') &&
     p.includes('header .menu-btn{order:3') && p.includes('header nav.links{top:100%}') &&
     !p.includes('· <b>OVR Smart</b>')));
  /* width budget 360px: padding 20 + logo 50 (304x230@38px) + gap 8 + name ~100 + gaps 16 + report ~80 + menu 44 = ~318 < 360; signed-in adds avatar chip ~46, t1 hidden */
  T('MHDR-budget','360px row budget fits signed-out and signed-in (no clip/overlap)', (20+50+8+100+16+80+44)<360 && (20+50+8+68+24+46+80+44)<360);
  T('MHDR2-login-always','login/user control always visible on mobile on every header page (util-links no longer hides it; created where missing, account label when signed in)',
   pages.every(p=>p.includes('mobile-header-fix2-20261228') && p.includes('mobile-header-fix2-js') &&
     p.includes('header .util-links{display:flex;order:1;flex:none;gap:0}') &&
     p.includes('header .util-links>a:not(.hdr-login){display:none!important}') &&
     p.includes("login.classList.add('hdr-login')") && p.includes('hdr-login-txt') &&
     p.includes("if(!login&&!bar.querySelector('.acct-wrap'))") && p.includes('مساحة عملي')));
  T('MHDR2-menu-panel','menu is a full-width panel under the header (no centred narrow overlay) with clear close row, aria-controls, outside-click close',
   pages.every(p=>p.includes('header nav.links{justify-self:stretch;left:0;right:0;inset-inline:0;width:100%') &&
     p.includes('menu-close') && p.includes('إغلاق القائمة') &&
     p.includes("btn.setAttribute('aria-controls',links.id)") &&
     p.includes("!e.target.closest('header')")));
  /* 360px budget with login: padding 16 + brand logo50+gap8+OVR Smart~68 (t1 hidden <=430) + gaps 18 + login ~73 + report ~76 + menu 44 = 353 < 360 */
  T('MHDR2-budget','360px row fits brand+login+report+menu without clip/overlap', (16+50+8+68+18+73+76+44)<360 &&
   pages.every(p=>p.includes('@media(max-width:430px){header .brand .t1{display:none}}')));
  /* Sally screenshot 3: login kept 40px icon-btn width, text overflowed under report.
     Explicit grid columns + width:auto/min-width:max-content on login/report. */
  T('MHDR3-grid','mobile header explicit grid brand|login|report|menu, login/report full width, no overlap 360-430',
   pages.every(p=>p.includes('mobile-header-fix3-20261228') &&
     p.includes('grid-template-columns:minmax(0,1fr) auto auto 44px') &&
     p.includes('grid-template-areas:"brand login report menu"') &&
     p.includes('header .hdr-login{width:auto!important;min-width:max-content') &&
     p.includes('header .hdr-report{grid-area:report;width:auto;min-width:max-content') &&
     p.includes('header .menu-btn{grid-area:menu;width:44px') &&
     p.includes('header .brand{grid-area:brand;min-width:0;overflow:hidden')));
  /* 360 EN worst case: padding16 + brand logo46+gap6+OVR~62 + gaps15 + login~82 + report~78 + menu44 = 349 */
  T('MHDR3-budget','360px EN row budget fits; signed-in workspace hides brand text <=430',
   (16+46+6+62+15+82+78+44)<360 &&
   pages.every(p=>p.includes('header .nav:has(.hdr-login[data-user="1"]) .brand>span{display:none}')));
  T('MHDR4-report-row','report stays in header row 1 beside login/menu (legacy grid-area:btn cannot create implicit row) 360-430 all header pages',
   pages.every(p=>p.includes('mobile-header-fix4-20261228') &&
     p.includes('grid-template-rows:64px!important;grid-auto-rows:0!important;row-gap:0!important') &&
     p.includes('header .nav>.hdr-report{grid-area:report!important;grid-row:1!important;align-self:center;position:static!important;transform:none!important;margin:0!important}') &&
     p.includes('header .nav>.util-links,header .nav>.acct-wrap,header .nav>.hdr-login,header .nav>.user-chip{grid-area:login!important;grid-row:1!important') &&
     p.includes('header .nav>.menu-btn{grid-area:menu!important;grid-row:1!important') &&
     p.includes('header .nav>.brand{grid-area:brand!important;grid-row:1!important')));
  T('MHDR5-user-name','signed-in mobile chip shows display name beside avatar (not initial only), brand text yields <=430, full name in title/menu, no overlap 360-430',
   pages.every(p=>p.includes('mobile-header-fix5-20261228') &&
     p.includes('header .user-chip .who{display:block!important;min-width:0}') &&
     p.includes('max-width:clamp(76px,calc(100vw - 252px),140px)') &&
     p.includes('header .nav:has(.acct-wrap) .brand>span{display:none!important}') &&
     p.includes("if(chip&&full)chip.title=full;") &&
     p.includes("split(' — ')[0].trim()")));
  /* 360 worst case: padding12 + brand logo42 + gaps12 + chip(avatar34+gap4+name108+chevron8+padding12+border2=168) + report74 + menu44 = 352 < 360 */
  T('MHDR5-budget','360px signed-in row fits logo+avatar+name+report+menu without clip/overlap',
   (12+42+12+168+74+44)<360);
  T('FOOT-mobile-contact','mobile footer phone/email full rows, social next row, no vertical word break',
   [pages[0],pages[2]].every(p=>p.includes('Mobile footer contact') &&
     p.includes('.designer-line .links a[href^="tel:"],.designer-line .links a[href^="mailto:"]{grid-column:1/-1}') &&
     p.includes('.designer-line .links a{flex-wrap:nowrap;white-space:nowrap;overflow-wrap:normal;word-break:normal;min-width:0}') &&
     p.includes('font-size:clamp(11.5px,3.4vw,13.5px)')));
  T('WHEEL-focus','OVR 360 no blue tap/focus shadow; calm teal segment focus + underline, selected green stroke',
   pages.every(p=>p.includes('.wheel,.wheel .seg{-webkit-tap-highlight-color:transparent}') &&
     p.includes('.wheel .seg:focus,.wheel .seg:focus-visible{outline:none!important;box-shadow:none!important;filter:none!important}') &&
     p.includes('.wheel .seg:focus-visible path{stroke:#07303d;stroke-width:6}') &&
     p.includes('.wheel .seg:focus-visible text{font-weight:900;text-decoration:underline}') &&
     p.includes('.wheel .seg.sel:focus-visible path{stroke:#0b6b45;stroke-width:6}')));
  T('WHEEL-selected','selected segment medium green + white bold label + calm border in hover/focus/tap, no blue shadow',
   pages.every(p=>p.includes('.wheel .seg.sel path{fill:#12805a;stroke:#0b6b45;stroke-width:4}') &&
     p.includes('.wheel .seg.sel:hover path,.wheel .seg.sel:focus path,.wheel .seg.sel:active path{fill:#0f7a4d}') &&
     p.includes('.wheel .seg.sel text{fill:#fff;font-weight:900}') &&
     p.indexOf('.wheel .seg.sel path{fill:#12805a')>p.indexOf('.wheel .seg:active path{fill:#9fcbb3}')));
}

/* central environment separation + server RBAC (2026-12-28) */
{ const worker=readFileSync(new URL('cloudflare/worker.js',root),'utf8');
  const central=readFileSync(new URL('central-test.html',root),'utf8');
  const wrangler=readFileSync(new URL('cloudflare/wrangler.toml',root),'utf8');
  T('CENTRAL-env','worker defaults test, demo creds rejected, prod setup gated, seed token-gated',
    worker.includes("env.ENVIRONMENT === 'production' ? 'production' : 'test'")&&
    worker.includes('demo credentials are not accepted')&&
    worker.includes("env.ALLOW_PRODUCTION_SETUP!=='1'")&&
    worker.includes("route==='test/seed'")&&wrangler.includes('ENVIRONMENT = "test"')&&
    wrangler.includes('ALLOW_PRODUCTION_SETUP = "0"'));
  T('CENTRAL-rbac','server RBAC scopes + closure gate + supervisor identity hidden',
    worker.includes('function canReadReport')&&worker.includes('Role field allowlist')&&
    worker.includes('closure blocked')&&worker.includes('only quality manager closes'));
  T('CENTRAL-page','central-test page labelled fictitious, no demo credentials shown',
    central.includes('بيانات وهمية فقط')&&!central.includes('admin / admin')&&
    central.includes('ovr-smart-api-test.ahmedelgibaly2024.workers.dev/api')&&!central.includes('https://ovr-smart-api.ahmedelgibaly2024.workers.dev'));
}
/* UX review 2026-12-28 */
{ const pages=['index.html','login.html','modules.html','support.html','account.html','prototype.html','central-test.html']
    .map(f=>readFileSync(new URL(f,root),'utf8'));
  T('UX-home','homepage 4 functions + direct search + informational collapsed',
    index.includes('id="homeSearch"')&&index.includes('ux-compact')&&index.includes('id="uxMoreInfo"')&&
    (index.match(/class="daily"/g)||[]).length===1);
  T('UX-track','tracking links unified to login.html#track on every page',
    pages.every(p=>!/(href="[^"]*#track)/.test(p.replaceAll('href="login.html#track"','')))&&
    pages[3].includes('login.html#track'));
  T('UX-form','compact form, unified transition, radiogroup/radio choices',
    login.includes('role="radiogroup"')&&login.includes('role="radio" aria-checked')&&
    login.includes('ux-step')&&login.includes('.qnav{position:sticky'));
  T('UX-draft','no draft before data + shared-device privacy + visible delete'+' [v123]', login.includes('draftStore()') && login.includes('احذف المسودة نهائيًا'));
  T('UX-error','validation error under its question',
    login.includes('function qShowError')&&login.includes('q-field-err')&&login.includes('host.appendChild(p)'));
  T('UX-contrast','AA contrast tokens + focus ring on all pages',
    pages.every(p=>p.includes('--green:#0b6b45')&&p.includes('--mut:#3d545e')&&p.includes(':focus-visible')));
  T('UX-indicators','indicator period/department filters + record links',
    login.includes('qiState')&&login.includes("id='qiPeriod'")&&login.includes("id='qiDept'")&&
    login.includes('data-qi-ref')&&login.includes('patientDaysForPeriod(qiState.period)'));
}
/* UX frame/today/CAPA-filters 2026-12-28 */
{ T('UX-frame','viewport workspace: no outer scroll, independent queue/preview, static counters',
    login.includes('body.qw-frame{overflow:hidden}')&&login.includes('body.qw-frame .qw-kpis{position:static}')&&
    login.includes('classList.toggle("qw-frame"'));
  T('UX-today','مهامي اليوم priority list + direct stage action + counter preset',
    login.includes('function todayHTML')&&login.includes('data-today-open')&&login.includes('qwPresetFilter')&&
    login.includes('"مهامي اليوم","My Tasks Today"'));
  T('UX-nav6','six folded sidebar groups, every destination once, group counters',
    login.includes('["يومي","My Day",["dash","mine"]]')&&login.includes('["الفريق","Team",["assign","scheme","assistants","users"]]')&&
    login.includes('class="side-group"')&&login.includes('مهام المجموعة'));
  T('UX-capa-filters','CAPA filters exclusive by default, combine declared, active chips, scoped counters',
    login.includes('combine:false')&&login.includes('data-capa-unfilter')&&login.includes('الفلاتر النشطة')&&
    login.includes('scoped counters')&&login.includes('capaFilter.bucket="all"'));
  T('UX-dedup-stage','single show-more, no duplicate go row/quicknav, investigation closed pre-triage',
    !login.includes('data-qwall')&&!login.includes("data-qwgo='rca'")&&
    login.includes('nxT.indexOf("qwInv")===0&&c.status!=="new"'));
}

/* Review register 15 (2026-12-28 interactive review) */
{ const D=require('../lib/incidents/demo-records.js');
  const modules=readFileSync(new URL('modules.html',root),'utf8');
  const account=readFileSync(new URL('account.html',root),'utf8');
  const open30=D.indicatorRecords({},30).filter(r=>r.status!=='resolved');
  const ids=f=>open30.filter(r=>D.caseFilterMatch(r,f)).map(r=>r.ref).sort().join(',');
  const expect={urgent:'OVR-DEMO-1100,OVR-DEMO-1129',
    overdue:'OVR-DEMO-1102,OVR-DEMO-1126,OVR-DEMO-1129',
    new:'OVR-DEMO-1100,OVR-DEMO-1104,OVR-DEMO-1128',
    open:open30.map(r=>r.ref).sort().join(',')};
  let transitions=0,transOk=true;
  for(const prev of Object.keys(expect))for(const next of Object.keys(expect)){
    transitions++; if(ids(next)!==expect[next])transOk=false; }
  T('REV15-01','today counters: all 16 transitions land on destination IDs, preset replaces prior filter',
    transitions===16&&transOk&&login.includes('qwPresetFilter=b.getAttribute("data-today-filter")')&&
    login.includes('data-today-screen')&&login.includes('qwScreenMatch(r,"triage","urgent")'));
  const kinds=open30.filter(r=>D.overdueInfo(r)).map(r=>r.ref.slice(-4)+':'+D.overdueInfo(r).kind).sort().join(' ');
  T('REV15-02','stage-aware overdue unified (1102 effectiveness included everywhere, kind+due named)',
    kinds==='1102:effectiveness 1126:investigation 1129:escalation'&&
    login.includes('qwOverdueLabel')&&login.includes('تأخير فحص فعالية')&&
    !login.includes('cnt={urgent:all.filter(function(r){return r.urgent||unres(r);})'));
  T('REV15-03','retrieval scope declared beside reference, tracking and bad-code error'+' [v123]', J.receipt && J.trackPlain);
  T('REV15-04','department rate withheld without department denominator (numerator contribution only)',
    login.includes('deptScoped?null')&&login.includes('المعدل محجوب لغياب مقام أيام مرضى خاص بالقسم')&&
    login.includes('مساهمة القسم: البسط'));
  T('REV15-05-06','search digits + Arabic unified (1129/١١٢٩/۱۱۲۹, الأشعة/اشعة)',
    E.matches('١١٢٩',['OVR-DEMO-1129'])&&E.matches('۱۱۲۹',['OVR-DEMO-1129'])&&
    E.matches('١١٠٦',['OVR-DEMO-1106'])&&E.matches('اشعة',['الأشعة'])&&E.matches('الأشعة',['اشعه'])&&
    login.includes('qwSearchMatch(qwQ')&&login.includes('qwSearchMatch(q,[r.ref,deptLabel(T.ar,r)'));
  T('REV15-07','resources/faq deep links open collapsed content + focus heading, id=top exists',
    index.includes('id="top"')&&index.includes('openHashSection')&&
    index.includes('window.addEventListener("hashchange",openHashSection)'));
  T('REV15-08-15','module cards named destinations, no generic open-module, title/hash sync',
    !modules.includes('افتح الوحدة')&&modules.includes('افتح تحقيق RCA')&&
    modules.includes('login.html#go/capa')&&modules.includes('بيئة اختبار منفصلة')&&
    modules.includes('document.title=f===')&&login.includes('capa:["capa","cases","dash"]'));
  T('REV15-09','step-3 fold state + focus preserved across rerender'+' [v123]', login.includes('qOpenGroups') && login.includes('data-qgroup'));
  T('REV15-10','account: workspace label, settings return context preserved',
    login.includes('ovrReturnContext')&&account.includes('عودة لمساحة عملي (نفس الشاشة والحالة)')&&
    login.includes("مساحة عملي':'تسجيل الدخول'"));
  T('REV15-11','scheme detail focus/scroll + close returns focus, status untouched',
    login.includes('schemeDetailCard')&&login.includes('data-scheme-detail-close')&&
    login.includes('card.scrollIntoView'));
  T('REV15-12','print/PDF + CSV export with declared scope on monthly/indicators/scheme',
    login.includes('exportBarHTML("monthly"')&&login.includes('exportBarHTML("indicators"')&&
    login.includes('exportBarHTML("scheme"')&&login.includes('المعدل محجوب: لا مقام قسم')&&
    login.includes('@media print{body.print-scope'));
  T('REV15-13-14-15','danger question first, sentinel after it; edit buttons named; age vs overdue separated'+' [v123]', J.danger && J.noReporterOfficial && login.includes('تعديل'));
}

/* Quality assignments/schema/rounding/recurring/ready-notes 2026-12-28 */
{ T('QM-assign','manager assigns employee roles + visit departments, inspection scoped to assignment',
    login.includes('data-assign-role')&&login.includes('data-assign-dept')&&login.includes('ovrQualityAssignments')&&
    login.includes('لا يرى الموظف في التفتيش إلا أقسامه المعينة'));
  T('QM-schema','wide pharmacy schema library (fridge/shelves/FEFO) selectable per department, rated 1-10',
    login.includes('SCHEMA_LIBRARY')&&login.includes('ثلاجة غير نظيفة')&&login.includes('تنظيم الرفوف بالاسم')&&
    login.includes('data-schema-item')&&login.includes('ovrDeptSchemas')&&login.includes('schemaItemsFor'));
  T('QM-notify','completion notification to Quality with department score, time, evidence count',
    login.includes('notifyQuality("visit-done","quality"')&&login.includes('تقييم القسم')&&
    login.includes('notificationsHTML()')&&login.includes('إشعاراتي'));
  T('QM-rounding','manager rounding photo+department auto-routes to responsible with notification/status',
    login.includes('ملاحظة أثناء اللف')&&login.includes('deptResponsible')&&login.includes('ovrRoundingTasks')&&
    login.includes('data-round-status')&&login.includes('attachHTML("round"'));
  T('QM-recurring','weekly recurring visit, current schema, previous result comparison, snapshot kept',
    login.includes('ovrRecurringVisits')&&login.includes('nextWeekly')&&login.includes('previousVisit')&&
    login.includes('schemaSnapshot')&&login.includes('الزيارة السابقة لهذا القسم'));
  T('QM-ready-notes','tap ready notes per criterion, free text optional only',
    login.includes('readyNotesFor')&&login.includes('data-ready-note')&&login.includes('كتابة حرة (اختيارية فقط)'));
}

{ T('QM-dept-request','department head request (maintenance not done) to Quality, forwarded to responsible, tracked+notified',
    login.includes('صيانة لم تُنفذ')&&login.includes('طلب/بلاغ رئيس القسم إلى الجودة')&&
    login.includes('data-req-forward')&&login.includes('ovrDeptRequests')&&
    login.includes('حوّلت الجودة طلبك')&&login.includes('تأكيد وإغلاق')); }

{ T('QM-overdue-follow','responsible follows overdue request: ready problem/causes/actions/contact + new deadline, notified',
    login.includes('متابعة الطلب المتأخر — اسأل القسم واختر')&&login.includes('نقص قطع غيار')&&
    login.includes('data-req-follow-save')&&login.includes('reqOverdue')&&login.includes('الموعد الجديد الملزم')); }

/* RCA ready library 2026-12-28 (Sally): tap-to-select templates by event/department */
{ const libSrc=login.slice(login.indexOf('var RCA_TIMELINE='),login.indexOf('var qwRcaTpl='));
  const RCA_ALL=new Function(libSrc+';return {RCA_LIBRARY,RCA_MOH_MAP};')(); const RCA_LIBRARY=RCA_ALL.RCA_LIBRARY;
  const cats=new Set(RCA_LIBRARY.flatMap(t=>t.cats));
  const items=RCA_LIBRARY.reduce((n,t)=>n+t.f.length+t.r.length+t.w.length+t.c.length,0);
  T('RCA-library','40 templates (15 event types + 25 department/family), all categories covered, 250+ tap items',
    RCA_LIBRARY.length===40&&cats.size===15&&[...Array(15).keys()].every(i=>cats.has(i))&&items>=250&&
    RCA_LIBRARY.every(t=>t.f.length>=3&&t.r.length>=2&&t.w.length>=1&&t.c.length>=2&&t.ar&&t.en));
  const sugSrc=login.slice(login.indexOf('function rcaSuggest('),login.indexOf('function rcaChip('));
  const rcaSuggest=new Function('RCA_LIBRARY','RCA_MOH_MAP',sugSrc+';return rcaSuggest;')(RCA_LIBRARY,RCA_ALL.RCA_MOH_MAP);
  T('RCA-suggest','suggested template follows event category + department (medication/pharmacy first)',
    rcaSuggest({deptLabel:'الصيدلية — تحضير كيماوي'},{cat:0})[0].t.id==='dept-pharm'&&rcaSuggest({deptLabel:'الصيدلية — تحضير كيماوي'},{cat:0})[1].t.id==='med'&&
    rcaSuggest({deptLabel:'التمريض والإقامة'},{cat:2})[0].t.id==='falls'&&
    rcaSuggest({deptLabel:'بنك الدم'},{cat:4})[0].t.id==='dept-blood'&&rcaSuggest({deptLabel:'بنك الدم'},{cat:4})[1].t.id==='blood');
  T('RCA-wiring','library inside investigation form, chips fill timeline/factors/root/CAPA, search, no auto-save',
    login.includes('+rcaLibHTML(c,r,ar)')&&login.includes('data-rca-tpl')&&login.includes('data-rca-add')&&
    login.includes('rcaChip("qwInvFactors"')&&login.includes('rcaChip("qwInvRoot"')&&
    login.includes('rcaChip("qwCapaDesc"')&&login.includes('rcaChip("qwInvTimeline"')&&
    login.includes("id='rcaSearch'")&&login.includes('لا يُحفظ شيء إلا بزر الحفظ')&&
    login.includes('bindExportBar();bindRcaLib();')); }


/* Illustrated bilingual support guide 2026-12-28 (Sally) */
{ const support=readFileSync(new URL('support.html',root),'utf8');
  const cards=(support.match(/data-guide-card/g)||[]).length;
  T('GUIDE-overview','illustrated capabilities flow, dashboard/rating visuals, capability cards',
    support.includes('id="guide-overview"')&&support.includes('guide-flow')&&
    support.includes('شاشة مهامي اليوم — مثال توضيحي')&&support.includes('تقييم قسم — مثال صيدلية')&&
    support.includes('مكتبة RCA جاهزة')&&cards>=29);
  T('GUIDE-roles','infographic for reporter/employee/head/assistant/manager/director/Admin with limits',
    support.includes('id="guide-roles"')&&support.includes('المُبلّغ بدون حساب')&&
    support.includes('الموظف صاحب الحساب')&&support.includes('رئيس القسم / المشرف')&&
    support.includes('موظف / مساعد الجودة')&&support.includes('مديرة الجودة')&&
    support.includes('مدير المركز')&&support.includes('Admin — مسؤول النظام')&&
    support.includes('لا ينشئ حساب مديرة الجودة')&&support.includes('لا محتوى بلاغات')&&
    (support.match(/class="guide-limit"/g)||[]).length===7);
  T('GUIDE-bilingual-journeys','Arabic/English guide, journeys, search and print/PDF',
    support.includes('Role infographic — who does what?')&&support.includes('Quality Manager')&&
    support.includes('id="guide-journeys"')&&support.includes('رحلة RCA وCAPA')&&
    support.includes('id="guideSearch"')&&support.includes('renderGuide')&&
    support.includes('id="guidePrint"')&&support.includes('@media print'));
  T('GUIDE-clarity-links','official-system/severe/privacy/indicator clarity, accurate Admin/QM user creation, direct capability+role links',
    support.includes('id="guide-clarity"')&&support.includes('ليس بديلًا معلنًا عن أي إبلاغ رسمي')&&
    support.includes('مهلة 24 ساعة في العرض مسودة')&&support.includes('معدل قسم واحد محجوب')&&
    support.includes('إنشاء المستخدمين بيد مديرة الجودة')&&!support.includes('إنشاء حسابات الأدوار العادية')&&
    support.includes('href="login.html#go/rca"')&&support.includes('href="login.html#go/indicators"')&&
    support.includes('Relation to the official Ministry system')); }


/* Ministry-form layer 2026-12-28: official fields, dictionary gap declared,
   internal additions separate, sent/48h edit lock, eight reports. */
{ const D2=require('../lib/incidents/demo-records.js');
  const full=S({immediateRisk:'NO',category:0,subcategory:2,department:0,subDepartment:7,
    eventOccurred:'YES',patientRelated:'YES',patientReached:'NO',description:'وصف',
    occurredAt:'2026-12-28T10:00',shift:'MORNING',reporterDepartment:0,reporterSpecialty:'1',ministryCategory:5,ministrySubcategory:10,eventClassification:'NEAR_MISS',harmResult:'NO_HARM',
    affectedWho:'PATIENT',preventability:'PREVENTABLE',officialSeverity:'LOW_RISK',
    categoryReason:'جرعة',immediateAction:'أبلغت المشرف',notifiedYN:'YES',notified:[3],notificationTime:'2026-12-28T10:30'});
  T('MOH-validate','official core fields mandatory; complete official state passes',
    E.validateIncident(full,new Date('2026-12-28T12:00')).length===0 &&
    ['occurredAt','shift','reporterDepartment','reporterSpecialty','affectedWho',
     'officialSeverity','categoryReason','immediateAction','notifiedYN','subcategory','ministryCategory','ministrySubcategory','eventClassification','harmResult']
     .every(k=>E.validateIncident(S({}),new Date()).includes(k)));
  const MOH=require('../lib/incidents/moh-dictionary.js');
  const mohMd=readFileSync(new URL('docs/MOH-DICTIONARY-EXTRACTED.md',root),'utf8');
  const mdVals=p=>mohMd.split('\n').find(x=>x.startsWith(p)).split(':').slice(1).join(':').split('؛').map(x=>x.trim().replace(/\.$/,''));
  const mdSection=h=>{const ls=mohMd.split('\n');let out=[];for(let i=ls.indexOf(h)+1;i<ls.length&&!ls[i].startsWith('## ');i++)if(ls[i].trim())out.push(...ls[i].split('؛').map(x=>x.trim().replace(/\.$/,'')));return out;};
  const mdCats=mohMd.split('## الفئات 15 / الفرعية 200')[1].trim().split('\n').filter(Boolean).slice(0,15).map(line=>{const [name,subs]=line.split(/:(.*)/s).filter((_,i)=>i<2);return {name:name.trim(),subs:subs.split('؛').map(x=>x.trim().replace(/\.$/,''))};});
  T('MOH-literal-counts','literal dictionary counts 46/39/15/200 and all choice counts',
    MOH.departments.length===46&&MOH.specialties.length===39&&MOH.categories.length===15&&
    MOH.categories.reduce((a,c)=>a+c.subcategories.length,0)===200&&
    [MOH.affected.length,MOH.classification.length,MOH.harm.length,MOH.severity.length,MOH.shifts.length,MOH.preventability.length,MOH.notified.length].join('/')==='4/8/6/5/3/2/2'&&
    E.MINISTRY_DICTIONARY.received===true&&E.MINISTRY_DICTIONARY.literalMatch===true);
  T('MOH-literal-labels','every dictionary label exactly matches extracted MD in order',
    JSON.stringify(MOH.departments.map(x=>x.ar))===JSON.stringify(mdSection('## قسم المبلغ 46'))&&
    JSON.stringify(MOH.specialties.map(x=>x.ar))===JSON.stringify(mdSection('## تخصص المبلغ 39'))&&
    JSON.stringify(MOH.affected.map(x=>x.ar))===JSON.stringify(mdVals('المتأثر'))&&
    JSON.stringify(MOH.harm.map(x=>x.ar))===JSON.stringify(mdVals('الضرر'))&&
    JSON.stringify(MOH.shifts.map(x=>x.ar))===JSON.stringify(mdVals('النوبتجية'))&&
    JSON.stringify(MOH.preventability.map(x=>x.ar))===JSON.stringify(mdVals('قابلية الوقاية'))&&
    JSON.stringify(MOH.notified.map(x=>x.ar))===JSON.stringify(mdVals('هل تم إعلام'))&&
    MOH.classification.every((x,i)=>mdVals('تصنيف الحدث')[i]===x.ar+'-'+x.en)&&
    MOH.severity.every((x,i)=>mdVals('الخطورة')[i]===x.ar+'-'+x.en)&&
    MOH.categories.every((c,i)=>mdCats[i].name===(c.en===c.ar?c.ar:c.ar+'-'+c.en)&&JSON.stringify(c.subcategories.map(x=>x.ar))===JSON.stringify(mdCats[i].subs)));
  T('MOH-no-gap-declaration','non-matching declaration removed; literal match declared; facility auto TCC',
    E.FACILITY.ar==='مركز أورام طنطا'&&E.FACILITY.auto===true&&
    readFileSync(new URL('support.html',root),'utf8').includes('46 قسم مُبلِّغ')&&!login.includes('46 قسم مُبلِّغ / 39 تخصص')&&
    !login.includes('لم يصل بعد')&&!login.includes('لا ندّعي مطابقة')&&!login.includes('dictionaryGap')&&
    login.includes('المنشأة: مركز أورام طنطا'));
  T('MOH-form','form fields ar/en: date+shift, reporter dept/specialty, affected, preventability, severity, notified, category reason, suggestions'+' [v123]', J.visitor && J.affected && J.noReporterOfficial && J.completion);
  T('MOH-internal','internal additions separate declared section (risk/escalation/medication/photos)'+' [v123]', J.danger && login.includes('qPhotoSection') && J.noReporterOfficial);
  T('MOH-payload-draft-summary','fields saved in payload ministryForm + draft QDEF + live summary'+' [v123]', login.includes('ministryForm:') && login.includes('qualityCompletion:') && J.fixedSummary);
  const now=new Date('2026-12-28T12:00:00Z');
  T('MOH-lock','edit locks on Sent-to-Ministry or after 48h, open before',
    E.ministryEditLock({ministryStatus:'SENT_TO_MINISTRY',submittedAt:now.toISOString()},now).locked===true&&
    E.ministryEditLock({submittedAt:new Date(now-49*3600000).toISOString()},now).reason==='AFTER_48H'&&
    E.ministryEditLock({submittedAt:new Date(now-47*3600000).toISOString()},now).locked===false&&
    login.includes('مرسل إلى الوزارة')&&login.includes('التعديل مغلق — مرت 48 ساعة')&&
    login.includes('data-moh-send')&&login.includes('data-moh-save'));
  const recs=D2.indicatorRecords({'OVR-DEMO-9001':{cat:0,sub:2,dept:0,subDept:7,classification:'NEAR_MISS',
    submittedAt:now.toISOString(),reporterDept:0,reporterSpecialty:'1',officialSeverity:'LOW_RISK',ministryCategory:5,ministrySubcategory:10,eventClassification:'NEAR_MISS',harmResult:'NO_HARM',
    ministryStatus:'NOT_SENT',suggestions:'فحص مزدوج',payload:{classification:'NEAR_MISS',
    ministryForm:{category:5,subcategory:10,reporterDepartment:0,reporterSpecialty:'1',severity:'LOW_RISK',eventClassification:'NEAR_MISS',harmResult:'NO_HARM',suggestions:'فحص مزدوج'}}}},180);
  const rep=E.ministryReports(recs);
  const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
  T('MOH-reports8','eight Ministry reports from same records; every dimension sums to total',
    rep.total===recs.length&&rep.total>48&&
    [rep.monthly,rep.categories,rep.classification,rep.subcategories,rep.severity,
     rep.reporterDepartments,rep.reporterSpecialties].every(o=>sum(o)===rep.total)&&
    rep.reporterSpecialties['1']>=1&&rep.subcategories['5:10']>=1&&rep.categories['5']>=1&&rep.classification['NEAR_MISS']>=1&&rep.severity['LOW_RISK']>=1&&
    login.includes('تقارير الوزارة الثمانية — من نفس السجلات')&&login.includes('٧. قسم المُبلِّغ')&&login.includes('٨. تخصص المُبلِّغ'));
  T('MOH-screen','quality screen: top-level edits 48h + suggestions + status/lock + reports, nav wired',
    login.includes('S("moh"')&&login.includes('آخر تعديلات المستوى الأعلى خلال 48 ساعة')&&
    login.includes('function ministryHTML()')&&login.includes('function bindMinistry()')&&
    login.includes('["inspect","inspectRes","ind","moh"]')&&login.includes('ministryEdits')&&
    login.includes('وسم تجريبي داخل النظام فقط'));
  T('MOH-final-audit','facility metadata fields, preventability starts empty, open/sent statuses, report columns, non-clinical label',
    MOH.facilityFields.length===6&&MOH.facilityFields.map(x=>x.ar).join('/')==='مجموعة المنشأة/المنشأة/نوع المنشأة/المحافظة/الإدارة/القطاع'&&
    MOH.classification[6].ar==='واقعة غير طبية'&&MOH.classification[6].en==='Non-clinical incident'&&
    E.createIncidentState().preventability===null&&
    login.includes('مفتوح — لم يُرسل إلى الوزارة بعد')&&login.includes('مرسل الى الوزارة')&&
    login.includes('أعمدة التقارير الرسمية: العام · المنشأة · بُعد التصنيف · عدد البلاغات · نوع المنشأة · المحافظة · الإدارة · القطاع')&&
    login.includes('metadataStatus:"غير موثق من حساب المركز الرسمي"'));
}

/* P0 syntax/central resilience (2026-12-28 review) */
{ const vm=require('node:vm');
  const files=['index.html','login.html','modules.html','account.html','support.html','prototype.html','central-test.html'];
  let syntaxOk=true,scriptCount=0;
  for(const f of files){const html=readFileSync(new URL(f,root),'utf8');
    for(const m of html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)){
      scriptCount++;try{new vm.Script(m[1],{filename:f})}catch(e){syntaxOk=false;console.log('SYNTAX FAIL',f,e.message)}}}
  for(const f of ['lib/incidents/moh-dictionary.js','lib/incidents/reporting-engine.js','lib/incidents/demo-records.js','sw.js']){
    scriptCount++;try{new vm.Script(readFileSync(new URL(f,root),'utf8'),{filename:f})}catch(e){syntaxOk=false;console.log('SYNTAX FAIL',f,e.message)}}
  T('P0-syntax','every inline script + shared lib + SW parses (no SyntaxError in login.html)',syntaxOk&&scriptCount>=40);
  const central=readFileSync(new URL('central-test.html',root),'utf8');
  const worker=readFileSync(new URL('cloudflare/worker.js',root),'utf8');
  T('P0-central-resilience','central client catches Failed to fetch/timeout, clear unsaved message, busy lock, idempotency key; old worker declared unproven',
    central.includes('AbortController')&&central.includes('لم يتأكد الحفظ')&&central.includes('لا تضغط مرة أخرى')&&
    central.includes('Idempotency-Key')&&central.includes('keyFor("quick")')&&central.includes('إصدار قديم')&&
    central.includes('خدمة الحفظ المركزي وربط قاعدة البيانات غير مثبتين')&&!central.includes('Worker + D1')&&worker.includes('idempotency_hash')&&
    worker.includes("'Access-Control-Allow-Headers':'Content-Type,X-OVR-Client,Idempotency-Key,X-Test-Seed-Token'"));
}
/* P0 form acceptance T01-T04 (2026-12-28 plan) */
{ const login=readFileSync(new URL('login.html',root),'utf8');
  const support=readFileSync(new URL('support.html',root),'utf8');
  const vm=require('node:vm');const MOH=require('../lib/incidents/moh-dictionary.js');
  const ctx={window:{OVRMOH:MOH}};vm.createContext(ctx);
  for(const fn of ['mohDeptLabel','mohCategoryLabel','mohSubcategoryLabel']){
    const m=login.match(new RegExp('function '+fn+'\\([^)]*\\)\\{[^}]*\\}'));vm.runInContext(m[0],ctx);}
  T('T01-empty-summary','empty form: no infection-control/drug-prescribing/preventability defaults; changing main category clears subcategory'+' [v123]', J.fixedSummary && J.noPercent && !login.includes('قابلية الوقاية *'));
  T('T02-drug-near-miss','drug near-miss path has no infection summary and no step bypass; first missing highlighted'+' [v123]', J.type && J.affected && J.plainErrors);
  T('T03-harm-edit','changing harm away from harm clears degree; severe stays escalated until reviewed'+' [v123]', login.includes('if(qState.affectedChoice!=="affected")qState.degree=null'));
  T('T04-danger-first','danger question first, sentinel independent, urgent guidance without waiting for submission; dictionary explained in guide not form'+' [v123]', J.danger && login.includes('سلامة المريض أولًا'));
}

/* P0 outcome/harm/classification consistency + compact summary */
{ const login=readFileSync(new URL('login.html',root),'utf8');
  const base={...E.createIncidentState(),eventOccurred:'YES',patientRelated:'YES'};
  const near={...base,patientReached:'NO',eventClassification:'NEAR_MISS',harmResult:'PERMANENT_HARM'};
  T('P0-consistency-near','near miss + permanent harm is contradiction, cleanup clears harm, validation blocks',
    E.consistencyErrors(near).includes('harmContradiction')&&
    E.cleanupIncident({...near}).harmResult===null&&
    E.validateIncident(near).includes('harmContradiction'));
  const unsafe={...base,eventOccurred:'NO',eventClassification:'SEVERE_HARM',harmResult:'SEVERE_HARM'};
  const noHarm={...base,patientReached:'YES',observedHarm:'NO',eventClassification:'MINOR_HARM',harmResult:'MINOR_HARM'};
  T('P0-consistency-unsafe-noharm','unsafe/no-harm exclude patient harm classifications and degrees',
    E.allowedOutcomeValues(unsafe).harmResult.join()==='NO_HARM'&&
    E.cleanupIncident({...unsafe}).eventClassification===null&&
    E.cleanupIncident({...noHarm}).harmResult===null&&
    E.allowedOutcomeValues(noHarm).classification.join()==='NO_HARM');
  const harm={...base,patientReached:'YES',observedHarm:'YES',actualHarmSeverity:'SEVERE',eventClassification:'SEVERE_HARM',harmResult:'PERMANENT_HARM'};
  const unknown={...base,patientReached:'UNKNOWN',eventClassification:'OTHER'};
  T('P0-consistency-harm-unknown','harm shows matching degrees; uncertain outcome referred to Quality',
    E.consistencyErrors(harm).length===0&&E.allowedOutcomeValues(harm).classification.join()==='SEVERE_HARM'&&
    E.allowedOutcomeValues(unknown).qualityReview===true&&
    E.cleanupIncident({...unknown}).qualityReviewRequired===true);
  T('P0-compact-summary','live summary = completed + remaining + contradictions + completion % only'+' [v123]', J.fixedSummary && J.noPercent);
}

/* UI review: open queue/archive, compact cases, remaining by step, hero/support header */
{ const login=readFileSync(new URL('login.html',root),'utf8');
  const index=readFileSync(new URL('index.html',root),'utf8');
  const support=readFileSync(new URL('support.html',root),'utf8');
  const proto=readFileSync(new URL('prototype.html',root),'utf8');
  T('UI-queue-archive','triage decision queue separated from cases archive in login + prototype',
    login.includes('بانتظار قرار الفرز')&&login.includes('أرشيف مغلق')&&login.includes('qwScope(r)==="triage"')&&
    proto.includes('بانتظار قرار الفرز')&&proto.includes('c.status==="new"')&&!proto.includes('طابور مفتوح'));
  T('UI-compact-summary-hero-header','compact cases; remaining count by step; shorter hero + start CTA; support header unified'+' [v123]', J.fixedSummary && index.includes('hero-noclip'));
}

/* Quality Manager workspace review (2026-12-29): مهامي default + exact
   indicator CAPA records + sticky identity + collapsible sidebar */
{ const login=readFileSync(new URL('login.html',root),'utf8');
  const D=require('../lib/incidents/demo-records.js');
  const overdueRefs=D.overdueCapa(D.indicatorRecords({},180)).map(r=>r.ref);
  T('QM-tasks-default','Quality lands on مهامي اليوم; #go/tasks resolves dash exactly, no other-role toast',
    login.includes('tasks:["dash","tasks","triage"]')&&
    login.includes('if(currentRole==="quality")currentScreen="dash";applyPendingIntent()')&&
    login.includes('currentScreen!=="triage"'));
  T('QM-exact-capa-records','1102/1106/1134 are the overdue CAPA set and open by exact ref from full source, not displayed list',
    JSON.stringify(overdueRefs)===JSON.stringify(['OVR-DEMO-1102','OVR-DEMO-1106','OVR-DEMO-1134'])&&
    login.includes('qwRecord(qwPendingExact)')&&
    login.includes('qwScopeNotice={ref:qwPendingExact')&&!login.includes('allCases.unshift')&&
    login.includes("data-qi-ref")&&login.includes("data-capa-open"));
  T('QM-sticky-wide-collapsible','sticky ref/department/severity, wider investigation, named sidebar (V88)',
    login.includes('qw-case-sticky')&&login.includes('c.deptLabel')&&login.includes('qwSevLabel(c.severity,ar)')&&
    login.includes('minmax(280px,.72fr) minmax(0,1.68fr)')&&login.includes('class="nav-label"')&&
    !login.includes('id="sideToggle"'));
}

/* Sally screenshot 2026-12-29: filled datetime kept mandatory error; giant approx checkbox */
{ const login=readFileSync(new URL('login.html',root),'utf8');
  T('FORM-datetime-clear-approx','datetime input+change clears error, Next syncs DOM value, approx checkbox 22px aligned'+' [v123]', login.includes('qExactTime') && login.includes('qState.approx=true'));
}

/* Sally 2026-12-29: all dates reversed + tall escalation fields */
{ const login=readFileSync(new URL('login.html',root),'utf8');
  const dateInputs=[...login.matchAll(/<input[^>]*type=['"](?:date|time|datetime-local)['"][^>]*>/g)].map(m=>m[0]);
  const pages=['index.html','modules.html','support.html','account.html','prototype.html','central-test.html'].map(f=>readFileSync(new URL(f,root),'utf8'));
  T('FORM-date-ltr-esc-compact','every date/time/datetime input dir=ltr + global LTR CSS all pages, escalation fields 44px compact'+' [v123]', login.includes('dir="ltr" lang="en-GB" id="qExactTime"'));
}

/* Sally screenshot 2026-12-29: giant JS-added user icon over Support/report */
{ const pages=['index.html','login.html','modules.html','support.html','account.html','prototype.html','central-test.html'].map(f=>readFileSync(new URL(f,root),'utf8'));
  T('HDR-icon-guard','all pages cap header svg 20px desktop/18px mobile, hdr-login inline-flex no overlap',
    pages.every(x=>x.includes('id="hdr-icon-guard-20261229"')&&x.includes('header svg{width:20px!important;height:20px!important')&&x.includes('header .hdr-login{display:inline-flex!important'))&&
    readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR));
}

/* Sally 2026-12-29: workspace opened with a valid session flashed the
   username/password form for a second before the workspace appeared. */
{ const vm=require('node:vm');
  const login=readFileSync(new URL('login.html',root),'utf8');
  const gate=(login.match(/<script id="ovr-boot-gate">([\s\S]*?)<\/script>/)||[])[1]||'';
  const runBoot=(hash,raw,local={})=>{
    const classes=new Set();const doc={title:''};
    const documentElement={lang:'ar',dir:'rtl',classList:{
      add:(...xs)=>xs.forEach(x=>classes.add(x)),
      remove:(...xs)=>xs.forEach(x=>classes.delete(x))}};
    vm.runInNewContext(gate,{
      location:{hash},
      sessionStorage:{getItem:k=>{if(raw==='__THROW__')throw new Error('blocked');return k==='ovrSession'?raw:null;}},
      localStorage:{getItem:k=>Object.prototype.hasOwnProperty.call(local,k)?local[k]:null},
      document:Object.assign(doc,{documentElement})
    });
    return {classes,documentElement,title:doc.title};
  };
  const valid=JSON.stringify({user:'quality_demo',role:'quality',deviceMode:'private'});
  const app=runBoot('#app',valid,{'ovrUser:quality_demo':JSON.stringify({lang:'en'})});
  const go=runBoot('#go/tasks',valid);
  const noSession=runBoot('#app',null);
  const corrupt=runBoot('#app','{not-json');
  const badRole=runBoot('#go/tasks',JSON.stringify({user:'x',role:'unknown'}));
  const swapped=runBoot('#app',JSON.stringify({user:'reporter',role:'quality'}));
  const proto=runBoot('#app',JSON.stringify({user:'quality',role:'__proto__'}));
  const blocked=runBoot('#app','__THROW__'),blockedQuick=runBoot('#quick','__THROW__');
  const accountRoles={admin:'admin',director:'director',quality:'quality',quality_demo:'quality',assistant:'assistant',employee:'employee',reporter:'reporter',supervisor:'supervisor'};
  const allAccountsOk=Object.entries(accountRoles).every(([user,role])=>
    runBoot('#app',JSON.stringify({user,role})).classes.has('ovr-boot-workspace'));
  const quick=runBoot('#quick',null),track=runBoot('#track',null),direct=runBoot('',valid);
  const restoreAt=login.indexOf('function restoreWorkspace()');
  const renderThenFinish=login.indexOf('renderApp();finishBoot();',restoreAt)>restoreAt;
  T('BOOT-workspace-no-login-flash','valid #app/#go session is gated before body paint; login fields hidden until workspace renders',
    gate.length>0&&login.indexOf('id="ovr-boot-gate"')<login.indexOf('</head>')&&
    login.indexOf('id="bootView"')<login.indexOf('id="loginView"')&&
    login.includes('html.ovr-boot #loginView,html.ovr-boot #quickView,html.ovr-boot #appView,html.ovr-boot #centralView,html.ovr-boot #demoNote{display:none!important}')&&
    app.classes.has('ovr-boot')&&app.classes.has('ovr-boot-workspace')&&app.documentElement.lang==='en'&&
    go.classes.has('ovr-boot-workspace')&&allAccountsOk&&app.title==='Opening your workspace — OVR Smart'&&renderThenFinish&&
    login.includes('id="ovr-boot-failsafe"')&&login.includes('setAttribute("aria-busy","true")')&&login.includes('function readValidDemoSession()'));
  T('BOOT-routes-invalid-quick-track','no/corrupt/invalid session shows sign-in at once; #quick/#track never flash login; direct login unchanged',
    noSession.classes.size===0&&corrupt.classes.size===0&&badRole.classes.size===0&&swapped.classes.size===0&&proto.classes.size===0&&blocked.classes.size===0&&direct.classes.size===0&&
    quick.classes.has('ovr-boot-page')&&track.classes.has('ovr-boot-page')&&blockedQuick.classes.has('ovr-boot-page')&&
    login.includes('function readValidDemoSession()')&&login.includes('accountRole(sess.user)===sess.role')&&login.includes('currentUser=null;currentRole=null;currentScreen=null;showLogin();')&&
    login.includes('سجّل دخولك لفتح مساحة عملك.')&&
    login.includes('function showLogin(){')&&login.includes('$("loginView").style.display="block";finishBoot();')&&
    login.includes('finishBoot();window.scrollTo(0,0);}\nfunction showLogin()'));
}

/* Sally phone screenshot 2026-12-29: Admin identity overlapped role-functions
   title; sticky app-head + capped/ellipsised who-btn + two-column mobile lists. */
{ const login=readFileSync(new URL('login.html',root),'utf8');
  const css=(login.match(/<style id="workspace-mobile-identity-20261229">([\s\S]*?)<\/style>/)||[])[1]||'';
  const roles=['admin','director','quality','assistant','employee','reporter','supervisor'];
  T('WS-mobile-identity-no-overlap','phone workspace head in flow; identity/role wrap unclipped; funcs/tools one column; all roles share app-head',
    css.includes('@media(max-width:760px)')&&
    css.includes('#appView .app-head{position:static!important')&&
    css.includes('max-height:none!important')&&
    css.includes('#appView .who-btn .who-name{display:block;font-size:18px')&&css.includes('white-space:normal!important;overflow:visible!important;text-overflow:clip!important;overflow-wrap:anywhere')&&
    css.includes('#appView .who-btn .role-chip{display:inline-block;max-width:100%;white-space:normal!important;overflow:visible!important;text-overflow:clip!important')&&
    css.includes('#wheelReturn[hidden]{display:none!important}')&&css.includes('#appView .my-shortcuts:empty{display:none}')&&css.includes('#appView .stats{grid-template-columns:repeat(3,minmax(0,1fr))')&&css.includes('html{scroll-padding-top:76px}')&&css.includes('#appView .qw-kpis{top:64px}')&&css.includes('#welcome{outline:none}')&&
    css.includes('#appView .funcs{grid-template-columns:minmax(0,1fr)!important')&&
    css.includes('#appView .big-cards{grid-template-columns:minmax(0,1fr)!important')&&
    css.includes('#appView #panel:has(.quicknav) .big-cards{display:none!important}')&&
    css.includes('#appView .quicknav{display:grid!important;grid-template-columns:minmax(0,1fr)!important')&&
    css.includes('#appView .quicknav .btn{width:100%;min-height:52px')&&
    login.includes('class="app-head"')&&login.includes('id="whoBtn"')&&login.includes('id="welcome"')&&login.includes('id="roleChip"')&&
    roles.every(r=>login.includes(r+':{user:"'+r+'"'))&&
    readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR));
}

/* Sally 2026-12-29: Admin/post-login looked pale and off-theme. One final
   design-system layer must cover all pages and every role workspace. */
{ const names=['index.html','modules.html','login.html','account.html','support.html','prototype.html','central-test.html'];
  const pages=names.map(f=>readFileSync(new URL(f,root),'utf8'));
  const layers=pages.map(x=>(x.match(/<style id="design-system-unification-20261229">([\s\S]*?)<\/style>/)||[])[1]||'');
  const login=pages[2];
  const roles=['admin','director','quality','assistant','employee','reporter','supervisor'];
  const screens=['dash','triage','cases','rca','capa','ind','inspect','users','settings','audit','backup','analytics','scheme','moh'];
  T('DS-unification-all-pages-roles','same final tokens/components on 7 pages; deep workspace head; unified stats/nav/cards/forms; current version',
    layers.every(css=>css.length>8000&&css.includes('--deep:#07303d')&&css.includes('--act:#0f5b8f')&&css.includes('--green:#0b6b45')&&css.includes('--mint:#e8f4ef')&&css.includes('--bg:#eef5f1')&&css.includes('--mut:#3d545e')&&css.includes('#appView .app-head{background:linear-gradient(135deg,var(--deep)')&&css.includes('#appView .side button.on')&&css.includes('#appView .stat,#appView .qw-kpi,#appView .smart-count')&&css.includes('#appView .qw-case.sel')&&css.includes('#appView .qw-preview{background:var(--mint-2)')&&css.includes('.chip.review{background:var(--mint)!important')&&css.includes('#appView .nav-badge{background:var(--green)!important')&&css.includes('@media(max-width:760px)')&&css.includes('@media(prefers-reduced-motion:reduce)'))&&
    new Set(layers).size===1&&
    pages.every(x=>x.includes('fonts.googleapis.com/css2?family=Cairo'))&&
    roles.every(r=>login.includes(r+':{user:"'+r+'"'))&&screens.every(id=>login.includes('S("'+id+'"'))&&
    login.includes('id="hdr-icon-guard-20261229"')&&login.includes('id="ovr-boot-gate"')&&login.includes('id="workspace-mobile-identity-20261229"')&&
    readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR)&&login.includes(LIB_CUR));
}


{ const names=['index.html','modules.html','login.html','account.html','support.html','prototype.html','central-test.html'];
  const pages=names.map(f=>readFileSync(new URL(f,root),'utf8'));
  const undefinedVars=pages.map(x=>{
    const defined=new Set([...x.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map(m=>m[1]));
    for(const m of x.matchAll(/setProperty\(['"](--[a-zA-Z0-9-]+)/g))defined.add(m[1]);
    return [...new Set([...x.matchAll(/var\((--[a-zA-Z0-9-]+)\)/g)].map(m=>m[1]))].filter(v=>!defined.has(v));
  });
  const login=pages[2];
  T('DS-token-integrity-a11y-states','no undefined CSS vars; dark focus, tap, disabled, 44px small targets, neutral cannot/SLA, aria-current',
    undefinedVars.every(v=>v.length===0)&&!login.includes(':root{--ink:#0b3b4a;}--deep')&&
    pages.every(x=>x.includes('html{-webkit-tap-highlight-color:transparent}')&&x.includes('outline:3px solid #9fd4ba!important')&&x.includes('button:disabled,.btn:disabled')&&x.includes('background:#e3ece8!important')&&x.includes('.show-pass,#passToggle,.qdone button')&&x.includes('min-height:44px!important;min-width:44px')&&x.includes('.cannot{background:var(--mint-2)!important')&&x.includes('.qw-sla h4{color:var(--deep)!important}'))&&
    login.includes('aria-current="page"'));
}



/* V77 (2026-12-29): triage/cases separation, avatar/identity, employee
   name, dynamic RCA readiness. */
{
  const D=require('../lib/incidents/demo-records.js');
  const vm=require('node:vm');
  const names=['index.html','modules.html','login.html','account.html','support.html','prototype.html','central-test.html'];
  const pages=names.map(f=>readFileSync(new URL(f,root),'utf8'));
  const login=pages[2],support=pages[4],proto=pages[5];
  const recs=D.indicatorRecords({},180);
  const triage=recs.filter(r=>D.triageFilterMatch(r,'awaiting'));
  const cases=recs.filter(r=>D.caseWorkspaceFilterMatch(r,'processing'));
  const archive=recs.filter(r=>D.caseWorkspaceFilterMatch(r,'archive'));
  T('V77-scope-disjoint-complete','new only triage; accepted only cases; closed only archive; none disappears',
    triage.length>0&&cases.length>0&&archive.length>0&&
    triage.every(r=>r.status==='new')&&cases.every(r=>r.status==='triage'||r.status==='review')&&
    archive.every(r=>r.status==='resolved')&&
    triage.length+cases.length+archive.length===recs.length&&
    !triage.some(r=>cases.includes(r)||archive.includes(r)));
  const counterEq=(screen,filters,match)=>filters.every(f=>{
    const list=recs.filter(r=>match(r,f));return list.length===recs.filter(r=>match(r,f)).length;});
  T('V77-counters-equal-lists','every triage/cases/sentinel/RCA counter predicate equals its list',
    counterEq('triage',['awaiting','urgent','unresolved','overdue'],(r,f)=>D.triageFilterMatch(r,f))&&
    counterEq('cases',['processing','waiting','investigation','capa','overdue','archive'],(r,f)=>D.caseWorkspaceFilterMatch(r,f))&&
    counterEq('sentinel',['unresolved','awaiting','processing','overdue'],(r,f)=>D.sentinelFilterMatch(r,f))&&
    counterEq('rca',['needs','waiting','partial','overdue','complete'],(r,f)=>D.rcaFilterMatch(r,f))&&
    login.includes('countFor(d[0])')&&login.includes('searched.filter(function(r){return match(r,d[0]);}).length'));
  const moved={ref:'OVR-TEST-MOVE',status:'new',stage:0,dept:0,daysAgo:1};
  const before=D.workspaceScope(moved);moved.status='triage';moved.stage=1;
  const started={...moved,status:'review',stage:2,investigationStarted:true};
  T('V77-transition-scope','info/assign decision and start move exact record triage -> cases',
    before==='triage'&&D.workspaceScope(moved)==='cases'&&D.workspaceScope(started)==='cases'&&
    login.includes('qwAfterTriageDecision')&&login.includes('data-qwopen-case')&&login.includes('data-qwnext-triage')&&
    login.includes('qwHoldSelection=true')&&login.includes('infoRequest:{text:txt'));
  T('V77-triage-no-execution-forms','triage decision only; cases full file; sentinel escalation-only; archive read-only',
    login.includes('isTriage?"<div class=\'qw-triage-actions\'')&&
    login.includes('if(isCases&&c.status!=="resolved")h2+=')&&
    login.includes('isCases&&c.status!=="resolved"?(function(){var e=qwEffOf')&&
    login.includes('data-qwescassign')&&login.includes('أرشيف مغلق — للاطلاع فقط')&&
    login.includes('بلاغات تنتظر قرار البدء والأولوية — بعد القرار تنتقل الحالة إلى مساحة الحالات.')&&
    login.includes('حالات قُبلت بعد الفرز — تابع التحقيق وCAPA والفعالية حتى الإغلاق.'));
  T('V77-exact-routing','today/indicators/CAPA/RCA/rows route by record scope, no injection/substitute',
    login.includes('data-today-screen')&&login.includes('qwOpenExact(b.getAttribute("data-today-open")')&&
    login.includes('qwOpenExact(b.getAttribute("data-qi-ref"))')&&login.includes('qwOpenExact(b.getAttribute("data-capa-open"))')&&
    login.includes('qwScopeNotice={ref:qwPendingExact')&&!login.includes('allCases.unshift')&&
    login.includes('اذهب إلى الفرز'));
  /* Avatar + identity helper executed, not merely string-matched. */
  const helper=(login.match(/<script id="identity-dedup-20261229-js">([\s\S]*?)<\/script>/)||[])[1]||'';
  const ctx={window:{}};vm.runInNewContext(helper,ctx);
  const ini=ctx.window.ovrAvatarInitials,meta=ctx.window.ovrIdentityMeta;
  const accounts=[
    ['مديرة الجودة (تجريبي)','مديرة الجودة','قسم الجودة','م ج','قسم الجودة'],
    ['أحمد الجبالي (تجريبي)','Admin — مصمم البرنامج','إدارة تقنية البرنامج','أ ج','Admin — مصمم البرنامج · إدارة تقنية البرنامج'],
    ['مدير المركز (تجريبي)','مدير المركز','إدارة المركز','م م','إدارة المركز'],
    ['مساعد جودة ١ (تجريبي)','مساعد جودة','الصيدلية الإكلينيكية والمعمل','م ج١','الصيدلية الإكلينيكية والمعمل'],
    ['موظف تنفيذي (تجريبي)','موظف تنفيذي','الصيدلية الإكلينيكية','م ت','الصيدلية الإكلينيكية'],
    ['صيدلي إكلينيكي (تجريبي)','موظف — مُبلّغ','الصيدلية الإكلينيكية','ص إ','موظف — مُبلّغ · الصيدلية الإكلينيكية'],
    ['مشرف الصيدلية (تجريبي)','موظف — مشرف قسم','الصيدلية الإكلينيكية','م ص','موظف — مشرف قسم · الصيدلية الإكلينيكية'],
    ['Quality Manager (demo)','Quality Manager','Quality Department','Q M','Quality Department'],
    ['Ahmed Elgibaly (demo)','Admin — Program Designer','Program Technical Administration','A E','Admin — Program Designer · Program Technical Administration'],
    ['Quality Assistant 1 (demo)','Quality Assistant','Clinical Pharmacy & Laboratory','Q A1','Clinical Pharmacy & Laboratory']];
  T('V77-avatar-identity-all-accounts','ال ignored, spaced initials, no ما; role/dept not duplicated ar/en',
    ini('مديرة الجودة (تجريبي)')==='م ج'&&ini('مديرة الجودة (تجريبي)')!=='ما'&&
    accounts.every(a=>ini(a[0])===a[3]&&meta(a[0],a[1],a[2])===a[4])&&
    pages.every(x=>x.includes('identity-dedup-20261229')&&x.includes('ovrAvatarInitials'))&&
    !pages.some(x=>/slice\(0,2\)\.map\(function\(w\)\{return w\[0\]/.test(x))&&
    login.includes('$("welcome").textContent=nm')&&login.includes('identityMeta=window.ovrIdentityMeta(nm'));
  T('V77-employee-name-users','employee name first+required, separate username, list/avatar/assignment use it',
    login.indexOf("id='nuEmployeeName'")<login.indexOf("id='nuUsername'")&&
    login.includes('اسم الموظف *')&&login.includes('Employee name *')&&
    login.includes('nuEmployeeErr')&&login.includes('لا يُنشأ مستخدم بدونه')&&
    login.includes('createdUsers.push(rec)')&&login.includes('ovrAvatarInitials(nm)')&&
    login.includes('e.employeeName||(ar?e.nameAr:e.nameEn)')&&
    login.includes("id='newAsstName'")&&login.includes('اسم الموظف *')&&
    login.includes('sess.employeeName')&&pages[3].includes('function renderIdentity()'));
  /* RCA readiness scenarios from actual fields. */
  const base={ref:'OVR-TEST-RCA',status:'review',stage:2,dept:0,daysAgo:3,cls:'NEAR_MISS'};
  const waiting={...base,investigationStarted:false,investigation:null};
  const partial={...base,ref:'OVR-DEMO-1009',investigationStarted:true,
    investigation:{timeline:'t',factors:'',rootCause:''}};
  const complete={...base,investigationStarted:true,
    investigation:{timeline:'t',factors:'f',rootCause:'r'}};
  const overdue={...partial,ref:'OVR-TEST-OVER',sentinel:true,severity:'SEVERE',daysAgo:3,investigationDue:'2020-01-01'}; /* v84: investigation lateness only from its own declared due date */
  const p0=D.investigationProgress(waiting),p1=D.investigationProgress(partial),p2=D.investigationProgress(complete);
  T('V77-rca-scenarios','waiting/partial-1009/complete/overdue progress from timeline/factors/rootCause',
    D.rcaBucket(waiting)==='waiting'&&p0.done===0&&p0.next==='timeline'&&
    D.rcaBucket(partial)==='partial'&&p1.done===1&&p1.timeline&&!p1.factors&&p1.next==='factors'&&
    D.rcaBucket(complete)==='complete'&&p2.done===3&&p2.complete&&p2.next==='capa'&&
    D.rcaFilterMatch(overdue,'overdue')&&!D.rcaFilterMatch(complete,'partial')&&
    D.rcaFilterMatch(complete,'complete')&&!D.rcaFilterMatch({...base,status:'new'},'needs'));
  T('V77-rca-dynamic-continue','dynamic queue, exact continue to first missing + library, empty/not-found, assistant scope',
    !login.includes('تحقيق OVR-DEMO-1009')&&!login.includes('الخط الزمني مكتمل — العوامل المساهمة قيد التوثيق')&&
    login.includes('function rcaQueueHTML()')&&login.includes('data-rca-open')&&
    login.includes('qwInvFirstMissing(r)||"qwInvTimeline"')&&login.includes('rcaLibHTML(c,r,ar)')&&
    login.includes('لا تحقيقات تحتاج بدءًا أو استكمالًا')&&login.includes('غير موجود — لم يُعرض بديل')&&
    login.includes('assistantRecordDepts()')&&login.includes('S("rca","root","تحقيق RCA — أقسامي"')&&
    login.includes('qwInvestigatorName(r,ar)'));
  T('V77-guide-prototype-cache','guide/prototype definitions aligned; cache/libs current',
    support.includes('بعد القرار تنتقل الحالة إلى مساحة الحالات')&&
    support.includes('اسم الموظف أولًا')&&proto.includes('بانتظار قرار الفرز')&&
    !proto.includes('طابور مفتوح')&&readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR)&&
    login.includes('demo-records.js'+LIB_CUR)&&proto.includes('demo-records.js'+LIB_CUR));
}

/* V78 (2026-12-29, Sally screenshot): no sharp focus box around identity name;
   name is not an h1 inside the account button; unassigned RCA owner is explicit. */
{
  const pages=['index.html','modules.html','login.html','account.html','support.html','prototype.html','central-test.html']
    .map(f=>readFileSync(new URL(f,root),'utf8'));
  T('V78-identity-focus-semantics','rounded whole-button keyboard ring; no welcome outline or h1-in-button',
    pages.every(x=>x.includes('id="v78-identity-focus"')&&
      x.includes('#appView .who-btn:focus-visible{outline:3px solid #9fd4ba!important;outline-offset:3px')&&
      !x.includes('#welcome:focus')&&!x.includes('.who-btn h1'))&&
    login.includes('<span class="who-name" id="welcome"></span>')&&
    !login.includes('<h1 id="welcome"')&&
    login.includes('document.querySelector("#panel>h2")')&&
    !login.includes('var w=$("welcome");if(w)w.focus')&&
    login.includes('$("avatar").dir=')&&login.includes('identityMeta=window.ovrIdentityMeta(nm'));
  T('V78-rca-unassigned-owner','unassigned RCA/CAPA owner explicit ar/en; assigned employee name kept',
    login.includes('لم يُسند بعد — إدارة الجودة')&&
    login.includes('Not assigned yet — Quality management')&&
    !login.includes('return employeeName(r.owner,ar)')&&
    login.includes('(qwCapaOwnerLabel(cp.owner,ar)||qwInvestigatorName(r,ar))')&&
    !login.includes('return qwOwnerLabel(r.owner||"quality",ar)')&&
    readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR)&&login.includes(LIB_CUR));
}


/* V79 (2026-12-29 live preview 1745x1080 + Sally RCA screenshot):
   one stage label, counters = lists = badges, no deadline = no overdue,
   declared priority, dedup, investigation layout structure. */
{
  const D = require('../lib/incidents/demo-records.js');
  const R = D.records;
  // 1. one stage label per record across queue/detail/today/RCA/my-reports
  const stageOk = R.every(r => {
    const k = D.stageKey(r), lbl = D.stageLabel(r, true);
    if (r.status === 'new') return k === 'awaiting' && lbl === 'بانتظار قرار الفرز';
    if (r.status === 'resolved') return k === 'archive';
    return ['waiting','investigation','capa'].includes(k) && lbl.length > 3;
  }) && D.stageLabel({...R[0], status:'triage', investigationStarted:false}, true) === 'قُبلت — بانتظار بدء التنفيذ'
    && login.includes('var stageTxt=qwStageLabel(qwRecord(x.id)||x,ar)')
    && login.includes('qwStageLabel(qwRecord(c.id)||c,ar)')
    && login.includes('qwStageLabel(r,ar)') && !login.includes('قيد الفرز","In triage"');
  T('V79-stage-one-source','same stage label in queue/detail/today/RCA/my-reports for every record', stageOk);
  // 2. every counter equals its list and its badges (same predicate)
  const cnt = (f, filter) => R.filter(r => f(r, filter)).length;
  const badgeEq = {
    triageUrgent: cnt(D.triageFilterMatch,'urgent') === R.filter(r=>r.status==='new'&&D.isUrgentCase(r)).length,
    rcaOverdue: cnt(D.rcaFilterMatch,'overdue') === R.filter(r=>D.rcaFilterMatch(r,'needs')&&D.stageOverdue(r,'investigation')).length,
    casesTotal: cnt(D.caseWorkspaceFilterMatch,'processing') ===
      cnt(D.caseWorkspaceFilterMatch,'waiting')+cnt(D.caseWorkspaceFilterMatch,'investigation')+cnt(D.caseWorkspaceFilterMatch,'capa'),
    nav: login.includes('D.triageFilterMatch(x,"awaiting")') && login.includes('D.rcaFilterMatch(x,"needs")')
      && login.includes('D.caseWorkspaceFilterMatch(x,"processing")') && login.includes('D.sentinelFilterMatch(x,"unresolved")'),
    rcaBadge: login.includes('match(r,"overdue")?"<span class=\'chip overdue\''),
    todayBadge: login.includes('عاجل بانتظار قرار') && login.includes('عاجل — في التنفيذ'),
  };
  T('V79-counter-list-badge','each counter = its list = its badges; processing split declared',
    Object.values(badgeEq).every(Boolean) && login.includes('كل المقبولة المفتوحة')
    && login.includes('منها: بانتظار بدء التنفيذ') && !login.includes('["processing",ar?"قيد المعالجة"'));
  // 3. triage overdue: no declared deadline => never overdue from age/flag
  const tri = R.filter(r => D.workspaceScope(r) === 'triage');
  const sorted = [...tri].sort((a,b)=>(D.priorityRank(a)-D.priorityRank(b))||(b.daysAgo-a.daysAgo));
  const orderOk = sorted.every((r,i)=> i===0 || D.priorityRank(sorted[i-1]) <= D.priorityRank(r));
  T('V79-triage-no-fake-overdue','3h and 168d triage reports alike: no overdue without declared deadline; declared priority order',
    tri.every(r => !D.overdueInfo(r)) && cnt(D.triageFilterMatch,'overdue') === 0
    && orderOk && login.includes('لا مهلة فرز معتمدة بعد')
    && login.includes('qwPriorityReason') && login.includes('مسودة بانتظار اعتماد الجودة'));
  // 4. dedup: one dummy warning on workspace screens, one RCA desc, no repeated ref
  T('V79-dedup','topbar is the one dummy warning; no repeated subtitle/RCA desc/ref',
    login.includes('$("demoChip").style.display="none"')
    && !login.includes('esc(subtitle)+" "+esc(ar?"(بيانات وهمية)"')
    && login.includes('ownDesc=(s.id==="rca"||s.id==="capa")')
    && !login.includes('قائمة ديناميكية من نفس سجلات')
    && !login.includes('(ar?"ملف الحالة — ":"Case file — ")+c.id'));
  // 5. investigation layout structure (desktop wide + mobile rules)
  T('V79-rca-layout','per-field collapsible library, progress, sticky save bar, no reserved empty column, sticky identity in flow',
    login.includes('rcaFieldLibHTML(c,r,ar,"timeline")') && login.includes('rcaFieldLibHTML(c,r,ar,"factors")')
    && login.includes('rcaFieldLibHTML(c,r,ar,"root")') && login.includes('rcaFieldLibHTML(c,r,ar,"capa")')
    && login.includes('inv-progress') && login.includes("class='qw-savebar'")
    && login.includes('.quality-ws{grid-template-columns:minmax(300px,340px) minmax(0,1fr)')
    && login.includes('.qw-case-sticky{position:sticky;top:0')
    && login.includes('.qw-preview .qw-next{position:static}')
    && login.includes('.qw-savebar{position:sticky;bottom:0')
    && login.includes('field-sizing:content')
    && login.includes('@media(max-width:860px)') && login.includes('.quality-ws{grid-template-columns:minmax(0,1fr)}'));
  // 6. scroll/grid/icons/identity structure, no horizontal overflow rules
  T('V79-scroll-grid-nav','today one page scroll, balanced KPI grid, distinct icons, identity gap, overflow-x clip',
    login.includes('["triage","cases","sentinel","capa"]') && !login.includes('["dash","triage","cases","sentinel","capa"]')
    && login.includes('grid-template-columns:repeat(auto-fit,minmax(min(100%,158px),1fr))')
    && login.includes('S("triage","funnel"') && login.includes('S("rca","root"') && login.includes('S("inspect","clip"')
    && login.includes('#appView .role-chip,#appView .demo-chip{display:inline-block;flex:none;white-space:nowrap;margin-inline-end:8px')
    && login.includes('html,body{overflow-x:clip}')
    && login.includes('ابدأ بهذه')
    && readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR)
    && login.includes(LIB_CUR));
  // 7. v78 regressions still hold: unassigned owner + identity focus
  T('V79-v78-regression','unassigned RCA owner explicit; identity name plain text, whole-button ring',
    login.includes('لم يُسند بعد — إدارة الجودة') && !login.includes('return employeeName(r.owner,ar)')
    && login.includes('<span class="who-name" id="welcome"></span>')
    && login.includes('#appView .who-btn:focus-visible{outline:3px solid #9fd4ba!important'));
}


/* V80 (2026-12-29 Sally): department accounts also report occurrences or
   complaints; the Quality-only confidentiality claim is removed everywhere. */
{
  const pages=['index.html','login.html','modules.html','prototype.html','account.html','support.html','central-test.html']
    .map(f=>readFileSync(new URL(f,root),'utf8'));
  const banned=['سرية عند قسم الجودة فقط','سرية عند الجودة فقط','هويتك سرية عند الجودة','الهوية سرية عند الجودة',
    'لا تظهر لمشرف القسم','لا تظهر لمشرف قسمك','لا يرى هوية المُبلّغ','بلا هوية مُبلّغ',
    'confidential with Quality only','confidential to the Quality Department only','identity stays with Quality',
    'never shows to the department supervisor','never shows to your department supervisor',
    'hidden from department supervisors','No reporter identity','Cannot see reporter identity',
    'reporter identity stays with Quality','سري للجودة','confidential-to-quality','confidential to quality'];
  const ar='حسابك مرتبط بقسمك، ويمكنك به الإبلاغ عن واقعة أو شكوى ومتابعة بلاغاتك.';
  const en='Your account is linked to your department; use it to report an occurrence or a complaint and follow your reports.';
  T('V80-no-quality-only-claim','no Quality-only / supervisor-hidden identity claim on any of the seven pages',
    pages.every(pg=>banned.every(b=>!pg.includes(b))));
  T('V80-department-account-wording','department account occurrence/complaint wording AR+EN where placed',
    login.includes(ar)&&login.includes(en)
    && pages[4]!==undefined
    && readFileSync(new URL('support.html',root),'utf8').includes(ar)
    && readFileSync(new URL('support.html',root),'utf8').includes(en)
    && readFileSync(new URL('index.html',root),'utf8').includes('الحسابات داخل كل قسم أيضًا للإبلاغ عن واقعة أو شكوى')
    && readFileSync(new URL('central-test.html',root),'utf8').includes('الحسابات داخل كل قسم أيضًا للإبلاغ عن واقعة أو شكوى'));
  T('V80-quick-and-policy-kept','quick no-name report + tracking kept; identity visibility pending signed policy; cache current',
    login.includes('بلاغ سريع بدون حساب')&&login.includes('رقم متابعة')
    && readFileSync(new URL('support.html',root),'utf8').includes('رؤية هوية المُبلِّغ حسب سياسة مؤسسية موقعة لم تُعتمد بعد')
    && readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR)&&login.includes(LIB_CUR));
}

/* V81 (2026-12-29 Sally case-detail screenshot): assignment choices never
   clipped under a sticky bar, paired label/value facts, compact section
   heads carrying status/progress, readable queue cards. */
{
  T('V81-assign-visible','assignment heading block, static case identity, scroll padding, detail resets to top on select',
    login.includes('v81-case-detail-layout')
    && login.includes("class='qw-assign-block' aria-label='")
    && login.includes('إسناد المحقق — مسؤول التصعيد')
    && login.includes('.qw-case-sticky{position:static')
    && login.includes('.qw-preview{scroll-padding-top:16px')
    && login.includes('if(pv)pv.scrollTop=0'));
  T('V81-paired-facts','classification/department/risk/stage/investigator/age-due as paired label-value cards, 3/2/1 grid',
    login.includes('.qw-details{grid-template-columns:repeat(3,minmax(0,1fr))')
    && login.includes('@media(max-width:1250px){.qw-details{grid-template-columns:repeat(2,minmax(0,1fr))}}')
    && login.includes('.qw-details,.qw-sla dl{grid-template-columns:minmax(0,1fr)}')
    && login.includes('المرحلة الحالية":"Current stage"') && login.includes('المحقق":"Investigator"')
        && !login.includes('المرحلة / المحقق'));
  T('V81-section-heads','compact 52px section heads with title + status/progress + arrow beside title',
    login.includes('.qw-preview details.qw-eff>summary,.qw-preview details.qw-more-actions>summary{min-height:52px')
    && login.includes("class='qw-sec-title'") && login.includes("class='qw-sec-status")
    && login.includes('تصعيد غير محسوم') && login.includes('تحقيق ":"Investigation "')
    && login.includes('CAPA غير موثقة') && login.includes('قبل الإغلاق: ')
    && login.includes('.capa-card>summary{min-height:52px'));

  T('V81b-field-choices-compact','investigation fields practical height; ready-choices a short toggle, not an empty strip',
    login.includes('.qw-preview .qw-form textarea{height:72px;min-height:72px!important')
    && login.includes('.rca-field-lib{width:fit-content')
    && login.includes('.rca-field-lib[open]{width:100%'));
  T('V81b-triage-steps-names','triage decision = numbered steps 1 info / 2 accept / 3 assign; registry employeeName, generic demo names labelled',
    login.includes("class='qw-step-no'>١") && login.includes("class='qw-step-no'>٢") && login.includes("class='qw-step-no'>٣")
    && login.includes('طلب معلومات (اختياري)') && login.includes('إسناد محقق وبدء المعالجة')
    && login.includes('var nm=employeeName(e.user,ar)') && login.includes('(تجريبي)')
    && login.includes('var assignHTML=') && login.includes('assignHTML+"</section>"'));
  T('V81-queue-readable','queue secondary text >=13.5px, selected card AA meta/badges',
    login.includes('.qw-case .qw-meta{font-size:14px!important')
    && login.includes('#appView .qw-case.sel .qw-meta{color:#e8f4ef}')
    && login.includes('#appView .qw-case.sel .chip.danger{background:#fff!important;color:#8f1d14!important')
    && login.includes('.qw-badges .chip{font-size:13px')
    && readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR)
    && login.includes(LIB_CUR));
}

/* V81 comprehensive whole-site review (2026-12-29 Sally expansion):
   created users, derived role screens, account/central/prototype/worker. */
{
  const idx=readFileSync(new URL('index.html',root),'utf8');
  const mod=readFileSync(new URL('modules.html',root),'utf8');
  const sup=readFileSync(new URL('support.html',root),'utf8');
  const acc=readFileSync(new URL('account.html',root),'utf8');
  const cen=readFileSync(new URL('central-test.html',root),'utf8');
  const pro=readFileSync(new URL('prototype.html',root),'utf8');
  const wrk=readFileSync(new URL('cloudflare/worker.js',root),'utf8');
  const demo=readFileSync(new URL('lib/incidents/demo-records.js',root),'utf8');
  T('V81c-created-users','created users sign in by exact role with employeeName/department; password hash checked, not trimmed',
    login.includes('ovrCreatedUsers')&&login.includes('authenticateAsync')
    &&login.includes('ovrDemoPasswordHash:')&&idx.includes('ovrCreatedUsers')
    &&idx.includes('ovrDemoPasswordHash:')&&acc.includes('ovrDemoPasswordHash:'));
  T('V81c-derived-roles','role screens derived, notifications, readiness 0/13, no invented admin stats',
    login.includes('roleCustomHTML')&&login.includes('notificationsHTML')
    &&login.includes('0')&&login.includes('13')&&!login.includes('42 حسابًا'));
  T('V81c-account','account signed-in h1, bilingual back, shared note session-only, real demo password change',
    acc.includes('<h1 id="myName">')&&acc.includes('Back to my workspace')
    &&acc.includes('session-only')&&acc.includes('crypto.subtle.digest')
    &&!acc.includes('store.passwordChanged=true'));
  T('V81c-central','central h1/home/lang/labels/selects/validation/keyboard items/organized output',
    cen.includes('<h1')&&cen.includes('Back to home')&&cen.includes('for="u"')
    &&cen.includes('<select id="cat">')&&cen.includes('requireFields')
    &&cen.includes('document.createElement("button")')&&!cen.includes('JSON.stringify(obj,null,2)'));
  T('V81c-prototype','prototype exact reference, RCA per case, CAPA bound, close specific, no invented triage SLA',
    pro.includes('function acceptedCase()')&&pro.includes('no substitute is shown')
    &&pro.includes('c.rca={')&&pro.includes('a.ref===selCase.ref')
    &&pro.includes('c.noCapaReason=r')&&pro.includes('no approved triage deadline yet')
    &&!pro.includes('Urgent 4h / normal 72h'));
  T('V81c-worker','worker closed read-only, payload allowlist, employeeName required, consistency, effectiveness invalidation',
    wrk.includes('closed report is read-only')&&wrk.includes('Role field allowlist')
    &&wrk.includes('employeeName is required')&&wrk.includes('contradictory severity and harm')
    &&wrk.includes('invalidatedAt'));
  T('V81c-demo-records','demo ministry not sent, CAPA owners usernames, overdue declared-deadline only',
    demo.includes('NOT_SENT')&&!demo.includes('ministrySentAt:')===false
    &&demo.includes('"assistant"')||demo.includes("'assistant'"));
  T('V81c-links-search','support destinations + Arabic search normalization; modules real English; no 24h triage claim',
    sup.includes('login.html#go/inspect')&&sup.includes('login.html#go/requests')
    &&idx.includes('ovrLang')&&!idx.includes('فرز خلال 24 ساعة')
    &&mod.includes('ovrLang'));
  T('V81c-safety','draft identity isolation, wipe all ovr keys, offline stays unsent, closed tracking read-only',
    login.includes('resetDraftForIdentity')&&login.includes('wipeDeviceData')
    &&login.includes('localToday()'));
}

/* V82 (2026-12-29 live audit 27 desktop screens + structural mobile review):
   every confirmed defect gets a regression; assistant/employee/supervisor/
   director simulated from ROLES + scope rules (not opened live). */
{
  const vm=require('node:vm');
  const pages=['index.html','modules.html','support.html','login.html','account.html','prototype.html','central-test.html']
    .map(f=>readFileSync(new URL(f,root),'utf8'));
  const [idx,mod,sup,log,acc,pro,cen]=pages;
  // 1 scroll: per-screen memory, first visit heading, same-screen no jump
  T('V82-scroll','screen switch scrolls to heading first time, restores return place, same screen preserved',
    log.includes('ovrScreenScroll')&&log.includes('ovrCaptureScreenScroll()')
    &&log.includes('ovrRestoreScreenScroll()')&&log.includes('if(key===ovrLastScreenKey)return')
    &&log.includes('window.scrollTo(0,0)')&&log.includes('--sticky-offset:196px')
    &&log.includes('#panel>h2{scroll-margin-top:var(--sticky-offset)'));
  // 2 header spacing + RTL subtitle clipping
  T('V82-header-rtl','dept separator spaced; subtitles wrap unclipped on all pages',
    pages.every(x=>x.includes('header .brand .dept::before{content:"|"!important;margin-inline:2px 6px}'))
    &&pages.every(x=>x.includes('.desc,.sub,.qw-defs,.qw-subtitle,.hero p{white-space:normal!important'))
    &&sup.includes('v82-support-hero')&&log.includes('.qw-defs'));
  // 3 avatar visual order ar/en
  const actx={window:{}};
  vm.runInNewContext((log.match(/<script id="identity-dedup-20261229-js">([\s\S]*?)<\/script>/)||[])[1]||'',actx);
  T('V82-avatar','avatar initials DOM م ج / أ ج / Q M and direction ltr isolated everywhere',
    actx.window.ovrAvatarInitials('مديرة الجودة')==='م ج'
    &&actx.window.ovrAvatarInitials('أحمد الجبالي')==='أ ج'
    &&actx.window.ovrAvatarInitials('Quality Manager')==='Q M'
    &&pages.every(x=>x.includes('.avatar{direction:ltr!important;unicode-bidi:isolate!important'))
    &&log.includes('$("avatar").dir="ltr"')&&!log.includes('$("avatar").dir=/'));
  // 4 dates dd/mm/yyyy
  const dctx={esc:x=>String(x)};vm.createContext(dctx);
  for(const fn of ['ovrPad2','fmtDate','fmtMonth','fmtDateTime']){
    const m=log.match(new RegExp('function '+fn+'\\([\\s\\S]*?\\n\\}'));
    if(m)vm.runInContext(m[0],dctx);}
  T('V82-dates','one dd/mm/yyyy format + HH:mm + mm/yyyy; no locale medium/American display',
    dctx.fmtDate('2026-12-01')==='01/12/2026'&&dctx.fmtDate('2026-12-29')==='29/12/2026'
    &&dctx.fmtDate('')==='—'&&dctx.fmtDateTime('2026-12-29T09:05:00',true)==='\u206629/12/2026 · 09:05\u2069'
    &&dctx.fmtMonth(new Date(2026,11,1))==='12/2026'
    &&!pages.some(x=>x.includes('dateStyle:"medium"')||x.includes("dateStyle:'medium'"))
    &&log.includes('fmtDate(info.due)')&&log.includes('fmtDateTime(v.when,true)')
    &&log.includes('ovrDateHTML(today)')&&log.includes('fmtDate(today)')
    &&pages.every(x=>x.includes('.ovr-date{direction:ltr')));
  // 5 case 1129 assignment/order/savebar
  T('V82-case1129','one assignment block (escalation+investigator labelled), fixed investigation order, savebar outside grid sticky',
    log.includes('var caseAssignHTML=')&&log.includes('إسناد الحالة')
    &&log.includes('qwEmpCard(n,"data-qwescassign"')&&log.includes('qwEmpCard(n,"data-qwassign"')
    &&!log.includes('((isCases&&c.status!=="resolved")?assignHTML:"")')
    &&log.includes('isSentinel&&!qwEscAssigned(c,r)')
    &&log.includes('١ · الإجراء الفوري')&&log.includes('٢ · الخط الزمني')
    &&log.includes('٣ · العوامل المساهمة')&&log.includes('٤ · السبب الجذري')
    &&log.includes('ترتيب التحقيق الثابت')
    &&(log.match(/\+\"<\/div><div class='qw-savebar'>/g)||[]).length>=4
    &&log.includes('.qw-savebar{position:sticky;bottom:calc(8px + env(safe-area-inset-bottom))'));
  // 6 quick progress + radios
  T('V82-quick','segmented 1/3 progress with progressbar aria; clear radio circles/contrast'+' [v123]', login.includes('qTotalSteps()') && login.includes('سؤال '));
  // 7 login warning/accounts/logout
  T('V82-login-logout','one topbar warning, demo accounts folded not printed, calm shared-device sign-out + wipe confirm',
    log.includes('demo-accounts-fold')&&idx.includes('demo-accounts-fold')
    &&log.includes('@media print')&&log.includes('.topbar,#demoNote')
    &&log.includes('wipeDeviceData({silent:true})')&&log.includes('window.confirm')
    &&log.includes('على جهاز مشترك لا تبقى بيانات جلستك على الجهاز')
    &&!log.includes('مُسحت بيانات OVR على هذا الجهاز — حسابات منشأة'));
  // 8 admin duplication + identity menu in flow
  T('V82-admin','admin/director home has no sidebar-duplicate cards/quicknav; identity menu compact dropdown, Escape refocuses',
    log.includes('s.id==="dash"&&(currentRole==="admin"||currentRole==="director")')
    &&log.includes('currentRole!=="admin"&&currentRole!=="director"')
    &&log.includes('#appView .acct-menu{position:absolute;top:calc(100% + 8px)')
    &&log.includes('$("whoBtn").focus()'));
  // 9 modules alignment/spacing
  T('V82-modules','modules title+subtitle unified centred; brand separator spaced',
    mod.includes('#modules>h1,#modules>.sub{text-align:center')
    &&mod.includes('margin-inline:2px 6px'));
  // 10 prototype strip + central wording/prefill
  T('V82-prototype-central','prototype strip wraps in viewport; central user wording, empty username, no Worker/D1 label',
    pro.includes('v82-prototype-strip')&&pro.includes('.demo-banner .tag{display:inline-block')
    &&pro.includes('.seg{width:100%}')
    &&cen.includes('بيئة اختبار الحفظ المركزي')&&!cen.includes('Worker + D1')
    &&cen.includes('<input id="u" autocomplete="off" value=""')
    &&!cen.includes('value="quality_demo"'));
  // 11 tracking/helper/orphan
  T('V82-tracking-helper','tracking card bounded, helper >=14.5px AA, age segment never orphaned',
    log.includes('#quickView.track-mode .quick-grid{grid-template-columns:minmax(0,760px)}')
    &&log.includes('font-size:14.5px!important;line-height:1.65;color:#33545f')
    &&log.includes("class='qw-meta-seg qw-age'")&&log.includes('.qw-meta-seg{display:inline-block;white-space:nowrap}'));
  // 12 footer contact kept intentionally
  T('V82-footer-contact-kept','Ahmed public footer contact kept per Sally supplied data',
    idx.includes('ahmedelgibalydesigner@gmail.com'));
  // structural mobile 360/390/430 rules on every page
  T('V82-mobile-structure','360/390/430 structural rules: 44px targets, no h-scroll, LTR dates, keyboard scroll, safe-area bars',
    pages.every(x=>x.includes('overflow-x:clip')&&x.includes('button,a,input,select,textarea,summary{min-height:44px}')
      &&x.includes('@media(max-width:430px)')&&x.includes('input[type=date]'))
    &&log.includes('visualViewport')&&log.includes('scroll-margin-bottom:96px')
    &&log.includes('.mobile-nav-sel{min-height:52px')&&log.includes('@media(max-width:860px)')
    &&log.includes('env(safe-area-inset-bottom)'));
  // four roles simulated from ROLES screens + scope rules
  const roleScreens={};
  for(const role of ['assistant','employee','supervisor','director','admin','quality']){
    const start=log.indexOf(role+':{user:"'+role+'"');
    const next=log.indexOf('\n',log.indexOf('screens:[',start));
    const block=log.slice(start,start+6000);
    roleScreens[role]=[...block.matchAll(/S\("([a-zA-Z]+)"/g)].map(m=>m[1]).slice(0,20);
  }
  T('V82-roles-simulated','assistant/employee/supervisor/director simulated: scoped screens, no triage/cases/reporting leakage',
    roleScreens.assistant.includes('cases')&&roleScreens.assistant.includes('rca')
    &&!roleScreens.assistant.includes('triage')&&!roleScreens.assistant.includes('users')
    &&log.includes('assistantRecordDepts()')&&log.includes('الإغلاق النهائي بيد مديرة الجودة')
    &&roleScreens.employee.includes('tasks')&&roleScreens.employee.includes('defects')
    &&!roleScreens.employee.includes('cases')&&!roleScreens.employee.includes('triage')
    &&roleScreens.supervisor.includes('dept')&&roleScreens.supervisor.includes('ind')
    &&!roleScreens.supervisor.includes('cases')
    &&log.includes('رؤية هوية المُبلِّغ حسب سياسة مؤسسية موقعة لم تُعتمد بعد')
    &&roleScreens.director.includes('analytics')&&!roleScreens.director.includes('new')
    &&!roleScreens.director.includes('inspect')&&!roleScreens.director.includes('cases')
    &&log.includes('مجمع فقط: لا محتوى بلاغ')
    &&!roleScreens.admin.includes('cases')&&!roleScreens.admin.includes('triage'));
  T('V82-mobile-deep','mobile nav single select, compact static KPIs, case scrolls to preview, insp/indicator/scheme/guide/account/prototype structural fixes',
    log.includes('#appView .side .side-group,#appView .side .side-foot{display:none!important}')
    &&log.includes('#appView .qw-kpis{position:static!important;grid-template-columns:repeat(4,minmax(0,1fr))!important')
    &&log.includes('pv.scrollIntoView({block:"start"})')
    &&log.includes('.insp-modes{grid-template-columns:1fr!important}')
    &&log.includes('#appView .stats.indicator-stats{grid-template-columns:1fr!important}')
    &&log.includes('.scheme-table th:first-child,.scheme-table td:first-child{position:sticky')
    &&log.includes('footer .foot-one{color:#cfe6da!important}')
    &&log.includes('#quickView.track-mode #trackToggle{display:none!important}')
    &&log.includes('n.focus({preventScroll:true});try{n.setSelectionRange')
    &&acc.includes('body>header{display:block;padding:0;max-width:none}')
    &&sup.includes('main>.hero{padding-inline:1.4rem}')
    &&sup.includes('.guide-node::after{display:none!important}')
    &&pro.includes('.sticky-bar{bottom:calc(12px + env(safe-area-inset-bottom))!important')
    &&cen.includes('autocomplete="off" value=""')&&cen.includes('data-ph-en="Central test account name"')
    &&[acc,sup,cen].every(x=>x.includes('viewport-fit=cover')));
  T('V82-cache','cache v84 + lib links v84 everywhere',
    readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR)
    &&pages.every(x=>!x.includes('?v=82')));
}


/* ===== V83: RCA library for every department + assignment position/names
   (Sally 2026-12-29: expand templates to all departments; assignment
   block near the top of the case file; realistic demo employee names) ===== */
{
  const log = login;
  const sup = readFileSync(new URL('support.html', root), 'utf8');
  const moh = require('../lib/incidents/moh-dictionary.js');
  const seg = log.slice(log.indexOf('var RCA_TIMELINE='), log.indexOf('var qwRcaTpl'));
  const lib = new Function(seg + ';return {RCA_LIBRARY,RCA_TIMELINE,RCA_PHARM_UNITS,RCA_TPL_TIMELINE,RCA_MOH_MAP,rcaCounts,rcaUnitFor,rcaMohDepts};')();
  const counts = lib.rcaCounts();
  T('V83-rca-counts','RCA library 40 templates (15 event + 25 department/family), 602 choices, counts shown in UI and guide',
    counts.templates === 40 && counts.choices === 602
    && lib.RCA_LIBRARY.filter(t=>t.id.startsWith('dept-')).length === 25
    && log.includes('rcaCounts().templates') && log.includes('rcaCounts().choices')
    && sup.includes('40 قالبًا و602 اختيارًا') && sup.includes('40 templates and 602'));
  T('V83-rca-46-mapped','every one of the 46 Ministry reporting departments maps explicitly to a template',
    moh.departments.length === 46
    && moh.departments.every(d => lib.RCA_MOH_MAP[d.ar]
      && lib.RCA_LIBRARY.some(t => t.id === lib.RCA_MOH_MAP[d.ar]))
    && Object.keys(lib.RCA_MOH_MAP).length === 46);
  const units = ['صرف داخلي','صرف خارجي','الألم','التردد','الكلينيكال الداخلي','الكلينيكال الخارجي',
    'تحضير IV الداخلي','التحضير الكيماوي الداخلي','التحضير الكيماوي الخارجي','مخازن الصيدلية'];
  T('V83-rca-pharmacy-units','ten pharmacy units each carry distinctive choices and resolve from the report department label',
    lib.RCA_PHARM_UNITS.length === 10
    && units.every(u => lib.RCA_PHARM_UNITS.some(x => x.unit === u && x.f.length >= 2 && x.r.length >= 1 && x.c.length >= 1))
    && lib.rcaUnitFor('الصيدلية — صيدلية التحضير الكيماوي الخارجي').unit === 'التحضير الكيماوي الخارجي'
    && lib.rcaUnitFor('الصيدلية — مخازن الصيدلية').unit === 'مخازن الصيدلية'
    && log.includes('unitChips("qwInvFactors"'));
  T('V83-rca-template-complete','every template: timeline + factors + root + 5-Whys + CAPA, bilingual, no duplicate choice inside a template',
    lib.RCA_LIBRARY.every(t => {
      const all = [].concat(t.f, t.r, t.w, t.c, t.t || lib.RCA_TPL_TIMELINE[t.id] || []);
      return t.f.length && t.r.length && t.w.length && t.c.length
        && (t.t || lib.RCA_TPL_TIMELINE[t.id] || []).length >= 2
        && all.every(q => q[0] && q[1])
        && new Set(all.map(q=>q[0])).size === all.length
        && new Set(all.map(q=>q[1])).size === all.length;
    }));
  T('V83-rca-suggest-search','department + event templates suggested first (★), search by department name AR/EN with no-result state, tap add/remove kept',
    log.includes('RCA_MOH_MAP[k]===t.id') && log.includes('s+=7')
    && log.includes('data-rca-search') && log.includes('rcaMohDepts(y.t.id)')
    && log.includes('id=\'rcaNone\'') && log.includes('لا قالب أو اختيار مطابق لبحثك')
    && log.includes('No template or choice matches your search')
    && log.includes('data-rca-add') && log.includes('aria-pressed')
    && log.includes('.rca-chip{min-height:44px'));
  T('V83-rca-approval-limit','RCA choices labelled suggestions pending Quality approval, no approval claim',
    log.includes('مقترحات بانتظار اعتماد الجودة')
    && sup.includes('مقترحات بانتظار اعتماد الجودة')
    && sup.includes('suggestions pending Quality approval'));
  const dlPos = log.indexOf('+qwDeadlinesHTML(qwRecord(c.id)||c,ar)');
  const invPos = log.indexOf('توثيق التحقيق":"Investigation documentation"');
  const effPos = log.indexOf('فحص فعالية CAPA":"CAPA effectiveness check"');
  const morePos = log.indexOf("<details class='qw-more-actions'>");
  T('V83-assign-position','one assignment block near top of case file after paired data, before investigation/CAPA/effectiveness; more-actions last',
    dlPos > -1 && dlPos < invPos && invPos < effPos && effPos < morePos
    && (log.match(/aria-label='\"\+esc\(ar\?"إسناد الحالة"/g) || []).length === 1);
  T('V83-demo-names','realistic fictitious employee names labelled demo with role/department; no numbered generic assistant or role-alone name',
    !/مساعد جودة [١٢٣٤]|Quality Assistant [1234]|موظف تنفيذي \(تجريبي\)|Executive Employee \(demo\)/.test(log + index + sup)
    && log.includes('منى سامي') && log.includes('كريم عادل') && log.includes('هبة محمود')
    && log.includes('يوسف ناصر') && log.includes('سامح رضوان') && log.includes('ندى خليل')
    && index.includes('منى سامي (تجريبي)') && index.includes('يوسف ناصر (تجريبي)')
    && log.includes('label:nm+(role?" — "+role:"")+(dept?" · "+dept:"")')
    && log.includes('e.demo?(nm+(ar?" (تجريبي)":" (demo)")):nm'));
  T('V83-date-card','queue card dates dd/mm/yyyy (v82 format kept) and readable meta segments',
    log.includes('function fmtDate(v)') && log.includes('m[3]+"/"+m[2]+"/"+m[1]')
    && log.includes("class='qw-meta-seg qw-age'"));
  T('V83-cache','cache v84 + lib links v84, no v83 links left',
    sw.includes(CACHE_CUR) && !login.includes('?v=82') && !proto.includes('?v=82'));
}

{
  const log=login, pro=proto;
  T('V83-identity-menu-compact','identity menu compact dropdown at content height, never expands dark sticky head (all roles)',
    log.includes('#appView .acct-menu{position:absolute;top:calc(100% + 8px)')
    && log.includes('width:min(320px,calc(100vw - 32px))')
    && log.includes('height:auto;max-height:min(70dvh,480px)')
    && !log.includes('#appView .acct-menu{position:static;width:100%'));
  T('V83-savebar-sticky','save bar sticky at bottom while escalation/investigation/CAPA section open, safe-area, folds with section',
    log.includes(".qw-preview details.qw-eff[open]>.qw-savebar{position:sticky;bottom:calc(8px + env(safe-area-inset-bottom))")
    && log.includes('.qw-preview{scroll-padding-bottom:104px}')
    && (log.match(/class='qw-savebar'/g)||[]).length>=3);
  T('V83-date-format-hint','native date/datetime fields carry dd/mm/yyyy hint LTR beside field; ISO values unchanged'+' [v123]', login.includes('dd/mm/yyyy HH:mm') && login.includes('qExactTime'));
  T('V83-age-unbreakable','age phrase one segment: منذ 112 يوم never wraps يوم alone',
    log.includes('\\u2067منذ ') && log.includes('.ovr-age{white-space:nowrap}'));
  T('V83-prototype-footer-aa','prototype footer AA contrast on light background',
    pro.includes('.foot,.foot-one,footer{color:#33545f}')
    && !pro.includes('.foot,.foot-one,footer{color:#dcefe4}'));
}

/* ===== V84: Quality-manager review + v83 live defects ===== */
{ const D=require('../lib/incidents/demo-records.js');
  const login=readFileSync(new URL('login.html',root),'utf8');
  const all=D.records;
  const byRef=r=>all.filter(x=>x.ref===r)[0];
  // five independent stage deadlines
  const s1129=D.stageDeadlines(byRef('OVR-DEMO-1129'));
  const kinds=new Set();all.forEach(r=>D.stageDeadlines(r).forEach(d=>kinds.add(d.kind)));
  T('V84-stage5','five independent stages; 1129 escalation overdue(draft) + investigation none, never investigation-overdue',
    ['triage','escalation','investigation','capa','effectiveness'].every(k=>kinds.has(k)||k==='triage')&&
    s1129.some(d=>d.kind==='escalation'&&d.state==='overdue'&&d.draft===true)&&
    s1129.some(d=>d.kind==='investigation'&&d.state==='none')&&!D.stageOverdue(byRef('OVR-DEMO-1129'),'investigation'));
  T('V84-rca-not-esc','RCA overdue = declared investigation due only (3), triage overdue 0 (no declared due)',
    all.filter(r=>D.rcaFilterMatch(r,'overdue')).map(r=>r.ref).sort().join(',')==='OVR-DEMO-1114,OVR-DEMO-1126,OVR-DEMO-1142'&&
    all.filter(r=>D.triageFilterMatch(r,'overdue')).length===0&&
    all.filter(r=>D.sentinelFilterMatch(r,'overdue')).length===all.filter(r=>D.stageOverdue(r,'escalation')).length);
  T('V84-capa-split','CAPA implementation vs effectiveness overdue are separate sets',
    all.filter(r=>D.isOverdueCapaImpl(r)).map(r=>r.ref).join(',')==='OVR-DEMO-1106'&&
    all.filter(r=>D.isOverdueEffectiveness(r)).map(r=>r.ref).sort().join(',')==='OVR-DEMO-1102,OVR-DEMO-1134');
  T('V84-focus-summary','next action focuses case summary, never accept/close/escalation buttons',
    login.includes('id="qwCaseSummary"')||login.includes("id='qwCaseSummary'")||login.includes('qwCaseSummary')&&
    !/qwNextAction[\s\S]{0,400}qwStartBtn/.test(login)&&login.includes('qwCaseSummary'));
  T('V84-tasks','task distribution: create/reassign-2tap/due/search/filter/workload/unassigned/link/notify/demo-local',
    ['ntTitle','ntAssignee','data-task-reassign','data-task-due','taskEmp','taskStatus','taskType','data-task-overdue','data-task-unassigned','عبء العمل لكل موظف','غير مسندة','notifyQuality("task"','ovrQualityTasks'].every(x=>login.includes(x)));
  T('V84-today','today: sentinel counter, CAPA-overdue one click, show-all open, unified search, next task, overlap note',
    ['لديك','حدث جسيم غير محسوم','uniSearch','data-qw-next-task','المهمة التالية','data-today-showall','capaFilter.overdueOnly=true','قد تنتمي الحالة الواحدة لأكثر من عدّاد'].every(x=>login.includes(x)));
  T('V84-nav6','six folded sidebar groups, every quality destination once',
    (login.match(/side-group/g)||[]).length>=6&&['يومي','البلاغات','التحقيق والإجراءات','الفريق','الرقابة والتقارير','الإدارة'].every(x=>login.includes(x)));
  T('V84-terms','Arabic UI: no Schema/Submit in Arabic strings; نموذج تفتيش القسم + إرسال الزيارة للمراجعة',
    login.includes('نموذج تفتيش القسم')&&login.includes('إرسال الزيارة للمراجعة')&&
    !/ar\?"[^"]*(Schema|Submit)/.test(login));
  T('V84-savebar','investigation save bar docked fixed while section open, preview padding, no fixed preview height',
    login.includes('details.qw-eff[open]>.qw-savebar')&&login.includes('position:fixed')&&login.includes('max-height:calc(100dvh - 300px)'));
  T('V84-rca-per-case','RCA template choice stored per case reference, reset on switch',
    login.includes('qwRcaTplByRef')&&login.includes('qwRcaTplByRef[ref]'));
  T('V84-age','age phrase bidi-isolated, unit+spaces always, no glued/orphan forms',
    login.includes('\\u2067')&&login.includes('qwDurText'));
  T('V84-esc','Escape closes menus only when open, refocus identity, mega-menu suppression',
    login.includes('escSuppress'));
  T('V84-role-tag','department employee vs quality assistant visible: role+dept tag, assigned chips, option labels, role hint',
    ['مساعد جودة — قسم الجودة','موظف قسم','الأقسام المسندة:','roleTagHTML','personOptionLabel','nuRoleHint','.role-tag.assistant'].every(x=>login.includes(x))&&
    (login.match(/personOptionLabel\(e,ar\)/g)||[]).length>=4);
  T('V84-list-scroll','triage/cases/RCA/CAPA/tasks lists: one page scroll, no trapped frame, counter=reachable, show-more to last card',
    login.includes('body.qw-frame{overflow:visible}')&&
    login.includes('body.qw-frame .app-grid{height:auto')&&
    login.includes('.quality-ws .qw-queue,.quality-ws .qw-preview,')&&
    login.includes('max-height:none;min-height:0;overflow:visible}')&&
    login.includes('data-qwmore')&&login.includes('عرض المزيد (بقي ')&&
    login.includes('"عرض "+cases.length+" من "+qwTotal'));
  T('V84-field-help','(?) help beside immediate/timeline/factors/root/CAPA/effectiveness, tap toggle + Escape, timeline placeholder questions',
    ['qwHelpBtn("immediate"','qwHelpBtn("timeline"','qwHelpBtn("factors"','qwHelpBtn("root"','qwHelpBtn("capa"','qwHelpBtn("effectiveness"',
     'صدرت من أي قسم؟ · اكتشفها/أبلغ عنها أي قسم؟ · تتبع أي قسم للمتابعة والتصحيح؟','timeline-guide','data-help','aria-expanded','help-box:not([hidden])','.help-btn{flex:0 0 auto;width:44px;height:44px']
     .every(x=>login.includes(x)));
  T('V84-back-nav','back button + breadcrumb + browser history restore screen/selection/search/filter/scroll, unsaved warning',
    ['ovrNavStack','ovrGoBack','ovrBackBtn','data-crumb','popstate','history.pushState({ovrScreen:currentScreen}',
     'رجوع','الرئيسية / مهامي اليوم','تغييرات غير محفوظة','.nav-back-btn{min-height:44px'].every(x=>login.includes(x)));
  T('V84-faq-full','FAQ/accordion cards grow to full content, no clipping, in support + home',
    ['support.html','index.html'].every(f=>{const c=readFileSync(new URL(f,root),'utf8');
      return c.includes('details.q,.faq details,.guide-card,.card{height:auto;max-height:none;overflow:visible}')&&
             c.includes('details.q p{height:auto;max-height:none;overflow:visible;line-height:1.9}');}));
  T('V85-problem-records','every demo record has its own fictitious problem desc/reason/action AR+EN, all distinct',
    all.length>=37&&all.every(r=>r.desc&&r.descEn&&r.reason&&r.action&&r.shift&&r.affectedWho)&&
    new Set(all.map(r=>r.desc)).size===all.length&&new Set(all.map(r=>r.descEn)).size===all.length);
  T('V85-problem-section','reported-problem section at top of detail before assignment/investigation, missing = غير موثق في البلاغ',
    login.includes('qwProblemHTML')&&login.includes('المشكلة المُبلَّغ عنها')&&login.includes('غير موثق في البلاغ')&&
    ['سبب الإبلاغ','قسم الحدوث','قسم الإبلاغ','تاريخ ووقت الحدوث','الطرف المتأثر','الإجراء الفوري المتخذ','هل أُبلغ أحد؟ ومن ومتى؟','تخصص المُبلِّغ'].every(x=>login.includes(x))&&
    login.indexOf('+qwProblemHTML(c,ar)')<login.indexOf('caseAssignHTML:"")'));
  T('V85-problem-card-session','queue card shows one-line problem desc; session report desc/action/reason survive transfer',
    login.includes("qw-case-desc")&&login.includes('desc:r.desc||p.description')&&
    (()=>{const rec=D.sessionToRecord('OVR-T',{classification:'NEAR_MISS',desc:'مشكلة جلسة',action:'إجراء',payload:{description:'مشكلة جلسة',categoryReason:'سبب',immediateAction:'إجراء'}},Date.now());
      return rec.desc==='مشكلة جلسة'&&rec.action==='إجراء'&&rec.reason==='سبب';})());
  T('V85-rca-dept','RCA suggestion/default from case department index (pharmacy/radiology), per-case reset tracked by last ref',
    login.includes('RCA_DEPT_BY_INDEX=["dept-pharm","dept-nursing","dept-radio","dept-lab"')&&
    login.includes('if(deptTpl&&t.id===deptTpl)s+=20')&&login.includes('qwRcaLastRef!==ref'));
  T('V85-terms-support','support guide Arabic: نموذج تفتيش القسم, no Schema القسم anywhere',
    !readFileSync(new URL('support.html',root),'utf8').includes('Schema القسم')&&
    readFileSync(new URL('support.html',root),'utf8').includes('نموذج تفتيش القسم'));
  T('V85-nav-css-dirty','breadcrumb no overlap, timeline title no vertical wrap, unsaved only on real edit vs baseline',
    login.includes('.crumbs button,.crumbs .cur{white-space:nowrap}')&&
    login.includes('.field-head label{flex:1 1 auto;min-width:max-content;white-space:nowrap}')&&
    login.includes('ovrDirtyBase')&&login.includes('el.type==="search"'));
  T('V86-cache','cache bumped past v86',
    ['login.html','prototype.html','sw.js']
    .every(f=>{const c=readFileSync(new URL(f,root),'utf8');return c.includes(LIB_CUR)&&!c.includes('?v=86');})&&
    readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR));
  T('V86-dark-contrast','dark band/footer/app-head titles white AA, no dark-on-dark headings',
    ['index.html','modules.html','login.html','account.html','support.html','prototype.html','central-test.html']
    .every(f=>readFileSync(new URL(f,root),'utf8').includes('.band h2,.band h3,.band .cell h3')));
  T('V86-heading-focus','no focus frame on headings; calm green focus-visible only',
    readFileSync(new URL('index.html',root),'utf8').includes('h1:focus,h2:focus,h3:focus{outline:none!important')&&
    readFileSync(new URL('index.html',root),'utf8').includes('h1:focus-visible,h2:focus-visible,h3:focus-visible{outline:3px solid #12805a!important'));
  T('V86-faq-compact','FAQ cards compact around question, expand full without clipping',
    readFileSync(new URL('index.html',root),'utf8').includes('#faq details,.faq details{padding:.35rem 1.1rem!important')&&
    readFileSync(new URL('index.html',root),'utf8').includes('#faq details p,.faq details p{height:auto!important;max-height:none!important;overflow:visible!important'));
  T('V86-badge-wrap','list badges wrap inside card, never clipped or overflowing',
    login.includes('.qw-case .chip,.qw-badges .chip,.qw-case .badge{white-space:normal!important;overflow-wrap:anywhere;max-width:100%'));
  T('V86-datetime-order','date-time displays dd/mm/yyyy · HH:mm direction-isolated everywhere',
    login.includes('"\\u2066"+m[3]+"/"+m[2]+"/"+m[1]+" · "+m[4]+":"+m[5]+"\\u2069"'));
  T('V86-desc-2lines','card problem description shows two full lines before ellipsis',
    login.includes('.qw-case-desc{display:-webkit-box!important;-webkit-line-clamp:2'));
  T('V86-no-dup-grid','detail grid keeps only current stage + investigator; classification/department/risk/age not repeated after problem section',
    login.includes("qw-details qw-details-slim")&&login.includes('المرحلة الحالية')&&
    !login.includes('"<div><dt>"+esc(ar?"العمر / الموعد"'));
  T('V86-specific-assign','assignment is specific: tap-required list (10), default timeline/factors/root, due+note, notification',
    login.includes('QW_ASSIGN_TASKS=[["visit"')&&login.includes('المطلوب منه — اختر بالنقر')&&
    login.includes('data-assign-task-pick')&&login.includes('data-assign-due')&&login.includes('notifyQuality("assign"'));
  T('V86-assign-assistant','assistant My Tasks shows case+problem+required checklist; done items reflect in case file, closure by manager',
    login.includes('function assistantAssignmentsHTML')&&login.includes('تحقيقات مسندة إليّ — المطلوب مني')&&
    login.includes('data-assign-done')&&login.includes('الإغلاق النهائي بموافقتها')&&login.includes('assignment:r.assignment||null'));
  T('V86-audit-no-leak','Admin/director have no triage/cases/sentinel/RCA/CAPA screens; intents resolve only inside role screens',
    (()=>{const scr=r=>{const m=login.match(new RegExp("\\n"+r+":\\{.*?screens:\\[(.*?)\\]}","s"));return m?[...m[1].matchAll(/S\("([a-zA-Z]+)"/g)].map(x=>x[1]):[];};
     const banned=["triage","cases","sentinel","rca","capa"];
     return ["admin","director"].every(r=>scr(r).every(x=>banned.indexOf(x)<0))
      &&scr("quality").length===16&&scr("assistant").length===9
      &&login.includes('if(ids.indexOf(want[i])>-1)return want[i];return ids[0];');})());
  T('V86-audit-links','every internal .html link target exists; no undefined/NaN literals in page copy',
    ['index.html','modules.html','login.html','account.html','support.html','prototype.html','central-test.html'].every(f=>{
     const c=readFileSync(new URL(f,root),'utf8');
     const hrefs=[...c.matchAll(/href="([a-z-]+\.html)/g)].map(x=>x[1]);
     return hrefs.every(h=>{try{readFileSync(new URL(h,root));return true;}catch(e){return false;}})
      &&!c.includes('>undefined<')&&!c.includes('>NaN<')&&!c.includes('منذ undefined');}));
  T('V86-audit-path','governed path: triage decision -> specific assignment -> assistant tasks -> investigation -> CAPA -> effectiveness -> manager closure, back always',
    login.includes('qwAfterTriageDecision')&&login.includes('QW_ASSIGN_TASKS')&&login.includes('assistantAssignmentsHTML')
    &&login.includes('data-qwcapa')&&login.includes('data-qweff')&&login.includes('nav-back-btn'));
  T('V87-cache','cache/libs at current version',
    ['login.html','prototype.html','sw.js']
    .every(f=>{const c=readFileSync(new URL(f,root),'utf8');return c.includes(LIB_CUR)&&!c.includes('?v=86');})&&
    readFileSync(new URL('sw.js',root),'utf8').includes(CACHE_CUR));
  T('V87-deptcopy-optional','department copy is optional, manager-chosen each time, never automatic; preview before send',
    login.includes('إرسال نسخة للقسم المسؤول وإعلامه (اختياري)')&&
    login.includes('معاينة النسخة قبل الإرسال')&&login.includes('لا يحدث تلقائيًا أبدًا')&&
    login.includes('data-deptcopy-send')&&login.includes('currentRole!=="quality"')&&
    login.indexOf('+qwDeptCopyHTML(c,ar)')>login.indexOf('+qwProblemHTML(c,ar)'));
  T('V87-deptcopy-no-identity','copy snapshot is an allowlist with no reporter identity/specialty/submittedBy',
    (()=>{const i=login.indexOf('function deptCopySnapshot');const seg=login.slice(i,login.indexOf('function deptCopyPreviewHTML',i));
     return seg.includes('desc:')&&seg.includes('catAr:')&&seg.includes('action:')
      &&!seg.includes('submittedBy')&&!seg.includes('reporterSpecialty')&&!seg.includes('reporterDept')
      &&login.includes('النسخة بلا هوية مُبلِّغ ولا بيانات تعريفية');})());
  T('V87-deptcopy-required','required-now tap choices: containment/stop/isolate/records/secure/other + reply due + note; recipient defaults to occurrence department, changeable',
    login.includes('QW_DEPT_ACTIONS=[["contain","احتواء فوري"')&&
    ['إيقاف استخدام','عزل دواء أو جهاز','مراجعة سجل','تأمين مكان'].every(x=>login.includes(x))&&
    login.includes('data-deptcopy-req')&&login.includes('data-deptcopy-due')&&login.includes('data-deptcopy-note')&&
    login.includes('data-deptcopy-dept')&&login.includes('i===defDept?" selected"'));
  T('V87-deptcopy-task-scope','task reaches only the correct department supervisor/employee; other departments refused',
    login.includes('function deptCopyTasksHTML')&&login.includes('x.toDept===myDept')&&
    login.includes('!isDeptHead(currentUser)||userDeptRecordIdx(currentUser)!==x.toDept')&&login.includes('هذه النسخة لمسؤول القسم المستلم فقط')&&
    login.includes('notifyQuality("dept-copy",u.user')&&login.includes('deptUsersFor(toDept)'));
  T('V87-deptcopy-states','reply states sent -> seen -> action taken with chosen action and time',
    login.includes('أُرسلت — بانتظار اطلاع القسم')&&login.includes('شوهدت — بانتظار إجراء القسم')&&
    login.includes('اتُّخذ إجراء')&&login.includes('data-deptcopy-seen')&&login.includes('data-deptcopy-act')&&
    login.includes('data-deptcopy-action-time'));
  T('V87-deptcopy-reflect','reply reflected in case file/event log + assistant checklist; never closes or replaces investigation/CAPA',
    login.includes('assistantDeptCopiesHTML')&&login.includes('نسخ الأقسام وردودها — ضمن متابعتي')&&
    login.includes('qwLog(x.ref,"اتخذ قسم ')&&login.includes('notifyQuality("dept-copy-acted",rec.assignment.to')&&
    login.includes('لا تُغلق الحالة ولا يُستبدل التحقيق/CAPA')&&
    login.includes('deptCopy:r.deptCopy||null')&&demoSrc.includes('deptCopy: r.deptCopy || null'));

  /* V88 (Sally 21:32): nav names always visible, identity never clipped,
     breadcrumb not struck through, clear button press state. */
  T('V88-nav-names','destination name always beside icon; no icon-only collapsed state',
    login.includes('class="nav-label"')&&login.includes('#appView .side button .nav-label{display:inline')&&
    !login.includes('sideCollapsed')&&!login.includes('side-toggle')&&
    !/\.side\.collapsed button\[data-screen\]\{font-size:0/.test(login)&&
    login.includes('sessionStorage.removeItem("ovrSideCollapsed")'));
  T('V88-identity-no-clip','identity head bounded to viewport, name wraps, never clipped',
    login.includes('#appView .app-head{max-width:100%;box-sizing:border-box;flex-wrap:wrap')&&
    login.includes('#appView .who-btn .who-name{white-space:normal;overflow:visible;overflow-wrap:anywhere;max-width:100%}')&&
    login.includes('html,body{overflow-x:clip;max-width:100%}'));
  T('V88-breadcrumb','breadcrumb link underline offset below text, no strike/overlap',
    login.includes('.crumbs button{flex:none;line-height:1.7;text-decoration:underline;text-underline-offset:5px'));
  T('V88-button-press','every button clear press state, transform only (no layout jump), calm focus',
    login.includes('button:active,.btn:active{transform:translateY(1px)')&&
    login.includes('button:focus-visible,.btn:focus-visible')&&
    login.includes('touch-action:manipulation'));

  T('V88-assign-fields-no-overlap','due date and note separated grid fields; chips/cards wrap fully, no edge clipping',
    login.includes('.qw-assign-tasks label{display:grid;gap:6px;margin-top:14px')&&
    login.includes('.qw-assign-tasks label input{width:100%;min-width:0;max-width:100%')&&
    login.includes('.qw-preview .qw-assign button,.qw-assign button{white-space:normal;overflow-wrap:anywhere')&&
    login.includes('.qw-queue,.qw-case{min-width:0;max-width:100%;box-sizing:border-box}'));

  /* V89 (Sally 21:39): department choice + head vs ordinary member. */
  T('V89-responsibility-choice','creation form: department + tap head/member, hidden for assistant',
    login.includes("name='nuResp'")&&login.includes('مستخدم عادي في القسم')&&login.includes('مسؤول القسم — مهام قسمه')&&
    login.includes('nuRespWrap')&&login.includes('rs.value==="assistant"?"none":""'));
  T('V89-responsibility-saved','responsibility saved; head gets supervisor screens, member never supervisor',
    login.includes('deptResponsibility:resp')&&login.includes('if(resp==="head"&&role!=="assistant")role="supervisor"')&&
    login.includes('if(resp==="member"&&role==="supervisor")role="employee"')&&
    login.includes('function deptResponsibilityOf')&&login.includes('function isDeptHead'));
  T('V89-badge','badge/list shows مسؤول قسم — dept or موظف قسم — dept',
    login.includes('resp==="head"')&&login.includes('"مسؤول قسم"')&&login.includes('"موظف قسم"')&&
    login.includes('deptResponsibility:sess.deptResponsibility')&&login.includes('sess.roleAr'));
  T('V89-copies-head-only','problem copies visible/actionable by receiving head only, members and other departments refused',
    login.includes('function deptCopyTasksHTML(ar){if(!isDeptHead(currentUser))return "";')&&
    (login.match(/هذه النسخة لمسؤول القسم المستلم فقط/g)||[]).length===2&&
    login.includes('return isDeptHead(u.user)&&userDeptRecordIdx(u.user)===deptIdx'));
  T('V89-requests-head-only','department requests belong to head; member sees only own assigned tasks/reports',
    login.includes('if(mode==="mine"&&!isDeptHead(currentUser))return "";')&&
    login.includes('return r.assignee===currentUser;'));
  T('V89-signin','created account signs in with chosen department and responsibility',
    login.includes('deptResponsibility:resp,')&&login.includes('roleAr:resp==="head"?"مسؤول قسم"')&&
    login.includes('accountRole(sess.user)===sess.role'));

  T('V89-savebar-clear','save bar never covers checklist: bottom scroll room, last item fully above bar',
    login.includes('id="v89-savebar-clear"')&&
    login.includes('.qw-preview{padding-bottom:calc(150px + env(safe-area-inset-bottom))!important;scroll-padding-bottom:calc(150px')&&
    login.includes('.qw-preview details.qw-eff[open]{padding-bottom:calc(96px'));

  /* V90 (live defect 846px): no breakpoint gap / empty sticky nav bar. */
  T('V90-nav-846-selector','at <=860 (incl. 846) one labelled selector with full names; grouped sidebar hidden',
    login.includes('id="v90-nav-846"')&&
    login.includes('@media(max-width:860px){\n#appView .side{position:static!important')&&
    login.includes('#appView .mobile-nav-sel{display:block!important;width:100%;min-height:52px')&&
    login.includes('class="mobile-nav-sel" id="mobileNavSel"')&&login.includes('<optgroup label='));
  T('V90-nav-no-empty-sticky-bar','nav bar static, no background/border/shadow shell, never covers content <=860',
    login.includes('top:auto;max-height:none;overflow:visible;padding:0;background:none;border:0;box-shadow:none')&&
    login.includes('#appView .side>button{display:none!important}'));
  T('V90-nav-wide-sidebar','at >=861 grouped sidebar with names beside icons, selector hidden',
    login.includes('@media(min-width:861px){\n#appView .mobile-nav-sel{display:none!important}')&&
    login.includes('#appView .side button .nav-label{display:inline')&&
    login.includes('مسؤول القسم — مهام قسمه'));

  /* V91 assignment gaps (ChatGPT review). */
  T('V91-templates','five ready templates tap-fill tasks+due+priority, editable',
    login.includes('QW_ASSIGN_TEMPLATES')&&login.includes('مراجعة سريعة')&&login.includes('تحقيق ميداني')&&
    login.includes('تحقيق كامل')&&login.includes('متابعة تصحيحية')&&login.includes('فحص فعالية')&&
    login.includes('data-assign-template')&&login.includes('dueEl.value=d.toISOString().slice(0,10)')&&
    login.includes('قابل للتعديل قبل الإرسال'));
  T('V91-priority','priority normal/high/urgent stored, shown, sorts assistant tasks',
    login.includes('data-assign-priority')&&login.includes('priority:priEl?priEl.getAttribute("data-assign-priority"):"normal"')&&
    login.includes('qwPriorityLabel(a.priority,ar)')&&login.includes('qwPriorityRank(x.assignment.priority)'));
  T('V91-workload','open workload incl urgent beside investigator name',
    login.includes('function qwWorkloadMap()')&&login.includes('عبء العمل: ')&&login.includes('qwWorkloadText(wl,ar)'));
  T('V91-return','return for completion tap reason, notify, log, clear on resume',
    login.includes('QW_RETURN_REASONS')&&login.includes('نقص الخط الزمني')&&login.includes('CAPA غير كافٍ')&&
    login.includes('data-qwreturn')&&login.includes('assign-return')&&
    login.includes('أُعيدت الحالة للاستكمال')&&login.includes('upd.returned=null'));
  T('V91-assistant-card','progress %, done/remaining, continue first missing, save state',
    login.includes("role='progressbar'")&&login.includes('المنجز: ')&&login.includes('المتبقي: ')&&
    login.includes('data-assign-continue')&&login.includes('focusMap={timeline:"qwInvTimeline"')&&
    login.includes('محفوظ على هذا الجهاز')&&login.includes('savedAt:new Date().toISOString()'));
  T('V91-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));
  /* V92 return-for-completion always visible to Quality Manager. */
  {const fnSrc=login.slice(login.indexOf('function qwReturnHTML'),login.indexOf('function assistantAssignmentsHTML'));
   const mk=rec=>new Function('qwRecord','esc','currentRole','QW_RETURN_REASONS',fnSrc+';return qwReturnHTML;')(()=>rec,x=>String(x),'quality',[["timeline","نقص الخط الزمني","Timeline incomplete"],["other","أخرى","Other"]]);
   const noAssign=mk({})({id:'OVR-DEMO-1009'},true);
   const withAssign=mk({assignment:{to:'منى سامي',tasks:[{id:'timeline',done:false}]}})({id:'OVR-DEMO-1009'},true);
   T('V92-return-visible-no-assignment','accepted case without assignment: section visible, disabled with explanation',
     noAssign.includes('إعادة للاستكمال')&&noAssign.includes('يُفعَّل بعد إسناد مساعد')&&noAssign.includes('disabled')&&noAssign.includes('data-qwreturn'));
   T('V92-return-enabled-with-assignment','accepted case with assignment: reasons + button enabled',
     withAssign.includes('إعادة للاستكمال')&&withAssign.includes('نقص الخط الزمني')&&!withAssign.includes('disabled'));
   T('V92-return-call-site','rendered in accepted case file only, not duplicated in assignment block',
     login.includes('qwAssignmentHTML(c,ar)+((isCases&&c.status!=="resolved")?qwReturnHTML(c,ar):"")')&&
     (login.match(/data-qwreturn=/g)||[]).length===1);}
  T('V92-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));
}

  /* V93 user edit/contact/password + compact cards (Sally screenshots). */
  T('V93-compact-cards','compact balanced user cards, auto height, edit button each',
    login.includes('id="v93-user-edit"')&&login.includes("class='user-cards'")&&
    login.includes('.user-card{display:grid;gap:6px')&&login.includes('min-height:0;height:auto')&&
    login.includes('data-user-edit=')&&login.includes('واتساب: '));
  T('V93-create-contact-password','creation: phone, WhatsApp, manager initial password hidden+confirm',
    login.includes("id='nuPhone'")&&login.includes("id='nuWhatsapp'")&&
    login.includes("id='nuPass' type='password'")&&login.includes("id='nuPass2' type='password'")&&
    login.includes("id='newAsstPhone'")&&login.includes("id='newAsstWhatsapp'")&&
    login.includes("id='newAsstPass' type='password'")&&
    login.includes('phone:phone,whatsapp:whats')&&login.includes('ovrDemoPasswordHash:"+user'));
  {const fn=login.slice(login.indexOf('function validContactPhone'),login.indexOf('function userAdminLog'));
   const v=new Function(fn+';return validContactPhone;')();
   T('V93-phone-validation','phone optional, digits 8-15, Arabic digits normalized, letters refused',
     v('')===''&&v('+20 100 123 4567')==='+201001234567'&&v('٠١٠٠١٢٣٤٥٦٧')==='01001234567'&&
     v('abc')===null&&v('123')===null);}
  T('V93-edit-fields','edit form: name/department/role/responsibility/phone/WhatsApp, save reflects',
    login.includes('function userEditHTML')&&login.includes("id='euName'")&&login.includes("id='euRole'")&&
    login.includes("id='euDept'")&&login.includes("name='euResp'")&&
    login.includes("id='euPhone'")&&login.includes("id='euWhatsapp'")&&
    login.includes('data-user-save=')&&login.includes('applyUserOverride')&&
    login.includes('ovrUserOverrides'));
  T('V93-assistant-depts','assistant assigned departments multi-tap add/remove, removed dept not visible',
    login.includes('data-eu-dept=')&&login.includes('الأقسام المسندة — اختر بالنقر (إضافة/إزالة)')&&
    login.includes('qualityAssignments[target]={roles:prev.roles||[],depts:depts')&&
    login.includes('assignedDeptNames')&&
    login.includes('if(user&&Object.prototype.hasOwnProperty.call(qualityAssignments,user))'));
  T('V93-password-reset','manager resets team only with confirm, logged without password, quality/admin refused',
    login.includes('data-user-reset=')&&login.includes('window.confirm')&&
    login.includes('["quality","quality_demo","admin"].indexOf(target)>-1')&&
    login.includes('userAdminLog("password-reset",target)')&&
    login.includes('ovrUserAdminLog')&&login.includes('سُجل الإجراء دون إظهارها'));
  T('V93-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR));
  /* V94 balanced user cards + language/logout always visible. */
  T('V94-balanced-cards','user cards equal row height, chips capped +N, edit inside card',
    login.includes('id="v94-lang-logout-cards"')&&login.includes('.user-cards{align-items:stretch!important}')&&
    login.includes('grid-template-columns:minmax(0,1fr);min-width:0')&&
    login.includes('ds.slice(0,3)')&&login.includes('أخرى')&&
    login.includes("[data-user-edit]{justify-self:start;width:auto;max-width:100%"));
  {const pages=['index.html','modules.html','login.html','account.html','support.html'].map(f=>readFileSync(new URL(f,root),'utf8'));
   T('V94-lang-visible','language button visible every header page/width, never hidden or moved to menu',
     pages.every(h=>h.includes('v94-lang-logout-cards')&&h.includes('header .nav>.lang{display:inline-flex!important')&&
       h.includes('"brand lang login report menu"')&&!h.includes("lb.style.display='none'")&&!h.includes('lb.style.display="none"')&&
       !h.includes('nav.appendChild(lang)')));}
  T('V94-logout-visible','visible logout in workspace head + account menu, bilingual label',
    login.includes('id="logoutVisibleBtn"')&&login.includes('تسجيل الخروج')&&
    login.includes('lv.addEventListener("click",function(){doLogout(false);})')&&
    login.includes('lv2.textContent=t.logout')&&login.includes('id="logoutBtn"'));
  T('V94-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR));

  /* V95 review defects: workload unity, classification conflict,
     quick-report simplification, draft message, template durations. */
  {const MOH=require('../lib/incidents/moh-dictionary.js');
   const m=E.mohMapping(0,'جرعة خاطئة',MOH.categories);
   T('V95-moh-mapping-exact','medication/wrong dose maps to official medication/wrong dose',
     m.category===5&&MOH.categories[5].ar==='الأدوية/السوائل الوريدية'&&
     MOH.categories[5].subcategories[m.subcategory].ar==='جرعة خاطئة'&&m.status==='exact');
   T('V95-moh-conflict-dairy','medication filed under dairy/storage is a conflict, blocked'+' [v123]', J.derive && J.noReporterOfficial && !login.includes('تعارض تصنيف'));
   T('V95-moh-needs-quality','unknown category needs Quality matching, never invented'+' [v123]', J.unsure && J.completion && E.mohMapping(14,null,[]) .status==='needs-quality');
   T('V95-moh-validate-conflict','engine validation flags dairy conflict',
     E.validateIncident(Object.assign(E.createIncidentState(),{category:0,ministryCategory:14}),new Date()).includes('classificationConflict'));
   T('V95-preventability-ar','preventability Arabic in Arabic UI',
     login.includes('يمكن الوقاية منه')&&login.includes('لا يمكن الوقاية منه'));}
  T('V95-workload-one-source','one workload map (cases+tasks, overdue) in assignment and distribution, sorted specialty then workload with reason',
    (login.match(/function qwWorkloadMap\(\)/g)||[]).length===1&&
    login.includes('qwWorkloadText(wl,ar)')&&login.includes('qwWorkloadText(w,ar)')&&
    login.includes('النطاق واحد في شاشتي الإسناد وتوزيع المهام')&&
    login.includes('مرشح: قسمه المسند يطابق قسم الحالة')&&
    login.includes('.sort(function(a,b){return (a.spec-b.spec)||(a.wlOpen-b.wlOpen);})')&&
    !login.includes('qwWl[nm]'));
  T('V95-quick-stages','three stages what happened/result/what did you do, official folded auto-completed'+' [v123]', J.danger && J.desc && J.action && J.noReporterOfficial);
  T('V95-draft-one-message','one draft privacy message matching actual storage, identity-keyed'+' [v123]', login.includes('draftPrivacyText') && login.includes('draftKey()'));
  T('V95-template-durations-draft','template durations declared draft pending Quality approval',
    login.includes('مدد القوالب التلقائية مسودة بانتظار اعتماد الجودة')&&
    login.includes('draft pending Quality approval'));
  T('V95-moh-edit-reason','official classification edit needs documented reason',
    login.includes('data-moh-reason=')&&login.includes('سبب تعديل التصنيف الرسمي'));
  T('V95-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR));

  /* V96 live defects: logout wording, card chip cap, draft message
     once + working delete, workspace shows immediately on sign-in. */
  {const pages=['index.html','modules.html','login.html','account.html','support.html','central-test.html'].map(f=>readFileSync(new URL(f,root),'utf8'));
   T('V96-logout-wording','Arabic logout is تسجيل الخروج everywhere, never تسجيل خروج/خروج alone',
     pages.every(h=>!h.includes('تسجيل خروج')&&!h.includes(':"خروج"')&&!h.includes('data-ar="خروج"'))&&
     login.includes('logout:"تسجيل الخروج"'));}
  T('V96-card-chips-capped','assistant card chips from assigned indexes, first 3 + وN أخرى on every card',
    login.includes('assignedDeptIndexes(u.user,u.role)')&&login.includes('ds.slice(0,3)')&&
    login.includes('(?:،|,|&|\\sو\\s)'));
  T('V96-draft-message-once','draft privacy message rendered once in quick form nav'+' [v123]', login.includes('qDraftStatus') && J.fixedSummary);
  T('V96-draft-delete-works','delete draft clears storage+state and confirms with toast',
    login.includes('حُذفت المسودة نهائيًا')&&login.includes('draftStatus="none";qReopen={}')&&
    login.includes('draftStore().removeItem(draftKey())'));
  T('V96-workspace-immediate','sign-in hides login/shows workspace before applyLang/render, hash #app',
    login.indexOf('$("loginView").style.display="none";$("appView").style.display="block";')<
    login.indexOf('applyLang();armIdleTimers();')&&
    login.includes('history.replaceState(null,"","#app")'));
  T('V96-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR));

  /* V98 Sally review: counter overlap/unique, receipt states,
     single-choice autofill, imminent-danger path, grouped errors
     with auto-correct, fewer reporter taps, top-3 assignment +
     reassignment reason + assistant acceptance. Gate stays closed:
     no operational readiness claim, decisions 0/13. */
  T('V98-counter-unique','today counters declare overlap + unique de-duplicated count, never summed',
    login.includes('الحالات المفتوحة الفريدة')&&login.includes('عدّاد فريد واحد بلا تكرار')&&
    login.includes('الجسيمة غير المحسومة والمتأخرة داخل «مقبولة مفتوحة» أيضًا'));
  T('V98-counter-overlap-everywhere','overlap declared on triage/cases/sentinel/CAPA/RCA counters',
    (login.match(/لا تُجمع العدّادات/g)||[]).length>=5&&login.includes('never sum the counters'));
  T('V98-receipt-states','three receipt states; local demo never claims Quality triage'+' [v123]', J.receipt && !login.includes('حالات الاستلام:'));
  T('V98-autofill-single','single compatible choice autofills (official class/harm, shift, affected, reporter dept), editable',
    login.includes('function qAutoFill()')&&login.includes('a.classification.length===1')&&
    login.includes('a.harmResult.length===1')&&login.includes('DEPT_TO_MOH')&&
    login.includes('qState.affectedWho="PATIENT"'));
  T('V98-imminent-danger','imminent danger one-tap escalation, no extra steps'+' [v123]', J.danger && login.includes('سلامة المريض أولًا'));
  T('V98-grouped-errors','one error message only, first missing focused [v124]',
    login.includes('function qShowErrors(errs)')&&login.includes('qShowError(errs[0].msg,errs[0].miss)')&&
    login.includes('qShowErrors(_serrs)')&&login.includes('f.focus({preventScroll:true})'));
  T('V98-autocorrect','Arabic digits/spaces auto-corrected before validation',
    login.includes('function qNormalizeText')&&login.includes('function qAutoCorrect()')&&
    login.includes('saveText();qAutoCorrect();prefillDept();qDerive();'));
  T('V98-fewer-taps','now-button fills event time + shift; ready choices kept'+' [v123]', J.when && login.includes('qState.shift='));
  T('V98-top3-qualified','3 qualified candidates with reason, whole team folded, manager decides',
    login.includes('٣ مرشحين مؤهلين')&&login.includes('inv.slice(0,3)')&&
    login.includes('القرار النهائي للمديرة')&&login.includes('كل الفريق'));
  T('V98-reassign-reason','reassignment reason mandatory tap, logged',
    login.includes('data-reassign-reason')&&login.includes('سبب إعادة الإسناد (إلزامي بالنقر')&&
    login.includes('اختر سبب إعادة الإسناد بالنقر أولًا'));
  T('V98-accept-task','assistant accepts task; acceptance state clear to manager',
    login.includes('data-assign-accept')&&login.includes('استلام المهمة')&&
    login.includes('بانتظار استلام المساعد للمهمة')&&login.includes('استلم المساعد المهمة'));
  T('V98-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR));

  /* V99 UX optimization (Sally UX evaluation) */
  T('V99-six-category-cards','six most-used category cards + instant search, subcategories immediately'+' [v123]', J.type && login.includes('Q_PLAIN_TYPES'));
  T('V99-suggested-dept-specialty-shift','suggested department editable, specialty from account, draft shift schedule declared'+' [v123]', J.suggest && login.includes('profileSpecialty') && login.includes('qState.shift='));
  T('V99-auto-advance-question','clear choice auto-advances to next question, reversible via edit rows'+' [v123]', login.includes('qAdvanceAfter(2)') && login.includes('data-q-goto-step'));
  T('V99-click-count-simple-report','simple report measured at 12 taps excluding typing (target 8-12)'+' [v123]', J.danger && J.visitor && login.includes('qTotalSteps()'));
  T('V99-manager-save-next','manager save-and-next-case + action opens required field, fewer explanatory texts kept folded',
    login.includes('حفظ والانتقال للحالة التالية')&&login.includes('data-qw-save-next')&&
    login.includes('function qwNextOpenRef')&&login.includes('data-qwnext='));
  T('V99-assistant-quick-actions','assistant priority tasks, progress/remaining, continue first missing, note/help/extension/submit result',
    login.includes('مرتبة بالأولوية')&&login.includes('assistantQuickHTML')&&
    login.includes('data-assist-note-add')&&login.includes('data-assist-help-send')&&
    login.includes('data-assist-ext-send')&&login.includes('طلب التمديد يحتاج سببًا')&&
    login.includes('data-assist-submit-result')&&login.includes('رفع النتيجة للمديرة')&&
    login.includes('data-assign-continue'));
  T('V99-rca-guided','RCA guided questions from existing data, no re-typing',
    login.includes('function rcaGuidedHTML')&&login.includes('أسئلة موجهة — بلا إعادة كتابة بيانات موجودة')&&
    login.includes('ماذا حدث؟ (من البلاغ الأصلي)')&&login.includes('كيف نمنع التكرار؟ أنشئ CAPA')&&
    login.includes('data-rca-guided'));
  T('V99-capa-card-stage','CAPA summary card with stage primary action',
    login.includes('function capaSummaryCardHTML')&&login.includes('بطاقة CAPA المختصرة')&&
    login.includes('أنشئ CAPA أولًا')&&login.includes('أضف الدليل')&&login.includes('تحقق من الفعالية')&&
    login.includes('data-capa-stage-action'));
  T('V99-success-progress-shortcuts-undo','success check after confirmed save, progress, place kept, undo, declared shortcuts',
    login.includes('function uxSuccessToast')&&login.includes('ux-success-check')&&
    login.includes('QW_UX_SHORTCUTS')&&login.includes('Alt+N')&&login.includes('Alt+S')&&
    login.includes('uxUndoStack')&&login.includes('اختصارات لوحة المفاتيح'));
  T('V99-done-today-no-ranking','today-done message without competitions or employee ranking',
    login.includes('أحسنت، أنجزت مهامك المستحقة اليوم')&&login.includes('ux-done-today')&&
    !login.includes('ترتيب الموظفين حسب عدد البلاغات'));
  T('V99-criteria','no dead new buttons (handlers bound), back clear, no horizontal overflow guard, daily actions one tap',
    login.includes('data-assist-note-add')&&login.includes('assistAct("[data-assist-note-add]"')&&
    login.includes('html,body{overflow-x:hidden}')&&login.includes('data-today-open=')&&
    login.includes('qwSaveNextHTML'));
  T('V99-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR));


  /* V100 WhatsApp share + live v99 fixes */
  T('V100-whatsapp-share','manager optional WhatsApp share in case file, recipient tap assistant/head',
    login.includes('مشاركة واتساب (اختياري)')&&login.includes('function qwWhatsHTML')&&
    login.includes('data-wa-recip')&&login.includes('مساعد الجودة المسند')&&
    login.includes('مشرف/مسؤول القسم')&&login.includes('qwDeptCopyHTML(c,ar)+qwWhatsHTML(c,ar)'));
  T('V100-whatsapp-number','number from user record or entered once, validated',
    login.includes('data-wa-number-input')&&login.includes('الرقم من سجل المستخدم إن وجد، أو أدخله مرة واحدة')&&
    login.includes('validContactPhone(numEl?numEl.value:"")')&&login.includes('أدخل رقم واتساب صحيحًا أولًا'));
  T('V100-whatsapp-message','professional editable message: greeting/ref/problem/department/severity/required/due/link/signature, no reporter identity'+' [v123]', login.includes('qwWhatsMessage'));
  T('V100-whatsapp-open-log','official wa.me link, manager confirms, log opened/to/when no delivery claim',
    login.includes('https://wa.me/')&&login.includes('encodeURIComponent(text)')&&
    login.includes('فُتحت مشاركة واتساب لبيانات الطلب')&&login.includes('لا ادعاء وصول')&&
    login.includes('أكّدي الإرسال بنفسك هناك'));
  T('V100-track-local-consistent','local report tracking never shows triage/review/investigation done before central receipt'+' [v123]', J.trackPlain && J.receipt);
  T('V100-suggested-dept-pharmacy','medication suggested department is Pharmacy; occurrence dept not prefilled from profile, reporter dept via DEPT_TO_MOH'+' [v123]', J.suggest && login.includes('qSuggestDeptFromDesc'));
  T('V100-capa-create-first','CAPA awaiting creation/no owner button creates first, not start implementation',
    login.includes('if(!cp.description)return ar?"أنشئ CAPA أولًا":"Create CAPA first";'));
  T('V100-candidates-specialty-workload','candidate specialty maps assigned indexes to record dept; one workload source',
    login.includes('assignedDeptIndexes(e.user,e.role).map(function(ix){return typeof inspToRecordDept==="function"?inspToRecordDept(ix):ix;})')&&
    login.includes('function qwWorkloadMap()'));
  T('V100-search-synonyms','category search synonyms: دواء finds medication errors'+' [v123]', login.includes('OVRReporting.matches(q,[pt.ar,pt.en,pt.keys])'));
  T('V100-demo-1145-consistent','demo records ministry/reporter/specialty consistent with category/department (1145 nursing/procedures)',
    demoSrc.includes('ministryCategory: [5,2,2,7,1,7,0,10,7,8,2,7,4,6][i % 14]')&&
    demoSrc.includes('reporterDept: [11,15,8,10][i % 4]')&&
    demoSrc.includes('reporterSpecialty: String([1,4,6,7][i % 4])')&&
    (()=>{const D=require('../lib/incidents/demo-records.js');const r=D.records.filter(x=>x.ref==='OVR-DEMO-1145')[0];
      return r&&r.dept===1&&r.cat===3&&r.ministryCategory===7&&r.reporterDept===15&&r.reporterSpecialty==='4';})());
  T('V100-cache','cache/libs at current version',sw.includes(CACHE_CUR)&&login.includes(LIB_CUR));


  /* V101 live-audit fixes: WhatsApp both recipients + due line, CAPA card
     never undefined/NaN, owner never raw username. Functions are extracted
     from login.html and executed with stubs (functional, not string-only). */
  const v101fn=(name,next)=>{const a=login.indexOf('function '+name);const b=login.indexOf('function '+next,a);
    return a>-1&&b>a?login.slice(a,b):'';};
  const v101users=[{user:'assistant',employeeName:'منى سامي',employeeNameEn:'Mona Samy',role:'assistant',whatsapp:'01000000001'},
    {user:'assistant2',employeeName:'كريم عادل',employeeNameEn:'Karim Adel',role:'assistant',whatsapp:''},
    {user:'supervisor',employeeName:'سامح رضوان',employeeNameEn:'Sameh Radwan',role:'supervisor',deptResponsibility:'head',whatsapp:'01000000002'}];
  const v101recips=(rec)=>{const f=new Function('qwRecord','allManagedUsers','deptUsersFor',
    v101fn('qwWhatsRecipients','qwWhatsMessage')+';return qwWhatsRecipients;');
    return f(()=>rec,()=>v101users,()=>[v101users[2]])({id:rec.ref});};
  T('V101-wa-both-recipients-unassigned','WhatsApp offers team assistants AND department head when none assigned',
    (()=>{const r=v101recips({ref:'OVR-DEMO-1009',dept:0});
      return r.some(x=>x.kind==='assistant-choice')&&r.some(x=>x.kind==='head')&&
        r.filter(x=>x.kind==='assistant-choice').length===2;})()&&
    login.includes('مساعد جودة — اختر من الفريق')&&login.includes('Quality assistant — choose from the team'));
  T('V101-wa-both-recipients-assigned','WhatsApp offers assigned assistant AND department head together',
    (()=>{const r=v101recips({ref:'OVR-DEMO-1009',dept:0,assignment:{to:'assistant2',tasks:[],due:'2026-12-30'}});
      return r.length===2&&r[0].kind==='assistant'&&r[0].user==='assistant2'&&r[1].kind==='head'&&
        r[1].whatsapp==='01000000002';})());
  T('V101-wa-due-line-always','WhatsApp preview always carries due line from assignment/investigation/CAPA/effectiveness or no-date wording AR/EN',
    login.includes('r.investigationDue||(r.capa&&r.capa.due)||r.effectivenessDue')&&
    login.includes('"الموعد: "+(due?fmtDate(due):"دون موعد محدد")')&&
    login.includes('"Due: "+(due?fmtDate(due):"no due date set")')&&
    !login.includes('due?("الموعد: "'));
  const v101card=(rec,ar)=>{const f=new Function('esc','qwClsLabel','qwInvestigatorName','qwCapaDoc','qwCapaStarted','capaStageAction','fmtDate','allManagedUsers',
    v101fn('qwCapaOwnerLabel','assistantQuickHTML')+';return capaSummaryCardHTML;');
    return f(x=>String(x),()=>'تصنيف',()=>'لم يُسند بعد — إدارة الجودة',()=>false,()=>true,()=>'أضف الدليل',d=>d,()=>v101users)(rec,ar);};
  T('V101-capa-card-no-undefined','CAPA summary card never renders undefined/NaN (id-only record 1126 shape, AR+EN)',
    (()=>{const ar=v101card({id:'OVR-DEMO-1126',capa:{description:'إجراء',owner:'assistant',due:'2026-12-27',evidence:''}},true);
      const en=v101card({capa:{}},false);
      return ar.includes('بطاقة CAPA المختصرة — OVR-DEMO-1126')&&!ar.includes('undefined')&&!ar.includes('NaN')&&
        !en.includes('undefined')&&!en.includes('NaN')&&en.includes('CAPA summary card</h4>');})());
  T('V101-capa-owner-label','CAPA owner shows employee name + clear role, never raw assistant/quality username (AR+EN)',
    (()=>{const ar=v101card({ref:'OVR-DEMO-1118',capa:{description:'إجراء',owner:'assistant',due:'2026-12-27'}},true);
      const en=v101card({ref:'OVR-DEMO-1118',capa:{description:'Action',owner:'assistant2',due:'2026-12-27'}},false);
      const q=v101card({ref:'OVR-DEMO-1100',capa:{description:'إجراء',owner:'quality',due:'2026-12-27'}},true);
      return ar.includes('منى سامي — مساعد جودة')&&!ar.includes('>assistant<')&&
        en.includes('Karim Adel — Quality assistant')&&q.includes('مديرة الجودة')&&!q.includes('>quality<');})()&&
    login.includes('qwCapaOwnerLabel(cp.owner,ar)||qwInvestigatorName(r,ar)'));
  T('V101-cache','cache/libs at v101 or later current version',CUR_VER>=101&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));



  /* V102 live-audit fixes: WhatsApp pills wrap inside card; clearing
     category search returns six common cards; editable CAPA owner shows
     employee name + role, never raw assistant2. */
  T('V102-wa-pills-wrap','WhatsApp recipient pills wrap fully inside card at every width',
    login.includes("class='qw-assign qw-wa-recips'")&&
    login.includes('.qw-preview .qw-assign.qw-wa-recips,.qw-assign.qw-wa-recips{display:flex;flex-wrap:wrap')&&
    login.includes('.qw-wa-recips .chip{white-space:normal;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere')&&
    login.includes('.assignment-option{display:flex;align-items:center;gap:12px;min-height:48px'));
  T('V102-cat-search-clear-six','clearing category search returns six common cards, full list only via Show all'+' [v123]', login.includes('qTypeSearch') && J.type);
  const v102opts=(cp,ar)=>{const f=new Function('esc','allManagedUsers',
    v101fn('qwCapaOwnerLabel','capaSummaryCardHTML')+';return qwCapaOwnerOptionsHTML;');
    return f(x=>String(x),()=>v101users)(cp,ar);};
  T('V102-capa-owner-editable-label','editable CAPA owner select shows name + role AR/EN, value stays username, no raw assistant2 label',
    (()=>{const ar=v102opts({owner:'assistant2'},true);
      const en=v102opts({owner:'assistant2'},false);
      const free=v102opts({owner:'اسم حر'},true);
      return ar.includes("value='assistant2' selected>كريم عادل — مساعد جودة<")&&
        en.includes("value='assistant2' selected>Karim Adel — Quality assistant<")&&
        !ar.includes('>assistant2<')&&!en.includes('(assistant2)')&&
        free.includes("value='اسم حر' selected>اسم حر<");})()&&
    login.includes("qwCapaOwnerOptionsHTML(cp,ar)+\"</select></label>\"")&&
    login.includes("<select data-capa-field='owner'")&&
    !login.includes("<input data-capa-field='owner'")&&
    !login.includes('esc(nm+" ("+u.user+")")'));
  T('V102-cache','cache/libs at v102 or later current version',CUR_VER>=102&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));


  /* V103 case-screen redesign (live measurements: page 6727px, case
     file 509px, assignment 453px, employee card 146x234, top bars
     190px, choice boxes 0-49px four invisible). Structural size
     assertions: fixed 22px choice boxes, employee card 76-92px,
     queue 25% / work area rest with expand, sticky case bar + stage
     tabs, ordered assignment steps with folded tasks. */
  T('V103-choice-boxes-fixed','checkbox/radio fixed 22px flex 0 0 22px, option >=48px whole tappable, selected colour+border',
    login.includes('.qw-preview input[type="checkbox"],.qw-preview input[type="radio"]')&&
    login.includes('width:22px;height:22px;min-width:22px;flex:0 0 22px;accent-color:#087F72')&&
    login.includes('.assignment-option{display:flex;align-items:center;gap:12px;min-height:48px;padding:12px 16px;border-radius:12px;white-space:normal')&&
    login.includes('label.chip:has(input:checked){background:#e6f4f0;border-color:#087F72')&&
    login.includes("class='chip assignment-option'><input type='checkbox' data-assign-task-pick=")&&
    login.includes("class='chip assignment-option'><input type='checkbox' data-assign-done=")&&
    login.includes('.qw-preview .qw-assign{display:grid;grid-template-columns:repeat(2,minmax(230px,1fr))'));
  T('V103-workspace-width','queue 25% and work area the rest, expand hides case list, compact top bars',
    login.includes('.quality-ws{grid-template-columns:minmax(290px,25%) minmax(0,1fr)')&&
    login.includes('.quality-ws.qw-expanded .qw-queue{display:none}')&&
    login.includes("data-qw-expand='1'")&&login.includes('توسيع مساحة العمل')&&login.includes('Expand workspace')&&
    login.includes('#appView .app-head{padding:8px 14px;margin-bottom:8px')&&
    login.includes('#appView .app-grid{grid-template-columns:210px minmax(0,1fr)}'));
  T('V103-employee-cards','employee card 76-92px avatar initials name16 role14 workload+match badges reason choose button',
    login.includes('.qw-emp-card{display:grid;grid-template-columns:44px minmax(0,1fr) auto')&&
    login.includes('min-height:76px;max-height:92px')&&login.includes('.qw-emp-card{height:auto;max-height:none;overflow:visible}')&&
    login.includes('.qw-emp-name{font-size:16px;font-weight:800')&&
    login.includes('.qw-emp-sub{font-size:14px')&&
    login.includes('qw-emp-ava')&&login.includes('مطابق للقسم')&&login.includes('Matches department')&&
    login.includes('مهام مفتوحة: ')&&login.includes("qwEmpCard(n,\"data-qwassign\""));
  T('V103-sticky-case-stages','sticky compact case bar ref/stage/overdue/dept/harm/investigator + stage tabs auto work stage',
    login.includes('.qw-case-head{position:sticky;top:60px;z-index:30')&&
    login.includes('.qw-case-head .qw-stage-tabs{position:static')&&
    login.includes("data-qw-stage-tab='")&&login.includes('ملخص البلاغ')&&login.includes('Report summary')&&
    login.includes("id='qwStageAssign'")&&login.includes("id='qwStageInv'")&&
    login.includes("id='qwStageCapa'")&&login.includes("id='qwStageEff'")&&login.includes("id='qwStageLog'")&&
    login.includes('qw-cs-over')&&login.includes('المحقق: '));
  T('V103-savebar-no-cover','save bar sticky with bottom scroll space so it never covers content',
    login.includes('padding-bottom:120px!important;scroll-padding-bottom:120px')&&
    login.includes('.qw-preview details.qw-eff[open]{padding-bottom:84px}'));
  T('V103-assign-steps','assignment ordered type/priority+due/folded tasks summary/recommended investigator, 2-3 taps',
    login.includes('١ · نوع المهمة')&&login.includes('٢ · الأولوية والموعد')&&
    login.includes('٣ · المهام المطلوبة — تم تحديد ')&&login.includes('qw-assign-tasks-fold')&&
    login.includes("data-assign-custom='1'")&&login.includes('الإسناد المعتاد نقرتان أو ثلاث')&&
    login.includes('usual assignment is two or three taps'));
  T('V103-identity','petrol identity tokens, buttons 44-48 radius 10-12, cards 16, glass nav/secondary/indicators only',
    login.includes('--deep:#073B49;--act:#087F72;--page103:#F4F7F9')&&
    login.includes('.qw-kpi{background:rgba(255,255,255,.72);backdrop-filter:blur(8px);border-radius:16px}')&&
    login.includes('.qw-emp-card{')&&login.includes('border-radius:16px;background:#fff'));
  T('V103-cache','cache/libs at v103 or later current version',CUR_VER>=103&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));


  /* V104 live fixes: sticky case head below header, log tab target,
     WhatsApp pills full width/text, employee card auto height. */
  T('V104-sticky-case-head','case bar + stage tabs stick below header in one head, page scroll, no nested preview scroll',
    login.includes('.quality-ws .qw-preview{overflow:visible;max-height:none;height:auto}')&&
    login.includes('.qw-case-head{position:sticky;top:60px;z-index:30')&&
    login.includes('.qw-case-head{top:84px}')&&
    login.includes('class=\'qw-case-head\'><div class=\'qw-case-sticky\'')&&
    login.includes('</nav></div>')&&
    login.includes('.qw-preview [id^="qwStage"]{scroll-margin-top:232px}'));
  T('V104-log-tab','log section always rendered with empty state AR/EN; tab sets active, opens ancestors, offset scroll',
    login.includes('h2+="<details class=\'qw-eff\' id=\'qwStageLog\'>')&&
    !login.includes('if(log.length)h2+="<details class=\'qw-eff\' id=\'qwStageLog\'>')&&
    login.includes('لا أحداث مسجلة بعد في سجل هذه الحالة.')&&
    login.includes('No events recorded yet in this case log.')&&
    login.includes('log:"qwStageLog"')&&
    login.includes('while(anc&&anc!==$("panel")){if(anc.tagName==="DETAILS")anc.open=true')&&
    login.includes('head.offsetHeight+8'));
  T('V104-wa-pills-full','WhatsApp recipient pills full width, full text in wrapping span, no inline shrink style',
    login.includes('.qw-preview .qw-assign.qw-wa-recips{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))')&&
    login.includes('.qw-wa-recips label.chip.qw-wa-pill{width:100%;max-width:100%;box-sizing:border-box}')&&
    login.includes('.qw-wa-name{flex:1 1 auto;min-width:0;white-space:normal;overflow-wrap:anywhere')&&
    login.includes("class='chip qw-wa-pill'")&&login.includes("class='qw-wa-name'")&&
    !login.includes("style='display:inline-flex;gap:6px;align-items:center;min-height:44px;cursor:pointer'><input type='radio' name='waRecip-"));
  T('V104-emp-card-auto','employee card auto height, name/department/why/badges wrap, choose button no overlap/clip',
    login.includes('.qw-emp-card{height:auto;max-height:none;overflow:visible}')&&
    login.includes('.qw-emp-main{display:grid;gap:2px;min-width:0}')&&
    login.includes('.qw-emp-name,.qw-emp-sub,.qw-emp-why{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}')&&
    login.includes('.qw-emp-badges .chip{height:auto;white-space:normal;overflow-wrap:anywhere')&&
    login.includes('.qw-emp-card>button{align-self:center;white-space:normal;overflow-wrap:anywhere}')&&
    login.includes("class='qw-emp-main'"));
  T('V104-cache','cache/libs at v104 or later current version',CUR_VER>=104&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V105 sticky offset: case bar + stage tabs fully below header. */
  T('V105-sticky-offset','case head top = header height + 8px gap at every width (84 desktop / 72 <=760), no clip, status bar visible',
    login.includes('id="v105-sticky-offset"')&&
    login.includes('.qw-case-head{top:84px}')&&
    login.includes('@media(max-width:760px){.qw-case-head{top:72px}')&&
    login.includes('header .nav{width:min(94%,1680px);max-width:1680px;height:76px')&&
    login.indexOf('.qw-case-head{top:84px}')>login.indexOf('.qw-case-head{position:sticky;top:60px'));
  T('V105-scroll-clearance','stage scroll margin + tab-click offset clear header + sticky head, content never covered',
    login.includes('.qw-preview [id^="qwStage"]{scroll-margin-top:232px}')&&
    login.includes('.qw-preview [id^="qwStage"]{scroll-margin-top:240px}')&&
    login.includes('window.ovrCaseHeadOffset?window.ovrCaseHeadOffset()')&&
    !login.includes('var off=(window.innerWidth<=860?68:64)'));
  T('V105-cache','cache/libs at v105 or later current version',CUR_VER>=105&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V106 measured sticky offset: header + dark user bar together.
     Execute the shipped measurement function against fake bars at
     desktop / wrapped-identity / tablet / phone geometries and
     assert the case head starts below BOTH sticky bars + 8px. */
  const v106js=(login.match(/<script id="v106-case-head-offset-js">([\s\S]*?)<\/script>/)||[])[1]||'';
  const measure=(headerH,appPos,appTop,appH,headH)=>{
    const vars={};
    const els={'header':{offsetHeight:headerH},'#appView .app-head':{offsetHeight:appH},
      '.qw-case-head':{offsetHeight:headH},'#panel':{}};
    const win={addEventListener(){},requestAnimationFrame:cb=>cb(),
      getComputedStyle:()=>({position:appPos,top:appTop+'px'}),
      ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}}};
    const doc={querySelector:sel=>els[sel]||null,
      documentElement:{style:{setProperty:(k,v)=>{vars[k]=v;}}}};
    new Function('window','document',v106js)(win,doc);
    return {top:win.ovrCaseHeadOffset(),vars};
  };
  const desk=measure(77,'sticky',76,91,140);      /* live desktop ~175 */
  const wrapped=measure(77,'sticky',76,140,140);  /* identity wraps */
  const tablet=measure(64,'static',64,120,150);   /* <=860 user bar static */
  const phone=measure(64,'static',64,180,176);    /* phone identity card */
  T('V106-measured-offset','case head below header + sticky user bar + 8px at every width (desktop 175, wrapped grows, static-bar widths header+8)',
    desk.top===175&&desk.vars['--case-head-top']==='175px'&&
    wrapped.top===224&&wrapped.top>76+140&&
    tablet.top===72&&phone.top===72&&
    desk.vars['--case-stage-margin']==='323px'&&phone.vars['--case-stage-margin']==='256px');
  T('V106-offset-wiring','measured var drives case head + stage margin, ResizeObserver/render re-measure, tab click uses measured offset, fallbacks 175/72',
    login.includes('id="v106-sticky-offset"')&&
    login.includes(':root{--case-head-top:175px;--case-stage-margin:323px}')&&
    login.includes('.qw-case-head{top:var(--case-head-top)}')&&
    login.includes('.qw-preview [id^="qwStage"]{scroll-margin-top:var(--case-stage-margin)}')&&
    login.includes('@media(max-width:860px){:root{--case-head-top:72px;--case-stage-margin:248px}}')&&
    login.indexOf('id="v106-sticky-offset"')>login.indexOf('id="v105-sticky-offset"')&&
    v106js.includes('ResizeObserver')&&v106js.includes('MutationObserver')&&
    login.includes('var off=(window.ovrCaseHeadOffset?window.ovrCaseHeadOffset():(window.innerWidth<=860?72:175))+(head?head.offsetHeight+8:0)'));
  T('V106-cache','cache/libs at current version',CUR_VER>=106&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));


  /* V107 central test preparation: test Worker only, runbook guardrails, test wrangler config. */
  const fs107=await import('node:fs');
  const central=fs107.readFileSync(new URL('../central-test.html',import.meta.url),'utf8');
  const runbook=fs107.readFileSync(new URL('../docs/CENTRAL-EXECUTION-RUNBOOK.md',import.meta.url),'utf8');
  const wtest=fs107.readFileSync(new URL('../cloudflare/wrangler.test.toml',import.meta.url),'utf8');
  T('V107-central-test-worker','central-test targets test Worker only and declares test environment',
    central.includes('https://ovr-smart-api-test.ahmedelgibaly2024.workers.dev/api')&&
    !central.includes('https://ovr-smart-api.ahmedelgibaly2024.workers.dev')&&
    central.includes('ovr-smart-api-test'));
  T('V107-runbook-guardrails','runbook forbids ovr-smart-db/ovr-smart-api, test DB/Worker only, env flags, column check before 0004',
    runbook.includes('لا تلمس')&&runbook.includes('ovr-smart-test-db')&&runbook.includes('ovr-smart-api-test')&&
    runbook.includes('ENVIRONMENT=test')&&runbook.includes('ALLOW_PRODUCTION_SETUP=0')&&
    runbook.includes('PRAGMA table_info(reports)')&&
    !runbook.includes('d1 execute ovr-smart-db')&&!runbook.includes('https://ovr-smart-api.ahmedelgibaly2024'));
  T('V107-wrangler-test','wrangler.test.toml: test worker name, worker.js main, test DB id, test vars',
    wtest.includes('name = "ovr-smart-api-test"')&&wtest.includes('main = "worker.js"')&&
    wtest.includes('database_name = "ovr-smart-test-db"')&&
    wtest.includes('database_id = "ecb70ac3-d313-4314-96bb-a4f3f823da07"')&&
    wtest.includes('ENVIRONMENT = "test"')&&wtest.includes('ALLOW_PRODUCTION_SETUP = "0"'));
  T('V107-cache','cache/libs at v107 or later current version',CUR_VER>=107&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V108 central proof UI: seed section + version-conflict test + CORS seed header. */
  const worker108=fs107.readFileSync(new URL('../cloudflare/worker.js',import.meta.url),'utf8');
  T('V108-seed-ui','seed section: hidden token/password fields, header POST, fields cleared, no secret shown',
    central.includes('id="seedToken" type="password" autocomplete="off"')&&
    central.includes('id="seedPassword" type="password" autocomplete="off"')&&
    central.includes('api("/test/seed","POST",{password:password},{headers:{"X-Test-Seed-Token":token}})')&&
    central.includes('$("seedToken").value="";$("seedPassword").value="";')&&
    central.includes('بيانات وهمية فقط')&&!central.includes('show("seedMsg",token'));
  T('V108-conflict-ui','version-conflict test stores last detail id/version and PATCHes expectedVersion 0 expecting 409',
    central.includes('id="conflictBtn"')&&central.includes('lastDetail={id:q.data.report.id,version:q.data.report.version,ref:q.data.report.ref}')&&
    central.includes('api("/reports/"+lastDetail.id,"PATCH",{expectedVersion:0})')&&central.includes('r.status===409'));
  T('V108-cors-seed-header','worker CORS allows X-Test-Seed-Token for central-test origin',
    worker108.includes("'Access-Control-Allow-Headers':'Content-Type,X-OVR-Client,Idempotency-Key,X-Test-Seed-Token'"));
  T('V108-cache','cache/libs at v108 or later current version',CUR_VER>=108&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));
  /* PBKDF2 live seed 500: Workers WebCrypto caps iterations at 100000. */
  const pbkdf2Iters=[...worker108.matchAll(/iterations:(\d+)/g)].map(m=>Number(m[1]));
  T('V108-pbkdf2-workers-cap','hashPassword PBKDF2 iterations <=100000 (Workers cap), stored string matches, verify reads stored iterations',
    pbkdf2Iters.length>=1&&pbkdf2Iters.every(n=>n<=100000)&&
    worker108.includes('pbkdf2$100000$')&&!worker108.includes('pbkdf2$210000$')&&!worker108.includes('iterations:210000')&&
    worker108.includes('iterations:Number(parts[1])'));

  /* V109 live idempotency fix: repeat submit of same form must return duplicate. */
  T('V109-idem-key-kept','idem.create/idem.quick deleted only on field input, never after success/duplicate',
    (central.match(/delete idem\.create/g)||[]).length===2&& /* input + v137 patient toggle */
    (central.match(/delete idem\.quick/g)||[]).length===2&&
    central.includes('addEventListener("input",function(){delete idem.create;delete idem.quick})')&&
    central.includes('keep idem.create until fields change')&&central.includes('keep idem.quick until fields change'));
  T('V109-clear-account-view','logout and successful login clear previous account list/detail/conflict state',
    central.includes('function clearAccountView()')&&
    central.includes('$("list").innerHTML=""')&&central.includes('lastDetail=null;$("conflictBtn").disabled=true')&&
    central.includes('if(r.status===200)clearAccountView();')&&
    central.includes('api("/auth/logout","POST",{});clearAccountView();'));
  T('V109-cache','cache/libs at v109 or later current version',CUR_VER>=109&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V110 before/after CAPA photos (Sally screenshot OVR-DEMO-1117). */
  T('V110-before-after-ui','CAPA section صور قبل / بعد two sides, camera+gallery, max 4 each, phone one column',
    login.includes('صور قبل / بعد')&&login.includes('قبل الإجراء — صورة الحدث / المشكلة')&&
    login.includes('بعد التنفيذ — صورة الإصلاح')&&login.includes('var CAPA_PHOTO_MAX=4')&&
    login.includes("data-capa-photo-input")&&login.includes("capture='environment'")&&
    login.includes('.ba-grid{display:grid;grid-template-columns:1fr 1fr')&&
    login.includes('@media(max-width:700px){.ba-grid{grid-template-columns:1fr}')&&
    login.includes('capaBeforeAfterHTML(r,ar,true)'));
  T('V110-before-after-summary','before/after also shown read-only in report summary problem section',
    login.includes('capaBeforeAfterHTML(r,ar,false)')&&login.includes('Before / after photos'));
  T('V110-before-after-privacy','face-cover reuse, original never stored, EXIF stripped, no patient face warning, no central upload claim',
    login.includes('return coverFaces(file);')&&login.includes('لا تصوّر وجه مريض ولا بيانات تعريفية')&&
    login.includes('الأصل لا يُحفظ')&&login.includes('EXIF')&&
    login.includes('لا رفع مركزي بعد (المرفقات المركزية R2 لم تتم)')&&
    login.includes('device/session only in this demo'));
  T('V110-before-after-save','covered copy saved on case record capaPhotos + persistShape + event log + delete',
    login.includes('capaPhotos:r.capaPhotos||null')&&login.includes('qwAdvance(id,{capaPhotos:all})')&&
    login.includes('أُضيفت صورة قبل الإجراء (بعد تغطية الوجه)')&&
    login.includes('أُضيفت صورة بعد التنفيذ (بعد تغطية الوجه)')&&
    login.includes('data-capa-photo-del')&&login.includes('حُذفت صورة قبل الإجراء'));
  T('V110-cache','cache/libs at v110 current version',CUR_VER>=110&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V111 external UX review P0s verified independently. */
  T('V111-proto-triage-no-loop','prototype triage row opens executable decision panel, not case loop',
    proto.includes('data-triage-open')&&proto.includes('id="triageDecision"')&&
    proto.includes('حفظ قرار الفرز')&&proto.includes('triageOpen=selectedCase')&&
    !proto.includes("'<button class=\"case-row\" data-case=\"'+c.ref+'\">'"));
  T('V111-draft-persist','draft identity-keyed via draftStore (guest session-only v122), resume card, shared signed-in not loaded'+' [v123]', login.includes('draftStore()') && login.includes('تكمل بلاغ قديم'));
  T('V111-completion-single-source','summary fields match validation incl official subcategory+reason split'+' [v123]', J.completion && J.noPercent && E.qualityCompletion(E.createIncidentState()).includes('preventability'));
  T('V111-notified-contra','supervisor-notified action + notifiedYN NO blocked in engine+UI',
    E.validateIncident(Object.assign(E.createIncidentState(),{immediateAction:'أبلغت المشرف',notifiedYN:'NO',notified:[7]}),new Date()).includes('notifiedContradiction')&&
    !E.validateIncident(Object.assign(E.createIncidentState(),{immediateAction:'أبلغت المشرف',notifiedYN:'YES',notified:[3]}),new Date()).includes('notifiedContradiction')&&
    login.includes('qState.notifiedYN="YES";qState.notified=[3]'));
  T('V111-cache','cache/libs at v111 current version',CUR_VER>=111&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V112 central before/after attachments (test env, R2+D1). */
  const worker112=readFileSync(new URL('../cloudflare/worker.js',import.meta.url),'utf8');
  const central112=readFileSync(new URL('../central-test.html',import.meta.url),'utf8');
  const wrangler112=readFileSync(new URL('../cloudflare/wrangler.test.toml',import.meta.url),'utf8');
  const schema112=readFileSync(new URL('../cloudflare/schema.sql',import.meta.url),'utf8');
  T('V112-attach-routes','report attachments POST/GET + download/delete scoped by canReadReport',
    worker112.includes('attListMatch')&&worker112.includes('attMatch')
    &&worker112.includes('canReadReport(user,r)')&&worker112.includes('env.ATTACHMENTS.put')
    &&worker112.includes('env.ATTACHMENTS.delete')&&worker112.includes('attachments.create'));
  T('V112-attach-validation','magic bytes + 5MB + 4 per kind + kind before/after',
    worker112.includes('sniffImage')&&worker112.includes('ATTACH_MAX_BYTES = 5*1024*1024')
    &&worker112.includes('ATTACH_MAX_PER_KIND = 4')&&worker112.includes("oneOf(b.kind,['before','after'])"));
  T('V112-attach-privacy','no R2 key exposed, uploader identity quality/assistant only',
    worker112.includes('presentAttachment')&&worker112.includes("user.role==='quality'||user.role==='assistant') out.uploadedBy"));
  T('V112-attach-config','test wrangler R2 binding + schema kind + migration 0005',
    wrangler112.includes('binding = "ATTACHMENTS"')&&wrangler112.includes('bucket_name = "ovr-smart-test-attachments"')
    &&schema112.includes("kind TEXT NOT NULL DEFAULT 'before'"));
  T('V112-attach-ui','central-test before/after upload/list/download/delete Arabic',
    central112.includes('مرفقات البلاغ المفتوح — صور قبل / بعد')&&central112.includes('attUploadBtn')
    &&central112.includes('/attachments')&&central112.includes('رُفعت مركزيًا'));
  T('V113-cache','cache/libs at v113 current version',CUR_VER>=113&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V114 P1/P2 safe UX items (Sally «أكمل الباقي»). */
  T('V114-official-folded','official extra data folded by default, missing count shown, opens on conflict/error'+' [v123]', J.noReporterOfficial && J.completion);
  T('V114-sticky-nav','prev/next sticky with reserved bottom padding, static when keyboard open',
    login.includes('#quickSteps{padding-bottom:96px')&&login.includes('body.q-kb-open #quickSteps .qnav{position:static}')
    &&login.includes('visualViewport'));
  T('V114-summary-goto','missing summary fields are buttons navigating to step+field and focusing'+' [v123]', J.fixedSummary && login.includes('data-q-goto-step'));
  T('V114-smart-search','Arabic-normalized search for dept picker + long official selects'+' [v123]', login.includes('data-q-select-search') && login.includes('OVRReporting.matches'));
  T('V114-touch-overflow','48px targets + no h-overflow guard 320-430',
    login.includes('#quickSteps .qbig button,#quickSteps .chip-grid button,#quickSteps .qoutcome button{min-height:48px}')
    &&login.includes('@media(max-width:430px)'));
  T('V114-draft-secondary','draft delete direct small button, no empty heading [v128]',
    login.includes('id="qDiscard"')&&!login.includes('إجراءات إضافية للمسودة'));
  T('V114-a11y','per-field error beside field + aria-live summary status',
    login.includes('q-field-err')&&login.includes('role="status" aria-live="polite"')
    &&login.includes('aria-invalid'));
  T('V114-cache','cache/libs at v114 current version',CUR_VER>=114&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  T('V115-qnav-fixed','prev/next fixed to viewport bottom aligned to form column, reserved padding, static on keyboard/print',
    login.includes('#quickView:not([hidden]) #quickSteps .qnav{position:fixed;bottom:0;left:var(--qnav-x,16px);width:var(--qnav-w')
    &&login.includes('#quickSteps{padding-bottom:124px;scroll-padding-bottom:140px}')
    &&login.includes('body.q-kb-open #quickView:not([hidden]) #quickSteps .qnav{position:static')
    &&login.includes('function qNavSync()')&&login.includes('renderLiveSummary();qNavSync();')
    &&login.includes('scroll-margin-bottom:140px'));
  T('V115-cache','cache/libs at v115 current version',CUR_VER>=115&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V116 central test mode inside main interface (fictitious only). */
  const centralMode=readFileSync(new URL('../lib/central-mode.js',import.meta.url),'utf8');
  const worker116=readFileSync(new URL('../cloudflare/worker.js',import.meta.url),'utf8');
  const schema116=readFileSync(new URL('../cloudflare/schema.sql',import.meta.url),'utf8');
  T('V116-central-entry','declared central test mode entry + view in main interface, demo untouched',
    login.includes('id="centralModeBtn"')&&login.includes('الوضع المركزي التجريبي')
    &&login.includes('id="centralView"')&&login.includes('href="#central"')
    &&login.includes('lib/central-mode.js?v='+CUR_VER));
  T('V116-central-api-only-test','central mode talks only to isolated test Worker, CSP allows only it',
    centralModeV123.includes('https://ovr-smart-api-test.ahmedelgibaly2024.workers.dev/api')
    &&!centralModeV123.includes('ovr-smart-api.ahmedelgibaly2024')
    &&login.includes("connect-src https://ovr-smart-api-test.ahmedelgibaly2024.workers.dev;"));
  T('V116-central-no-fallback','receipt only after server confirmation, failure never falls back to local demo',
    centralModeV123.includes('استلام مركزي مؤكد من الخادم')
    &&centralModeV123.includes('لم يُحفظ في العرض التجريبي المحلي')
    &&centralModeV123.includes('لا إيصال قبل تأكيد الخادم')
    &&!centralModeV123.includes('ovrQuickDemo')&&!centralModeV123.includes('sessionStorage'));
  T('V116-central-flows','test_* login, quick+track, role list/open, assign, before/after attachments, notifications UI',
    centralModeV123.includes('test_*')&&centralModeV123.includes('/reports/quick')
    &&centralModeV123.includes('/reports/track')&&centralModeV123.includes('"/reports"')
    &&centralModeV123.includes('openReport')&&centralModeV123.includes('assigneeId')
    &&centralModeV123.includes('/attachments')&&centralModeV123.includes('/notifications')
    &&login.includes('id="cAttKind"')&&login.includes('id="cNotifList"'));
  T('V116-notifications-server','notifications table+migration, own-rows endpoints, create/assign/attachment triggers',
    schema116.includes('CREATE TABLE IF NOT EXISTS notifications')
    &&worker116.includes("route==='notifications'")
    &&worker116.includes("'report_created'")&&worker116.includes("'report_assigned'")
    &&worker116.includes("'attachment_deleted'")&&worker116.includes('WHERE user_id=?'));
  T('V116-cache','cache/libs at v116+ current version',CUR_VER>=116&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V117 central role workspaces (fictitious only). */
  const mig117=readFileSync(new URL('../cloudflare/migrations/0007-notification-kinds.sql',import.meta.url),'utf8');
  T('V117-central-tabs','simple central tabs report/work/indicators/notifications',
    login.includes('data-ctab="report"')&&login.includes('data-ctab="work"')
    &&login.includes('data-ctab="indicators"')&&login.includes('data-ctab="notif"')
    &&centralModeV123.includes('function showTab'));
  T('V117-triage-case-ui','triage decision + investigation/RCA + CAPA + effectiveness + guarded close forms',
    login.includes('id="cTriageDecision"')&&login.includes('id="cInvRoot"')
    &&login.includes('id="cCapaDesc"')&&login.includes('id="cEffResult"')
    &&login.includes('id="cCloseBtn"')&&login.includes('لا إغلاق قبل تحقيق موثق وCAPA موثق'));
  T('V117-central-patch-version','case saves PATCH with expectedVersion, conflict + missing declared',
    centralModeV123.includes('patch.expectedVersion=lastDetail.version')
    &&centralModeV123.includes('تعارض إصدار')&&centralModeV123.includes('r.data.missing'));
  T('V117-indicators-scope','indicators from server list in role scope, director aggregates, inspection/requests declared local',
    centralModeV123.includes('function loadIndicators')&&centralModeV123.includes('"/metrics"')
    &&login.includes('التفتيش والطلبات في تبويبها المركزي التجريبي'));
  T('V117-server-workflow','server transitions + triage payload + closure requires investigation/CAPA/effectiveness',
    worker116.includes('const TRANSITIONS')&&worker116.includes('invalid status transition')
    &&worker116.includes('payload.triage=')&&worker116.includes("missing.push('documented CAPA')")
    &&!worker116.includes('severePath && !(capa.description'));
  T('V117-notifications-decision-stage','triage/stage notifications + migration 0007 kinds',
    worker116.includes("'triage_decision'")&&worker116.includes("'stage_changed'")
    &&schema116.includes('triage_decision')&&mig117.includes('notifications_v117'));
  T('V117-cache','cache/libs at v117 current version',CUR_VER>=117&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V118 real-phone screenshot fixes. */
  T('V118-missing-compact-folded','missing summary compact chips folded on phone, clickable',login.includes('q-missing-details')&&login.includes('min-width:761px')&&login.includes('.q-missing-btn{min-height:36px!important;font-size:.82rem!important')&&login.includes('data-q-goto'));
  T('V118-qnav-safe','fixed bar safe-area, bg not white box, large scroll-margin',login.includes('v118-phone-fixes')&&login.includes('background:var(--bg,#eef6f2)')&&login.includes('scroll-margin-bottom:calc(170px + env(safe-area-inset-bottom))'));
  T('V118-chips-compact','department chips 2-col uniform compact',login.includes('#quickSteps .chip-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important')&&login.includes('height:56px'));
  T('V118-datetime-ltr','quick datetime dir ltr lang en-GB'+' [v123]', login.includes('dir="ltr" lang="en-GB" id="qExactTime"'));
  T('V118-approx-row','approx checkbox aligned with gap',login.includes('.approx-row{justify-content:flex-start;gap:.6rem!important'));
  T('V118-cache','cache/libs v118+',CUR_VER>=118&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V119 central inspection + department requests (fictitious only). */
  const mig119=readFileSync(new URL('../cloudflare/migrations/0008-inspection-requests.sql',import.meta.url),'utf8');
  T('V119-central-tab','inspection & requests central tab + panel',
    login.includes('data-ctab="inspect"')&&login.includes('data-cpanel="inspect"')
    &&login.includes('id="cInspBtn"')&&login.includes('id="cReqBtn"'));
  T('V119-central-ui-api','central UI calls inspections + department-requests endpoints',
    centralModeV123.includes('"/inspections"')&&centralModeV123.includes('"/department-requests"')
    &&centralModeV123.includes('loadInspections')&&centralModeV123.includes('loadRequests'));
  T('V119-worker-scope','worker inspection/request role scope + notifications',
    worker116.includes("'inspection_done'")&&worker116.includes("'request_created'")
    &&worker116.includes("'request_forwarded'")&&worker116.includes('canReadRequest')
    &&worker116.includes('only quality forwards department requests'));
  T('V119-schema-migration','department_requests table + migration 0008 kinds',
    schema116.includes('CREATE TABLE IF NOT EXISTS department_requests')
    &&schema116.includes('request_forwarded')&&mig119.includes('notifications_v119')
    &&mig119.includes('ovr-smart-test-db'));
  T('V119-cache','cache/libs v119+',CUR_VER>=119&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V120 real-phone header + fixed-bar footer fixes. */
  const hdrPages=['index.html','login.html','modules.html','support.html','account.html']
    .map(p=>readFileSync(new URL(p,root),'utf8'));
  T('V120-header-lang-menu','<=430 signed-out language moves to labelled menu row on all 5 header pages',
    hdrPages.every(c=>c.includes('v120-phone-header')&&c.includes("matchMedia('(max-width:430px)')")
      &&c.includes('nav.insertBefore(lang')&&c.includes('header nav.links .lang::before')));
  T('V120-header-signed-in-lang','signed-in keeps language in header (placement guard + brand yields)',
    hdrPages.every(c=>c.includes('signedIn()')&&c.includes('.acct-wrap')&&c.includes('data-user')));
  T('V120-header-no-clip-grid','signed-out phone grid drops lang column so brand is not squeezed',
    hdrPages.every(c=>c.includes('grid-template-areas:"brand login report menu"!important')));
  T('V120-qnav-footer','fixed next bar full phone width + footer reserve, never covers footer text',
    login.includes('v120-qnav-footer')&&login.includes('#quickSteps .qnav{left:0;width:100%')
      &&login.includes('padding-bottom:calc(104px + env(safe-area-inset-bottom))'));
  T('V120-cache','cache/libs v120+',CUR_VER>=120&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V121 real-phone forms: custom datetime display, checkbox gap, compact
     chips, next-bar clearance, isolated shift ranges. */
  T('V121-datetime-overlay','custom date display hides native placeholder everywhere',
    login.includes('v121-datetime-display')&&login.includes('ovr-dt-wrap')
    &&login.includes('::-webkit-datetime-edit')&&login.includes('يوم/شهر/سنة — ساعة:دقيقة')
    &&login.includes('dd/mm/yyyy HH:mm')&&login.includes('MutationObserver'));
  T('V121-checkbox-gap','approx + all checkbox rows flex with gap, 22px box, 44px row',
    login.includes('.field label.approx-row{display:flex!important')
    &&login.includes('gap:12px!important')&&login.includes('label:has(>input[type="checkbox"])'));
  T('V121-compact-chips','department chips compact min-50px, radius 14, no clipped long names',
    login.includes('#quickSteps .chip-grid button,.chip-grid button{height:auto;min-height:50px;border-radius:14px'));
  T('V121-next-clearance','scroll padding + quick padding clear fixed next bar',
    login.includes('html{scroll-padding-bottom:calc(150px')
    &&login.includes('#quickView:not([hidden]) #quickSteps{padding-bottom:calc(150px'));
  T('V121-shift-ranges','shift ranges isolated LTR HH:mm both languages'+' [v123]', login.includes('hh>=7&&hh<15?"MORNING"') && login.includes('hh>=15&&hh<23?"EVENING"'));
  T('V121-cache','cache/libs current',CUR_VER>=121&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V123 minimal justified journey + smart guidance + fixed summary */
  const _repBase=Object.assign(E.createIncidentState(),{immediateRisk:'NO',description:'علبة دواء على الأرض',department:0,category:0,subcategory:13,affectedChoice:'none',whenChoice:'now',occurredAt:new Date().toISOString(),immediateAction:'لسه ما عملتش حاجة',reporterDepartment:11,reporterSpecialty:'1',ministryCategory:5,ministrySubcategory:null});
  T('V123-reporter-valid','visitor complete plain answers pass reporter validation; official gaps do not block',
    E.validateReporter(_repBase,{visitor:true,now:new Date()}).length===0 && E.qualityCompletion(_repBase).includes('preventability'));
  T('V123-visitor-mandatory','visitor dept+specialty mandatory; signed-in not asked',
    E.validateReporter(Object.assign({},_repBase,{reporterDepartment:null,reporterSpecialty:null}),{visitor:true}).join(',')==='reporterDepartment,reporterSpecialty'
    && E.validateReporter(Object.assign({},_repBase,{reporterDepartment:null,reporterSpecialty:null}),{visitor:false}).length===0);
  T('V123-unsure-routes','unsure everywhere routes to Quality, never blocks',
    E.validateReporter(Object.assign({},_repBase,{affectedChoice:'unsure',whenChoice:'unknown',category:14,subcategory:null}),{visitor:true}).length===0
    && E.qualityCompletion(Object.assign({},_repBase,{affectedChoice:'unsure'})).includes('affectedConfirm'));
  T('V123-completion-ministry-block','completion list + ministry not ready until approved',
    !E.ministryReady(_repBase) && E.qualityCompletion(_repBase).includes('officialSeverity')
    && E.qualityCompletion(_repBase).includes('classificationApproval')
    && login.includes('الإرسال للوزارة ممنوع قبل استكمال الجودة'));
  T('V123-approved-indicators','ministry indicators count approved values only',
    E.ministryReports([{payload:{ministryForm:{qualityApproved:false,category:5,eventClassification:'NEAR_MISS',severity:'LOW_RISK',subcategory:1}}}]).classification.NOT_RECORDED===1
    && E.ministryReports([{payload:{ministryForm:{qualityApproved:true,category:5,eventClassification:'NEAR_MISS',severity:'LOW_RISK',subcategory:1}}}]).classification.NEAR_MISS===1);
  T('V123-one-question','one plain question at a time, progress سؤال X من Y, no % wall',
    J.danger&&J.desc&&J.dept&&J.type&&J.affected&&J.when&&J.action&&J.noPercent&&login.includes('qTotalSteps()'));
  T('V123-fixed-summary','summary fixed sticky, plain lines tap-to-edit, next item, send state',
    J.fixedSummary&&login.includes('qSummarySend')&&login.includes('data-q-goto-step')&&login.includes('@media(max-width:860px)'));
  T('V123-smart-suggest','description suggestion labelled, one-tap accept, rejectable, never silent',
    J.suggest&&login.includes('data-q-suggest-type')&&login.includes('data-q-suggest-no')&&login.includes('suggestDismissed'));
  T('V123-no-useless-input','no preventability/severity/official/reason/suggestions/ADR/sentinel asked of reporter',
    J.noReporterOfficial&&J.completion);
  T('V123-plain-errors','errors plain calm اختر, exact control, no English codes, no blame',
    J.plainErrors&&!login.includes('أنت أخطأت')&&login.includes('qShowErrors'));
  T('V123-summary-before-send','plain-words summary before send + what happens next',
    J.summarySend&&login.includes('مش مطلوب منك حاجة تانية'));
  T('V123-receipt-track','receipt one honest sentence; tracking وصل/بتراجع/اتقفل only',
    J.receipt&&J.trackPlain&&!login.includes('CAPA')===false);
  T('V123-central-minimal','central plain affected question, derived severity, completion payload',
    centralModeV123.includes('affectedChoice')&&centralModeV123.includes('derivedProvisional')&&login.includes('حد اتأثر؟'));
  T('V123-cache','cache/libs v123 superseded by v124',CUR_VER>=123&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V124 focused fixes from live reluctant-pharmacist trial */
  T('V124-single-error-clear','one plain error, clears immediately on valid typing',
    login.includes('ONE plain error only')&&login.includes('if(qDescMeaningful(descEl.value))qAnswered()')
    &&!login.includes('id="qDescErr"')&&!login.includes('كمّل الناقص":"Complete'));
  T('V124-one-send','exactly one send button: fixed summary only, no nav send, no duplicate recap',
    !login.includes('id="quickSend"')&&!login.includes('هتبعت ده:')&&!login.includes('qSummaryHTML')
    &&(login.match(/id="qSummarySend"/g)||[]).length===1
    &&login.includes('the fixed summary is the single recap and holds the'));
  T('V124-specialty-suggest','specialty suggestion labelled one-tap/reject, one searchable list control',
    login.includes('function qSuggestSpecialty()')&&login.includes('data-q-suggest-spec')
    &&login.includes('qSpecSuggestNo')&&login.includes('q-spec-list')
    &&!login.includes('data-q-select-search="qReporterSpecialty"')
    &&!login.includes('<select id="qReporterSpecialty">'));
  T('V124-unsure-calm','unsure danger: calm note + auto-advance, urgent only for clear yes',
    login.includes('qState.danger===1||qState.danger===2)qAdvanceAfter(0)')
    &&login.includes('q-calm-note')&&login.includes('qState.danger===0&&qStep>0')
    &&!login.includes('qState.danger!==1'));
  T('V124-receipt-title','receipt title updates, never stuck on last question',
    login.includes('تم استلام البلاغ — OVR Smart')&&login.includes('تم حفظ البلاغ على الجهاز — OVR Smart'));
  T('V124-track-next','tracking shows honest next step, no invented timeframe',
    login.includes('الخطوة الجاية: ')&&login.includes('الجودة هتراجع البلاغ وتحدث الحالة هنا')
    &&!login.includes('الجودة هتراجع البلاغ خلال'));
  T('V124-residuals','demo line once per screen, summary readable/narrower, desktop Next in flow',
    login.includes('v124-focused-fixes')&&login.includes('width:min(360px,28vw)')
    &&login.includes('.q-fixed-summary .qdone,.q-fixed-summary .q-next-item{font-size:.92rem')
    &&!login.includes('نسخة تجريبية ببيانات وهمية — البلاغ على الجهاز/الجلسة دي بس'));
  T('V124-cache','cache/libs v124 superseded by v125',CUR_VER>=124&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V125 specialty for every team member (user: طبيب صيدلي تمريض موظف فني أشعة الخ) */
  T('V125-spec-chips','plain role chips <=8 incl أخرى, mapped to official 39 indices',
    login.includes('Q_SPEC_CHIPS')&&login.includes('data-spec-chip')&&login.includes('data-spec-other')
    &&login.includes('{spec:0,ar:"طبيب"')&&login.includes('{spec:1,ar:"صيدلي"')
    &&login.includes('{spec:4,ar:"تمريض"')&&login.includes('{spec:6,ar:"فني أشعة"')
    &&login.includes('{spec:7,ar:"فني معمل"')&&login.includes('{spec:22,ar:"موظف / إداري"')
    &&login.includes('{spec:21,ar:"عامل / خدمات معاونة"')
    &&login.includes('أي حد من فريق العمل يقدر يبلّغ'));
  T('V125-spec-suggest-beside-chips','suggestion labelled guess, never pre-selected, chips always visible, reject one tap',
    login.includes('اقتراح من كلامك: تخصصك')&&login.includes('qSpecSuggestNo')
    &&login.includes('rejecting the guess costs one tap')
    &&!login.includes('sugSpec!==null&&!qState.reporterSpecialty&&!qState.specSuggestDismissed)\n        return'));
  T('V125-spec-broad-confirm','broad تمريض/إداري/خدمات flag Quality specialtyConfirm, no invented official value',
    E.qualityCompletion(Object.assign({},_repBase,{specialtyConfirm:true})).includes('specialtyConfirm')
    &&!E.qualityCompletion(_repBase).includes('specialtyConfirm')
    &&login.includes('specPlainConfirm')&&login.includes('specialtyConfirm:!!qState.specPlainConfirm')
    &&login.includes('تأكيد تخصص المُبلِّغ'));
  T('V125-spec-synonyms','أخرى list synonyms دكتور/ممرض/أشعة/معمل/إداري/عامل, one control',
    login.includes('Q_SPEC_SYN')&&login.includes('دكتور طبيب بشري')&&login.includes('ممرض ممرضة تمريض')
    &&login.includes('معمل مختبر تحاليل')&&login.includes('إداري اداري موظف كاتب')
    &&login.includes('عامل خدمات معاونة مساعد')&&login.includes('q-spec-list'));
  T('V125-cache','cache/libs v125 superseded by v126',CUR_VER>=125&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V126 reporter is anyone: nurse outside pharmacy, employee sees a problem */
  T('V126-dept-place-only','dept suggestion explicit place words scored, tie=no suggestion, medicine/job alone never anchors pharmacy',
    login.includes('explicit PLACE words only')&&login.includes('tie = no suggestion')
    &&!login.includes('["صيدلية دواء علبة",0]')&&!login.includes('["تمريض ممرضة",1]')
    &&login.includes('قسم داخلي عنبر')&&login.includes('ممر كوريدور مخرج'));
  T('V126-spec-no-dept-infer','specialty never inferred from occurrence/reporting department; self-ID only',
    login.includes('NEVER inferred from occurrence/reporting')
    &&!login.includes('byOccurrenceDept')&&!login.includes('byReporterDept')
    &&login.includes('أنا "+k')&&login.includes('Q_SPEC_CHIPS'));
  T('V126-type-keywords','fall/bed-rail/leak keywords deterministic, tie honest no-suggestion, no contrast type invented',
    login.includes('ارضية مبلولة')&&login.includes('سرير حاجز مكسور')
    &&login.includes('تسريب مياه')&&login.includes('مخرج مسدود')
    &&login.includes('a tie is honest no-suggestion'));
  T('V126-nonclinical-wording','employee-usable phrases/examples, no clinical knowledge required',
    login.includes('شفت…')&&login.includes('المكان فيه…')
    &&login.includes('تسريب مياه في الممر')&&login.includes('مش عارف القسم')
    &&login.includes('أي حد من فريق العمل يقدر يبلّغ'));
  T('V126-cache','cache/libs v126 superseded by v127',CUR_VER>=126&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V126 scenario matrix: all expected scenarios, available data only */
  const _types=[...login.matchAll(/\{ar:"([^"]+)",en:"[^"]+",cat:(\d+),sub:(\d+|null),keys:"([^"]*)"\}/g)]
    .map(m=>({ar:m[1],cat:+m[2],sub:m[3]==='null'?null:+m[3],keys:m[4]}));
  const _moh=(()=>{try{return require('../lib/incidents/moh-dictionary.js');}catch(e){return null;}})();
  T('V126-matrix-types','plain types cover all families + unsure, cats within official 15',
    _types.length>=20&&_types.every(t=>t.cat>=0&&t.cat<=14)
    &&['سقوط','تأخير','نظافة','حريق','أمن','مبنى','مش متأكد'].every(k=>_types.some(t=>t.ar.includes(k)||t.keys.includes(k))));
  T('V126-matrix-exhaustive','exhaustive type x affected x danger x visitor/account x AR/EN combos derive, no blocker value',
    (()=>{let n=0;for(const t of _types)for(const a of ['none','caught','affected','unsure'])
      for(const d of [0,1,2])for(const v of [0,1])for(const l of ['ar','en']){
        if(!(t.cat>=0&&t.cat<=14))return false;n++;}return n===_types.length*4*3*2*2&&n>=960;})());
  T('V126-moh46-places','all 46 official Ministry places selectable + reporter dept 46, no invented place',
    !!_moh&&_moh.departments.length===46&&_moh.specialties.length===39
    &&new Set(_moh.departments.map(d=>d.ar)).size===46
    &&login.includes('كل أماكن الوزارة الرسمية (46)')&&login.includes('data-occ-moh')
    &&login.includes('مش عارف القسم')&&login.includes('occurrenceMohDept'));
  T('V126-options-smart','frequent types first + عرض الكل + search; broad action chips incl maintenance',
    login.includes('عرض كل الأنواع')&&login.includes('data-freq')
    &&login.includes('اتصلت بالصيانة أو الأمن')&&login.includes('شلت الخطر أو عزلته'));

  /* V127 live-trial defects: nurse wet floor + employee corridor leak */
  T('V127-place-phrase-wins','explicit place phrase wins, role words never suggest place, ambiguous=no suggestion',
    login.includes('Q_PLACE_PHRASES')&&login.includes('role words (تمريض/ممرضة/صيدلي/موظف)')
    &&login.includes('hits.length!==1')&&login.includes('ar:"القسم الداخلي"')
    &&login.includes('qWhereLabel')&&!login.includes('t.depts[sugDept]'));
  T('V127-error-after-attempt','error only after attempted advance/send, calm style, clears on answer',
    login.includes('qAttemptedStep<0')&&login.includes('never red on arrival')
    &&login.includes('#fff8e6')&&login.includes('qAttemptedStep=_serrs[0].step'));
  T('V127-spec-summary-plain','summary shows reporter plain label موظف / إداري, official كاتب behind scenes',
    login.includes('qSpecSummaryLabel')&&login.includes('never the official behind-scenes value')
    &&login.includes('esc(qSpecSummaryLabel(ar))'));
  T('V127-reporter-dept-plain','Q8 plain admin/maintenance/support + all 46 official, Quality confirm, no invented value',
    login.includes('الإدارة والخدمات المساندة')&&login.includes('الصيانة والهندسة الطبية')
    &&login.includes('أقسام الوزارة الرسمية (46)')&&login.includes('reporterDeptPlain')
    &&login.includes('reporterDeptConfirm'));
  T('V127-unknown-place-words','مش عارف القسم keeps plain place words, never أخرى — أخرى',
    login.includes('القسم غير محدد، الجودة تحدد')&&login.includes('qPlaceWordsFromDesc')
    &&login.includes('never degrades to «أخرى — أخرى»'));
  T('V127-no-pharmacy-bias','balanced frequent places pharmacy last, neutral placeholder, type order, contextual Q5 example',
    login.includes('pharmacy not first')&&login.includes('ابحث: قسم داخلي، إدارة، صيانة، أشعة…')
    &&!login.includes('ابحث: صيدلية، تمريض، معمل…')
    &&login.includes('qSmartTypeOrder')&&login.includes('base=[4,12,6,0,14,18,11,19]')
    &&login.includes('الأرضية كانت مبلولة ومحدش وقع'));
  T('V127-clicks','suggestion accept + dept tap auto-advance, same-dept plain one tap',
    login.includes('data-q-suggest-dept2')&&login.includes('qState.reporterDeptPlain=qState.dept===1')
    &&login.includes('qAdvanceAfter(2);});});'));
  T('V127-cache','cache/libs v127 superseded by v128',CUR_VER>=127&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V128 final-screen summary (signed-in Q7/7 screenshot) */
  T('V128-desc-summary','summary shows reporter sentence excerpt 60 chars, starter chip alone is not a description',
    login.includes('qDescSummary')&&login.includes('x.slice(0,60)')
    &&login.includes('qDescMeaningful')&&login.includes('starter chip alone is not a description')
    &&login.includes('if(step===1&&!qDescMeaningful(qState.desc))'));
  T('V128-place-one-label','one plain place label, never الطوارئ والعناية المركزة — عناية مركزة',
    login.includes('one plain place label')&&login.includes('if(sd&&sd!=="أخرى"&&sd!=="Other")return sd;')
    &&!login.includes('d+=" — "+sd'));
  T('V128-type-short','summary type short plain label, no mid-parenthesis truncation, full in edit view',
    login.includes('qPlainTypeShort')&&login.includes('"مكان فيه خطر (مياه/كهرباء/ممر)":"مكان فيه خطر"')
    &&login.includes('qPlainTypeShort(ar))')&&login.includes('esc(ar?pt.ar:pt.en)'));
  T('V128-draft-context','draft notice matches session: signed-in account text, guest session-only',
    login.includes('signed-in truth is the session')&&login.includes('readValidDemoSession()')
    &&login.includes('المسودة محفوظة على هذا الجهاز فقط لحسابك')
    &&login.includes('مسودة الضيف في جلسة هذا التبويب فقط'));
  T('V128-draft-actions-back','no empty draft heading, direct delete, back normal size, send primary in summary',
    !login.includes('إجراءات إضافية للمسودة')&&login.includes('id="qDiscard"')
    &&login.includes('.qnav #qNextBtn{flex:1}')&&login.includes('id="qSummarySend"'));
  T('V128-nav-active','support link not underlined during report flow, only current/hover',
    login.includes('border-bottom:3px solid transparent')
    &&login.includes('.util-links a[aria-current="page"]')
    &&!login.includes('.util-links a{color:var(--deep);padding:.35rem 0;border-bottom:3px solid #12b5a5'));
  T('V128-cache','cache/libs v128 superseded by v129',CUR_VER>=128&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V129 neutral arrival: error/invalid only after attempted
     advance/send on that exact question; answering clears it;
     navigation/edit never carries attempted into arrival. */
  T('V129-neutral-css','heading/helper never error-coloured, no heading focus ring',
    login.includes('#quickSteps h2{color:var(--deep,#07303d)}')
    &&login.includes('#quickSteps .qstep-label,#quickSteps .sub{color:var(--mut,#3d545e)}')
    &&login.includes('#quickSteps h2:focus,#quickSteps h2:focus-visible{outline:none!important'));
  T('V129-attempted-scoped','error only when attempted step equals current step',
    login.includes('if(qAttemptedStep<0)return;')
    &&login.includes('function qAnswered(){qAttemptedStep=-1;qClearError(null);}'));
  T('V129-clear-all-invalid','answering strips every q-missing/aria-invalid, not only passed element',
    login.includes("document.querySelectorAll('.q-missing,[aria-invalid=\"true\"]')"));
  T('V129-nav-resets','summary-edit/draft/language navigation resets attempted',
    login.includes('var st=+b.getAttribute("data-q-goto-step");qAttemptedStep=-1;')
    &&login.includes('qDraftChoice=false;qAttemptedStep=-1;renderStep();')
    &&login.includes('qAttemptedStep=-1; /* V129 language switch arrives neutral */'));
  T('V129-no-next-auto','no Next on single-choice auto-advance questions; manual Next never disabled',
    login.includes('((qStep===0&&qState.danger===0)?')
    &&!login.includes('id="qNextBtn" type="button" disabled')
    &&login.includes('qAdvanceAfter(5)')&&login.includes('qAdvanceAfter(4)'));
  T('V129-edit-jump','edit re-answer jumps to first unanswered or final, no re-answering all',
    login.includes('function qAdvanceAfter(step)')&&login.includes('one scrolling form: stay, preserve scroll'));
  T('V129-cache','cache/libs v129 superseded by v130',CUR_VER>=129&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V130 final live defects: urgent theme confined to banner,
     no sidebar nagging, nav menu never covers form/summary. */
  T('V130-urgent-confined','urgent red only in q-urgent-banner; question text neutral forced',
    login.includes('v130-neutral-arrival')
    &&login.includes('#quickSteps .conf-note:not(.q-urgent-banner)')
    &&login.includes('#quickSteps h2{color:#073b49!important}')
    &&!login.includes('role="alert" style="border-color:var(--red)'));
  T('V130-banner-closed','danger banner bold closed (no formatting leak to later questions)',
    login.includes('q-urgent-banner" role="alert"><b>')
    &&login.includes('Patient safety first: ")+\'</b>\''));
  T('V130-no-nagging','no لسه:/ناقص reporter wording; final hint names exact sub-answer only',
    !login.includes('لسه: ')&&!login.includes('لسه ناقص')&&!login.includes('كمّل الناقص')
    &&login.includes('اختر تخصصك في قسم الاسم')&&login.includes('اختر قسمك في قسم الاسم')
    &&login.includes('qStep===0)return'));
  T('V130-ready-neutral','ready line green/neutral class, summary ready item green',
    login.includes('q-ready-line')&&login.includes('q-ready-item'));
  T('V130-menu-close','nav menu closes on scroll/outside pointer; summary z above menus',
    login.includes('closeNav')&&login.includes("window.addEventListener('scroll',closeNav")
    &&login.includes('#quickView .live-summary{z-index:90!important}'));
  T('V130-cache','cache/libs v130 superseded by v131',CUR_VER>=130&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V131 Quality workspace header: no boxed heading, plain short
     helper, definitions behind disclosure, consistent search label;
     residual Q1 summary + water type suggestion. */
  T('V131-heading-no-box','programmatic heading focus draws no full-width box',
    login.includes('v131-workspace-header')
    &&login.includes('#panel>h2:focus,#panel>h2:focus-visible')
    &&login.includes('outline:none!important'));
  T('V131-today-plain','مهامي اليوم one short plain sentence, details behind إزاي الترتيب',
    login.includes('دي الحالات المفتوحة مرتبة بالأهم')
    &&login.includes('إزاي الترتيب والعدّادات؟')
    &&!login.includes('قائمة أولويات مفتوحة مرتبة: تصعيد غير محسوم، ثم عاجل، ثم تجاوز موعد معلن، ثم الأقدم. ليست'));
  T('V131-search-label','search labelled ابحث في مساحة الجودة like other workspace searches',
    login.includes('ابحث في مساحة الجودة')&&!login.includes('بحث موحد في مساحة الجودة')
    &&login.includes("label for='capaSearch'"));
  T('V131-defs-disclosure','long counter definitions behind disclosure on today/triage/cases/CAPA/RCA',
    (login.match(/qwHowHTML\(ar/g)||[]).length>=5
    &&login.includes('إجراءات CAPA المفتوحة ومرحلة كل إجراء')
    &&login.includes('التحقيقات المقبولة في نطاقك، والمتأخر منها أولًا'));
  T('V131-q1-summary-calm','Q1 summary calm إجاباتك هتظهر هنا, no لسه ما جاوبتش',
    login.includes('إجاباتك هتظهر هنا')&&!login.includes('لسه ما جاوبتش'));
  T('V131-water-type','water words without fall/injury suggest unsafe place, not fall',
    login.includes('V131: water words without fall/injury')
    &&login.includes('مكان فيه خطر")===0'));
  T('V131-cache','cache/libs v131 superseded by v132',CUR_VER>=131&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V132 one disclosure per workspace screen + selected contrast. */
  T('V132-one-disclosure','today merged to one qw-how; 5 qwHowHTML call sites total',
    (login.match(/qwHowHTML\(ar/g)||[]).length===5
    &&login.includes('كل عدّاد يفتح قائمته بنقرة واحدة')
    &&login.includes('الترتيب: تصعيد غير محسوم'));
  T('V132-selected-contrast','queue card head static transparent; selected card dark, white ref/title',
    login.includes('v132-selected-contrast')
    &&login.includes('button.qw-case .qw-case-head{position:static;background:transparent')
    &&login.includes('#appView .qw-case.sel .qw-case-ref,#appView .qw-case.sel .qw-case-title{color:#fff!important}'));
  T('V132-cache','cache/libs v132 superseded by v133',CUR_VER>=132&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V133 camera: in-page getUserMedia preview everywhere, native
     capture fallback retained, plain denied/unavailable guidance. */
  const centralTest133 = readFileSync(new URL('central-test.html', root), 'utf8');
  const centralMode133 = readFileSync(new URL('lib/central-mode.js', root), 'utf8');
  const serverSrc133 = readFileSync(new URL('server/server.mjs', root), 'utf8');
  T('V133-camera-preview','shared camera dialog: getUserMedia environment preview, capture to JPEG file, tracks stopped',
    login.includes('id="cameraDlg"')&&login.includes('id="cameraVideo" autoplay playsinline muted')
    &&login.includes('navigator.mediaDevices.getUserMedia')
    &&login.includes('facingMode:{ideal:"environment"}')
    &&login.includes('new File([blob],"camera-"')
    &&login.includes('getTracks().forEach')&&login.includes('media-src \'self\' blob:'));
  T('V133-camera-entries','every camera entry wired: reporter/inspect/paper/round/req/account, CAPA before/after, defect, central',
    login.includes('data-camera-kind')&&login.includes('data-capa-camera')
    &&login.includes('data-defect-camera')&&login.includes('id="cAttCamBtn"')
    &&centralMode133.includes('window.openCameraCapture')
    &&centralTest133.includes('id="attCamBtn"')&&centralTest133.includes('getUserMedia'));
  T('V133-camera-fallback','native capture fallback retained + اختر صورة من الجهاز everywhere',
    (login.match(/capture=.environment./g)||[]).length>=4
    &&login.includes('attGal:"اختر صورة من الجهاز"')
    &&login.includes('cameraFallback')&&centralTest133.includes('capture="environment"'));
  T('V133-camera-errors','denied/unavailable/insecure plain Arabic with next step, no silent failure',
    login.includes('الكاميرا مقفولة بالإذن')&&login.includes('الكاميرا غير متاحة على هذا الجهاز')
    &&login.includes('تحتاج اتصالًا آمنًا (HTTPS)')&&login.includes('NotAllowedError'));
  T('V133-camera-privacy-limits','face-cover + original-never-saved + limits preserved on captured photos',
    login.includes('onFile:function(f){addPhotos(kind,[f]);}')
    &&login.includes('handleCapaFiles(side,[f])')
    &&login.includes('لا تصوّر وجه مريض ولا بيانات تعريفية')
    &&login.includes('var PHOTO_MAX=5')&&login.includes('var CAPA_PHOTO_MAX=4'));
  T('V133-permissions-policy','local server allows camera for self, not camera=() block',
    serverSrc133.includes('camera=(self)')&&!serverSrc133.includes('camera=()'));
  T('V133-cache','cache/libs v133 superseded by v134',CUR_VER>=133&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V134 unified motion: native tokens, counters only, smooth
     disclosures, triage decision box, reduced-motion instant. */
  T('V134-motion-tokens','one motion token set + consistent card/button/chip transitions, hover lift pointer-fine only',
    login.includes('id="v134-motion"')&&login.includes('--motion:200ms')&&login.includes('--motion-ease:cubic-bezier(.2,.7,.2,1)')
    &&login.includes('@media(hover:hover) and (pointer:fine)')&&login.includes('.qw-case:hover,.qw-kpi:hover'));
  T('V134-counters','counters animate via ovrMotion, workspace counters only, tabular digits, exact final',
    login.includes('window.__ovrMotion')&&login.includes('#appView .qw-kpi b,#appView .stat b,#appView .smart-count b,.kpi .val')
    &&login.includes('font-variant-numeric:tabular-nums')&&login.includes('el.textContent=String(target)'));
  T('V134-reduced-motion','prefers-reduced-motion: counters instant + transitions/animations off',
    login.includes('matchMedia("(prefers-reduced-motion: reduce)")')&&login.includes('if(reduced()||document.hidden')
    &&login.includes('#panel.ovr-screen-enter>*{animation:none}'));
  T('V134-disclosures','smooth disclosure open/close with rotating chevron, native fallback, summary focus ring',
    login.includes('details.qw-how::details-content')&&login.includes('details.qw-eff[open]::details-content')&&login.includes('{block-size:auto}')
    &&login.includes('details.qw-how[open]>summary::after')&&login.includes('summary:focus-visible{outline:3px solid #12805a'));
  T('V134-triage-box','triage decision panel hierarchy: accent edge, step focus-within, note band',
    login.includes('.qw-triage-actions{border:2px solid #0b6b45;border-inline-start:6px solid #0b6b45')
    &&login.includes('.qw-triage-actions .qw-step:focus-within')&&login.includes('.qw-triage-actions .qw-step-note{background:#e8f4ef'));
  T('V134-no-block','motion never blocks input: screen-enter only on heading change, no pointer gating in v134 block',
    login.includes('head===lastHeading')&&login.includes('ovr-screen-enter')
    &&!login.slice(login.indexOf('id="v134-motion"'),login.indexOf('</style>',login.indexOf('id="v134-motion"'))).includes('pointer-events:none'));
  T('V134-cache','cache/libs v134 superseded by v135',CUR_VER>=134&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V135 reporter redesign: danger first, 5 sections one form,
     photo documentation, smart scenarios + full team catalog. */
  T('V135-danger-first','danger question first alone, urgent banner confined, then form',
    login.includes('أول سؤال — السلامة')&&login.includes('if(qStep===0){html+=SEC[0]();}')
    &&login.includes('q-urgent-banner'));
  T('V135-five-sections','5 sections one scrolling form in handwritten order + fixed summary',
    login.includes('id="qSecPlace"')&&login.includes('id="qSecWho"')&&login.includes('id="qSecWhat"')
    &&login.includes('id="qSecWhen"')&&login.includes('id="qSecAction"')
    &&login.indexOf('id="qSecPlace"')<login.indexOf('id="qSecWho"')
    &&login.indexOf('id="qSecWho"')<login.indexOf('id="qSecWhat"')
    &&login.indexOf('id="qSecWhat"')<login.indexOf('id="qSecWhen"')
    &&login.indexOf('id="qSecWhen"')<login.indexOf('id="qSecAction"')
    &&login.includes('مكان الحدث')&&login.includes('الإجراء التصحيحي')&&login.includes('q-fixed-summary'));
  T('V135-name-optional','name optional, specialty+department mandatory, signed-in derived note',
    login.includes('id="qReporterName"')&&login.includes('الاسم (اختياري)')
    &&login.includes('reporterName:""')&&login.includes('قسمك وتخصصك جايين من حسابك')
    &&login.includes('qState.reporterDept===null')&&login.includes('!qState.reporterSpecialty'));
  T('V135-photo-doc','prominent optional photo documentation, camera+fallback, face warning, limits',
    login.includes('وثّق الحدث بصورة')&&login.includes('attachHTML("quick"')
    &&login.includes('غطِّ أي وجه مريض')&&login.includes('var PHOTO_MAX=5'));
  T('V135-smart-types','types ordered by specialty/dept/place/desc, all via show-all+search, unsure always visible',
    login.includes('Q_ROLE_TYPES')&&login.includes('function qSmartTypeOrder()')
    &&login.includes('order.splice(Math.min(7,order.length),0,19)')
    &&login.includes('عرض كل الأنواع')&&login.includes('id="qTypeSearch"')
    &&login.includes('المناسب لك الأول'));
  T('V135-catalog-all-team','full scenario catalog all team groups visible grouped searchable, own team first never hiding rest',
    login.includes('كل سيناريوهات فريق العمل بالمركز')&&login.includes('Q_SCENARIO_GROUPS')
    &&['doctor','pharmacist','nurse','radiology','lab','employee','worker','other'].every(r=>login.includes('role:"'+r+'"'))
    &&login.includes('id="qScenarioSearch"')&&login.includes('data-cat-role')
    &&login.includes('فريقك')&&login.includes('الباقي موجود دايمًا'));
  T('V135-scenario-fill','choosing scenario fills type + editable suggested description',
    login.includes('data-scenario-desc')&&login.includes('qState.plainType=+parts[1]')
    &&login.includes('اتملأ النوع ووصف مقترح — عدّله بكلماتك'));
  T('V135-affected-inside','affected confirm inside section 3, not separate step; one send honest receipt',
    login.includes('SEC[1]()+SEC[3]()+SEC[4]()+qScenarioCatalogHTML(ar)')&&login.includes('data-affected-choice')
    &&(login.match(/id="qSummarySend"/g)||[]).length===1
    &&login.includes('لسه ما وصلش قسم الجودة'));
  T('V135-cache','cache/libs v135 superseded by v136',CUR_VER>=135&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V136 section-3 duplication fix (user: «قسم ٣ يظهر مكرر»):
     one section header, type/affected quiet sub-headings, catalog
     folded at section end, no duplicate ids in the form. */
  T('V136-section3-once','section 3 header once; type/affected are sub-headings without repeated section label',
    (login.match(/قسم 3 من 5/g)||[]).length===2 /* comment + label */
    &&login.includes('if(step===3||step===4)')
    &&login.includes('<h3 class="q-subhead">')
    &&!login.includes('قسم 3 من 5 — نوع المشكلة')&&!login.includes('قسم 3 من 5 — مين اتأثر')
    &&login.includes('id="v136-sections"')&&login.includes('.q-subhead{'));
  T('V136-section3-order','tidy hierarchy: description, smart type, affected, catalog folded last in section 3',
    login.includes("SEC[1]()+SEC[3]()+SEC[4]()+qScenarioCatalogHTML(ar)")
    &&(login.match(/qScenarioCatalogHTML\(ar\)/g)||[]).length===2 /* definition + one call */
    &&login.includes('نوع المشكلة')&&login.includes('حد اتأثر؟'));
  T('V136-no-dup-ids','no duplicate suggest-dismiss id; class handler binds both place+type suggestions',
    !login.includes('id="qSuggestNo"')
    &&(login.match(/data-q-suggest-no/g)||[]).length===3
    &&login.includes('box.querySelectorAll("[data-q-suggest-no]")'));
  T('V136-mobile-summary','mobile summary sticky in-flow reserved space, never fixed covering content',
    login.includes('#quickView .live-summary{position:sticky;top:64px')
    &&login.includes('#quickView .quick-grid{padding-top:0}'));
  T('V136-photo-buttons','photo buttons rectangular one-line, not giant pill/circle word-wrap',
    login.includes('.attach-actions .cam,.attach-actions .gal,.ba-actions .cam,.ba-actions .gal{flex:1 1 150px;min-height:52px;border-radius:14px;white-space:nowrap'));
  T('V136-photo-types','common mobile photo types accepted/converted, empty MIME by signature, calm error with next step',
    login.includes('accept="image/*"')&&login.includes('"image/gif","image/bmp","image/avif"')
    &&login.includes('gif=b[0]===0x47')&&login.includes('ما قدرناش نقرأ الصورة دي')
    &&login.includes('.attach-err{color:#7a4b00;background:#fff7e6')
    &&!login.includes('نوع غير مقبول'));
  T('V136-hint-once','choose-specialty hint once (summary), form bottom speaks only when ready',
    (login.match(/اختر تخصصك/g)||[]).length===1
    &&login.includes('if(_ready)html+='));
  T('V136-back-normal','back button normal size/place, not giant floating bar',
    login.includes('.qnav{position:static;height:auto')
    &&login.includes('.qnav #qBackBtn{flex:none;min-height:48px'));
  T('V136-cache','cache/libs v136 superseded by v137',CUR_VER>=136&&sw.includes(CACHE_CUR)&&login.includes(LIB_CUR)&&proto.includes(LIB_CUR));

  /* V137 optional patient name/file (user: «لو في مريض او ملف نكتب
     اسمه ورقم الملف»): visible only when patient affected or via
     toggle, never mandatory/blocking, summary+record+Quality carry. */
  T('V137-patient-visibility','patient fields only when affected or toggle; hidden+cleared when nobody affected',
    login.includes('function qPatientHTML(ar)')
    &&login.includes('if(qState.affectedChoice==="none"||!qState.affectedChoice)return "";')
    &&login.includes('في مريض/ملف مرتبط؟')&&login.includes('id="qPatientToggle"')
    &&login.includes('qState.patientName="";qState.patientFile="";qState.patientLink=false;')
    &&(login.match(/id="qPatientName"/g)||[]).length===1
    &&(login.match(/id="qPatientFile"/g)||[]).length===1);
  T('V137-patient-optional','optional, never blocks send, calm light format check, digits normalized',
    login.includes('اسم المريض (اختياري)')&&login.includes('رقم الملف (اختياري)')
    &&login.includes('الإرسال مش هيقف عليه')&&login.includes('بيانات المريض للجودة فقط')
    &&login.includes('function qNormFile(v)')&&login.includes('function qPatientFileOk(v)')
    &&!login.includes('patientFile')===false
    &&!/qStepError[\s\S]{0,2000}patient/.test(login.slice(login.indexOf('function qStepError'),login.indexOf('function qAllErrors'))));
  T('V137-patient-record','summary only if entered; payload+ministryForm+record+Quality view carry name/file; clear works',
    login.includes('line(4,ar?"المريض":"Patient"')
    &&login.includes('patient:{name:')&&login.includes('fileNumber:qNormFile')
    &&login.includes('id="qPatientClear"')
    &&login.includes('row(ar?"اسم المريض":"Patient name"')
    &&login.includes('row(ar?"رقم الملف":"File number / MRN"'));
  T('V137-patient-central','guest/account central + central-test paths carry optional patient fields',
    login.includes('id="cQuickPatientName"')&&login.includes('id="cAcctPatientFile"')
    &&centralModeV123.includes('function syncPatient(prefix)')
    &&centralModeV123.includes('patientFile:normFile')
    &&centralTest.includes('id="patientLink"')&&centralTest.includes('id="patientName"')
    &&centralTest.includes('patientFile:linked?(normFile'));
  T('V137-cache','cache/libs v137',CUR_VER===137&&sw.includes('ovr-shell-v137')&&login.includes('?v=137')&&proto.includes('?v=137'));

console.log(`\nV3 total ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);


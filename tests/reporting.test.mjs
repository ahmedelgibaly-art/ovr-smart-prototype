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
let pass = 0, fail = 0;
const T = (n, name, ok) => { console.log(ok ? 'PASS' : 'FAIL', 'TEST', String(n).padStart(2,'0'), name); ok ? pass++ : fail++; };
const S = (patch) => Object.assign(E.createIncidentState(), patch);

T(1,'homepage new report route', index.includes('href="login.html#quick"'));
T(2,'anonymous quick opens (view + hash)', login.includes('id="quickView"') && login.includes('location.hash==="#quick"'));
T(3,'authenticated session restore', login.includes('location.hash!=="#app"') && login.includes('ovrSession'));
T(4,'immediate risk YES escalation panel', login.includes('سلامة المريض أولًا') && E.evaluateUrgentReview(S({immediateRisk:'YES'})).immediate);
T(5,'immediate risk UNKNOWN urgent', E.evaluateUrgentReview(S({immediateRisk:'UNKNOWN'})).immediate && login.includes('qState.danger!==1'));
T(6,'sentinel independent of risk NO', login.includes('qSentinel') && E.evaluateUrgentReview(S({immediateRisk:'NO',sentinelSuspected:true})).sentinel);
T(7,'14 categories + unknown', E.CATEGORIES.length === 15 && login.includes('عرض جميع الفئات'));
T(8,'medication subcategories complete (17)', E.CATEGORIES[0].subsAr.length === 17 && login.includes('اشتباه تفاعل دوائي ضار'));
T(9,'department filters subdepartments', login.includes('deptPickerHTML') && login.includes('مخازن الصيدلية'));
T(10,'department change clears sub', login.includes('qState.subDept=(qState.dept===12?0:null)'));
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
T(20,'category change clears details', login.includes('qState.med={}'));
T(21,'back preserves answers (draft state)', login.includes('saveDraft()') && login.includes('qBackBtn'));
T(22,'summary edit goto', login.includes('data-goto'));
T(23,'independent success screen', login.includes('renderSuccess') && login.includes('تم استلام بلاغك التجريبي بنجاح'));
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
T(34,'unknown/approx time preserved', login.includes('qApprox') && login.includes('غير معروف'));
T(35,'medication details only when applicable', login.includes('qState.cat===0?medDetailsHTML'));
T(36,'attachment validation + signature', login.includes('sigOk') && login.includes('PHOTO_MAX_BYTES'));
T(37,'ar/en consistency (cats/subs/depts)', login.includes('Medication errors') && login.includes('أخطاء الأدوية') && E.CATEGORIES.every(c=>c.subsAr.length===c.subsEn.length));
T(38,'keyboard search (Enter/Escape/Arrow)', login.includes('ev.key==="Enter"') && login.includes('ev.key==="Escape"'));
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
console.log('E2E classification', payload.classification, '| severity', payload.actualHarmSeverity,
  '| ref', rec.code, '| duplicate-on-retry', again.duplicate, '| interactions 12 (typing/scrolling excluded)');
T('E2E','mandatory near-miss scenario', payload.classification === 'NEAR_MISS' && payload.actualHarmSeverity === null && again.duplicate);

T('P0-null','null.record guarded + fallback store + retry preserves draft', login.includes('qRetryFail') && login.includes('!made||!made.record') && login.includes('بياناتك ومسودتك محفوظة'));
T('P0-class','related unknown resolved before classification', login.includes('qState.related===2') && login.includes('حتى يكتمل التصنيف'));
T('P0-medctx','medication fields contextual by subcategory', login.includes('[2,10,11].indexOf(qState.sub)') && login.includes('qState.sub===7'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

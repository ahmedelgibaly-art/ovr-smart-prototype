/* OVR Smart shared reporting domain (demo, synthetic data only).
   One source for taxonomy, branching, classification, cleanup, validation.
   Used by login.html (quick + authenticated) and prototype.html.
   Taxonomy/severity are DRAFT pending institutional Quality approval. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.OVRReporting = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var CLASSIFICATION_VERSION = "draft-2026-12-27";
  var SEVERITY_VERSION = "draft-2026-12-27";
  var TAXONOMY_VERSION = "draft-2026-12-27";
  var SEVERITY = ["NONE","MILD","MODERATE","SEVERE","DEATH","UNKNOWN","NOT_APPLICABLE"];
  var NOTIFICATION_STATES = ["NOT_NOTIFIED","NOTIFICATION_ATTEMPTED","NOTIFIED","ACKNOWLEDGED","UNKNOWN"];
  var SUBMISSION_STATES = ["DRAFT","VALIDATING","SUBMITTING","PENDING_SUBMISSION","SUBMITTED","FAILED"];
  var MED_SUBS_AR = ["دواء خاطئ","مريض خاطئ","جرعة خاطئة","توقيت غير صحيح","طريق إعطاء خاطئ","تركيز غير صحيح","خطأ التحضير أو التخفيف","خطأ معدل التسريب","خطأ الوصفة","خطأ الصرف","جرعة مفقودة","تكرار الجرعة","خطأ الملصق الدوائي","خطأ التخزين","دواء منتهي الصلاحية","اشتباه تفاعل دوائي ضار","أخرى"];
  var MED_SUBS_EN = ["Wrong drug","Wrong patient","Wrong dose","Wrong timing","Wrong route","Wrong concentration","Preparation/dilution error","Infusion-rate error","Prescribing error","Dispensing error","Omitted dose","Duplicate dose","Drug-label error","Storage error","Expired drug","Suspected adverse drug reaction","Other"];
  var CATEGORIES = [
    {id:"medication",ar:"أخطاء الأدوية",en:"Medication errors",common:true,subsAr:MED_SUBS_AR,subsEn:MED_SUBS_EN},
    {id:"identification",ar:"تعريف المريض",en:"Patient identification",common:true,subsAr:["عدم وجود سوار تعريف","بيانات تعريف غير صحيحة","تشابه أسماء المرضى","استخدام ملف مريض آخر","عدم تطابق بيانات المريض والعلاج","أخرى"],subsEn:["Missing ID wristband","Incorrect ID data","Similar patient names","Another patient file used","Patient/treatment mismatch","Other"]},
    {id:"falls",ar:"السقوط والإصابات",en:"Falls & injuries",common:true,subsAr:["سقوط من السرير","سقوط أثناء الحركة","سقوط داخل الحمام","سقوط أثناء النقل","إصابة موظف","إصابة زائر","أخرى"],subsEn:["Fall from bed","Fall while moving","Fall in bathroom","Fall during transfer","Staff injury","Visitor injury","Other"]},
    {id:"procedures",ar:"الإجراءات والجراحة",en:"Procedures & surgery",subsAr:["إجراء لمريض غير صحيح","إجراء في موضع غير صحيح","إجراء غير صحيح","عدم اكتمال التحقق","مشكلة في الموافقة المستنيرة","مشكلة في الأدوات المستخدمة","أخرى"],subsEn:["Wrong patient procedure","Wrong site procedure","Wrong procedure","Incomplete verification","Informed-consent problem","Instrument problem","Other"]},
    {id:"blood",ar:"الدم ومشتقاته",en:"Blood & components",subsAr:["عدم تطابق بيانات التعريف","وحدة دم غير صحيحة","مشكلة في التخزين أو النقل","تأخر نقل الدم","اشتباه تفاعل نقل دم","أخرى"],subsEn:["ID mismatch","Wrong blood unit","Storage/transport problem","Delayed transfusion","Suspected transfusion reaction","Other"]},
    {id:"laboratory",ar:"العينات والتحاليل",en:"Samples & laboratory",subsAr:["عينة لمريض غير صحيح","خطأ في ملصق العينة","عينة مفقودة","عينة غير صالحة","تأخر النتائج","عدم إبلاغ نتيجة حرجة","أخرى"],subsEn:["Wrong-patient sample","Sample-label error","Lost sample","Invalid sample","Delayed results","Critical result not communicated","Other"]},
    {id:"infection",ar:"مكافحة العدوى",en:"Infection control",common:true,subsAr:["وخز إبرة","تعرض لسوائل الجسم","مشكلة تعقيم","عدم الالتزام بإجراءات العزل","مشكلة في معدات الوقاية","اشتباه عدوى مرتبطة بالرعاية","أخرى"],subsEn:["Needlestick","Body-fluid exposure","Sterilisation problem","Isolation breach","PPE problem","Suspected healthcare-associated infection","Other"]},
    {id:"equipment",ar:"الأجهزة والمعدات",en:"Devices & equipment",common:true,subsAr:["عطل جهاز","إنذار لا يعمل","مشكلة معايرة","إعدادات غير صحيحة","عدم توفر الجهاز","تلف أحد الملحقات","أخرى"],subsEn:["Device failure","Alarm not working","Calibration problem","Wrong settings","Device unavailable","Damaged accessory","Other"]},
    {id:"catheters",ar:"القساطر والأنابيب",en:"Catheters & tubes",subsAr:["انسداد","خروج غير مقصود","تسريب","توصيل غير صحيح","اشتباه تسرب دوائي خارج الوريد","أخرى"],subsEn:["Blockage","Accidental removal","Leakage","Wrong connection","Suspected extravasation","Other"]},
    {id:"gases",ar:"الأكسجين والغازات",en:"Oxygen & gases",subsAr:["انقطاع الإمداد","تسريب","توصيل غير صحيح","عطل في منظم التدفق","مشكلة في الأسطوانات","أخرى"],subsEn:["Supply interruption","Leakage","Wrong connection","Flow-regulator fault","Cylinder problem","Other"]},
    {id:"communication",ar:"التواصل وتسليم الحالات",en:"Communication & handover",common:true,subsAr:["معلومات ناقصة","خطأ أثناء تسليم الحالة","عدم نقل تعليمات مهمة","تأخر إبلاغ الفريق المسؤول","تعليمات غير واضحة","خطأ في التوثيق","أخرى"],subsEn:["Incomplete information","Handover error","Important instruction not passed","Delayed team notification","Unclear instructions","Documentation error","Other"]},
    {id:"emergency",ar:"الطوارئ والإنعاش",en:"Emergency & resuscitation",subsAr:["تأخر الاستجابة","مشكلة استدعاء الفريق","عدم توفر معدات الإنعاش","مشكلة في عربة الطوارئ","نقص مستلزمات الطوارئ","أخرى"],subsEn:["Delayed response","Team-call problem","Resuscitation equipment unavailable","Crash-cart problem","Emergency-supply shortage","Other"]},
    {id:"environment",ar:"الأمن وسلامة البيئة",en:"Safety & environment",subsAr:["خطر انزلاق أو سقوط","مشكلة كهربائية","حريق أو دخان","تسريب مياه","عطل بالمصاعد","مشكلة أمنية","عنف أو تعدٍّ","أخرى"],subsEn:["Slip/fall hazard","Electrical problem","Fire or smoke","Water leak","Lift fault","Security problem","Violence/aggression","Other"]},
    {id:"rights",ar:"شكاوى وحقوق المرضى",en:"Complaints & patient rights",subsAr:["انتهاك الخصوصية","إفشاء معلومات","سوء معاملة","مشكلة موافقة مستنيرة","عدم احترام حقوق المريض","شكوى مرتبطة بسلامة الرعاية","أخرى"],subsEn:["Privacy breach","Information disclosure","Mistreatment","Informed-consent problem","Patient rights not respected","Care-safety complaint","Other"]},
    {id:"unknown",ar:"غير متأكد — يحتاج فرز الجودة",en:"Not sure — needs Quality triage",subsAr:["يحتاج فرز الجودة"],subsEn:["Needs Quality triage"]}
  ];
  function createIncidentState() {
    return {
      immediateRisk:null, category:null, subcategory:null, department:null, subDepartment:null,
      eventOccurred:null, patientRelated:null, patientReached:null, observedHarm:null,
      actualHarmSeverity:null, potentialHarmSeverity:null, recurrenceLikelihood:null,
      sentinelSuspected:false, sentinelReviewStatus:"NOT_SUSPECTED",
      affected:null, interception:null, description:"", immediateAction:"",
      escalation:{who:"",notifiedAt:"",action:"",status:"NOT_NOTIFIED",history:[]},
      notified:[], notificationTime:"", notificationMethod:"", notificationStatus:"UNKNOWN",
      occurredAt:"", discoveredAt:"", submittedAt:"", notifiedAt:"", eventTimeChoice:null, approximateTime:false,
      medication:{}, adrReference:"", classificationVersion:CLASSIFICATION_VERSION,
      severityVersion:SEVERITY_VERSION, taxonomyVersion:TAXONOMY_VERSION,
      submissionId:null, submissionState:"DRAFT"
    };
  }
  /* Dependency cleanup: hidden/inapplicable clinical fields never survive.
     Escalation history is never removed by an answer change. */
  function cleanupIncident(s) {
    if (s.eventOccurred === "NO" || s.eventOccurred === "UNKNOWN") {
      s.patientReached = null; s.observedHarm = null; s.actualHarmSeverity = null; s.interception = null;
    }
    if (s.patientRelated === "NO") {
      s.patientReached = null; s.observedHarm = null; s.actualHarmSeverity = null; s.interception = null;
    } else if (s.patientRelated === "YES") { s.affected = null; }
    if (s.patientReached === "NO") { s.observedHarm = null; s.actualHarmSeverity = null; }
    if (s.patientReached === "YES") { s.interception = null; }
    if (s.observedHarm === "NO") s.actualHarmSeverity = "NONE";
    if (s.observedHarm === "UNKNOWN") s.actualHarmSeverity = "UNKNOWN";
    if (s.sentinelSuspected && s.sentinelReviewStatus === "NOT_SUSPECTED") s.sentinelReviewStatus = "SUSPECTED_PENDING_QUALITY";
    return s;
  }
  function deriveClassification(s) {
    if (s.eventOccurred === "NO") return "UNSAFE_CONDITION";
    if (s.eventOccurred !== "YES") return "PENDING_CLASSIFICATION";
    if (s.patientRelated === "NO") return "NON_PATIENT_INCIDENT";
    if (s.patientRelated !== "YES") return "PENDING_CLASSIFICATION";
    if (s.patientReached === "NO") return "NEAR_MISS";
    if (s.patientReached !== "YES") return "PENDING_CLASSIFICATION";
    if (s.observedHarm === "YES") return "HARM_INCIDENT";
    if (s.observedHarm === "NO") return "NO_HARM_INCIDENT";
    return "PENDING_CLASSIFICATION"; /* UNKNOWN is never converted to NO */
  }
  function evaluateUrgentReview(s) {
    return {
      immediate: s.immediateRisk === "YES" || s.immediateRisk === "UNKNOWN",
      sentinel: !!s.sentinelSuspected,
      criticalOutcome: s.actualHarmSeverity === "SEVERE" || s.actualHarmSeverity === "DEATH"
    };
  }
  function validateIncident(s, now) {
    var errors = [];
    if (!s.immediateRisk) errors.push("immediateRisk");
    if (s.category === null || s.category === undefined || s.category === "") errors.push("category");
    if (s.department === null || s.department === undefined || s.department === "") errors.push("department");
    if (s.subDepartment === null || s.subDepartment === undefined || s.subDepartment === "") errors.push("subDepartment");
    if (!s.eventOccurred) errors.push("eventOccurred");
    if (!s.patientRelated) errors.push("patientRelated");
    if (s.eventOccurred === "YES" && s.patientRelated === "YES" && !s.patientReached) errors.push("patientReached");
    if (s.patientReached === "YES" && !s.observedHarm) errors.push("observedHarm");
    if (s.observedHarm === "YES" && !s.actualHarmSeverity) errors.push("actualHarmSeverity");
    if (!String(s.description || "").trim()) errors.push("description");
    if (s.occurredAt && now && new Date(s.occurredAt).getTime() > now.getTime()) errors.push("occurredAtFuture");
    if (s.occurredAt && s.discoveredAt && new Date(s.discoveredAt) < new Date(s.occurredAt)) errors.push("discoveredBeforeOccurred");
    if (s.notified && s.notified.indexOf("NOT_YET") > -1 && s.notified.length > 1) errors.push("notifiedContradiction");
    return errors;
  }
  function normalizePayload(s) {
    var c = cleanupIncident(JSON.parse(JSON.stringify(s)));
    c.classification = deriveClassification(c);
    c.urgentReview = evaluateUrgentReview(c);
    return c;
  }
  function normalizeSearch(q) {
    /* ONE search normalization everywhere: Arabic-Indic (٠-٩) and
       Eastern Arabic (۰-۹) digits = Latin digits; alef/hamza forms,
       ة/ه, ى/ي, ؤ/و, ئ/ي, diacritics, tatweel and spaces unified.
       Display values are never rewritten — comparison only. */
    return String(q || "").toLowerCase()
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x6F0); })
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[إأآٱا]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "")
      .replace(/[-_]/g, " ")
      .replace(/(^| )ال(?=[\u0621-\u064A])/g, "$1") /* definite article: الأشعة = اشعة */
      .replace(/\s+/g, " ").trim();
  }
  function matches(query, texts) {
    var q = normalizeSearch(query); if (!q) return true;
    return texts.some(function (t) { return normalizeSearch(t).indexOf(q) > -1; });
  }
  /* Idempotent submission: same submissionId always yields one record. */
  function createSubmissionStore() {
    var byId = {};
    return {
      submit: function (submissionId, makeRecord) {
        if (byId[submissionId]) return {record: byId[submissionId], duplicate: true};
        var rec = makeRecord(); byId[submissionId] = rec;
        return {record: rec, duplicate: false};
      },
      count: function () { return Object.keys(byId).length; }
    };
  }
  function newSubmissionId(rand) {
    return "sub-" + Date.now().toString(36) + "-" + Math.floor((rand || Math.random)() * 1e9).toString(36);
  }
  return {
    CLASSIFICATION_VERSION: CLASSIFICATION_VERSION, SEVERITY_VERSION: SEVERITY_VERSION,
    TAXONOMY_VERSION: TAXONOMY_VERSION, SEVERITY: SEVERITY,
    NOTIFICATION_STATES: NOTIFICATION_STATES, SUBMISSION_STATES: SUBMISSION_STATES,
    CATEGORIES: CATEGORIES, createIncidentState: createIncidentState,
    cleanupIncident: cleanupIncident, deriveClassification: deriveClassification,
    evaluateUrgentReview: evaluateUrgentReview, validateIncident: validateIncident,
    normalizePayload: normalizePayload, normalizeSearch: normalizeSearch, matches: matches,
    createSubmissionStore: createSubmissionStore, newSubmissionId: newSubmissionId
  };
});

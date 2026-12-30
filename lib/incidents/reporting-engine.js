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
  /* Ministry-form layer (2026-12-28): literal Ministry dictionary extracted
     read-only in lib/incidents/moh-dictionary.js (46 departments /
     39 specialties / 15 categories / 200 subcategories). */ 
  var MINISTRY_DICTIONARY = {departments:46, specialties:39, categories:15,
    subcategories:200, received:true, literalMatch:true,
    source:"docs/MOH-DICTIONARY-EXTRACTED.md"};
  var FACILITY = {code:"TCC", ar:"مركز أورام طنطا", en:"Tanta Cancer Center", auto:true, facilityGroup:null, facilityType:null, governorate:null, administration:null, sector:null, metadataStatus:"غير موثق من حساب المركز الرسمي"};
  var SHIFTS = ["MORNING","EVENING","NIGHT"]; /* صباحي / مسائي / ليلي */
  var AFFECTED_WHO = ["PATIENT","VISITORS_COMPANIONS","FACILITY_STAFF","FACILITY"];
  var PREVENTABILITY = ["PREVENTABLE","NON_PREVENTABLE"];
  var OFFICIAL_SEVERITY = ["NO_RISK","LOW_RISK","MEDIUM_RISK","HIGH_RISK","EXTREME_RISK"];
  var EVENT_CLASSIFICATION = ["NEAR_MISS","NO_HARM","MINOR_HARM","MODERATE_HARM","SEVERE_HARM","DEATH","NON_CLINICAL_INCIDENT","OTHER"];
  var HARM_RESULT = ["NO_HARM","TEMPORARY_HARM","PERMANENT_HARM","MINOR_HARM","SEVERE_HARM","DEATH"];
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

  /* V95 declared internal->Ministry category mapping (DRAFT pending
     Quality approval). Index = internal category; value = Ministry
     category index, null = no confirmed match (needs Quality matching,
     never invented). Subcategory auto-fills ONLY on an exact Arabic
     label match inside the mapped Ministry category. */
  var INTERNAL_TO_MOH_CATEGORY=[5,2,2,7,1,7,0,10,7,8,2,7,4,6,null];
  function mohMapping(cat,subLabelAr,mohCategories){
    if(cat===null||cat===undefined||INTERNAL_TO_MOH_CATEGORY[cat]===null||INTERNAL_TO_MOH_CATEGORY[cat]===undefined)
      return {category:null,subcategory:null,status:"needs-quality"};
    var mc=INTERNAL_TO_MOH_CATEGORY[cat],sub=null;
    var subs=(mohCategories&&mohCategories[mc]&&mohCategories[mc].subcategories)||[];
    for(var i=0;i<subs.length;i++){if(subLabelAr&&subs[i].ar===subLabelAr){sub=i;break;}}
    return {category:mc,subcategory:sub,status:sub===null?"category":"exact"};
  }
  function classificationConflict(cat,subLabelAr,mohCat,mohSub,mohCategories){
    var m=mohMapping(cat,subLabelAr,mohCategories);
    if(m.status==="needs-quality")return false;
    if(mohCat!==null&&mohCat!==undefined&&+mohCat!==m.category)return true;
    if(m.subcategory!==null&&mohSub!==null&&mohSub!==undefined&&+mohSub!==m.subcategory)return true;
    return false;
  }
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
      medication:{}, adrReference:"",
      facility:JSON.parse(JSON.stringify(FACILITY)), shift:null,
      reporterDepartment:null, reporterSpecialty:null, affectedWho:null,
      preventability:null, officialSeverity:null, notifiedYN:null,
      categoryReason:"", suggestions:"",
      ministryStatus:"NOT_SENT", ministrySentAt:null, ministryEdits:[],
      classificationVersion:CLASSIFICATION_VERSION,
      severityVersion:SEVERITY_VERSION, taxonomyVersion:TAXONOMY_VERSION,
      submissionId:null, submissionState:"DRAFT",
      plainType:null, affectedChoice:null, whenChoice:null, actionChips:[], contact:"",
      derivedProvisional:true, qualityApproved:false, qualityCompletion:[]
    };
  }
  /* Dependency cleanup: hidden/inapplicable clinical fields never survive.
     Escalation history is never removed by an answer change. */
  function outcomeKind(s){
    if(s.eventOccurred==="NO")return "UNSAFE";
    if(s.eventOccurred!=="YES"||s.patientRelated==="UNKNOWN"||s.patientReached==="UNKNOWN"||s.observedHarm==="UNKNOWN")return "UNKNOWN";
    if(s.patientRelated==="NO")return "NON_PATIENT";
    if(s.patientRelated!=="YES")return "UNKNOWN";
    if(s.patientReached==="NO")return "NEAR_MISS";
    if(s.patientReached!=="YES")return "UNKNOWN";
    if(s.observedHarm==="NO")return "NO_HARM";
    if(s.observedHarm==="YES")return "HARM";
    return "UNKNOWN";
  }
  function allowedOutcomeValues(s){
    var k=outcomeKind(s);
    if(k==="UNSAFE")return {kind:k,classification:["OTHER","NON_CLINICAL_INCIDENT"],harmResult:["NO_HARM"],qualityReview:false};
    if(k==="NEAR_MISS")return {kind:k,classification:["NEAR_MISS"],harmResult:["NO_HARM"],qualityReview:false};
    if(k==="NO_HARM")return {kind:k,classification:["NO_HARM"],harmResult:["NO_HARM"],qualityReview:false};
    if(k==="NON_PATIENT")return {kind:k,classification:["NON_CLINICAL_INCIDENT","OTHER"],harmResult:HARM_RESULT.slice(),qualityReview:false};
    if(k==="HARM"){
      var by={MILD:{c:["MINOR_HARM"],h:["MINOR_HARM","TEMPORARY_HARM"]},
        MODERATE:{c:["MODERATE_HARM"],h:["TEMPORARY_HARM","MINOR_HARM","PERMANENT_HARM"]},
        SEVERE:{c:["SEVERE_HARM"],h:["SEVERE_HARM","PERMANENT_HARM"]},
        DEATH:{c:["DEATH"],h:["DEATH"]},
        UNKNOWN:{c:["MINOR_HARM","MODERATE_HARM","SEVERE_HARM","DEATH","OTHER"],h:["TEMPORARY_HARM","PERMANENT_HARM","MINOR_HARM","SEVERE_HARM","DEATH"]}};
      var v=by[s.actualHarmSeverity]||by.UNKNOWN;
      return {kind:k,classification:v.c,harmResult:v.h,qualityReview:s.actualHarmSeverity==="UNKNOWN"||!s.actualHarmSeverity};
    }
    return {kind:k,classification:["OTHER"],harmResult:["NO_HARM","TEMPORARY_HARM","PERMANENT_HARM","MINOR_HARM","SEVERE_HARM","DEATH"],qualityReview:true};
  }
  function consistencyErrors(s){
    var a=allowedOutcomeValues(s),e=[];
    if(s.eventClassification&&a.classification.indexOf(s.eventClassification)<0)e.push("classificationContradiction");
    if(s.harmResult&&a.harmResult.indexOf(s.harmResult)<0)e.push("harmContradiction");
    if((a.kind==="UNSAFE"||a.kind==="NEAR_MISS"||a.kind==="NO_HARM")&&s.actualHarmSeverity&&s.actualHarmSeverity!=="NONE")e.push("harmDegreeContradiction");
    var _act=String(s.immediateAction||"");
    if(s.notifiedYN==="NO"&&(_act.indexOf("أبلغت المشرف")>-1||/notified (the )?supervisor/i.test(_act)||(s.notified&&s.notified.indexOf(3)>-1)))e.push("notifiedContradiction");
    /* V122: ONE notification truth across urgent-escalation box and final
       step. notified[] indexes: 7 = not notified yet, 8 = unknown. */
    var _esc=s.escalation||{},_escStatus=_esc.status||"NOT_NOTIFIED";
    var _party=(s.notified||[]).filter(function(n){return n!==7&&n!==8&&n!=="NOT_YET"&&n!=="UNKNOWN";});
    var _who=String(_esc.who||"").trim(),_when=String(_esc.notifiedAt||s.notificationTime||"").trim();
    var _claimed=_escStatus==="NOTIFIED"||_escStatus==="ACKNOWLEDGED";
    if(s.notifiedYN==="NO"&&(_claimed||_party.length||_who||_when))e.push("notifiedContradiction");
    if((s.notified||[]).indexOf(7)>-1&&_party.length)e.push("notifiedContradiction");
    return e;
  }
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
    var _a=allowedOutcomeValues(s);
    s.qualityReviewRequired=!!_a.qualityReview;
    if(s.eventClassification&&_a.classification.indexOf(s.eventClassification)<0)s.eventClassification=null;
    if(s.harmResult&&_a.harmResult.indexOf(s.harmResult)<0)s.harmResult=null;
    if((_a.kind==="UNSAFE"||_a.kind==="NEAR_MISS"||_a.kind==="NO_HARM")&&s.actualHarmSeverity&&s.actualHarmSeverity!=="NONE")s.actualHarmSeverity=null;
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
    /* Official-form core fields are mandatory (ministry layer). */
    if (s.subcategory === null || s.subcategory === undefined || s.subcategory === "") errors.push("subcategory");
    if (!s.occurredAt) errors.push("occurredAt");
    if (!s.shift) errors.push("shift");
    if (s.reporterDepartment === null || s.reporterDepartment === undefined || s.reporterDepartment === "") errors.push("reporterDepartment");
    if (!s.reporterSpecialty) errors.push("reporterSpecialty");
    if (!s.affectedWho) errors.push("affectedWho");
    if (!s.preventability) errors.push("preventability");
    if (!s.officialSeverity) errors.push("officialSeverity");
    var _needsQualityMatching = (s.category!==null&&s.category!==undefined&&INTERNAL_TO_MOH_CATEGORY[s.category]===null);
    if (!_needsQualityMatching && !String(s.categoryReason || "").trim()) errors.push("categoryReason");
    if (!String(s.immediateAction || "").trim()) errors.push("immediateAction");
    if (!s.notifiedYN) errors.push("notifiedYN");
    if (!_needsQualityMatching && (s.ministryCategory === null || s.ministryCategory === undefined || s.ministryCategory === "")) errors.push("ministryCategory");
    if (!_needsQualityMatching && (s.ministrySubcategory === null || s.ministrySubcategory === undefined || s.ministrySubcategory === "")) errors.push("ministrySubcategory");
    /* V95: official category conflicting with the declared mapping
       (e.g. medication errors filed under dairy) is an error. */
    if (!_needsQualityMatching && s.ministryCategory!==null && s.ministryCategory!==undefined &&
        INTERNAL_TO_MOH_CATEGORY[s.category]!==undefined && +s.ministryCategory!==INTERNAL_TO_MOH_CATEGORY[s.category])
      errors.push("classificationConflict");
    if (!s.eventClassification) errors.push("eventClassification");
    if (!s.harmResult) errors.push("harmResult");
    if (s.occurredAt && now && new Date(s.occurredAt).getTime() > now.getTime()) errors.push("occurredAtFuture");
    if (s.occurredAt && s.discoveredAt && new Date(s.discoveredAt) < new Date(s.occurredAt)) errors.push("discoveredBeforeOccurred");
    consistencyErrors(s).forEach(function(e){errors.push(e);});
    if (s.notified && s.notified.indexOf("NOT_YET") > -1 && s.notified.length > 1) errors.push("notifiedContradiction");
    /* V122: claimed notification needs a party AND a time; urgent
       escalation save is never blocked, but it is never counted as a
       confirmed notification without who+when. */
    var _esc2=s.escalation||{},_st2=_esc2.status||"NOT_NOTIFIED";
    var _party2=(s.notified||[]).filter(function(n){return n!==7&&n!==8&&n!=="NOT_YET"&&n!=="UNKNOWN";});
    var _who2=String(_esc2.who||"").trim(),_when2=String(_esc2.notifiedAt||s.notificationTime||"").trim();
    if(s.notifiedYN==="YES"&&!_party2.length&&!_who2)errors.push("notifiedParty");
    if(s.notifiedYN==="YES"&&!_when2)errors.push("notifiedTime");
    if((_st2==="NOTIFIED"||_st2==="ACKNOWLEDGED")&&!_who2&&!_party2.length)errors.push("notifiedParty");
    if((_st2==="NOTIFIED"||_st2==="ACKNOWLEDGED")&&!_when2)errors.push("notifiedTime");
    /* V111: action says supervisor notified but notifiedYN=NO is a contradiction */
    var _act=String(s.immediateAction||"");
    if (s.notifiedYN==="NO" && (_act.indexOf("أبلغت المشرف")>-1 || /notified (the )?supervisor/i.test(_act) ||
        (s.notified && s.notified.indexOf(3)>-1))) errors.push("notifiedContradiction");
    return errors.filter(function(e,i){return errors.indexOf(e)===i;});
  }

  /* V123 minimal justified reporter journey: the reporter answers only
     what only the witness knows; professional judgements (preventability,
     official severity, classification/mapping approval) are Quality
     completion items, never reporter blockers. Derived values stay
     provisional ("مبدئية") until Quality approves them. */
  function qualityCompletion(s){
    var out=[];
    if(!s.preventability)out.push("preventability");
    if(!s.officialSeverity)out.push("officialSeverity");
    if(!s.qualityApproved)out.push("classificationApproval");
    if(s.ministryCategory===null||s.ministryCategory===undefined||s.ministrySubcategory===null||s.ministrySubcategory===undefined)out.push("ministryMapping");
    if(s.subcategory===null||s.subcategory===undefined)out.push("subcategory");
    if(s.subDepartment===null||s.subDepartment===undefined)out.push("subDepartment");
    if(s.category===0&&!(s.medication&&String(s.medication.name||"").trim()))out.push("drugDetails");
    if(s.reporterDepartment===null||s.reporterDepartment===undefined)out.push("reporterDepartment");
    if(!s.reporterSpecialty)out.push("reporterSpecialty");
    if(s.specialtyConfirm)out.push("specialtyConfirm");
    if(s.reporterDeptConfirm)out.push("reporterDeptConfirm");
    if(s.approximateTime||s.whenChoice==="unknown"||s.whenChoice==="earlierToday"||s.whenChoice==="yesterday")out.push("exactTime");
    if(s.affectedChoice==="affected"||s.affectedChoice==="unsure")out.push("affectedConfirm");
    return out.filter(function(e,i){return out.indexOf(e)===i;});
  }
  function ministryReady(s){return qualityCompletion(s).length===0;}
  /* Reporter-side validation ONLY: every error maps to a visible plain
     question. Official/Ministry completeness is qualityCompletion(),
     never a reporter blocker and never shown as English codes. */
  function validateReporter(s,opts){
    opts=opts||{};var e=[];
    if(!s.immediateRisk)e.push("danger");
    if(!String(s.description||"").trim())e.push("description");
    if(s.department===null||s.department===undefined)e.push("department");
    if(s.category===null||s.category===undefined)e.push("plainType");
    if(!s.affectedChoice)e.push("affected");
    if(s.affectedChoice==="affected"&&!s.actualHarmSeverity)e.push("harmDegree");
    if(!s.whenChoice&&!s.occurredAt)e.push("when");
    if(s.occurredAt&&opts.now&&new Date(s.occurredAt).getTime()>opts.now.getTime())e.push("occurredAtFuture");
    if(!String(s.immediateAction||"").trim())e.push("action");
    if(opts.visitor){
      if(s.reporterDepartment===null||s.reporterDepartment===undefined)e.push("reporterDepartment");
      if(!s.reporterSpecialty)e.push("reporterSpecialty");
    }
    return e;
  }
  function normalizePayload(s) {
    var c = cleanupIncident(JSON.parse(JSON.stringify(s)));
    c.classification = deriveClassification(c);
    c.urgentReview = evaluateUrgentReview(c);
    c.qualityCompletion = qualityCompletion(c);
    c.derivedProvisional = !c.qualityApproved;
    return c;
  }
  /* Ministry edit lock: editing closes when the report is marked
     «مرسل إلى الوزارة» (SENT_TO_MINISTRY) OR 48 hours after receipt,
     whichever comes first. Demo marking only — no real submission. */
  function ministryEditLock(s, now) {
    now = now || new Date();
    if (s && (s.ministryStatus === "SENT_TO_MINISTRY" || s.ministrySentAt))
      return {locked:true, reason:"SENT_TO_MINISTRY", sentAt:(s && s.ministrySentAt) || null};
    var base = s && (s.submittedAt || s.time);
    if (base) {
      var ageH = (now.getTime() - new Date(base).getTime()) / 3600000;
      if (ageH > 48) return {locked:true, reason:"AFTER_48H", ageHours:ageH};
      return {locked:false, reason:null, ageHours:ageH, hoursLeft:48 - ageH};
    }
    if (s && typeof s.daysAgo === "number" && s.daysAgo > 2)
      return {locked:true, reason:"AFTER_48H", ageHours:s.daysAgo * 24};
    return {locked:false, reason:null};
  }
  /* The eight Ministry reports, aggregated from the SAME records every
     other indicator uses. Missing dimensions land in an explicit
     NOT_RECORDED bucket — never invented. */
  function ministryReports(list) {
    function mf(r) { return (r && r.payload && r.payload.ministryForm) || {}; }
    function bucket(rows, keyFn) {
      var out = {};
      rows.forEach(function (r) {
        var k = keyFn(r);
        if (k === null || k === undefined || k === "") k = "NOT_RECORDED";
        out[k] = (out[k] || 0) + 1;
      });
      return out;
    }
    var rows = list || [];
    return {
      total: rows.length,
      monthly: bucket(rows, function (r) {
        if (r.submittedAt) return String(r.submittedAt).slice(0, 7);
        if (typeof r.monthIndex === "number") return "M-" + r.monthIndex;
        return null;
      }),
      categories: bucket(rows, function (r) { if(mf(r).qualityApproved===false)return null; var v=mf(r).category; return (v!==undefined&&v!==null)?v:r.ministryCategory; }),
      classification: bucket(rows, function (r) { if(mf(r).qualityApproved===false)return null; return mf(r).eventClassification || r.eventClassification || null; }),
      subcategories: bucket(rows, function (r) {
        if(mf(r).qualityApproved===false)return null;
        var sub = (mf(r).subcategory !== undefined && mf(r).subcategory !== null) ? mf(r).subcategory : r.ministrySubcategory;
        var cat = (mf(r).category !== undefined && mf(r).category !== null) ? mf(r).category : r.ministryCategory;
        return (sub === null || sub === undefined || cat === null || cat === undefined) ? null : cat + ":" + sub;
      }),
      severity: bucket(rows, function (r) { if(mf(r).qualityApproved===false)return null; return mf(r).severity || r.officialSeverity || null; }),
      reporterDepartments: bucket(rows, function (r) {
        var v = (r.reporterDept !== undefined && r.reporterDept !== null) ? r.reporterDept : mf(r).reporterDepartment;
        return v;
      }),
      reporterSpecialties: bucket(rows, function (r) { return r.reporterSpecialty || mf(r).reporterSpecialty; })
    };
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
    MINISTRY_DICTIONARY: MINISTRY_DICTIONARY, FACILITY: FACILITY,
    SHIFTS: SHIFTS, AFFECTED_WHO: AFFECTED_WHO,
    PREVENTABILITY: PREVENTABILITY, OFFICIAL_SEVERITY: OFFICIAL_SEVERITY,
    EVENT_CLASSIFICATION: EVENT_CLASSIFICATION, HARM_RESULT: HARM_RESULT,
    ministryEditLock: ministryEditLock, ministryReports: ministryReports,
    NOTIFICATION_STATES: NOTIFICATION_STATES, SUBMISSION_STATES: SUBMISSION_STATES,
    CATEGORIES: CATEGORIES, INTERNAL_TO_MOH_CATEGORY: INTERNAL_TO_MOH_CATEGORY,
    mohMapping: mohMapping, classificationConflict: classificationConflict, createIncidentState: createIncidentState,
    cleanupIncident: cleanupIncident, outcomeKind:outcomeKind,
    allowedOutcomeValues:allowedOutcomeValues, consistencyErrors:consistencyErrors, deriveClassification: deriveClassification,
    evaluateUrgentReview: evaluateUrgentReview, validateIncident: validateIncident,
    qualityCompletion: qualityCompletion, ministryReady: ministryReady, validateReporter: validateReporter,
    normalizePayload: normalizePayload, normalizeSearch: normalizeSearch, matches: matches,
    createSubmissionStore: createSubmissionStore, newSubmissionId: newSubmissionId
  };
});

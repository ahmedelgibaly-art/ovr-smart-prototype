/* OVR Smart V3.6 — ONE shared demo record source for every page/indicator.
   Dummy data only. Card, chart, rate and queues all compute from these
   records and the same period; no page keeps independent numbers. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.OVRDemo = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var owners = ["reporter", "employee", "supervisor", "quality"];
  var submitters = ["reporter", "employee", "supervisor", "quality", "assistant", "quality_demo"];
  var statuses = ["new", "triage", "review", "resolved"];

  /* V85 (Sally): every demo record carries its own fictitious reported
     problem — what happened, why it was reported, immediate action —
     consistent with its category/department/harm, no patient names.
     Distinct text per record, never one repeated placeholder. */
  var DEPT_AR=["الصيدلية","التمريض","الأشعة","المعمل"],DEPT_EN=["Pharmacy","Nursing","Radiology","Laboratory"];
  var CAT_AR=["لوحظ اختلاف في دواء/جرعة مُحضّرة عن الأمر المكتوب قبل إعطائها","لوحظ عدم تطابق في بيانات تعريف المريض على الملصق/السوار قبل تنفيذ الإجراء","كاد مريض يسقط أثناء الحركة داخل القسم وتدخل الفريق في الوقت المناسب","تأخر تنفيذ إجراء مجدول عن موعده دون إبلاغ القسم المستقبل مسبقًا","لوحظ اختلاف في بيانات وحدة دم/مشتقاته عند التحقق قبل النقل","تأخرت نتيجة عينة/تحليل حرجة عن موعد إصدارها المعتاد","لوحظ عدم التزام بإجراء مكافحة عدوى أثناء رعاية مريض","تعطل جهاز طبي أثناء الاستخدام واستُبدل بجهاز بديل","لوحظ انسداد/تسرب في قسطرة/أنبوب أثناء المتابعة الدورية","لوحظ انخفاض/انقطاع في إمداد الأكسجين عن نقطة الرعاية","كان تسليم الحالة بين الورديتين ناقصًا في معلومة مؤثرة على الخطة","تأخرت الاستجابة لنداء طارئ عن الزمن المعتاد داخل القسم","لوحظ خطر بيئي/أمني في منطقة رعاية المرضى","وردت شكوى مريض/ذويه بشأن جانب من الخدمة المقدمة"];
  var CAT_EN=["A prepared medicine/dose differed from the written order before administration","Patient identification on the label/wristband did not match before the procedure","A patient nearly fell while moving in the unit and staff intervened in time","A scheduled procedure was delayed without informing the receiving unit beforehand","Blood unit/component details differed at the pre-transfusion check","A critical sample/lab result was issued later than its usual time","An infection-control practice was not followed during patient care","A medical device failed during use and was replaced with a backup","A catheter/tube blockage or leak was found on routine rounds","Oxygen supply at the care point dropped/was interrupted","Shift handover missed information affecting the care plan","Response to an emergency call was slower than usual in the unit","An environmental/security hazard was spotted in a patient-care area","A patient/family complaint was received about an aspect of the service"];
  var VAR_AR=["اكتُشف الأمر أثناء المراجعة المزدوجة المعتادة","رُصد أثناء جولة المتابعة الدورية","تنبه له أحد أفراد الفريق قبل بدء الخطوة التالية","ظهر عند مطابقة السجل مع الواقع الفعلي","لوحظ في بداية الوردية عند استلام العمل","أُبلغ عنه فور ملاحظته من الفريق المناوب","ظهر أثناء تجهيز الحالة للخطوة التالية","رُصد عند إعادة التحقق قبل التنفيذ"];
  var VAR_EN=["found during the usual double check","spotted on routine follow-up rounds","noticed by a team member before the next step","seen when the record was matched against reality","noticed at shift start during handover of work","reported immediately by the on-duty team","seen while preparing the case for the next step","found on re-verification before execution"];
  var REASON_AR=["أُبلغ لمنع تكرار الواقعة وحماية مرضى آخرين","أُبلغ لأن الخلل قد يتكرر دون ضابط واضح","أُبلغ لتوثيق ما حدث ومراجعة خطوات العمل","أُبلغ لاحتمال تأثيره على سلامة الرعاية واستمراريتها"];
  var REASON_EN=["Reported to prevent recurrence and protect other patients","Reported because the gap may recur without a clear safeguard","Reported to document what happened and review the workflow","Reported for its possible effect on care safety and continuity"];
  var ACT_AR=["أُوقف التنفيذ فورًا ورُوجعت الحالة قبل أي خطوة تالية","أُبلغ مشرف الوردية وتابع الحالة حتى استقرت","صُحح الوضع فورًا ووُثق ما تم في السجل","عُزل مصدر الخطر وأُعيد التحقق قبل الاستئناف"];
  var ACT_EN=["Execution stopped immediately and the case reviewed before any next step","Shift supervisor informed and followed the case until stable","Situation corrected at once and documented in the record","Hazard isolated and re-verified before resuming"];
  var SHIFT_AR=["صباحية","مسائية","ليلية"],SHIFT_EN=["Morning","Evening","Night"];
  function problemFor(i,cat,dept,severe,cls){
    var harmAr=severe?" ونتج ضرر جسيم احتاج تدخلًا عاجلًا وتصعيدًا فوريًا":cls==="HARM_INCIDENT"?" ونتج ضرر احتاج متابعة وعلاجًا إضافيًا":cls==="NEAR_MISS"?" ولم يصل الأمر إلى المريض":cls==="UNSAFE_CONDITION"?" ولم يتعرض مريض بعينه للخطر بعد":" ووصل للمريض دون ضرر ملحوظ";
    var harmEn=severe?", causing severe harm needing urgent intervention and escalation":cls==="HARM_INCIDENT"?", causing harm needing follow-up and extra treatment":cls==="NEAR_MISS"?", and it did not reach the patient":cls==="UNSAFE_CONDITION"?", with no specific patient exposed yet":", reaching the patient with no noticeable harm";
    return {
      desc:"في "+DEPT_AR[dept]+": "+CAT_AR[cat]+"، و"+VAR_AR[i%8]+harmAr+" (بيانات وهمية).",
      descEn:"In "+DEPT_EN[dept]+": "+CAT_EN[cat]+", "+VAR_EN[i%8]+harmEn+" (dummy data).",
      reason:REASON_AR[i%4],reasonEn:REASON_EN[i%4],
      action:ACT_AR[(i+1)%4],actionEn:ACT_EN[(i+1)%4],
      shift:SHIFT_AR[i%3],shiftEn:SHIFT_EN[i%3],
      affectedWho:cls==="UNSAFE_CONDITION"?"لا مريض محدد — ظرف غير آمن":"مريض",
      affectedWhoEn:cls==="UNSAFE_CONDITION"?"No specific patient — unsafe condition":"Patient",
      notifiedYN:i%5!==4,notifiedWho:i%2?"مشرف الوردية":"الطبيب المناوب",
      notifiedWhoEn:i%2?"Shift supervisor":"On-duty physician",
      occurredHour:(6+(i*3)%16)
    };
  }
  var records = [];
  for (var i = 0; i < 48; i++) {
    var st = statuses[i % 4];
    var daysAgo = (i * 7) % 175; /* spread over ~6 months */
    var severe = i % 12 === 5; /* deterministic severe-harm subset */
    records.push({
      ref: "OVR-DEMO-" + (1100 + i),
      dept: i % 4, subDept: i % 3,
      daysAgo: daysAgo, monthIndex: Math.min(5, Math.floor(daysAgo / 30)),
      status: st, stage: st === "new" ? 0 : st === "triage" ? 1 : st === "review" ? 2 : 4,
      urgent: severe || i % 9 === 0,
      /* V4: overdue is deadline-based, not age alone. DRAFT SLA pending
         Quality approval (demo): unresolved sentinel/severe escalation is
         due within 1 day of receipt; other open cases keep demo flag. */
      overdue: st !== "resolved" && severe && daysAgo > 1,
      escalationStartedDaysAgo: severe ? daysAgo : null,
      escalationDueDays: severe ? 1 : null,
      responded: i % 5 !== 0, external: i % 17 === 0,
      owner: owners[i % 4], submittedBy: submitters[i % 6], cat: i % 14,
      /* Synthetic ministry-layer dimensions for the eight Ministry
         reports (dummy seed data only, declared): subcategory index,
         reporter department/specialty from the literal Ministry dictionary,
         official severity, ministry status. Real session reports carry
         their own entered values and win on dedupe. */
      sub: i % 3, ministryCategory: [5,2,2,7,1,7,0,10,7,8,2,7,4,6][i % 14], ministrySubcategory: 0,
      eventClassification: severe ? "SEVERE_HARM" : ["NEAR_MISS","NO_HARM","MODERATE_HARM","NON_CLINICAL_INCIDENT"][i % 4],
      harmResult: severe ? "SEVERE_HARM" : ["NO_HARM","NO_HARM","TEMPORARY_HARM","NO_HARM"][i % 4], reporterDept: [11,15,8,10][i % 4],
      reporterSpecialty: String([1,4,6,7][i % 4]),
      officialSeverity: severe ? "EXTREME_RISK" : ["NO_RISK","LOW_RISK","MEDIUM_RISK","HIGH_RISK"][i % 4],
      ministryStatus: "NOT_SENT",
      ministrySentAt: null, ministryEdits: [], suggestions: "",
      ageHours: daysAgo === 0 ? 3 : daysAgo * 24, /* Smart Workflow: minutes/hours in first day */
      cls: severe ? "HARM_INCIDENT" : ["NEAR_MISS", "NO_HARM_INCIDENT", "HARM_INCIDENT", "UNSAFE_CONDITION"][i % 4],
      severity: severe ? "SEVERE" : (i % 4 === 2 ? "MODERATE" : null),
      sentinel: severe,
      complete: i % 13 !== 0
    });
    var prob = problemFor(i, i % 14, i % 4, severe,
      severe ? "HARM_INCIDENT" : ["NEAR_MISS","NO_HARM_INCIDENT","HARM_INCIDENT","UNSAFE_CONDITION"][i % 4]);
    var lastRec = records[records.length - 1];
    lastRec.desc = prob.desc; lastRec.descEn = prob.descEn;
    lastRec.reason = prob.reason; lastRec.reasonEn = prob.reasonEn;
    lastRec.action = prob.action; lastRec.actionEn = prob.actionEn;
    lastRec.shift = prob.shift; lastRec.shiftEn = prob.shiftEn;
    lastRec.affectedWho = prob.affectedWho; lastRec.affectedWhoEn = prob.affectedWhoEn;
    lastRec.notifiedYN = prob.notifiedYN;
    lastRec.notifiedWho = prob.notifiedYN ? prob.notifiedWho : null;
    lastRec.notifiedWhoEn = prob.notifiedYN ? prob.notifiedWhoEn : null;
    lastRec.occurredHour = prob.occurredHour;
    /* CAPA buckets seed: review-stage demo cases carry ACTUAL documented
       fields so awaiting-investigation / creation / implementation /
       verification / ineffective are real distinct states, not labels. */
    var rec = records[records.length - 1];
    if (st === "review") {
      var k = (i - 2) / 4; /* 0..11 among review records */
      var dueIn = function (d) { var x = new Date(); x.setDate(x.getDate() + d); var z = function (n) { return String(n).padStart(2, "0"); }; return x.getFullYear() + "-" + z(x.getMonth() + 1) + "-" + z(x.getDate()); };
      var invFull = { timeline: "خط زمني موثق (وهمي)", factors: "عوامل مساهمة موثقة (وهمي)", rootCause: "سبب جذري موثق (وهمي)" };
      var capaFull = function (d) { return { description: "إجراء تصحيحي موثق (وهمي)", owner: "assistant", due: dueIn(d), evidence: "دليل تنفيذ موثق (وهمي)" }; };
      if ([0,1,2,4,5,7,8,9,11].indexOf(k) > -1) { rec.investigation = invFull; rec.investigationStarted = true; }
      if (k === 3 || k === 10) { rec.investigation = { timeline: "خط زمني جزئي (وهمي)", factors: "", rootCause: "" }; rec.investigationStarted = true; }
      /* V84 separate stage deadlines (declared demo dates): investigation
         due is its OWN date, never the escalation draft deadline. */
      if (k === 3) rec.investigationDue = dueIn(-3);
      if (k === 10) rec.investigationDue = dueIn(-1);
      if (k === 6) rec.investigationDue = dueIn(-2); /* waiting, past declared investigation due */
      if (k === 0) { rec.capa = capaFull(-5); rec.capa.owner = "quality"; rec.effectivenessDue = dueIn(-5); } /* verify + effectiveness overdue */
      if (k === 1) rec.capa = { description: "إجراء قيد التنفيذ (وهمي)", owner: "assistant2", due: dueIn(-2), evidence: "" }; /* implementing + overdue */
      if (k === 4) { rec.capa = capaFull(10); rec.effectivenessDue = dueIn(10); } /* verify, in date */
      if (k === 5) { rec.capa = capaFull(-9); rec.effectivenessResult = "ineffective"; }
      if (k === 7) rec.capa = { description: "إجراء بدأ توثيقه (وهمي)", owner: "", due: dueIn(6), evidence: "" }; /* implementing */
      if (k === 8) { rec.capa = capaFull(-20); rec.effectivenessDue = dueIn(-20); } /* verify + effectiveness overdue */
      if (k === 11) { rec.capa = capaFull(4); rec.effectivenessDue = dueIn(4); rec.effectivenessResult = "followup"; }
      if (rec.capa) rec.capaDone = !!(rec.capa.description && rec.capa.owner && rec.capa.due && rec.capa.evidence);
    }
  }
  function localToday() {
    var d = new Date(), z = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
  }
  var patientDays = 12480; /* demo denominator, declared once here */
  function severeIn(list) {
    return list.filter(function (r) { return r.severity === "SEVERE" || r.severity === "DEATH"; });
  }
  function monthly(list, pred) {
    var out = [0, 0, 0, 0, 0, 0];
    list.forEach(function (r) {
      if (pred(r)) out[5 - Math.min(5, r.monthIndex || 0)]++;
    });
    return out;
  }
  /* ONE overdue-CAPA definition for every screen (CAPA follow-up,
     Quality indicators, monthly report, advanced prototype):
     an ACTUAL CAPA action (documentation started) whose due date has
     passed, still open, with no effectiveness result recorded yet.
     Cases merely awaiting investigation are NOT overdue CAPA.
     Screens differ only by declared period scope (180d vs 30d). */
  function capaStarted(r) { var v = (r && r.capa) || {}; return !!(v.description || v.owner || v.due || v.evidence); }
  function capaDocumented(r) { var v = (r && r.capa) || {}; return !!(v.description && v.owner && v.due && v.evidence); }
  function invDocumented(r) {
    var v = (r && r.investigation) || {};
    var tl = !!(v.timeline && String(v.timeline).trim()), fa = !!(v.factors && String(v.factors).trim()), rc = !!(v.rootCause && String(v.rootCause).trim());
    var full = !!(r && (r.sentinel || r.severity === "SEVERE" || r.severity === "DEATH" || /HARM/.test(r.cls || "")));
    if (full || (r && r.investigationStarted) || tl || fa) return tl && fa && rc;
    return rc;
  }
  function capaBucket(r) {
    if (!r || r.status === "resolved") return "closed";
    if (r.effectivenessResult && r.effectivenessResult !== "effective") return "ineffective";
    if (!invDocumented(r)) return "investigation";
    if (!capaStarted(r)) return "create";
    if (!capaDocumented(r)) return "implementing";
    return "verify"; /* documented implementation awaiting / passed check */
  }
  /* V84: CAPA implementation overdue and effectiveness-check overdue are
     SEPARATE stages with separate due dates. Implementation = started,
     not yet documented, past capa.due. Effectiveness = documented CAPA,
     past its own effectivenessDue, no result yet. A documented CAPA past
     capa.due is never implementation-overdue. */
  function isOverdueCapaImpl(r, today) {
    today = today || localToday();
    return !!(r && r.status !== "resolved" && capaStarted(r) && !capaDocumented(r) &&
      r.capa.due && r.capa.due < today && !r.effectivenessResult);
  }
  function isOverdueEffectiveness(r, today) {
    today = today || localToday();
    return !!(r && r.status !== "resolved" && capaDocumented(r) &&
      r.effectivenessDue && r.effectivenessDue < today && !r.effectivenessResult);
  }
  function isOverdueCapa(r, today) {
    return isOverdueCapaImpl(r, today) || isOverdueEffectiveness(r, today);
  }
  function overdueCapa(list, today) {
    return list.filter(function (r) { return isOverdueCapa(r, today); });
  }
  /* V84 SEPARATE stage deadlines (Quality review P0-01): triage decision,
     escalation resolution, investigation completion, CAPA implementation
     and effectiveness check each have their OWN due date, counter and
     badge. No stage borrows another stage's deadline: an incomplete
     investigation is investigation-overdue ONLY past a declared
     investigationDue, never because the draft 24h escalation deadline
     passed. A stage with no declared/approved due date reads
     "no due date set" and is never counted overdue. The 24h escalation
     deadline stays a labelled DRAFT pending Quality approval and feeds
     only the escalation counter/badge. A case may sit in several
     counters at once; screens declare that overlap. */
  function stageDeadlines(r, today) {
    today = today || localToday();
    var out = [];
    if (!r || r.status === "resolved") return out;
    var days = function (due) { return Math.round((new Date(today) - new Date(due)) / 86400000); };
    var push = function (kind, due, applicable, draft) {
      if (!applicable) return;
      out.push({ kind: kind, due: due || null, draft: !!draft,
        overdue: !!(due && due < today), overdueDays: due ? Math.max(0, days(due)) : 0,
        state: !due ? "none" : due < today ? "overdue" : "due" });
    };
    push("triage", r.triageDue || null, workspaceScope(r) === "triage");
    var esc = isUnresolvedEscalation(r);
    var escDue = null;
    if (esc) {
      var ageH = (typeof r.ageHours === "number") ? r.ageHours : (r.daysAgo || 0) * 24;
      var d = new Date(today + "T00:00:00");
      d.setDate(d.getDate() - Math.floor(Math.max(0, ageH - 24) / 24));
      escDue = ageH > 24 ? d.toISOString().slice(0, 10) : null;
      /* not yet past the draft deadline: due exists but is in future */
      if (!escDue) { var f = new Date(today + "T00:00:00"); f.setDate(f.getDate() + 1); escDue = f.toISOString().slice(0, 10); }
    }
    push("escalation", escDue, esc, true);
    push("investigation", r.investigationDue || null,
      workspaceScope(r) === "cases" && !invDocumented(r));
    push("capa", (r.capa && r.capa.due) || null,
      capaStarted(r) && !capaDocumented(r) && !r.effectivenessResult);
    push("effectiveness", r.effectivenessDue || null,
      capaDocumented(r) && !r.effectivenessResult);
    return out;
  }
  function stageOverdue(r, kind, today) {
    var hit = stageDeadlines(r, today).filter(function (x) { return x.kind === kind && x.overdue; })[0];
    return hit || null;
  }
  function overdueStages(r, today) {
    return stageDeadlines(r, today).filter(function (x) { return x.overdue; });
  }
  /* Generic "past a declared deadline" = any stage overdue; the kind
     names WHICH stage. Priority only picks the headline badge; the full
     list stays available via overdueStages for multi-badge display. */
  function overdueInfo(r, today) {
    var list = overdueStages(r, today);
    if (!list.length) return null;
    var order = ["escalation", "investigation", "capa", "effectiveness", "triage"];
    list.sort(function (a, b) { return order.indexOf(a.kind) - order.indexOf(b.kind); });
    return list[0];
  }
  function isUrgentCase(r) {
    return !!(r && r.status !== "resolved" && (r.urgent ||
      ((r.sentinel || r.severity === "SEVERE" || r.severity === "DEATH" ||
        r.immediateRisk === "YES" || r.immediateRisk === "UNKNOWN") && !r.escalationResolved)));
  }
  /* V77 screen separation (Sally, 2026-12-29): one status belongs to
     exactly one work queue. Triage is the decision queue for reports
     still awaiting a start decision; the case workspace is the
     execution file after that decision; closed cases live only in its
     archive. Sentinel is an escalation overlay across the first two,
     never a third copy of either queue. */
  function workspaceScope(r) {
    if (!r) return null;
    if (r.status === "resolved") return "archive";
    if (r.status === "new") return "triage";
    if (r.status === "triage" || r.status === "review") return "cases";
    var stage = typeof r.stage === "number" ? r.stage : 0;
    return stage >= 4 ? "archive" : stage >= 1 ? "cases" : "triage";
  }
  function isSentinelCase(r) {
    return !!(r && (r.sentinel || r.severity === "SEVERE" ||
      r.severity === "DEATH" || r.immediateRisk === "YES" ||
      r.immediateRisk === "UNKNOWN"));
  }
  function isUnresolvedEscalation(r) {
    return !!(r && r.status !== "resolved" && isSentinelCase(r) &&
      !r.escalationResolved);
  }
  /* Accepted-case execution stage from actual fields, not a label:
     waiting = decision taken, investigation not started;
     investigation = started/partial, not yet documented;
     capa = investigation documented, CAPA/effectiveness still open. */
  function caseStageBucket(r) {
    if (!r || workspaceScope(r) !== "cases") return null;
    if (r.status === "triage" && !r.investigationStarted) return "waiting";
    if (!invDocumented(r)) return "investigation";
    return "capa";
  }
  /* V79 ONE stage label source for queue, detail, today, RCA/CAPA and
     my-reports: the same record can never read "accepted — awaiting
     start" in a list and "in triage" in its detail. Derived from the
     actual status/fields, never from which screen renders it. */
  function stageKey(r) {
    if (!r) return null;
    var scope = workspaceScope(r);
    if (scope === "archive") return "archive";
    if (scope === "triage") return "awaiting";
    return caseStageBucket(r); /* waiting | investigation | capa */
  }
  function stageLabel(r, ar) {
    var m = {
      awaiting: ["بانتظار قرار الفرز", "Awaiting triage decision"],
      waiting: ["قُبلت — بانتظار بدء التنفيذ", "Accepted — awaiting execution start"],
      investigation: ["قيد التحقيق", "Under investigation"],
      capa: ["CAPA / فحص الفعالية", "CAPA / effectiveness check"],
      archive: ["مغلقة — أرشيف", "Closed — archive"]
    };
    var x = m[stageKey(r)];
    return x ? (ar ? x[0] : x[1]) : "—";
  }
  /* V79 declared priority order for triage/today lists, with the reason
     shown on the row: unresolved escalation, then urgent, then overdue
     against a declared deadline, then oldest first. */
  function priorityRank(r) {
    if (isUnresolvedEscalation(r)) return 0;
    if (isUrgentCase(r)) return 1;
    if (overdueInfo(r)) return 2;
    return 3;
  }
  function triageFilterMatch(r, filter) {
    if (workspaceScope(r) !== "triage") return false;
    if (filter === "urgent") return isUrgentCase(r);
    if (filter === "unresolved") return isUnresolvedEscalation(r);
    if (filter === "overdue") return !!stageOverdue(r, "triage");
    return true; /* awaiting decision */
  }
  function caseWorkspaceFilterMatch(r, filter) {
    var scope = workspaceScope(r);
    if (filter === "archive") return scope === "archive";
    if (scope !== "cases") return false;
    if (filter === "waiting" || filter === "investigation" || filter === "capa")
      return caseStageBucket(r) === filter;
    if (filter === "overdue") return !!overdueInfo(r);
    return true; /* processing */
  }
  function sentinelFilterMatch(r, filter) {
    if (!isSentinelCase(r) || r.status === "resolved") return false;
    if (filter === "awaiting") return workspaceScope(r) === "triage";
    if (filter === "processing") return workspaceScope(r) === "cases";
    if (filter === "overdue") return !!stageOverdue(r, "escalation");
    return isUnresolvedEscalation(r);
  }
  /* RCA queue (v77): dynamic accepted-case list, progress from actual
     investigation fields only. Complete leaves needs-work and appears
     only under complete/CAPA-waiting; overdue is an overlay. */
  function investigationProgress(r) {
    var v = (r && r.investigation) || {};
    var timeline = !!(v.timeline && String(v.timeline).trim());
    var factors = !!(v.factors && String(v.factors).trim());
    var rootCause = !!(v.rootCause && String(v.rootCause).trim());
    return { timeline: timeline, factors: factors, rootCause: rootCause,
      done: (timeline?1:0)+(factors?1:0)+(rootCause?1:0), total: 3,
      complete: invDocumented(r),
      started: !!(r && (r.investigationStarted || timeline || factors || rootCause)),
      next: !timeline ? "timeline" : !factors ? "factors" : !rootCause ? "rootCause" : "capa" };
  }
  function rcaBucket(r) {
    if (!r || workspaceScope(r) !== "cases") return null;
    var p = investigationProgress(r);
    return p.complete ? "complete" : p.started ? "partial" : "waiting";
  }
  function rcaFilterMatch(r, filter) {
    var b = rcaBucket(r); if (!b) return false;
    if (filter === "overdue") return b !== "complete" && !!stageOverdue(r, "investigation");
    if (filter === "waiting" || filter === "partial" || filter === "complete") return b === filter;
    return b !== "complete"; /* needs investigation work */
  }
  /* مهامي اليوم counters still share this predicate with their lists;
     destination routing now scopes each counter to triage or cases. */
  function caseFilterMatch(r, filter) {
    if (!r || r.status === "resolved") return false;
    if (filter === "urgent") return isUrgentCase(r);
    if (filter === "overdue") return !!overdueInfo(r);
    if (filter === "new") return r.status === "new";
    if (filter === "unresolved") return isUnresolvedEscalation(r);
    return true; /* open */
  }
  /* Denominator belongs to its period: 12,480 patient-days is the
     180-day demo denominator; a 30-day report uses its own share. */
  function patientDaysForPeriod(periodDays) {
    return Math.round(patientDays * (periodDays || 180) / 180);
  }
  /* P0 (2026-12-28 review): ONE indicator dataset for every interface —
     shared demo records + session reports (ovrQuickDemo), same 180-day
     period, deduped by reference (session wins). Login quality account
     and the advanced prototype must never show different indicator values
     for the same session. */
  function sessionToRecord(code, r, now) {
    var p = r.payload || {};
    /* P0: severity/classification may live only in payload (older session
       copies) and may be lowercase — normalize once here so BOTH
       interfaces count the same event identically. */
    var sevRaw = r.severity || p.actualHarmSeverity || null;
    var sev = sevRaw ? String(sevRaw).toUpperCase() : null;
    var crit = sev === "SEVERE" || sev === "DEATH";
    var when = r.submittedAt || r.time || null;
    var ageH = when ? Math.max(0, (now - new Date(when).getTime()) / 3600000) : 0;
    var days = Math.floor(ageH / 24);
    var stage = typeof r.stage === "number" ? r.stage : 0;
    var esc = crit || r.sentinel || p.sentinelSuspected ||
      r.immediateRisk === "YES" || r.immediateRisk === "UNKNOWN" ||
      p.immediateRisk === "YES" || p.immediateRisk === "UNKNOWN";
    return { ref: code, dept: (r.dept === null || r.dept === undefined ? 0 : r.dept),
      subDept: (r.subDept === undefined ? null : r.subDept),
      daysAgo: days, monthIndex: Math.min(5, Math.floor(days / 30)),
      ageHours: ageH, submittedAt: when,
      status: r.status || (stage >= 4 ? "resolved" : stage >= 2 ? "review" : stage === 1 ? "triage" : "new"),
      stage: stage, urgent: !!esc,
      overdue: stage < 4 && !!esc && !r.escalationResolved && ageH > 24,
      responded: stage > 0 || !!r.responded, external: !!r.external,
      owner: r.owner || "reporter", submittedBy: r.submittedBy || null,
      cat: (r.cat === undefined ? null : r.cat),
      sub: (r.sub !== undefined && r.sub !== null) ? r.sub
        : (p.ministryForm ? p.ministryForm.subcategory : null),
      ministryCategory: (p.ministryForm && p.ministryForm.category !== undefined && p.ministryForm.category !== null) ? p.ministryForm.category : (r.ministryCategory !== undefined ? r.ministryCategory : null),
      ministrySubcategory: (p.ministryForm && p.ministryForm.subcategory !== undefined && p.ministryForm.subcategory !== null) ? p.ministryForm.subcategory : (r.ministrySubcategory !== undefined ? r.ministrySubcategory : null),
      eventClassification: (p.ministryForm && p.ministryForm.eventClassification) || r.eventClassification || null,
      harmResult: (p.ministryForm && p.ministryForm.harmResult) || r.harmResult || null,
      reporterDept: (r.reporterDept !== undefined && r.reporterDept !== null) ? r.reporterDept
        : (p.ministryForm ? p.ministryForm.reporterDepartment : null),
      reporterSpecialty: r.reporterSpecialty
        || (p.ministryForm ? p.ministryForm.reporterSpecialty : null),
      officialSeverity: r.officialSeverity
        || (p.ministryForm ? p.ministryForm.severity : null),
      ministryStatus: r.ministryStatus
        || (p.ministryForm ? p.ministryForm.ministryStatus : null) || "NOT_SENT",
      ministrySentAt: r.ministrySentAt || null,
      ministryEdits: r.ministryEdits || [],
      suggestions: r.suggestions || (p.ministryForm ? p.ministryForm.suggestions : "") || "",
      severity: sev, sentinel: !!(r.sentinel || p.sentinelSuspected),
      desc: r.desc || p.description || "", descEn: r.descEn || "",
      reason: r.reason || p.categoryReason || (p.ministryForm ? p.ministryForm.categoryReason : "") || "",
      reasonEn: r.reasonEn || "",
      action: r.action || p.immediateAction || "", actionEn: r.actionEn || "",
      shift: r.shift || p.shift || (p.ministryForm ? p.ministryForm.shift : null),
      affectedWho: r.affectedWho || p.affectedWho || (p.ministryForm ? p.ministryForm.affectedWho : null),
      notifiedYN: (r.notifiedYN !== undefined && r.notifiedYN !== null) ? r.notifiedYN
        : (p.notifiedYN !== undefined ? p.notifiedYN : (p.ministryForm ? p.ministryForm.notifiedYN : null)),
      notifiedWho: r.notifiedWho || (p.escalation ? p.escalation.who : null) || null,
      occurredAt: r.occurredAt || p.occurredAt || null,
      infoRequest: r.infoRequest || null,
      investigator: r.investigator || null, assignment: r.assignment || null,
      deptCopy: r.deptCopy || null, escalationOwner: r.escalationOwner || null,
      cls: r.classification || p.classification || "PENDING_CLASSIFICATION",
      immediateRisk: r.immediateRisk || p.immediateRisk || null,
      triageDue: r.triageDue || null, investigationDue: r.investigationDue || null,
      effectivenessDue: r.effectivenessDue || null,
      investigationStarted: !!r.investigationStarted, capaDone: !!r.capaDone,
      investigation: r.investigation || null, capa: r.capa || null,
      escalationResolved: r.escalationResolved || null, eventLog: r.eventLog || [],
      effectivenessResult: r.effectivenessResult || null,
      effectivenessEvidence: r.effectivenessEvidence || null,
      effectivenessCheckedAt: r.effectivenessCheckedAt || null,
      effectivenessCheckedBy: r.effectivenessCheckedBy || null,
      complete: r.complete !== false };
  }
  function indicatorRecords(session, periodDays) {
    var now = Date.now(), seen = {}, out = [];
    Object.keys(session || {}).forEach(function (code) {
      var r = session[code];
      if (!r || !(r.classification || (r.payload && r.payload.classification))) return;
      var rec = sessionToRecord(code, r, now);
      if (rec.daysAgo <= periodDays) { seen[code] = 1; out.push(rec); }
    });
    records.forEach(function (r) {
      if (!seen[r.ref] && r.daysAgo <= periodDays) out.push(r);
    });
    return out;
  }
  return {
    records: records, patientDays: patientDays,
    sessionToRecord: sessionToRecord, indicatorRecords: indicatorRecords,
    severeIn: severeIn, monthly: monthly, overdueCapa: overdueCapa,
    isOverdueCapaImpl: isOverdueCapaImpl, isOverdueEffectiveness: isOverdueEffectiveness,
    stageDeadlines: stageDeadlines, stageOverdue: stageOverdue, overdueStages: overdueStages,
    capaBucket: capaBucket, isOverdueCapa: isOverdueCapa,
    overdueInfo: overdueInfo, isUrgentCase: isUrgentCase, caseFilterMatch: caseFilterMatch,
    workspaceScope: workspaceScope, isSentinelCase: isSentinelCase,
    isUnresolvedEscalation: isUnresolvedEscalation, caseStageBucket: caseStageBucket,
    stageKey: stageKey, stageLabel: stageLabel, priorityRank: priorityRank,
    triageFilterMatch: triageFilterMatch,
    caseWorkspaceFilterMatch: caseWorkspaceFilterMatch,
    sentinelFilterMatch: sentinelFilterMatch,
    investigationProgress: investigationProgress, rcaBucket: rcaBucket,
    rcaFilterMatch: rcaFilterMatch,
    capaStarted: capaStarted, capaDocumented: capaDocumented, invDocumented: invDocumented,
    patientDaysForPeriod: patientDaysForPeriod,
    severeRatePer1000: function (list, periodDays) {
      var pd = patientDaysForPeriod(periodDays);
      return pd ? +(severeIn(list).length / pd * 1000).toFixed(2) : null;
    },
    daysSinceSevere: function (list) {
      var s = severeIn(list);
      return s.length ? Math.min.apply(null, s.map(function (r) { return r.daysAgo; })) : null;
    },
    completenessPct: function (list) {
      return list.length ? Math.round(list.filter(function (r) { return r.complete !== false; }).length / list.length * 100) : 0;
    }
  };
});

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
      overdue: st !== "resolved" && (severe ? daysAgo > 1 : i % 7 === 0),
      escalationStartedDaysAgo: severe ? daysAgo : null,
      escalationDueDays: severe ? 1 : null,
      responded: i % 5 !== 0, external: i % 17 === 0,
      owner: owners[i % 4], submittedBy: submitters[i % 6], cat: i % 14,
      ageHours: daysAgo === 0 ? 3 : daysAgo * 24, /* Smart Workflow: minutes/hours in first day */
      cls: severe ? "HARM_INCIDENT" : ["NEAR_MISS", "NO_HARM_INCIDENT", "HARM_INCIDENT", "UNSAFE_CONDITION"][i % 4],
      severity: severe ? "SEVERE" : (i % 4 === 2 ? "MODERATE" : null),
      sentinel: severe,
      complete: i % 13 !== 0
    });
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
  function overdueCapa(list) {
    /* Overdue CAPA from the SAME records: investigation/CAPA stage,
       past due, still open. No page keeps its own CAPA count. */
    return list.filter(function (r) {
      return r.overdue && r.status !== "resolved" && (r.stage || 0) >= 2;
    });
  }
  return {
    records: records, patientDays: patientDays,
    severeIn: severeIn, monthly: monthly, overdueCapa: overdueCapa,
    severeRatePer1000: function (list) {
      return patientDays ? +(severeIn(list).length / patientDays * 1000).toFixed(2) : null;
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

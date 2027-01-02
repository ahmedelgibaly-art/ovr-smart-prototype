/* OVR Smart — central TEST mode inside the main interface (v121).
   Fictitious data only. Talks ONLY to the isolated test Worker
   (ovr-smart-api-test). The local demo workspace is untouched: central
   failures are declared as failures, never silently saved to the demo.
   A central receipt/reference is shown only after server confirmation. */
(function(){
"use strict";
var API="https://ovr-smart-api-test.ahmedelgibaly2024.workers.dev/api";
function $(id){return document.getElementById(id)}
function ar(){return document.documentElement.lang!=="en"}
function t(a,e){return ar()?a:e}
var busy={},idem={},me=null,lastDetail=null,usersCache=[];
function newKey(s){return s+"-"+(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2))}
function keyFor(s){if(!idem[s])idem[s]=newKey(s);return idem[s]}
async function api(path,method,body,opts){
  opts=opts||{};var ctl=new AbortController(),timer=setTimeout(function(){ctl.abort()},opts.timeout||20000);
  try{
    var headers={"Content-Type":"application/json","X-OVR-Client":"1"};
    if(opts.idempotencyKey)headers["Idempotency-Key"]=opts.idempotencyKey;
    var r=await fetch(API+path,{method:method||"GET",credentials:"include",headers:headers,
      body:body?JSON.stringify(body):undefined,signal:ctl.signal});
    var d={};try{d=await r.json()}catch(e){}
    if(!r.ok&&!d.error)d.error=t("رفض الخادم المركزي الطلب (رمز "+r.status+") — لم يُحفظ شيء.",
      "Central server refused the request ("+r.status+") — nothing was saved.");
    return {status:r.status,data:d};
  }catch(e){
    var timeout=e&&e.name==="AbortError";
    return {status:0,data:{ok:false,error:timeout?
      t("انتهت مهلة الاتصال بالخادم المركزي — لم يتأكد الحفظ، ولا يُعتبر البلاغ مرسلًا. لم يُحفظ في العرض التجريبي المحلي أيضًا. تحقق من الاتصال وأعد المحاولة؛ إعادة المحاولة بنفس النموذج لا تكرر البلاغ.",
        "Central connection timed out — saving is NOT confirmed and the report is not sent. It was not saved to the local demo either. Check connection and retry; retrying the same form does not duplicate it."):
      t("تعذر الاتصال بالخادم المركزي — لم يتأكد الحفظ، ولا يُعتبر البلاغ مرسلًا، ولم يُحفظ في العرض التجريبي المحلي. تحقق من الاتصال وأعد المحاولة.",
        "Could not reach the central server — saving is NOT confirmed, the report is not sent, and nothing was saved to the local demo. Check connection and retry.")}};
  }finally{clearTimeout(timer)}
}
/* V122 user-visible values translated; raw codes stay in payloads only. */
var STATUS_AR={new:"جديد — بانتظار الفرز",triage:"قُبل — بانتظار التنفيذ",investigation:"قيد التحقيق",capa:"إجراءات تصحيحية",effectiveness_check:"فحص الفعالية",closed:"مغلق",awaiting_info:"بانتظار معلومات",merged:"مدمج",out_of_scope:"خارج النطاق",forwarded:"تم التحويل",in_progress:"قيد التنفيذ",done:"تم التنفيذ",open:"مفتوح",near_miss:"كاد يقع",no_harm:"دون ضرر",mild:"ضرر بسيط",moderate:"ضرر متوسط",severe:"ضرر جسيم",death:"وفاة"};
var STATUS_EN={new:"New — awaiting triage",triage:"Accepted — awaiting execution",investigation:"Under investigation",capa:"Corrective actions",effectiveness_check:"Effectiveness check",closed:"Closed",awaiting_info:"Awaiting information",merged:"Merged",out_of_scope:"Out of scope",forwarded:"Forwarded",in_progress:"In progress",done:"Done",open:"Open",near_miss:"Near miss",no_harm:"No harm",mild:"Mild harm",moderate:"Moderate harm",severe:"Severe harm",death:"Death"};
function statusLabel(v){return (ar()?STATUS_AR:STATUS_EN)[v]||v||""}
/* V122 staff tabs locked before central sign-in, with the reason shown. */
function syncCentralTabs(){
  document.querySelectorAll("#centralView [data-ctab]").forEach(function(b){
    var staff=b.getAttribute("data-ctab")!=="report";
    b.disabled=staff&&!me;
    b.setAttribute("aria-disabled",String(staff&&!me));
    b.title=staff&&!me?t("يلزم تسجيل الدخول المركزي أولًا","Central sign-in required first"):"";
  });
  if(!me)showTab("report");
}
function msg(id,text,err){var el=$(id);if(!el)return;el.textContent=text||"";el.className="central-msg"+(err?" err":"")}
function run(btnId,msgId,fn){
  if(busy[btnId])return;busy[btnId]=true;var b=$(btnId),old=b?b.textContent:"";
  if(b){b.disabled=true;b.textContent=t("جارٍ التنفيذ… لا تضغط مرة أخرى","Working… do not tap again")}
  Promise.resolve().then(fn).catch(function(){msg(msgId,t("حدث خطأ غير متوقع — لم يتأكد تنفيذ الطلب المركزي. أعد المحاولة.","Unexpected error — the central request is not confirmed. Retry."),true)})
  .finally(function(){busy[btnId]=false;if(b){b.disabled=false;b.textContent=old}});
}
function normFile(v){return String(v||"").replace(/[\u0660-\u0669]/g,function(c){return String(c.charCodeAt(0)-0x660);})
 .replace(/[\u06f0-\u06f9]/g,function(c){return String(c.charCodeAt(0)-0x6f0);}).replace(/\s+/g,"").trim();}
function syncPatient(prefix){var sev=$(prefix+"Severity"),box=$(prefix+"Patient");
 if(sev&&box)box.hidden=sev.value==="none";}
function reportBody(prefix){
  /* V123: reporter answers plain questions only; severity/harm are
     derived here, professional completion stays with Quality. */
  var aff=$(prefix+"Severity").value;
  var sev=aff==="caught"?"near_miss":aff==="none"||aff==="unsure"?"no_harm":aff;
  return {category:$(prefix+"Cat").value,department:$(prefix+"Dept").value,
    description:$(prefix+"Desc").value.trim(),immediateDanger:$(prefix+"Danger").value,
    eventOccurred:aff==="unsure"?"unknown":"yes",
    patientRelated:aff==="none"?"no":aff==="unsure"?"unknown":"yes",
    severity:sev,
    harm:sev==="near_miss"||sev==="no_harm"?"none":sev,
    payload:{centralTestMode:true,fictitious:true,affectedChoice:aff,
      patientName:($(prefix+"PatientName")?$(prefix+"PatientName").value.trim():"")||null,
      patientFile:normFile($(prefix+"PatientFile")?$(prefix+"PatientFile").value:"")||null,
      derivedProvisional:true,qualityApproved:false,
      qualityCompletion:["preventability","officialSeverity","classificationApproval","ministryMapping"]}};
}
function clearAccount(){
  me=null;lastDetail=null;usersCache=[];syncCentralTabs();
  ["cList","cDetail","cAttList","cNotifList","cIndList","cInspList","cReqList"].forEach(function(id){if($(id))$(id).innerHTML=""});
  ["cListMsg","cAttMsg","cNotifMsg","cAssignMsg","cCaseMsg","cIndMsg","cInspMsg","cReqMsg"].forEach(function(id){msg(id,"")});
  var a=$("cAssignBox");if(a)a.hidden=true;var cb=$("cCaseBox");if(cb)cb.hidden=true;
}
async function refreshMe(){
  var r=await api("/auth/me");
  if(r.status===200){me=r.data.user;syncCentralTabs();
    msg("cMeMsg",t("مسجل مركزيًا: ","Centrally signed in: ")+me.username+" — "+me.role+" — "+
      t("بيئة اختبار وهمية","fictitious test environment"));
  }else{me=null;syncCentralTabs();msg("cMeMsg",t("غير مسجل في الوضع المركزي. ادخل بحساب test_* فقط.",
    "Not signed in centrally. Use a test_* account only."))}
  return me;
}
async function loadNotifications(){
  if(!me){msg("cNotifMsg",t("سجل دخولك المركزي أولًا.","Sign in centrally first."),true);return}
  var r=await api("/notifications");var box=$("cNotifList");box.innerHTML="";
  if(r.status!==200){msg("cNotifMsg",r.data.error,true);return}
  msg("cNotifMsg",t("إشعاراتك من الخادم: ","Your server notifications: ")+r.data.notifications.length+
    t(" — غير مقروء: "," — unread: ")+r.data.unread);
  if(!r.data.notifications.length){box.textContent=t("لا إشعارات بعد.","No notifications yet.");return}
  r.data.notifications.forEach(function(n){
    var row=document.createElement("div");row.className="central-item"+(n.read_at?"":" unread");
    var label=document.createElement("span");
    label.textContent=(n.read_at?"":"● ")+n.message+" — "+String(n.created_at||"").slice(0,16).replace("T"," ");
    row.appendChild(label);
    if(n.report_id){
      var open=document.createElement("button");open.type="button";open.className="btn ghost small";
      open.textContent=t("فتح البلاغ","Open report");
      open.onclick=function(){openReport(n.report_id)};
      row.appendChild(open);
    }
    if(!n.read_at){
      var read=document.createElement("button");read.type="button";read.className="btn ghost small";
      read.textContent=t("تعليم كمقروء","Mark read");
      read.onclick=function(){run("cNotifBtn","cNotifMsg",async function(){
        var q=await api("/notifications/"+n.id,"PATCH",{read:true});
        if(q.status===200)await loadNotifications();else msg("cNotifMsg",q.data.error,true);
      })};
      row.appendChild(read);
    }
    box.appendChild(row);
  });
}
async function loadList(){
  if(!me){msg("cListMsg",t("سجل دخولك المركزي أولًا.","Sign in centrally first."),true);return}
  var r=await api("/reports");var box=$("cList");box.innerHTML="";
  if(r.status!==200){msg("cListMsg",r.data.error,true);return}
  msg("cListMsg",t("بلاغات في نطاق دورك من الخادم: ","Reports in your role scope from the server: ")+r.data.reports.length);
  if(!r.data.reports.length){box.textContent=t("لا بلاغات في نطاقك.","No reports in your scope.");return}
  r.data.reports.forEach(function(x){
    var b=document.createElement("button");b.type="button";b.className="central-item central-report";
    b.textContent=x.ref+" — "+x.category+" — "+x.department+" — "+statusLabel(x.status)+" — "+statusLabel(x.severity);
    b.onclick=function(){openReport(x.id)};
    box.appendChild(b);
  });
}
async function openReport(id){
  var r=await api("/reports/"+id);
  if(r.status!==200){msg("cListMsg",r.data.error,true);lastDetail=null;return}
  var x=r.data.report;lastDetail=x;
  $("cDetail").textContent=
    t("المرجع المركزي: ","Central reference: ")+x.ref+"\n"+
    t("التصنيف: ","Category: ")+x.category+(x.subcategory?" / "+x.subcategory:"")+"\n"+
    t("القسم: ","Department: ")+x.department+(x.subdepartment?" / "+x.subdepartment:"")+"\n"+
    t("الحالة: ","Status: ")+x.status+" — "+t("الخطورة: ","Severity: ")+x.severity+"\n"+
    t("الوصف: ","Description: ")+x.description+"\n"+
    t("الإجراء الفوري: ","Immediate action: ")+(x.immediate_action||"—");
  msg("cListMsg",t("فُتح البلاغ من الخادم: ","Opened from server: ")+x.ref);
  fillCase(x);
  await loadAttachments();
  await prepareAssign();
}
async function prepareAssign(){
  var box=$("cAssignBox");if(!box)return;
  if(!me||me.role!=="quality"||!lastDetail){box.hidden=true;return}
  box.hidden=false;
  if(!usersCache.length){
    var r=await api("/users");
    if(r.status===200)usersCache=r.data.users.filter(function(u){return u.active});
  }
  var sel=$("cAssignee");sel.innerHTML="";
  usersCache.forEach(function(u){
    var o=document.createElement("option");o.value=u.id;
    o.textContent=u.username+" — "+u.role+" — "+(u.department||"");
    if(lastDetail.assignee_id===u.id)o.selected=true;
    sel.appendChild(o);
  });
}
function fileBase64(file){return file.arrayBuffer().then(function(buf){
  var b=new Uint8Array(buf),out="";
  for(var i=0;i<b.length;i+=32768)out+=String.fromCharCode.apply(null,b.subarray(i,i+32768));
  return btoa(out)})}
async function loadAttachments(){
  var box=$("cAttList");box.innerHTML="";
  if(!lastDetail){msg("cAttMsg",t("افتح بلاغًا من القائمة أولًا.","Open a report from the list first."));return}
  var r=await api("/reports/"+lastDetail.id+"/attachments");
  if(r.status!==200){msg("cAttMsg",r.data.error,true);return}
  if(!r.data.attachments.length){box.textContent=t("لا مرفقات مركزية بعد.","No central attachments yet.");return}
  r.data.attachments.forEach(function(a){
    var row=document.createElement("div");row.className="central-item";
    var label=document.createElement("span");
    label.textContent=(a.kind==="before"?t("قبل الإجراء","Before"):t("بعد التنفيذ","After"))+
      " — "+a.contentType+" — "+Math.max(1,Math.round(a.sizeBytes/1024))+"KB — "+String(a.createdAt||"").slice(0,10);
    var dl=document.createElement("button");dl.type="button";dl.className="btn ghost small";
    dl.textContent=t("تنزيل","Download");
    dl.onclick=async function(){
      try{
        var res=await fetch(API+"/attachments/"+a.id,{credentials:"include",headers:{"X-OVR-Client":"1"}});
        if(!res.ok){msg("cAttMsg",t("رُفض التنزيل المركزي (","Central download refused (")+res.status+")",true);return}
        var url=URL.createObjectURL(await res.blob());var link=document.createElement("a");
        link.href=url;link.download=a.kind+"-"+a.id;document.body.appendChild(link);link.click();link.remove();
        setTimeout(function(){URL.revokeObjectURL(url)},4000);
        msg("cAttMsg",t("نُزّلت من المخزن المركزي.","Downloaded from central storage."));
      }catch(e){msg("cAttMsg",t("فشل التنزيل المركزي — تحقق من الاتصال.","Central download failed — check connection."),true)}
    };
    var del=document.createElement("button");del.type="button";del.className="btn ghost small";
    del.textContent=t("حذف","Delete");
    del.onclick=function(){run("cAttListBtn","cAttMsg",async function(){
      var q=await api("/attachments/"+a.id,"DELETE",{});
      if(q.status===200){msg("cAttMsg",t("حُذفت مركزيًا.","Deleted centrally."));await loadAttachments();await loadNotifications()}
      else msg("cAttMsg",q.data.error,true);
    })};
    row.appendChild(label);row.appendChild(dl);row.appendChild(del);box.appendChild(row);
  });
}

function setVal(id,v){var e=$(id);if(e)e.value=v||""}
function fillCase(x){
  var box=$("cCaseBox");if(!box)return;
  var canWork=me&&(me.role==="quality"||me.role==="assistant");
  box.hidden=!canWork;
  if(!canWork)return;
  var inv=x.investigation||{},capa=x.capa||{},eff=x.effectiveness||{},tri=(x.payload&&x.payload.triage)||{};
  setVal("cTriageDecision",tri.decision||"accept");setVal("cTriagePriority",tri.priority||"normal");
  setVal("cTriageNote",tri.note||"");
  setVal("cInvTimeline",inv.timeline);setVal("cInvFactors",inv.factors);setVal("cInvRoot",inv.rootCause);
  setVal("cCapaDesc",capa.description);setVal("cCapaOwner",capa.owner);
  setVal("cCapaDue",capa.dueDate);setVal("cCapaEvidence",capa.evidence);
  setVal("cEffResult",eff.result||"");setVal("cEffDate",eff.date);
  setVal("cEffBy",eff.by);setVal("cEffEvidence",eff.evidence);
}
async function patchCase(btnId,patch,okAr,okEn){
  if(!lastDetail){msg("cCaseMsg",t("افتح بلاغًا من القائمة أولًا.","Open a report from the list first."),true);return}
  patch.expectedVersion=lastDetail.version;
  var r=await api("/reports/"+lastDetail.id,"PATCH",patch);
  if(r.status===200){lastDetail=r.data.report;fillCase(lastDetail);
    msg("cCaseMsg",t(okAr,okEn)+" "+lastDetail.ref+" — "+statusLabel(lastDetail.status));
    await loadList();await loadNotifications();
  }else if(r.status===409&&r.data.missing){
    msg("cCaseMsg",t("الإغلاق محروس خادميًا — الناقص: ","Closure server-guarded — missing: ")+r.data.missing.join(", "),true);
  }else if(r.status===409){
    msg("cCaseMsg",t("تعارض إصدار: عدّل زميل البلاغ قبلك. أعد فتحه من القائمة ثم احفظ.","Version conflict: a colleague edited first. Reopen from the list, then save."),true);
  }else msg("cCaseMsg",r.data.error,true);
}
async function loadIndicators(){
  if(!me){msg("cIndMsg",t("سجل دخولك المركزي أولًا.","Sign in centrally first."),true);return}
  var box=$("cIndList");box.innerHTML="";
  if(me.role==="director"||me.role==="admin"){
    var m=await api("/metrics");
    if(m.status!==200){msg("cIndMsg",m.data.error,true);return}
    msg("cIndMsg",t("مجمعات فقط من الخادم (بلا محتوى بلاغات): ","Server aggregates only (no report content): ")+
      m.data.reportsByStatus.map(function(x){return statusLabel(x.status)+": "+x.n}).join(" · "));
    return;
  }
  var r=await api("/reports");
  if(r.status!==200){msg("cIndMsg",r.data.error,true);return}
  var list=r.data.reports,byStatus={},byDept={},severe=0,closed=0;
  list.forEach(function(x){byStatus[x.status]=(byStatus[x.status]||0)+1;
    byDept[x.department]=(byDept[x.department]||0)+1;
    if(x.severity==="severe"||x.severity==="death"||x.sentinel)severe++;
    if(x.status==="closed")closed++;});
  msg("cIndMsg",t("من قائمة الخادم في نطاق دورك: ","From the server list in your role scope: ")+
    t("الإجمالي ","total ")+list.length+" · "+t("مفتوح ","open ")+(list.length-closed)+
    " · "+t("مغلق ","closed ")+closed+" · "+t("شديد/جسيم ","severe/sentinel ")+severe);
  Object.keys(byStatus).sort().forEach(function(k){
    var row=document.createElement("div");row.className="central-item";
    row.textContent=t("الحالة ","Status ")+k+": "+byStatus[k];box.appendChild(row);});
  Object.keys(byDept).sort().forEach(function(k){
    var row=document.createElement("div");row.className="central-item";
    row.textContent=t("القسم ","Department ")+k+": "+byDept[k];box.appendChild(row);});
}

async function loadInspections(){
  if(!me){msg("cInspMsg",t("سجل دخولك المركزي أولًا.","Sign in centrally first."),true);return}
  var r=await api("/inspections");var box=$("cInspList");box.innerHTML="";
  if(r.status!==200){msg("cInspMsg",r.data.error,true);return}
  msg("cInspMsg",t("تفتيش في نطاق دورك من الخادم: ","Inspections in your role scope from the server: ")+r.data.inspections.length);
  if(!r.data.inspections.length){box.textContent=t("لا تفتيش مركزي بعد.","No central inspections yet.");return}
  r.data.inspections.forEach(function(x){
    var row=document.createElement("div");row.className="central-item";
    row.textContent=x.ref+" — "+x.department+" — "+t("نسبة المطابقة ","compliance ")+x.compliancePct+"% — "+String(x.submittedAt||"").slice(0,10);
    box.appendChild(row);});
}
async function loadRequests(){
  if(!me){msg("cReqMsg",t("سجل دخولك المركزي أولًا.","Sign in centrally first."),true);return}
  var r=await api("/department-requests");var box=$("cReqList");box.innerHTML="";
  if(r.status!==200){msg("cReqMsg",r.data.error,true);return}
  msg("cReqMsg",t("طلبات في نطاق دورك من الخادم: ","Requests in your role scope from the server: ")+r.data.requests.length);
  if(!r.data.requests.length){box.textContent=t("لا طلبات مركزية بعد.","No central requests yet.");return}
  r.data.requests.forEach(function(x){
    var row=document.createElement("div");row.className="central-item";
    var label=document.createElement("span");
    label.textContent=x.ref+" — "+x.type+" — "+x.fromDepartment+" ← "+x.toDepartment+" — "+statusLabel(x.status)+" — "+x.description;
    row.appendChild(label);
    [["forwarded",t("تحويل (الجودة)","Forward (Quality)")],
     ["in_progress",t("بدء التنفيذ","Start")],
     ["done",t("تم التنفيذ","Done")],
     ["closed",t("إغلاق","Close")]].forEach(function(pair){
      var b=document.createElement("button");b.type="button";b.className="btn ghost small";
      b.textContent=pair[1];
      b.onclick=function(){run("cReqListBtn","cReqMsg",async function(){
        var q=await api("/department-requests/"+x.id,"PATCH",{status:pair[0]});
        if(q.status===200){msg("cReqMsg",t("حُدثت حالة الطلب مركزيًا: ","Request status updated centrally: ")+q.data.request.ref+" — "+statusLabel(q.data.request.status));
          await loadRequests();await loadNotifications();}
        else msg("cReqMsg",q.data.error,true);
      })};
      row.appendChild(b);});
    box.appendChild(row);});
}
function showTab(name){
  document.querySelectorAll("#centralView [data-ctab]").forEach(function(b){
    b.setAttribute("aria-selected",b.getAttribute("data-ctab")===name?"true":"false");});
  document.querySelectorAll("#centralView [data-cpanel]").forEach(function(pn){
    pn.hidden=pn.getAttribute("data-cpanel")!==name;});
}
function bind(){
  if(!$("centralView")||$("centralView").dataset.bound)return;
  $("centralView").dataset.bound="1";
  document.querySelectorAll("#centralView [data-ctab]").forEach(function(b){
    b.onclick=function(){if(b.disabled)return;showTab(b.getAttribute("data-ctab"))};});
  syncCentralTabs();
  $("cTriageBtn").onclick=function(){
    var d=$("cTriageDecision").value;
    var status=d==="request_info"?"awaiting_info":d==="merge"?"merged":
      d==="out_of_scope"?"out_of_scope":"triage";
    run("cTriageBtn","cCaseMsg",function(){return patchCase("cTriageBtn",
      {status:status,triage:{decision:d,priority:$("cTriagePriority").value,note:$("cTriageNote").value.trim()}},
      "حُفظ قرار الفرز مركزيًا ووصل إشعار:","Triage decision saved centrally, notification sent:")});};
  $("cInvBtn").onclick=function(){run("cInvBtn","cCaseMsg",function(){return patchCase("cInvBtn",
    {status:"investigation",investigation:{timeline:$("cInvTimeline").value.trim(),
      factors:$("cInvFactors").value.trim(),rootCause:$("cInvRoot").value.trim()}},
    "حُفظ التحقيق مركزيًا:","Investigation saved centrally:")});};
  $("cCapaBtn").onclick=function(){run("cCapaBtn","cCaseMsg",function(){return patchCase("cCapaBtn",
    {status:"capa",capa:{description:$("cCapaDesc").value.trim(),owner:$("cCapaOwner").value.trim(),
      dueDate:$("cCapaDue").value,evidence:$("cCapaEvidence").value.trim()}},
    "حُفظ CAPA مركزيًا:","CAPA saved centrally:")});};
  $("cEffBtn").onclick=function(){
    if(!$("cEffResult").value){msg("cCaseMsg",t("حدد نتيجة الفحص أولًا.","Select the check result first."),true);$("cEffResult").focus();return}
    run("cEffBtn","cCaseMsg",function(){return patchCase("cEffBtn",
    {status:"effectiveness_check",effectiveness:{result:$("cEffResult").value,
      evidence:$("cEffEvidence").value.trim(),date:$("cEffDate").value,by:$("cEffBy").value.trim()}},
    "حُفظ فحص الفعالية مركزيًا:","Effectiveness saved centrally:")});};
  $("cCloseBtn").onclick=function(){run("cCloseBtn","cCaseMsg",function(){return patchCase("cCloseBtn",
    {status:"closed"},"أُغلق مركزيًا بعد اكتمال المتطلبات:","Closed centrally after requirements:")});};

  $("cInspListBtn").onclick=function(){run("cInspListBtn","cInspMsg",loadInspections)};
  $("cInspBtn").onclick=function(){
    if(!me){msg("cInspMsg",t("سجل دخولك المركزي أولًا.","Sign in centrally first."),true);return}
    var crit=[["fridge_temp","cInspFridge"],["shelf_fefo","cInspShelf"],["documentation","cInspDoc"]]
      .map(function(pair){return {key:pair[0],rating:Number($(pair[1]).value)}});
    if(crit.some(function(c){return !(c.rating>=1&&c.rating<=10)})){
      msg("cInspMsg",t("كل تقييم من 1 إلى 10.","Each rating is 1 to 10."),true);return}
    run("cInspBtn","cInspMsg",async function(){
      var r=await api("/inspections","POST",{department:$("cInspDept").value,criteria:crit});
      if(r.status===201){msg("cInspMsg",t("حُفظ التفتيش مركزيًا بتأكيد الخادم: ","Inspection saved centrally with server confirmation: ")+
        r.data.ref+" — "+r.data.compliancePct+"%");
        await loadInspections();await loadNotifications();}
      else msg("cInspMsg",r.data.error,true);
    });};
  $("cReqListBtn").onclick=function(){run("cReqListBtn","cReqMsg",loadRequests)};
  $("cReqBtn").onclick=function(){
    if(!me){msg("cReqMsg",t("سجل دخولك المركزي أولًا.","Sign in centrally first."),true);return}
    if(!$("cReqDesc").value.trim()){msg("cReqMsg",t("اكتب وصف الطلب أولًا.","Write the request description first."),true);$("cReqDesc").focus();return}
    run("cReqBtn","cReqMsg",async function(){
      var r=await api("/department-requests","POST",{type:$("cReqType").value,
        toDepartment:$("cReqTo").value,priority:$("cReqPriority").value,
        description:$("cReqDesc").value.trim()});
      if(r.status===201){msg("cReqMsg",t("أُرسل الطلب مركزيًا بتأكيد الخادم: ","Request sent centrally with server confirmation: ")+
        r.data.request.ref+" — "+statusLabel(r.data.request.status));
        await loadRequests();await loadNotifications();}
      else msg("cReqMsg",r.data.error,true);
    });};
  $("cIndBtn").onclick=function(){run("cIndBtn","cIndMsg",loadIndicators)};
  ["cQuickCat","cQuickDept","cQuickDesc","cQuickDanger","cQuickSeverity","cQuickPatientName","cQuickPatientFile"].forEach(function(id){
    $(id).addEventListener("input",function(){delete idem.quick});
    $(id).addEventListener("change",function(){delete idem.quick});
  });
  ["cAcctCat","cAcctDept","cAcctDesc","cAcctDanger","cAcctSeverity","cAcctPatientName","cAcctPatientFile"].forEach(function(id){
    $(id).addEventListener("input",function(){delete idem.create});
    $(id).addEventListener("change",function(){delete idem.create});
  });
  ["cQuick","cAcct"].forEach(function(pre){var sev=$(pre+"Severity");
    if(sev){sev.addEventListener("change",function(){syncPatient(pre)});syncPatient(pre);}});
  $("cLoginBtn").onclick=function(){
    var u=$("cUser").value.trim();
    if(u.indexOf("test_")!==0){msg("cMeMsg",t("الوضع المركزي التجريبي لحسابات test_* فقط — حسابات العرض المحلية لا تعمل هنا.",
      "Central test mode is for test_* accounts only — local demo accounts do not work here."),true);$("cUser").focus();return}
    if(!$("cPass").value){msg("cMeMsg",t("أدخل كلمة المرور.","Enter the password."),true);$("cPass").focus();return}
    run("cLoginBtn","cMeMsg",async function(){
      var pw=$("cPass").value;$("cPass").value="";
      var r=await api("/auth/login","POST",{username:u,password:pw});
      if(r.status===200){clearAccount();await refreshMe();await loadList();await loadNotifications()}
      else msg("cMeMsg",r.data.error,true);
    });
  };
  $("cLogoutBtn").onclick=function(){run("cLogoutBtn","cMeMsg",async function(){
    var r=await api("/auth/logout","POST",{});
    clearAccount();
    msg("cMeMsg",r.status===200?t("تم الخروج من الوضع المركزي.","Signed out of central mode."):r.data.error,r.status!==200);
  })};
  $("cQuickBtn").onclick=function(){
    if(!$("cQuickDesc").value.trim()){msg("cQuickMsg",t("اكتب وصفًا وهميًا أولًا.","Write a fictitious description first."),true);$("cQuickDesc").focus();return}
    msg("cQuickMsg",t("جارٍ الإرسال المركزي… لا إيصال قبل تأكيد الخادم.","Sending centrally… no receipt before server confirmation."));
    run("cQuickBtn","cQuickMsg",async function(){
      var r=await api("/reports/quick","POST",reportBody("cQuick"),{idempotencyKey:keyFor("quick")});
      if(r.status===201){
        $("cTrackRef").value=r.data.ref;$("cTrackCode").value=r.data.trackingCode;
        msg("cQuickMsg",t("استلام مركزي مؤكد من الخادم: ","Central receipt confirmed by server: ")+r.data.ref+
          t(" — احتفظ برمز المتابعة المعروض مرة واحدة في خانة المتابعة."," — keep the one-time tracking code in the tracking field."));
        if(me)await loadNotifications();
      }else if(r.status===200&&r.data.duplicate){
        $("cTrackRef").value=r.data.ref;
        msg("cQuickMsg",t("كان محفوظًا مركزيًا من قبل ولم يتكرر: ","Already saved centrally, not duplicated: ")+r.data.ref+
          t(" — رمز المتابعة لا يُعاد عرضه."," — the tracking code is not shown again."));
      }else msg("cQuickMsg",r.data.error,true);
    });
  };
  $("cCreateBtn").onclick=function(){
    if(!me){msg("cCreateMsg",t("سجل دخولك المركزي بحساب test_* أولًا.","Sign in centrally with a test_* account first."),true);return}
    if(!$("cAcctDesc").value.trim()){msg("cCreateMsg",t("اكتب وصفًا وهميًا أولًا.","Write a fictitious description first."),true);$("cAcctDesc").focus();return}
    run("cCreateBtn","cCreateMsg",async function(){
      var r=await api("/reports","POST",reportBody("cAcct"),{idempotencyKey:keyFor("create")});
      if(r.status===201||r.status===200){
        msg("cCreateMsg",(r.data.duplicate?t("كان محفوظًا مركزيًا ولم يتكرر: ","Already saved centrally, not duplicated: "):
          t("حُفظ مركزيًا بتأكيد الخادم: ","Saved centrally with server confirmation: "))+r.data.ref);
        await loadList();await loadNotifications();
      }else msg("cCreateMsg",r.data.error,true);
    });
  };
  $("cTrackBtn").onclick=function(){
    if(!$("cTrackRef").value.trim()||!$("cTrackCode").value.trim()){
      msg("cTrackMsg",t("أدخل الرقم المرجعي ورمز المتابعة.","Enter reference and tracking code."),true);return}
    run("cTrackBtn","cTrackMsg",async function(){
      var r=await api("/reports/track","POST",{ref:$("cTrackRef").value.trim(),trackingCode:$("cTrackCode").value.trim()});
      if(r.status===200){var x=r.data.report;
        msg("cTrackMsg",t("من الخادم المركزي: ","From central server: ")+x.ref+" — "+x.category+" — "+x.department+
          " — "+t("الحالة: ","Status: ")+x.status);
      }else msg("cTrackMsg",r.data.error,true);
    });
  };
  $("cListBtn").onclick=function(){run("cListBtn","cListMsg",loadList)};
  $("cNotifBtn").onclick=function(){run("cNotifBtn","cNotifMsg",loadNotifications)};
  $("cNotifReadAllBtn").onclick=function(){run("cNotifReadAllBtn","cNotifMsg",async function(){
    var r=await api("/notifications/read-all","POST",{});
    if(r.status===200)await loadNotifications();else msg("cNotifMsg",r.data.error,true);
  })};
  $("cAssignBtn").onclick=function(){
    if(!lastDetail){msg("cAssignMsg",t("افتح بلاغًا أولًا.","Open a report first."),true);return}
    run("cAssignBtn","cAssignMsg",async function(){
      var r=await api("/reports/"+lastDetail.id,"PATCH",
        {assigneeId:$("cAssignee").value,expectedVersion:lastDetail.version});
      if(r.status===200){lastDetail=r.data.report;
        msg("cAssignMsg",t("أُسند مركزيًا ووصل إشعار داخل البرنامج للمسند إليه.","Assigned centrally; the assignee gets an in-app notification."));
        await loadNotifications();
      }else msg("cAssignMsg",r.data.error,true);
    });
  };
  $("cAttListBtn").onclick=function(){run("cAttListBtn","cAttMsg",loadAttachments)};
  /* V133 central camera: in-page preview via shared openCameraCapture;
     captured/covered-copy warning preserved, native capture fallback. */
  function setCentralPhoto(file){
    try{var dt=new DataTransfer();dt.items.add(file);$("cAttFile").files=dt.files;}
    catch(e){msg("cAttMsg",t("تعذّر تجهيز الصورة الملتقطة — اختر صورة من الجهاز.","Could not prepare the captured photo — choose a photo from the device."),true);return;}
    msg("cAttMsg",t("الصورة جاهزة — راجعها وغطِّ أي وجه مريض قبل الرفع، ثم اضغط «رفع مركزيًا».","Photo ready — review it and cover any patient face before uploading, then tap Upload centrally."));}
  if($("cAttCamInput"))$("cAttCamInput").addEventListener("change",function(){
    if(this.files&&this.files[0])setCentralPhoto(this.files[0]);this.value="";});
  if($("cAttCamBtn"))$("cAttCamBtn").onclick=function(){
    if(typeof window.openCameraCapture==="function")
      window.openCameraCapture({fallbackInput:$("cAttCamInput"),onFile:setCentralPhoto,
        onError:function(m){msg("cAttMsg",m,true);}});
    else if($("cAttCamInput"))$("cAttCamInput").click();};
  $("cAttUploadBtn").onclick=function(){
    if(!lastDetail){msg("cAttMsg",t("افتح بلاغًا من القائمة أولًا.","Open a report from the list first."),true);return}
    var file=$("cAttFile").files[0];
    if(!file){msg("cAttMsg",t("اختر صورة أولًا.","Choose a photo first."),true);$("cAttFile").focus();return}
    if(["image/jpeg","image/png","image/webp"].indexOf(file.type)<0){
      msg("cAttMsg",t("الصورة يجب أن تكون JPG أو PNG أو WebP.","Photo must be JPG, PNG or WebP."),true);return}
    if(file.size>5*1024*1024){msg("cAttMsg",t("الصورة أكبر من 5MB.","Photo larger than 5MB."),true);return}
    run("cAttUploadBtn","cAttMsg",async function(){
      var data=await fileBase64(file);
      var r=await api("/reports/"+lastDetail.id+"/attachments","POST",
        {kind:$("cAttKind").value,contentType:file.type,dataBase64:data},{timeout:60000});
      if(r.status===201){$("cAttFile").value="";
        msg("cAttMsg",t("رُفعت مركزيًا بتأكيد الخادم: ","Uploaded centrally with server confirmation: ")+
          (r.data.attachment.kind==="before"?t("قبل","before"):t("بعد","after")));
        await loadAttachments();await loadNotifications();
      }else msg("cAttMsg",r.data.error,true);
    });
  };
}
function applyTexts(){
  document.querySelectorAll("#centralView [data-car]").forEach(function(e){
    e.textContent=e.getAttribute(ar()?"data-car":"data-cen")||e.textContent;
  });
  var b=$("centralModeBtn");
  if(b)b.textContent=t("الوضع المركزي التجريبي","Central test mode");
}
function show(){
  bind();applyTexts();
  ["loginView","quickView","appView","demoNote","bootView"].forEach(function(id){
    var e=$(id);if(e)e.style.display="none";
  });
  var v=$("centralView");v.hidden=false;v.style.display="block";
  document.documentElement.classList.remove("ovr-boot","ovr-boot-page","ovr-boot-workspace");
  var main=$("mainContent");if(main)main.removeAttribute("aria-busy");
  refreshMe().then(function(){if(me){loadList();loadNotifications()}});
  window.scrollTo(0,0);
  var h=$("centralTitle");if(h)h.focus({preventScroll:true});
}
function hide(){
  var v=$("centralView");if(v){v.hidden=true;v.style.display="none"}
}
window.addEventListener("hashchange",function(){
  if(location.hash==="#central")show();else hide();
});
document.addEventListener("click",function(e){
  if(e.target&&(e.target.id==="langBtn"||e.target.id==="acctLang"||e.target.id==="footLang"))
    setTimeout(applyTexts,0);
});
window.OVRCentral={show:show,hide:hide,api:api};
if(location.hash==="#central"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",show);
  else show();
}
})();

/* OVR Smart — central TEST mode inside the main interface (v116).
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
function msg(id,text,err){var el=$(id);if(!el)return;el.textContent=text||"";el.className="central-msg"+(err?" err":"")}
function run(btnId,msgId,fn){
  if(busy[btnId])return;busy[btnId]=true;var b=$(btnId),old=b?b.textContent:"";
  if(b){b.disabled=true;b.textContent=t("جارٍ التنفيذ… لا تضغط مرة أخرى","Working… do not tap again")}
  Promise.resolve().then(fn).catch(function(){msg(msgId,t("حدث خطأ غير متوقع — لم يتأكد تنفيذ الطلب المركزي. أعد المحاولة.","Unexpected error — the central request is not confirmed. Retry."),true)})
  .finally(function(){busy[btnId]=false;if(b){b.disabled=false;b.textContent=old}});
}
function reportBody(prefix){
  return {category:$(prefix+"Cat").value,department:$(prefix+"Dept").value,
    description:$(prefix+"Desc").value.trim(),immediateDanger:$(prefix+"Danger").value,
    eventOccurred:"unknown",patientRelated:"unknown",
    severity:$(prefix+"Severity").value,
    harm:$(prefix+"Severity").value==="near_miss"||$(prefix+"Severity").value==="no_harm"?"none":"mild",
    payload:{centralTestMode:true,fictitious:true}};
}
function clearAccount(){
  me=null;lastDetail=null;usersCache=[];
  ["cList","cDetail","cAttList","cNotifList"].forEach(function(id){if($(id))$(id).innerHTML=""});
  ["cListMsg","cAttMsg","cNotifMsg","cAssignMsg"].forEach(function(id){msg(id,"")});
  var a=$("cAssignBox");if(a)a.hidden=true;
}
async function refreshMe(){
  var r=await api("/auth/me");
  if(r.status===200){me=r.data.user;
    msg("cMeMsg",t("مسجل مركزيًا: ","Centrally signed in: ")+me.username+" — "+me.role+" — "+
      t("بيئة اختبار وهمية","fictitious test environment"));
  }else{me=null;msg("cMeMsg",t("غير مسجل في الوضع المركزي. ادخل بحساب test_* فقط.",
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
    b.textContent=x.ref+" — "+x.category+" — "+x.department+" — "+x.status+" — "+x.severity;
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
function bind(){
  if(!$("centralView")||$("centralView").dataset.bound)return;
  $("centralView").dataset.bound="1";
  ["cQuickCat","cQuickDept","cQuickDesc","cQuickDanger","cQuickSeverity"].forEach(function(id){
    $(id).addEventListener("input",function(){delete idem.quick});
    $(id).addEventListener("change",function(){delete idem.quick});
  });
  ["cAcctCat","cAcctDept","cAcctDesc","cAcctDanger","cAcctSeverity"].forEach(function(id){
    $(id).addEventListener("input",function(){delete idem.create});
    $(id).addEventListener("change",function(){delete idem.create});
  });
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

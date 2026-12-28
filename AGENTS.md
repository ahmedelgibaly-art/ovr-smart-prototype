# OVR Smart — AGENTS.md

مركز أورام طنطا — قسم الجودة. نظام بلاغات الحوادث وسلامة المرضى.

## قرار البنية (سالي، 2026-12-27)
- **Modular Monolith**: تطبيق واحد مقسم داخليًا لوحدات منظمة (app/components/features/lib)، **لا Microservices**.
- التقنيات مقترحة وليست معتمدة نهائيًا.
- لا اختيار استضافة ولا إنشاء قاعدة بيانات طبية قبل القرار المؤسسي.

## قواعد ثابتة
- لا بيانات مرضى حقيقية قبل الاعتماد المؤسسي وتوقيع القرارات ١–٥.
- الدور يحدد بتكليف مديرة الجودة، لا باختيار المستخدم. لا بوابات أدوار ولا شجرة أدوار في الواجهة.
- بلاغ سريع بدون اسم وبدون حساب، مع رقم متابعة؛ هوية المُبلّغ بالحساب سرية عند الجودة فقط.
- مديرة الجودة تعاين بنفسها؛ مدير المركز بلا معاينة/تصوير/بلاغ، مؤشرات وإنجازات فقط.
- واجهة عربية أولًا، إنجليزية كاملة بالتبديل، موبايل أولًا، قليل الضغط، بلا زحمة أو تكرار.
- الرئيسية بشكلها المعتمد لا تتغير؛ الميزات الجديدة واجهات فرعية منها.
- لا أسرار في الكود؛ حساب العرض admin/admin للعرض فقط ويُغيّر قبل أي إنتاج.

## خريطة الصفحات الحالية على الهيكل
| الهيكل | التنفيذ الحالي |
|---|---|
| app/login | login.html + نافذة الدخول المنبثقة في index.html |
| app/reporter/home, new-report, drafts, my-reports | login.html (بلاغ سريع ومتابعة وشاشات المُبلّغ) |
| app/quality/dashboard, triage, sentinel, cases, rca, capa | login.html (شاشات مديرة الجودة والمساعد) |
| app/management/analytics, reports | login.html (شاشات مدير المركز) |
| app/admin/users, permissions, taxonomy, policies, audit | login.html (شاشات Admin) |
| components/* | مكوّنات مضمّنة في الصفحات الحالية؛ تُستخرج عند إعادة البناء |
| features/* | منطق مضمّن في login.html وcloudflare/worker.js |
| lib/auth, validation, security, i18n | login.html + cloudflare/worker.js + server/server.mjs |
| mock-data | بيانات وهمية مضمّنة في login.html |
| tests | tests/smoke.mjs |
| docs | docs/ كما هي |

الصفحات الجذرية (index/modules/login/account/support/prototype.html وsw.js) تبقى كما هي حتى لا ينكسر الموقع المنشور على GitHub Pages وCloudflare Pages.

## فريق Agents والمراحل (سالي، 2026-12-27)
لا تعمل جميع الوكلاء في الوقت نفسه؛ يُشغَّل وكيل المرحلة فقط وبالملفات المرتبطة بمهمته. مراجعة الوكيل ليست اعتمادًا سريريًا أو أمنيًا مستقلًا.
| Agent | المسؤولية | التفكير |
|---|---|---|
| Project Orchestrator | إدارة النطاق والمهام | Medium |
| Medical UX Agent | رحلة المستخدم وتقليل النقرات | High |
| UI Design Agent | الهوية والمكونات والشاشات | Medium |
| Clinical Safety Agent | منطق الوقائع والخطورة | High |
| Frontend Agent | الواجهات المتجاوبة | Medium |
| Architecture & Security Agent | المعمارية والصلاحيات | High |
| QA Agent | الاختبارات والسيناريوهات | High |
| Accessibility Agent | العربية والموبايل والإتاحة | Medium |
| Final Reviewer | مطابقة التصميم مع المواصفة | High |

أولويات التنفيذ: ١ Reporter Experience (دخول، رئيسية، بلاغ جديد، متابعة) ← ٢ Quality Workspace (فرز، أحداث جسيمة، مساحة حالة) ← ٣ Investigation & CAPA ← ٤ Analytics ← ٥ Administration ← ٦ Testing.
القرار التصميمي: بساطة المُبلِّغ، نموذج ديناميكي واحد، مساحة جودة موحدة، مساحات بيضاء كفؤة، لا تكرار بيانات/أزرار، تنبيهات صغيرة إلا الخطر الحقيقي، عربي/إنجليزي كامل، متجاوب، **لا AI في الإصدار الأول**. فصل الصفحة التعريفية عن مساحة العمل بعد الدخول؛ Header صف واحد 72px؛ Hero ‏260–280px؛ حاوية موحدة حتى 1440px وهوامش 24–32px؛ بطاقات وصول سريع أربع بأيقونات (4 كمبيوتر/2 موبايل)؛ OVR 360 قطر 320px بعنوان «من البلاغ إلى التحسين»؛ الوظائف اليومية ظاهرة؛ الحساب/الخروج/اللغة/الإعدادات داخل قائمة حساب. إخفاء الوظائف من الواجهة لا يكفي: الصلاحيات تُفرض خادميًا في الإنتاج.

Header (2026-12-27): صف واحد لاصق 76px، تحذير 28px، حاوية 1440/حشوة 24، شعار 50px، تنقل الرئيسية/وحدات النظام/الجودة/الموارد/الدليل، قائمة حساب فيها التفاصيل واللغة والخروج، بلاغ جديد Plus ‏#083640 ‏48px/10px، موبايل قائمة همبرغر.

Header نهائي مجمّد (2026-12-27): هوية سطرين بلا شارة خضراء، شعار 52px، حساب قصير بلا قطع وتفاصيله داخل القائمة، تنقل 16px/28px وخط نشط 3px، حاوية min(94%,1680px) وارتفاع 76px. لا تعديل Header بعد ذلك إلا بطلب سالي. «وحدات النظام» Mega Menu بثلاث مجموعات بأقل نقرات.

أقسام وفروع (2026-12-27، بطلب سالي): اختيار القسم في البلاغ يُظهر أقسامه الفرعية، بحث سريع بالقسم أو الفرع، والاختيار محفوظ في المسودة والملخص والمتابعة. فروع الصيدلية العشرة كما حددتها سالي (صرف داخلي/خارجي، الألم، التردد، الكلينيكال الداخلي/الخارجي، تحضير IV الداخلي، التحضير الكيماوي الداخلي/الخارجي، مخازن الصيدلية)؛ فروع باقي الأقسام مسودة بانتظار اعتماد قسم الجودة.

مراجعة الواجهات (2026-12-27): خط نشط حسب الصفحة/الرابط النظيف، حاوية موحدة بلا حشوة مزدوجة، Mega Menu لا يغطي الترويسة، واختيار القسم/الفرع بحث واحد فوري وشرائح مضغوطة بالأكثر استخدامًا أولًا وكل الأقسام مطوية.

P0/P1 (2026-12-27): محرك إبلاغ موحد `lib/incidents/reporting-engine.js` (تصنيف/تنظيف/تحقق/بحث/إرسال idempotent) يستخدمه login وprototype؛ خطر فوري وتصعيد وحدث جسيم مستقل، ضرر مستقل بنسخ مسودة، نجاح مستقل ونسخ مرجع، متابعة `#track` مستقلة، مسودات معزولة بالهوية. التقرير: `docs/P0-P1-REMEDIATION.md`.

إصلاح موبايل شامل (2026-12-28، لقطة سالي): Header موبايل 64px وشعار 40 وزر «＋ بلاغ» وهمبرغر، تحذير تجريبي واحد وإخفاء بيانات العرض بعد الدخول، ملف مستخدم مضغوط 64–72 وتفاصيله في القائمة، تنقل الأدوار على الموبايل قائمة اختيار لا تبويبات أفقية، مؤشرات صف مضغوط ووصول سريع عمودين، كاش v21.

V3 ترتيب سالي (2026-12-28): 01-03 P0 متحقق (إرسال/تصنيف/محرك)، 04 موبايل بلا تمرير أفقي، 05 نتيجة وصفية بنقرة واحدة + تقدم تلقائي (تنقل خطوات 0) + قسم مسجل مسبقًا (0)، 06 حقول دواء سياقية، 07 خطوة ثالثة مطوية الاختياري، 08 وصول سريع لكل دور، 09 مساحة جودة موحدة قائمة+معاينة+إسناد محقق بنقرتين، 10 اختبارات 55. نقرات Near Miss: مسجل 7، مجهول 8. كاش v23.

واجهة ذكية لكل مستخدم (2026-12-28، لقطة سالي): مُبلّغ مرحبًا وبلاغ جديد وبلاغاتي/مسوداتي بعدّادات ومطلوب منك وآخر المستجدات؛ جودة عاجل/جديد/متأخر وقائمة بلاغات وتفاصيل المختار (تصنيف/خطورة/عوامل) وطلب معلومات/إسناد محقق/بدء تحقيق بحالة محفوظة. كاش v24.

V3.1 (2026-12-28، تحليل ChatGPT): P0 لا تقدم تلقائي عند ضرر جسيم/وفاة وتصعيد لاصق ظاهر دائم بكل الخطوات وتاريخ تغيير إجابات محفوظ؛ إزالة تكرار تنبيهات وبطاقة تتبع جانبية واستبدالها ملخص حي + مسار تتبع موحد مطوي (#track/نجاح/زر واحد)؛ 6 فرعيات دواء شائعة + بحث وطي الباقي؛ طي سؤال مكتمل مع تعديل؛ تحقق لا مبكر ويُمسح عند الكتابة؛ ارتفاعات مضغوطة. كاش v25.

V3.2 (2026-12-28، تحليل ChatGPT): P0 فئة ظاهرة دائمًا بعد طي سؤال الخطر فقط، تحقق يفتح ويركّز أول حقل ناقص، لا تكرار وصول/ضرر خارج الأسئلة الموجهة؛ إخفاء حساب العرض داخل البلاغ، ضغط ارتفاع، إجراء «أبلغت المشرف» يقترح جهة الإبلاغ بتأكيد صريح، تحذير تصعيد حسب المرحلة، متابعة منفصلة تخفي النموذج و#track، نقرات مسجل 8 شاملة الدخول. كاش v26.

V3.3 (2026-12-28، تحليل ChatGPT): طي تلقائي كل اختيارات مكتملة (خطر/فئة/فرعي/قسم/نتيجة/اكتشاف/متأثر/درجة) صفوف «✓ … تعديل» والسؤال التالي ظاهر والتحقق يفتح الناقص؛ فصل متابعة كامل عن شاشة النجاح؛ تبسيط نص النتيجة وإزالة تكرار تنبيه/مسودة داخل النموذج؛ قسم المسجل معبأ تلقائيًا قابل تعديل؛ ضغط ارتفاع؛ مراجعة جودة/إدارة (مساحة الجودة للجودة فقط، Admin/مدير بلا محتوى بلاغ). كاش v27.

V3.5 (2026-12-28، تحليل ChatGPT): P0 كل زر بعجلة الجودة وجهته (بلّغ #quick، مهامي/RCA/مؤشرات عبر دخول وعودة للشاشة المطلوبة #go/*، إرشاد support) مع عودة للعجلة؛ مصدر سجلات واحد DEMO_RECORDS وفترة واحدة anaState لكل المؤشرات (جودة/مدير/تحليلات/أدوار)؛ قسم البلاغ من ملف الموظف PROFILES بالاسم لا الدور. P1 ضغط خطوة ٣ وزر إرسال لاصق آمن للموبايل داخل شريط التنقل، وتوحيد تجربة الإبلاغ (بلاغ المسجل = نفس نموذج #quick الموحد وعودة لمساحة العمل). كاش v28.

V3.6 (2026-12-28، تحليل ChatGPT): P0 نقل البلاغ للجودة يحفظ الخطورة/التصعيد والقسم/الفرعي والتاريخ/الحالة/الملكية (quickToRecord، لا قيم ثابتة)؛ مصدر سجلات مشترك واحد lib/incidents/demo-records.js لكل الصفحات والمؤشرات (بطاقة=رسم=معدل)؛ دورة كاملة فرز←تحقيق←CAPA←فحص فعالية←إغلاق محروس. P1 شريط موبايل رجوع/إرسال فقط 64–80 وحذف المسودة في خيارات إضافية وزر «إرسال البلاغ». كاش v29.

Hero بلا قص (2026-12-28، لقطة سالي إنجليزي): ارتفاع Hero يتمدد مع المحتوى (min 272، بلا max) فلا يُقص سطر السلامة أعلى ولا زر كيف يعمل أسفل، عربي/إنجليزي. كاش v30.

CSP (2026-12-28): `script-src 'self' 'unsafe-inline'` في login وprototype حتى لا يحجب CSP محرك الإبلاغ ومصدر السجلات المشترك (48 سجلًا)؛ الخطر الفوري محفوظ بعد التحديث ويبقى عاجلًا عند الجودة، ولا إغلاق قبل فحص فعالية موثقة (وقت/فاحص) على السجل نفسه. كاش v31.

- V3.7.1 (2026-12-28): closure gate = investigation (+CAPA when urgent/severe/sentinel/harm) + documented effectiveness (result/evidence/date/owner, ineffective blocks); canonical department ids shared form/analytics (radiology=2, laboratory=3, radiology+radiotherapy grouped in analytics); quality queue shows ALL open reports with search + show-more/show-all pagination; urgent counter = open-now separated from period total. Cache ovr-shell-v32.

- Shared quality queue (2026-12-28): login.html and prototype.html share one session dataset (sessionStorage ovrQuickDemo) — a report submitted in either appears in the other's quality triage/tracking in the same tab/session; triage status syncs back. Immediate/initial action is one synced field. Tracking shows harm degree + escalation status. Success screen carries no repeated category/department summary. Cache ovr-shell-v33.

- quality_demo (2026-12-28): dedicated demo TEST account with Quality Manager role (triage/investigation/RCA/CAPA/indicators), dummy data/demo environment only; primary quality account stays protected — Admin cannot create it, reset her password, or grant himself quality permissions. Cache ovr-shell-v34.

- V3.8 (2026-12-28): no closure with unresolved escalation (Quality confirm/dismiss decision + rationale, history kept in event log; tracking shows resolved/closed state, never "awaiting" after closure); documented investigation (timeline/factors/root cause on severe/sentinel/harm path, summary otherwise) required before CAPA; CAPA documented (description/owner/due date/implementation evidence) — no one-click; effectiveness select starts neutral «حدد نتيجة الفحص»; signed-in report title «تسجيل بلاغ جديد»; per-record event/change log. Cache ovr-shell-v35.

- V3.8 UX (2026-12-28): quality dashboard workspace first (first urgent without scrolling), KPI counters as filters (urgent/new/overdue/open), smart next-action button by case state, admin/settings under «المزيد»; sentinel screen independent filter (suspected/severe/death only); localized classification/severity/status/owner labels (no NEAR_MISS/SEVERE raw) + semantic severity chip colors; tracking centered max-900px with form card hidden and status head; signed-in homepage lands in own workspace once per session; one live summary only (step-3 summary removed). Cache ovr-shell-v36.

- Selected-report details organized (2026-12-28, Sally screenshot): investigation/CAPA/effectiveness/escalation forms are stacked labeled cards — label above full-width field (long fields textarea), one clear save button per section, action buttons equal 2-column grid, assign/go equal 3-column, next-action prominent; no inline label/input overlap. Cache ovr-shell-v37.

- V3.9 (2026-12-28): counters scoped to current screen (sentinel counters = sentinel list); entering new report with a draft asks resume/start-new (never mix incidents); smart-fold stage forms (only current stage open, unresolved escalation always visible); secondary actions under «المزيد» with smart next-action primary; header/app-head offset + scroll-padding so titles never covered; tracking timeline aligned line/dots/check + done/current/upcoming labels. Cache ovr-shell-v38.

- V4 (2026-12-28): starting a new report archives the previous draft into «مسوداتي» (never lost, resumable/deletable, identity-isolated session store); draft choice shows date+stage only, details after resume, live summary hidden during choice. Sentinel deadline: DRAFT SLA pending Quality approval — unresolved escalation due within 24h of receipt, overdue computed from escalation start+deadline (not age alone; OVR-DEMO-1129 severe 28d now overdue) in shared demo source + qwSla; sentinel head shows owner/escalation start/draft deadline/remaining-or-overdue/last documented action. Quality board compact: app-head 56px, KPI 65px, title+search one row, queue/preview independent scroll, sticky smart next-action at top of preview. Quality side nav 6 groups (الرئيسية/البلاغات/التحقيق والتحسين/التفتيش/المؤشرات/الإدارة) with sentinel shortcut + open-count badge. Tracking deduped (no repeated current status, «لا يوجد تحديث مسجل», clickable OVR-DEMO-1001, workspace return). Cache ovr-shell-v39.

- V4.1 (2026-12-28): entering sentinel resets filters/search/selection and defaults to unresolved escalations (غير محسوم KPI; مفتوح shows all sentinel; toggle/clear return to screen default); empty queue shows clear message + مسح الفلاتر والبحث with NO fake card/undefined and preview actions hidden; مسوداتي/بلاغاتي shortcuts in app-head for reporting roles (director/Admin excluded) with one-tap draft resume incl. after refresh; escalation owner named or «لم يُسند بعد» (reporter never escalation owner); case card 72–88px with urgent+overdue both badged, 2-col details, less scroll. Cache ovr-shell-v40.

- Smart Workflow (2026-12-28): real «بلاغاتي» page for every reporting role (quality/assistant/supervisor gained the screen; quality nav Home group) listing the signed-in user's OWN submitted reports automatically (submittedBy on submit+persist+demo source; search-by-number is extra only, tracking opens from row); escalation owner = named assignee, duty Quality Manager/assistant with department, or «لم يُسند بعد» with direct assign buttons in the SLA head (employee/supervisor/reporter never escalation owner); age in minutes/hours in first day («منذ ٣ ساعة», never «منذ 0 يوم») + overdue-by amount on card; sticky next-action with shadow, full-height workspace (queue/preview calc(100dvh-345px), sticky side nav, mobile sticky next). Cache ovr-shell-v41.

- P0 card/buttons/indicators (2026-12-28 review): report card auto height min 88px, no clipping of reference/title/department/time/badges (head row ref+badges, wrapping meta), details one column when narrow (auto-fit + ≤1100px). Row buttons عرض/متابعة/فتح and every non-completion label only open a read-only detail (or their real screen: فرز→triage, استكمال→cases, إبلاغ→unified report) — never mark done/save/change data; only تنفيذ toggles done. إنشاء حساب/رفع دليل/إسناد مهمة open their inline form (demo save saves nothing). prototype.html is a clearly labelled SEPARATE test environment (advanced prototype, not the main workspace; entry labelled on index too); its queue counts may differ, but the four indicators come from the same shared source everywhere: Quality account «مؤشرات وتقارير» now shows the four (severe rate 0.32 = 4/12,480, days since severe 28, overdue CAPA 2 via OVRDemo.overdueCapa stage≥2 overdue open, completeness 92%) from indicatorRecords(180) + session reports, monthly severe bars sum to numerator, reporting activity separate. Cache ovr-shell-v42.

- P0 binding/indicators/card (2026-12-28 review): استكمال/فرز row actions carry data-view-ref and open that exact report (qwPendingRef resolved in workspace; missing ref = explicit not-found, NO first-case substitute, no forms); OVR-DEMO-1009 seeded as a real session record so RCA استكمال opens 1009 itself; qwVerify(id) guards assign/info/start/escalation/investigation/CAPA/effectiveness/close (form ref must equal selected preview ref, mismatch saves nothing); investigation/CAPA/effectiveness/escalation/event-log form titles carry the reference; persistQuick keeps investigation/capa/eventLog/escalationResolved. Indicators unified: OVRDemo.indicatorRecords(session,180) in demo-records.js (session+demo, deduped by ref, same period) used by prototype, login indicatorRecords dedupes the same way — a session severe report counts identically in both interfaces. Card overflow fixed at source: queue grid-auto-rows:max-content + align-content:start, card flex-shrink:0 (fixed-height grid was shrinking 109px content to 88px). Cache ovr-shell-v43.

- P0 stage/indicators (2026-12-28 review): next action from ACTUAL fields — started/partial investigation needs timeline+factors+root (timeline-only is not documented; 1009 next = document investigation, focus factors), CAPA when required or started, effectiveness only after both; استكمال opens investigation section + focuses first missing field; effectiveness save guarded the same way and date/by are NOT prefilled (entered at actual check). Indicators ONE engine: login indicatorRecords delegates to OVRDemo.indicatorRecords with merged session (ovrQuickDemo + in-memory normalized by persistShape, payload severity/sentinel/classification preserved + uppercase-normalized in shared sessionToRecord), same 180d period/inclusion/dedupe as prototype; lib scripts ?v=44 and SW network-first for /lib/*.js so no stale indicator engine. Cache ovr-shell-v44.

- CAPA follow-up/monthly/scheme (2026-12-28): quality CAPA screen is a real follow-up workspace (form+evidence+event log+documented-field progress from same records; partial save ≠ documented; no CAPA before investigation doc); detailed pilot first-month report from shared 30-day records (draft pending approval, no department ranking); interactive weekly employee scheme (tasks/times/status, employee+status filters, tap cycles status saved per user); quality counters sticky below header+app-head so scroll never hides them under the header. Full-cycle test: closure blocked incomplete at every stage, opens only after escalation resolved + investigation + CAPA + effective check. Cache ovr-shell-v45.

- CAPA definition/buckets/filters + scheme dates (2026-12-28 review): ONE overdue-CAPA definition in demo-records.js for every screen — actual CAPA action (documentation started) past due date, open, no effectiveness result; awaiting-investigation never counts. Scope declared per screen (CAPA follow-up + indicators + prototype 180d identical count; monthly report 30d). Patient-days denominator belongs to its period (12,480 = 180d; 30d = 2,080 via patientDaysForPeriod, severeRatePer1000(list,period)). CAPA screen split into buckets بانتظار التحقيق/إنشاء CAPA/قيد التنفيذ/بانتظار التحقق/غير فعالة (demo review cases seeded with actual investigation/CAPA/effectiveness fields) with clickable counters, search, overdue-only/مهامي/nearest-due/clear, progress stage + documented-field basis. Weekly scheme: day dates, previous/today/next week (recurring template, status saved per week), empty employee rows hidden while filtering, task title = details only vs separate تغيير الحالة button. Cache ovr-shell-v46.

- Mobile header fix (2026-12-28, Sally phone screenshot): root cause was TWO injected hamburgers (menu-btn + burger) overlapping/clipping the brand on every header page. Burger injection removed everywhere; one clean mobile row logo+short name (dept hidden) | ＋بلاغ | ONE menu, language toggle moves inside the mobile menu (restored on desktop), signed-in hides t1 so avatar chip fits, nav dropdown top:100%, topbar warning only (duplicate OVR Smart removed). Cache ovr-shell-v47.
- Mobile header 2 (2026-12-28, Sally screenshot): login/user control ALWAYS visible on mobile on all 5 header pages — root cause was util-links display:none hiding #loginOpen; now only the login pill (icon+دخول, حسابي when signed in, created where missing) shows, support/search links hidden. Menu is a full-width panel directly under the header (root cause of narrow centred overlay: justify-self:center+margin-inline:auto on abspos grid item) with clear «القائمة ×» close row, aria-controls, outside-click/Escape/link close. Brand t1 hidden ≤430px so 360px row fits. Cache ovr-shell-v48.

- Central test/RBAC (2026-12-28): demo and operational environments separated — central Worker defaults to ENVIRONMENT=test, demo credentials (admin/admin, quality_demo, reserved usernames) are rejected by the API in every environment, production setup needs ENVIRONMENT=production + ALLOW_PRODUCTION_SETUP=1 + SETUP_TOKEN after signed institutional approval (no production Admin created). Fictitious role users seed only in test via TEST_SEED_TOKEN secret. Server-side RBAC for every operation/scope (admin/director no report content, supervisor no reporter identity, assistant assigned departments, own-reports only, closure gate, CSRF/origin checks); central save/retrieve + anonymous quick report/tracking in D1; central-test.html is the labelled fictitious-data test client. tests/worker-rbac.test.mjs simulates D1 (node:sqlite) with separate cookie jars = multi-device/multi-account. Live Worker still runs the previous build until migration 0002 + worker deploy on ahmedelgibaly2024 only. Cache ovr-shell-v49.

- UX review (2026-12-28): homepage = 4 functions + direct search (instant, Enter opens first), informational sections collapsed behind «المزيد عن النظام»; tracking links unified to login.html#track everywhere; form compact grid/sticky nav/unified step transition, choice groups role=radiogroup/radio aria-checked, validation error directly under its question (qShowError), no draft created before first answer, shared-device draft privacy note + visible delete in form and draft choice; AA contrast tokens (--green #0b6b45, --mut #3d545e, focus ring) + unified radius across pages; quality indicators period/department filters (qiState, denominator follows period) with record links opening the exact case. Cache ovr-shell-v50.

- UX frame/today (2026-12-28 review): quality workspace is viewport-height on desktop (body.qw-frame, no outer scroll; sidebar/queue/preview scroll independently, counters static so nothing overlaps search/next-action; mobile unchanged). Quality dash = «مهامي اليوم» priority list (unresolved sentinel > urgent > overdue > new) with 4 counters presetting triage filter and ONE direct stage action per case opening the exact case + missing field. Sidebar 6 groups (مهامي اليوم/البلاغات/التحقيقات/الإجراءات/التخطيط/المؤشرات) + settings foot (users/assistants); بلاغاتي only in app-head shortcut. CAPA filters exclusive by default (bucket vs overdue replace each other), combine only via declared advanced toggle, active-filter chips removable, counters scoped to search/mine. Dedup: single عرض المزيد (بقي N), no RCA/CAPA/sentinel go-row, no quality quicknav; investigation form stays closed before triage. Cache ovr-shell-v51.
- Review register 15 (2026-12-28 interactive review): مهامي اليوم/triage counters and lists share OVRDemo.caseFilterMatch + stage-aware overdueInfo (escalation/effectiveness/CAPA/triage kind+due; 1102 effectiveness overdue counted everywhere; preset filter always replaces prior before render — 16 transitions tested by ID set). Demo retrieval scope declared beside reference/tracking/bad-code (same tab/session only, no Quality access before server receipt). Department severe rate withheld without department patient-days denominator (numerator = department contribution). Search normalized once in reporting-engine (Arabic-Indic/Eastern digits, alef/hamza/ة/ى/ؤ/ئ, definite article) and routed through qwSearchMatch in queue/CAPA/my-reports; track code digits normalized. #resources/#faq deep links open collapsed sections + focus heading, id=top. Module cards named destinations via #go intents (rca/capa/indicators/ready), security card labelled separate test environment, filter syncs hash+title. Step-3 fold state (time/med/notify/attach) + chip focus preserved. Header user label = مساحة عملي; account settings save/restore return context (screen+ref). Scheme detail focuses/scrolls, close returns focus. Print/PDF + CSV export with declared scope/date on monthly report, indicators, scheme (no identities). Danger question first control, sentinel right after; edit buttons carry field names; case age separated from overdue kind/due. Cache ovr-shell-v52, libs ?v=52.
- Mobile header 3 + wheel focus (2026-12-28, Sally phone screenshot): login pill kept the 40px `.icon-btn` width so icon+«دخول» overflowed under «بلاغ». Mobile header is now an explicit grid `brand|login|report|menu` (brand minmax(0,1fr) clipped, login/report width:auto+min-width:max-content, menu 44px) on all 5 header pages — no overlap/clip 360–430px, signed-in workspace label hides brand text ≤430px. OVR 360 wheel: no blue tap-highlight/focus shadow (outline/box-shadow/filter none on segments); calm program-colour focus = deep-teal 6px segment stroke + bold underlined label, selected segment green stroke, mint hover/active fill. Cache ovr-shell-v53.

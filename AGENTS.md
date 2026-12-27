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

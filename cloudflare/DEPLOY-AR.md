# نشر OVR Smart على Cloudflare — خطوات دقيقة

الحساب: **ahmedelgibaly2024@gmail.com** فقط. لا تنشر على حساب آخر.
الواجهة Pages + الواجهة البرمجية Workers + قاعدة البيانات D1.

> حدود صريحة: هذا تجهيز كامل قابل للرفع اليوم، وليس اعتمادًا مؤسسيًا.
> لا بيانات مرضى حقيقية قبل الاعتماد الموقّع واختبار أمان على النشر
> الفعلي وتجربة قسم واحد. كلمة مرور العرض `admin` لا تُستخدم هنا إطلاقًا.

## ١) إنشاء قاعدة D1

من لوحة Cloudflare: Workers & Pages ← D1 ← Create database
باسم `ovr-smart-db`، وانسخ Database ID وضعه في
`cloudflare/wrangler.toml` مكان `REPLACE_WITH_D1_DATABASE_ID`.

## ٢) تطبيق مخطط الجداول

من مجلد المشروع بعد تسجيل دخول Wrangler بنفس الحساب:

```bash
npx wrangler d1 execute ovr-smart-db --remote --file=cloudflare/schema.sql
```

## ٣) سر إنشاء Admin أول مرة

```bash
npx wrangler secret put SETUP_TOKEN
```

أدخل رمزًا عشوائيًا طويلًا تولّده بنفسك ولا تشاركه في محادثة.
يُستخدم مرة واحدة لإنشاء أول Admin ثم يُحذف:

```bash
npx wrangler secret delete SETUP_TOKEN
```

## ٤) نشر Worker API

```bash
npx wrangler deploy --config cloudflare/wrangler.toml
curl https://ovr-smart-api.<your-subdomain>.workers.dev/api/health
```

## ٥) إنشاء أول Admin

كلمة المرور ١٢ حرفًا على الأقل وفيها حرف ورقم، وليست `admin`:

```bash
curl -X POST https://ovr-smart-api.<your-subdomain>.workers.dev/api/setup \
  -H "Content-Type: application/json" \
  -H "X-Setup-Token: <الرمز السري>" \
  -d '{"username":"admin","password":"<كلمة قوية>","displayName":"مسؤول النظام","department":"Quality"}'
```

ثم احذف `SETUP_TOKEN` فورًا كما في الخطوة ٣.

## ٦) نشر الواجهة على Pages

```bash
npx wrangler pages deploy . --project-name ovr-smart
```

أو من اللوحة: Workers & Pages ← Create ← Pages ← Upload assets
وارفع مجلد المشروع. اربط نطاقًا مخصصًا عند الاعتماد، وفعّل HTTPS
(تلقائي في Cloudflare)، وقيّد الوصول بـCloudflare Access لفريق
المستشفى قبل أي بيانات حقيقية.

## ٧) المرفقات R2 (اختياري)

أنشئ bucket باسم `ovr-smart-attachments` وفعّل قسم R2 في
`wrangler.toml`. الصور المغطاة الوجه فقط، بلا EXIF.

## ٨) التحقق بعد النشر

1. `/api/health` يرد ok.
2. `/api/setup/status` يرد needsSetup:false بعد إنشاء Admin.
3. دخول Admin، إنشاء مديرة جودة ومساعد ومُبلّغ، بلاغ تجريبي،
   وتأكد أن Admin ومدير المركز لا يقرآن محتوى البلاغات.
4. نسخ D1 احتياطيًا من اللوحة وجرّب الاستعادة على قاعدة تجريبية.

# تنفيذ المركزي الآمن — بيانات وهمية فقط

الحساب الوحيد: ahmedelgibaly2024@gmail.com. البيئة ENVIRONMENT=test، ALLOW_PRODUCTION_SETUP=0. لا بيانات حقيقية ولا Admin إنتاجي.

## تحذير صريح — قواعد لا تُلمس
- **لا تلمس `ovr-smart-db`** ولا Worker القديم **`ovr-smart-api`**: مرتبطان بقاعدة غير OVR (جداول معدات/ورديات)، وأي migration أو نشر عليهما خطأ.
- العمل فقط على قاعدة الاختبار **`ovr-smart-test-db`** وWorker الاختبار **`ovr-smart-api-test`** بإعداد `cloudflare/wrangler.test.toml`.
- ENVIRONMENT=test وALLOW_PRODUCTION_SETUP=0 دائمًا في هذه المرحلة.

## قبل التنفيذ
1. تأكد من الحساب في Cloudflare/Wrangler.
2. نسخة احتياطية D1 لقاعدة الاختبار قبل أي ترحيل.
3. اختبار محلي: `node tests/worker-rbac.test.mjs`.
4. افحص أعمدة جدول reports قبل أي migration حتى لا تُكرر عمودًا موجودًا:
   `npx wrangler d1 execute ovr-smart-test-db --remote --command="PRAGMA table_info(reports)"`
   - schema الحالي (`cloudflare/schema.sql`) يشمل أصلًا أعمدة 0002 و`idempotency_hash` (0003) و`version` (0004) وفهرس idempotency؛ إن ظهرت الأعمدة في الفحص **لا تُعد تطبيق migrations 0002/0003/0004** — تطبيق 0004 عند وجود `version` يفشل.
   - طبّق فقط migration عموده غائب فعلًا من نتيجة الفحص.

## أوامر
```bash
# فحص الأعمدة أولًا (إلزامي قبل أي migration)
npx wrangler d1 execute ovr-smart-test-db --remote --command="PRAGMA table_info(reports)"
# migrations عند غياب العمود فقط — على قاعدة الاختبار حصرًا
npx wrangler d1 execute ovr-smart-test-db --remote --file=cloudflare/migrations/0002-central-rbac.sql
npx wrangler d1 execute ovr-smart-test-db --remote --file=cloudflare/migrations/0003-idempotency.sql
npx wrangler d1 execute ovr-smart-test-db --remote --file=cloudflare/migrations/0004-report-version.sql
# سر البذر على Worker الاختبار فقط
npx wrangler secret put TEST_SEED_TOKEN --config cloudflare/wrangler.test.toml
# نشر Worker الاختبار فقط
npx wrangler deploy --config cloudflare/wrangler.test.toml
curl https://ovr-smart-api-test.ahmedelgibaly2024.workers.dev/api/health
```
السر يولده المنفذ عشوائيًا ويُدخل في Wrangler فقط، لا في محادثة أو ملف.

## تحقق بلاغ واحد
1. health يعلن بيئة test ورفض حسابات العرض.
2. بذر مستخدمين وهميين من central-test.html.
3. مُبلّغ ينشئ بلاغًا وهميًا مرة واحدة ويحصل مرجع.
4. إعادة نفس الإرسال لا تنشئ نسخة ثانية.
5. مديرة جودة من جلسة/جهاز آخر ترى نفس المرجع والمحتوى.
6. Admin/مدير مركز يرفضان قراءة المحتوى، مشرف لا يرى هوية المُبلِّغ.
7. بلاغ سريع ومتابعة برقم+رمز، ورمز خاطئ مرفوض.
8. تسجيل النتيجة والوقت والإصدار دون أسرار أو محتوى حساس.

النجاح لا يعني اعتماد تشغيل؛ يبقى اختبارًا وهميًا حتى الاعتماد المؤسسي.

# OVR Smart — البنية

قرار سالي (2026-12-27): **Modular Monolith** — تطبيق واحد مقسم داخليًا لوحدات منظمة، لا Microservices.

- الوحدات: `app/` (login, reporter, quality, management, admin)، `components/`، `features/`، `lib/`، `mock-data/`، `tests/`، `docs/`.
- التقنيات مقترحة وليست معتمدة نهائيًا.
- لا اختيار استضافة ولا إنشاء قاعدة بيانات طبية قبل القرار المؤسسي وتوقيع القرارات ١–٥ في `INSTITUTIONAL-DECISIONS.md`.
- التنفيذ الحالي صفحات جذرية منشورة (GitHub Pages + Cloudflare Pages) حتى لا ينكسر الموقع؛ خريطة الصفحات على الوحدات في `AGENTS.md`.
- أي نقل فعلي للكود داخل الوحدات يتم تدريجيًا مع اختبار ونشر متحقق، لا دفعة واحدة.

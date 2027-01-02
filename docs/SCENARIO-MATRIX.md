# OVR Smart — Scenario Matrix (v126, 2026-12-30)

User direction: «كل السيناريوهات المتوقعة بشكل ذكي يتيح أكبر كم من الخيارات» +
«كل الأماكن التي تم إدخالها مسبقًا ووجدتها في الموقع الرسمي للوزارة» +
«استخدم البيانات التي كانت متاحة». Only already-extracted data is used
(`lib/incidents/moh-dictionary.js`, extracted read-only 2026-12-28 from
`docs/MOH-DICTIONARY-EXTRACTED.md`): **46 departments, 39 specialties,
15 main / 200 subcategories**. No new Ministry access, no invented
places/categories/values; anything else is «غير موثق» / Quality completion.

## Dimensions covered
- Role: طبيب / صيدلي / تمريض / فني أشعة / فني معمل / موظف إداري / عامل /
  أخرى (7 plain chips + searchable official 39).
- Place: frequent plain places first + search + **all 46 official Ministry
  places** folded searchable («كل أماكن الوزارة الرسمية (46)») +
  «مش عارف القسم» honest route. Reporter department = same official 46.
  Corridor/leak (not an official department) suggests
  الإدارة والخدمات المساندة as a labelled guess, or «مش عارف القسم» →
  Quality determines; declared, never invented as an official place.
- Problem family: 20 plain types (دواء مكان غلط/جرعة/دواء غلط/منتهي، سقوط،
  عدوى، جهاز-سرير-معدات، دم، عينة، قسطرة، أكسجين، تواصل-تسليم، مكان خطر،
  شكوى، تأخير، نظافة، حريق-كهرباء، أمن، مبنى-صيانة) + «مش متأكد» always.
  Frequent 8 first, «عرض كل الأنواع» one tap, synonym search over all.
- Affected: لا حد / كاد يقع واتلحق / اتأثر (خفيف-متوسط-جسيم-وفاة) / مش متأكد.
- Danger: نعم (urgent guidance) / لا / مش متأكد (calm, routes Quality).
- Visitor (8 questions, mandatory dept+specialty) / account (7, derived).
- Arabic / English whole journey.

## Exhaustive combination test
20 types × 4 affected × 3 danger × 2 visitor/account × 2 languages =
**960 combinations** asserted in `tests/reporting.test.mjs`
(V126-matrix-exhaustive): every plain type maps inside official 15
categories, no combination produces an out-of-range/blocker value.
All-46 test (V126-moh46-places): dictionary count 46, names unique,
occurrence official list + reporter department both wired, unknown route.

## Suggestion honesty rules (v126 fixes)
- Department suggestion: explicit PLACE words only, scored; a medicine or
  job title alone never anchors to pharmacy/nursing; tie = no suggestion.
- Type suggestion: needs ≥2 keyword hits and no tie; one stray word
  (e.g. «مريض» in a contrast report) never suggests «دواء غلط».
- Specialty suggestion: NEVER inferred from occurrence/reporting
  department; only explicit self-identification («أنا ممرضة») suggests,
  labelled guess beside always-visible role chips, reject equal prominence.
- Contrast/allergy has no plain type in available data: honest
  no-suggestion, reporter picks «مش متأكد» → Quality classifies.

## UI persona runs (headless ar-EG 390px, one desktop 1366; fictitious)
| # | Persona / scenario | Dept suggestion | Type suggestion | Taps | Receipt |
|---|---|---|---|---|---|
| 01 | تمريض — أرضية مبلولة قسم داخلي | التمريض | مريض وقع أو اتصاب | 10 | yes |
| 02 | تمريض — حاجز سرير عناية مركزة | الطوارئ والعناية المركزة | جهاز أو سرير أو معدات عطلانة | 10 | yes |
| 03 | فني أشعة — صبغة (desktop) | الأشعة | none (honest) → مش متأكد | 12 | yes |
| 04 | موظف — تسريب مياه ممر | الإدارة والخدمات المساندة | مكان فيه خطر | 11 | yes |
| 05 | صيدلي — علبة دواء صيدلية | الصيدلية | دواء في مكان غلط | 11 | yes |
| 06 | طبيب — تأخير عيادات | العيادات الخارجية | تأخير خدمة/فحص | 11 | yes |
| 07 | فني معمل — عينة بلا ملصق | المعمل | عينة أو تحليل | 11 | yes |
| 08 | عامل — نظافة حمام قسم داخلي | التمريض | نظافة (via عرض الكل) | 11 | yes |
| 09 | موظف — دخان/كهرباء، خطر نعم | الإدارة والخدمات المساندة | حريق أو كهرباء | 12 | yes |
| 10 | تمريض — تسليم ناقص | التمريض | تواصل أو تسليم | 10 | yes |
| 11 | موظف — مخرج مسدود | الإدارة والخدمات المساندة | مكان فيه خطر | 10 | yes |
| 12 | تمريض — مكان رسمي من الـ46 | القسم الداخلي أورام (search, 46 counted in DOM) | مريض وقع أو اتصاب | 11 | yes |

Every run: specialty suggestion none (no self-ID in text), 7 role chips
visible, exactly 1 send button, receipt issued. Screenshots read enlarged
(final/type/receipt per run, kept in session scratch, not shipped).

## Official 46 places (available extracted data, verbatim)
0. الطوارئ
1. قسم العمليات
2. الإفاقة
3. وحدة الرعاية المركزة للبالغين
4. وحدة رعاية القلب المركزة
5. وحدة رعاية الأطفال حديثي الولادة المركزة
6. وحدة رعاية الأطفال المركزة
7. الاستقبال/الاستعلامات
8. الأشعة
9. بنك الدم
10. المعمل
11. الصيدلية
12. العيادات الخارجية
13. وحدة/قسم الغسيل الكلوي
14. وحدة/قسم القسطرة القلبية
15. القسم الداخلي باطنة
16. القسم الداخلي جراحة
17. القسم الداخلي أطفال
18. القسم الداخلي نسا وولادة
19. القسم الداخلي عظام
20. القسم الداخلي عيون
21. القسم الداخلي أنف وأذن وحنجرة
22. القسم الداخلي جلدية
23. القسم الداخلي نفسية وعصبية
24. القسم الداخلي مسالك
25. القسم الداخلي أسنان
26. القسم الداخلي مناظير
27. القسم الداخلي علاج طبيعي
28. القسم الداخلي تخاطب
29. القسم الداخلي أورام
30. القسم الداخلي علاج أورام إشعاعي
31. القسم الداخلي صدرية
32. القسم الداخلي حمى
33. القسم الداخلي رمد
34. القسم الداخلي جراحة أطفال
35. القسم الداخلي جراحة قلب وصدر
36. القسم الداخلي جراحة أوعية دموية
37. القسم الداخلي جراحة تجميل
38. القسم الداخلي جراحة مخ وأعصاب
39. القسم الداخلي جراحة عمود فقري
40. أخرى
41. وحدة السكتة الدماغية
42. إسعاف
43. العلاج الحر
44. طب الأسرة
45. وحدة الحروق

Pharmacy sub-units (local, ten exact): صيدلية صرف داخلي، صرف خارجي، الألم،
التردد، الكلينيكال الداخلي، الكلينيكال الخارجي، تحضير IV الداخلي، التحضير
الكيماوي الداخلي، التحضير الكيماوي الخارجي، مخازن الصيدلية.

## Honest gaps
- Real phone, real camera, logged-in central flow: unverified.
- English UI persona run not executed this round (EN strings + exhaustive
  dimension asserted; AR runs only) — declared.
- Contrast reaction, corridor as a place: not in available official data →
  «مش متأكد»/nearest official + Quality completion, declared above.
- Institutional decisions 0/13 signed; fictitious data only; no real
  patient data before signed approval.

## v135 reporter redesign + full team scenario catalog (2027-01-02)
User handwritten order adopted (choice 2): danger question FIRST
(نعم/خلص/مش متأكد, urgent banner confined), then ONE scrolling
form with fixed summary: 1 مكان الحدث (46 official searchable),
2 الاسم اختياري + التخصص والقسم الذي يعمل به (mandatory,
signed-in derived), 3 إيه اللي حصل (description + smart type
ordering + affected confirm inside the section), 4 التاريخ
(دلوقتي/وقت محدد), 5 عملت إيه (الإجراء التصحيحي), then
prominent optional «وثّق الحدث بصورة» (v133 camera + device
fallback, face warning, limits).
Smart scenarios: plain types ordered by reporter specialty +
work department + occurrence place + description words
(nurse→fall/catheter/dose, pharmacist→storage/expired/dose,
radiology→device/delay/contrast-unsure, lab→sample/blood,
employee→hazard/maintenance/security, worker→cleanliness/
exit/fire, doctor→wrong-med/handover/delay). Ordering only:
all 20 types remain via «عرض الكل» + search, «مش متأكد» always
visible, type suggestion still 2-evidence labelled guess.
Full catalog «كل سيناريوهات فريق العمل بالمركز»: 39 scenarios
in 8 folded groups (طبيب 5، صيدلي 5، تمريض 6، فني أشعة 5،
فني معمل 5، موظف 5، عامل 5، أخرى 3), own team first and open,
rest folded but present, one search across all (matching groups
open). No chip wall. Choosing any scenario fills plain type +
editable suggested description; existing text is kept and the
suggestion appended. Every scenario reachable/selectable by
every persona (jsdom: 8 groups/39 items in DOM for all 7
personas; cross-team selection via search).
Design conditions checklist (user: «الواجهة مرتبة وتخضع للشروط
المتفق عليها»): one tidy screen ✓; fixed summary, form scrolls
✓; no useless/unjustified input (name optional, photo optional,
official fields derived/Quality) ✓; error reduction + comfortable
smart guidance (suggestions labelled, one-tap, rejectable) ✓;
neutral arrival, no red/«ناقص» ✓; one calm error, clears on
answer ✓; one send button ✓; no duplication/truncation/empty
headings/internal jargon in reporter form ✓; one-sentence
helpers, details folded (46 places, exact time, catalog groups)
✓; readable contrast + clear selected states (existing v132
rules untouched) ✓; keyboard/menus never cover data/buttons
(v130 rules untouched, scroll preserved on re-render) ✓; full
phone size, ≥52px touch targets ✓; unified calm motion,
counters only, reduced-motion off (v134 untouched) ✓; original
hero preserved (index untouched), logout/language visible when
signed in (untouched) ✓; Arabic default, English labels for all
new strings ✓ (full English UI run still unverified).
jsdom personas (fictitious): nurse danger=yes 10 taps, pharmacist/
doctor/radiology/lab/employee/worker 9 taps each to honest
receipt; danger-first alone, all 5 sections + photo present,
own catalog group first+open, 7 groups folded.

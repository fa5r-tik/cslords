# توثيق نظام الكورسات والمحتوى الدراسي — CS Lords (`study-hub`)

هذا الملف يشرح بالتفصيل آلية عمل نظام الكورسات والمواد الدراسية في مشروع **CS Lords** من أول قاعدة البيانات وحتى واجهة الطالب ولوحة تحكم الإدارة، استنادًا إلى الكود الفعلي وبنية قاعدة البيانات الحالية.

---

## 1. الفكرة العامة والهيكل الهرمي للمحتوى

يعتمد الموقع في تنظيم الكورسات على هيكل شجري من **4 مستويات أساسية** (مع مستوى اختياري للأقسام داخل السنة):

```mermaid
flowchart TD
  Y["1. Academic Year (years)\nمثل: year-1 / سنة أولى"]
  SEC["اختياري: Section (sections)\nأقسام داخل السنة"]
  S["2. Subject / Course (subjects)\nمثل: data-structure / هياكل البيانات"]
  F["3. Folder / Category (folders)\nمثل: Lecture, Lab, Sheet"]
  FL["4. File / Resource (files)\nرابط عرض + رابط تحميل مباشر"]

  Y --> SEC
  Y -->|مواد بدون قسم| S
  SEC --> S
  S --> F
  F --> FL
```

### نقطة معمارية مهمة (طريقة تخزين الملفات)
- الموقع **لا يرفع ملفات PDF أو الفيديو على سيرفراته أو على Supabase Storage**.
- كل ملف في جدول `files` هو عبارة عن **بيانات وصفية + روابط خارجية** (غالبًا Google Drive أو أي رابط `http://` / `https://` مباشر).
- عند إضافة رابط Google Drive أو Docs، يقوم النظام بتحويله تلقائيًا إلى رابط معاينة ورابط تحميل مباشر:
  - `url`: `https://drive.google.com/file/d/{id}/view`
  - `download`: `https://drive.google.com/uc?export=download&id={id}`

---

## 2. قاعدة البيانات (PostgreSQL / Supabase)

تُخزّن بيانات الكورسات في **5 جداول رئيسية** داخل schema الـ `public` في Supabase:

| الجدول | المفتاح الأساسي | المفاتيح الأجنبية (Relations) | أهم الأعمدة |
| :--- | :--- | :--- | :--- |
| `public.years` | `slug` (`text`) | — | `slug`, `name`, `name_ar`, `sort_order` |
| `public.sections` | `id` (`text`) | `year_slug -> years.slug` | `id`, `year_slug`, `slug`, `name`, `name_ar`, `sort_order` |
| `public.subjects` | `id` (`text`) | `year_slug -> years.slug`<br>`section_id -> sections.id` | `id`, `slug`, `year_slug`, `section_slug`, `name`, `name_ar`, `image`, `sort_order` *(بالإضافة لـ `section_id`, `description`, `icon`)* |
| `public.folders` | `id` (`uuid`) | `subject_id -> subjects.id` | `id`, `subject_id`, `slug`, `name`, `name_ar`, `sort_order` |
| `public.files` | `id` (`uuid`) | `folder_id -> folders.id` | `id`, `folder_id`, `name`, `url`, `download`, `type`, `description`, `sort_order`, `created_at` |

### الفهارس (Indexes) والأمان (RLS)
- **الفهارس الموجودة**:
  - `idx_sections_year_slug` على `sections`
  - `idx_subjects_year_sort` و`idx_subjects_section_id` على `subjects`
  - `idx_folders_subject_sort` على `folders`
  - `idx_files_folder_sort` على `files`
- **الأمان (Row Level Security)**:
  - `RLS` مفعّل (`relrowsecurity = true`) على جميع الجداول الخمسة، ولا توجد أي سياسات وصول مفتوحة للـ `anon` أو `authenticated` أو `PUBLIC` (تم سحب صلاحيات الجداول منها في `supabase/migrations/20261221_security_hardening.sql`).
  - جميع عمليات القراءة والكتابة تتم **من السيرفر فقط** باستخدام مفتاح `service_role` عبر Supabase REST API (`SUPABASE_URL` + `SUPABASE_KEY`).

### حجم المحتوى الفعلي المسجل في قاعدة الإنتاج حاليًا
- **السنوات (`years`)**: `2` (`year-1` و`year-2`)
- **الأقسام (`sections`)**: `0` (المواد تظهر مباشرة تحت كل سنة)
- **المواد (`subjects`)**: `12` مادة (`6` في سنة أولى + `6` في سنة تانية)
- **المجلدات (`folders`)**: `29` مجلدًا
- **الملفات (`files`)**: `160` ملفًا

توزيع المواد الحالي:
- **سنة أولى (`year-1` / First Year)**:
  - `physics` (Physics / فزياء): 2 مجلد، 11 ملف
  - `structure-programming` (structure programming / البرمجة الهيكلية): 4 مجلدات، 16 ملف
  - `linear-algebra` (Linear Algebra / الجبر الخطي): 3 مجلدات، 12 ملف
  - `intro-to-cs` (intro to cs): 2 مجلد، 17 ملف
  - `sns` (sns): 1 مجلد، 4 ملفات
  - `critical-thinking` (Critical Thinking): 1 مجلد، 8 ملفات
- **سنة تانية (`year-2` / Second Year)**:
  - `probability-statistics` (Probability & Statistics / الاحتمالات والإحصاء): 4 مجلدات، 22 ملف
  - `management` (Management / الإدارة): 3 مجلدات، 12 ملف
  - `logic-design` (Logic Design / التصميم المنطقي): 2 مجلد، 10 ملفات
  - `linear-algebra-2` (Linear Algebra 2 / الجبر الخطي 2): 2 مجلد، 7 ملفات
  - `data-structure` (Data Structure / هياكل البيانات): 2 مجلد، 15 ملف
  - `calculus-2` (Calculus 2 / التفاضل والتكامل 2): 3 مجلدات، 26 ملف

---

## 3. طبقة البيانات والكاش (`lib/years.ts`, `lib/content.ts`, `lib/storage.ts`)

1. **تعريف الأنواع (`lib/years.ts`)**:
   - يحدّد أنواع TypeScript الخاصة بالكورسات: `YearItem`, `YearSection`, `Subject`, `Folder`, `FileItem`, `Content`.
   - يحتوي على مصفوفة `DEFAULT_YEARS` (`year-1`, `year-3`) كقيمة احتياطية (fallback) فقط إذا كان الاتصال بقاعدة البيانات غير متاح أو الجدول فارغًا، بينما في التشغيل الطبيعي تُقرأ السنوات من جدول `public.years`.

2. **القراءة والكاش (`lib/content.ts`)**:
   - الدالة `getContent()` تستدعي `storage.read<Content>("content.json", { subjects: [] })` داخل `unstable_cache` من Next.js بالمواصفات التالية:
     - Cache Key: `["study-hub-content"]`
     - `revalidate`: **60 ثانية**
     - Cache Tag: `"content"`
   - الدالة `saveContent(c)` تكتب عبر `storage.write("content.json", c)` ثم تنادي `revalidateTag("content")`، ومعظم مسارات `/api/admin/*` تنادي أيضًا `revalidatePath("/", "layout")` لتحديث كل الصفحات فورًا.
   - **دوال المعالجة المساعدة في `lib/content.ts`**:
     - `parseDrive(raw)`: يحلل روابط `drive.google.com` و`docs.google.com` ويخرج رابط العرض والتحميل المباشر.
     - `parseLink(raw)`: يجرب `parseDrive` أولاً، وإلا يقبل أي رابط `http:` / `https:` صالح.
     - `fileType(name)`: يستنتج النوع من الامتداد: `pdf`, `docx` (`doc/docx`), `pptx` (`ppt/pptx`), `zip` (`zip/rar/7z`), `video` (`mp4/mkv/mov/webm`), أو `other`.
     - `slugify(s)`: يولّد slug نظيفًا يدعم الحروف الإنجليزية والعربية.

3. **محول التخزين (`lib/storage.ts`)**:
   - رغم استخدام اسم `"content.json"` رمزيًا داخل الكود (امتدادًا لتصميم الملفات القديم)، فإن `storage.read` و`storage.write` يتعاملان فعليًا مع **Supabase REST API** (`cache: "no-store"`).
   - عند القراءة (`storage.read("content.json")`):
     - يجلب بالتوازي via `Promise.all`: `years`, `sections`, `subjects`, `folders`, `files` (مرتبة تصاعديًا بـ `sort_order.asc`) بالإضافة إلى `staff_emails`.
     - يجمعهم في شجرة واحدة في الذاكرة: كل سنة ومعها أقسامها، وكل مادة ومعها مجلداتها، وكل مجلد ومعه ملفاته.
   - عند الكتابة (`storage.write("content.json", data)`):
     - يرسل upsert (`POST` مع `Prefer: resolution=merge-duplicates`) لكل جدول على الترتيب: `years` -> `sections` -> `subjects` -> `folders` -> `files` (مع حساب `sort_order` للملفات كـ `i + 1`).

---

## 4. رحلة الطالب وتصفح الكورسات (Frontend & Routing)

تعمل كل صفحات التصفح بـ `force-dynamic` وتدعم اللغتين العربية والإنجليزية (`getLang()` + `lib/i18n.ts`):

1. **الصفحة الرئيسية (`/`, `app/page.tsx`)**:
   - تجلب السنوات عبر `getYears(content)` وتعرض بطاقة لكل سنة توضح اسمها وعدد المواد بداخلها، ورابطها `/y/{year.slug}`.

2. **صفحة السنة الدراسية (`/y/[year]`, `app/y/[year]/page.tsx`)**:
   - تعرض أولاً بطاقات الأقسام (`sections`) إن وُجدت للانتقال إلى `/y/{year.slug}/{section.slug}`.
   - تعرض المواد التي لا تنتمي لقسم محدد (أو كل مواد السنة إذا لم توجد أقسام) مرتبة حسب `order` عبر مكون `SubjectGrid`.

3. **صفحة القسم (`/y/[year]/[section]`, `app/y/[year]/[section]/page.tsx`)**:
   - تفلتر المواد المطابقة للسنة والقسم وتعرضها عبر `SubjectGrid`.

4. **شبكة المواد (`components/SubjectGrid.tsx`)**:
   - تحتوي على مربع بحث فوري يطابق اسم المادة (العربي/الإنجليزي) وكذلك **أسماء الملفات الموجودة داخل المادة**.
   - تعرض صورة البانر (`subject.image`) أو مربع الأحرف الأولى (`initials`) إذا لم توجد صورة، مع عدد الملفات الإجمالي داخل المادة.

5. **صفحة المادة (`/s/[subject]`, `app/s/[subject]/page.tsx`)**:
   - تعرض شريط مسار التنقل (Breadcrumb) + زر الحفظ السريع `ResourceTracker` (`id: "sub:{slug}"`).
   - تعرض المجلدات (`folders`) مرتبة حسب `order` مع عدد الملفات بكل مجلد ورابط `/s/{subject.slug}/{folder.slug}`.

6. **صفحة المجلد وقائمة الملفات (`/s/[subject]/[folder]`, `app/s/[subject]/[folder]/page.tsx` + `components/FileList.tsx`)**:
   - تعرض `ResourceTracker` (`id: "fld:{subject}:{folder}"`) + مكون `FileList` الذي يوفّر:
     - بحثًا فوريًا بالاسم والوصف (`description`).
     - فرزًا حسب: الترتيب الافتراضي (`Default Order`)، الاسم (`Name A-Z`)، أو الأحدث (`Newest First`).
     - أيقونة مميزة لكل نوع ملف (`pdf`, `docx`, `pptx`, `zip`, `video`, `other`).
     - أزرار لكل ملف:
       - **المفضلة (`★ / ☆`)**: تحفظ محليًا في متصفح الطالب.
       - **مشاهدة (`👁️ View`)**: يفتح `/api/go/{file.id}?mode=view`.
       - **تحميل (`⬇️ Download`)**: يفتح `/api/go/{file.id}?mode=download` (والضغط على صف الملف نفسه يفتح `/api/go/{file.id}`).

---

## 5. آلية فتح وتحميل الملفات (`GET /api/go/[fileId]`)

عندما يضغط الطالب على أي ملف أو نتيجة بحث لملف:

```mermaid
sequenceDiagram
  actor Student as الطالب
  participant UI as FileList / GlobalSearch
  participant API as GET /api/go/[fileId]
  participant Track as lib/track.ts
  participant Drive as Google Drive / External URL

  Student->>UI: ضغط View أو Download
  UI->>API: فتح /api/go/{fileId}?mode=view|download
  API->>API: البحث عن fileId في getContent() + فحص isSafeHttpUrl()
  API->>Track: record(type="file_click", subject, folder, file)
  Note over Track: يُسجَّل فقط إذا لم يكن Bot/Admin وكان هناك موافقة Consent
  Track-->>API: كتابة صف في file_click_logs (عند الموافقة)
  API-->>Drive: HTTP 302 Redirect إلى file.url أو file.download
```

- الملف: `app/api/go/[fileId]/route.ts`
- يتحقق من أمان الرابط عبر `isSafeHttpUrl(target)` لمنع إعادة التوجيه لروابط غير `http:`/`https:`.
- يحدد الهدف: `file.url` إذا كان `mode === "view"`، وإلا `file.download || file.url`.
- إذا لم يجد `fileId` أو كان الرابط غير آمن، يحول إلى `/404`.

---

## 6. نظام البحث الشامل في الكورسات (`GlobalSearch` + `GET /api/search`)

- متاح من شريط التنقل العلوي `Navbar` أو باختصار لوحة المفاتيح **`Ctrl+K` / `Cmd+K`** (`components/GlobalSearch.tsx`).
- يرسل طلبًا إلى `GET /api/search?q=...&kind=...` بعد توقف كتابة لمدة `250ms` (بحد أدنى حرفين).
- **معالجة اللغة العربية والتطبيع في `app/api/search/route.ts`**:
  - دالة `norm()` تحول الحروف إلى صغيرة، وتزيل التشكيل العربي (`[\u064B-\u065F\u0670]`)، وتوحّد `أ/إ/آ` إلى `ا`، و`ى` إلى `ي`، و`ة` إلى `ه`.
- **مصادر البحث والفلاتر**:
  - `exam`: نماذج الامتحانات الثابتة في `EXAMS` (`lib/exams/`).
  - `year`: السنوات الدراسية (`name` و`nameAr`).
  - `subject`: المواد (`name` و`nameAr`).
  - `category`: المجلدات (`folder.name`).
  - `file`: الملفات (`file.name` و`file.description`).
- يعيد بحد أقصى **25 نتيجة**؛ نتائج الملفات تفتح `/api/go/{file.id}` في تبويب جديد، وباقي النتائج تنقل داخليًا لصفحات `/y/...` أو `/s/...` أو `/exams/...`.

---

## 7. التكامل مع أدوات الطالب والموقع

- **المفضلة والسجل المحلي (`localStorage`)**:
  - `cslords_favorites`: يخزّن الملفات/المواد/المجلدات التي أضافها الطالب بالمفضلة من `FileList` و`ResourceTracker`.
  - `cslords_recent`: يخزّن آخر **15 عنصرًا** زارها أو فتحها الطالب.
  - تُعرض هذه البيانات في صفحة لوحة الطالب `/dashboard` (`components/StudentDashboard.tsx`) إلى جانب ملخص السنوات وعدد المواد بكل سنة.
- **مخطط المذاكرة (`/planner`, `app/planner/page.tsx` + `components/StudyPlanner.tsx`)**:
  - يحمّل قائمة المواد الفعلية من `getContent()` لعرضها في قائمة اختيار المادة، وعند ربط مهمة بمادة يعرض رابطًا مباشرًا لصفحتها `/s/{subjectSlug}` (وتُحفظ المهام نفسها محليًا في `cslords_planner`).
- **بنك الامتحانات (`/exams`, `lib/exams/index.ts`)**:
  - يوفّر اختبارات تفاعلية لـ `cpp-year1` و`ds-year2` من ملفات JSON محلية (`lib/exams/cpp-year1.json` و`lib/exams/ds-year2.json`) بشكل مستقل عن جداول الكورسات في Supabase.
- **البلاغات والطلبات (`/requests`, `app/requests/page.tsx`)**:
  - يدعم استقبال `searchParams` مثل `?subject=...&url=...` لتعبئة نموذج طلب إضافة/تصحيح محتوى.

---

## 8. إدارة الكورسات في لوحة تحكم الأدمن (`/admin`)

تتم إدارة شجرة الكورسات بالكامل من تبويب **Content** داخل `components/AdminPanel.tsx` عبر 4 أقسام فرعية، مع قوائم متسلسلة لاختيار `Academic Year -> Subject -> Category`:

| القسم الفرعي | الـ API المستخدم | الصلاحية المطلوبة | أبرز العمليات المدعومة |
| :--- | :--- | :--- | :--- |
| **Years & Sections** | `/api/admin/years`<br>`/api/admin/sections` | `canManageYears` + `canAdd/Edit/Delete`<br>وللأقسام: `hasScope(perms, year)` | إضافة، تعديل الاسم (EN/AR)، ترتيب ↑↓، حذف |
| **Subjects & Banner** | `/api/admin/subjects` | `canManageSubjects` + `hasScope(perms, year, subject)` | إضافة (ينشئ تلقائيًا مجلدي `Lecture` و`Lab`)، تعديل الاسم (EN/AR)، تعيين القسم `section`، إضافة رابط صورة البانر `image`، ترتيب ↑↓ داخل السنة، حذف |
| **Categories (Folders)** | `/api/admin/folders` | `hasScope(perms, year, subject)` + `canAdd/Edit/Delete` | إضافة مجلد جديد، إعادة تسمية، ترتيب ↑↓، حذف |
| **Materials (Files)** | `/api/admin/files` | `hasScope(perms, year, subject, folder)` + `canAdd/Edit/Delete` | إضافة فردية (`name` + `link` في عدة صفوف)، إضافة مجمّعة `Bulk` بصيغة `اسم الملف | الرابط`، إعادة تسمية (تُحدّث `type` تلقائيًا)، ترتيب ↑↓، حذف |

### الصلاحيات ونظام الموافقات (`lib/auth.ts` و`lib/approvals.ts`)
- كل طلب يمر أولاً بـ JWT check في `middleware.ts` ثم `getSession()` و`getPermissions(s)` ثم التحقق من النطاق `hasScope(perms, yearSlug, subjectSlug, folderSlug)`.
- يمكن للأدمن أن يكون مقيدًا بسنة معينة، أو مواد معينة، أو مجلدات معينة (`folderSlug` أو `subjectSlug:folderSlug`).
- **طابور موافقات المالك (`maybeQueueApproval`)**:
  - عند استدعاء `POST /api/admin/files` من أدمن ليست رتبته `owner` ومفعّل عليه خيار `requiresApproval`، لا تُضاف الملفات فورًا؛ بل يُحفظ الطلب كـ `pending` في `audit_logs` (`action = '__approvals_store__'`) وتعود استجابة `HTTP 202`.
  - عند موافقة المالك في `/api/admin/approvals`، يعيد السيرفر تنفيذ الطلب داخليًا مع هيدر التوقيع `x-cslords-internal`.
- **سجل نشاط الملفات والمحتوى (`FileLogsTab`)**:
  - جميع عمليات الإضافة/التعديل/الحذف/الموافقة تُسجّل في `audit_logs` (`files.*`, `folders.*`, `subjects.*`, `years.*`, `sections.*`, `approval.*`) وتُعرض مفصّلة في لوحة التحكم عبر دالة SQL `public.get_file_activity_logs()`.

---

## 9. التتبع والتحليلات والحماية المرتبطة بالكورسات

1. **تسجيل زيارات الكورسات (`components/Tracker.tsx` + `/api/track` + `/api/go/[fileId]`)**:
   - مسارات `/y/{year}` و`/s/{subject}` تُسجَّل كـ `page_view` في `public.page_view_logs`.
   - مسارات `/s/{subject}/{folder}` تُصنَّف تلقائيًا كـ `folder_view` في `public.folder_view_logs`.
   - فتح/تحميل أي ملف عبر `/api/go/[fileId]` يُسجَّل كـ `file_click` في `public.file_click_logs` مع اسم المادة والمجلد والملف.
   - **كل أنواع التتبع تخضع لبوابة الموافقة (`hasAcceptedConsent`)**: لا يتم جمع بصمة الجهاز ولا كتابة `cslords_device_id` ولا حفظ سجلات الزيارات إلا بعد موافقة المستخدم (ومع rate limit `60` طلب/دقيقة لكل IP في `/api/track`).

2. **تحليلات كل سنة دراسية (`public.get_visit_analytics` + `YearAnalyticsSection`)**:
   - تربط قاعدة البيانات زيارات `/y/{year}` و`/s/{subject}` (أو عمود `subject` في سجلات المجلدات والملفات) بجدول `years` و`subjects` لحساب:
     - عدد الزوار الفريدين لكل سنة، وزوار الملفات تحديدًا، والتداخل بين السنوات (`multiYearVisitors` / `exclusiveVisitors` / `sharedVisitors`).

3. **حماية الوصول (`middleware.ts`)**:
   - كل صفحات الكورسات وواجهات الأدمن تمر بـ Edge Middleware:
     - فحص WAF ضد محاولات الفحص والـ SQLi/XSS.
     - فحص قائمة الحظر الفورية (`blocked_ips`).
     - القفل الجغرافي (`ALLOW_EG_ONLY`): السماح بالوصول من مصر (`EG`) فقط في الإنتاج (مع قابلية التخصيص عبر `EG_ONLY_SCOPE` و`IP_ALLOWLIST`).

---

## 10. ملاحظات فنية مرصودة في الكود الحالي

هذه النقاط موثقة كما هي في الكود الحالي للفهم الدقيق عند التطوير أو الصيانة:

1. **سلوك الحذف في `lib/storage.ts` (`write("content.json")`)**:
   - دالة `storage.write("content.json", data)` تنفذ `DELETE` من Supabase فقط لجدول `years` (`years?slug=not.in.(...)`).
   - أما عند حذف `section` أو `subject` أو `folder` أو `file` في مسارات `/api/admin/*`، فإن الكود يحذف العنصر من المصفوفة في الذاكرة ثم ينادي `saveContent(c)` الذي ينفذ `sbPost` (`merge-duplicates`) فقط على جداول `sections`, `subjects`, `folders`, `files` **بدون إرسال طلب `DELETE` لقاعدة البيانات**؛ مما يعني أن الصف المحذوف قد يظل في Postgres ويظهر مجددًا بعد إعادة قراءة الجدول عند انتهاء صلاحية الكاش أو إبطاله.
2. **صيغة إضافة الملف المفردة في `AdminPanel.tsx`**:
   - رغم وجود `singleSchema` في `app/api/admin/files/route.ts`، فإن فورم `Single` داخل `AdminPanel.tsx` يجمع الصفوف بصيغة `name | link` ويرسلها عبر حقل `lines` ليستخدم مسار `bulkSchema`.
3. **نطاق نظام الموافقات (`maybeQueueApproval`)**:
   - فحص الموافقة المسبقة مفعّل حاليًا داخل `POST /api/admin/files` فقط (لا يشمل `PATCH/DELETE` للملفات ولا تعديلات السنوات/المواد/المجلدات).
4. **أعمدة غير مستخدمة في طبقة القراءة الحالية**:
   - جداول قاعدة البيانات تحتوي على `subjects.section_id` و`subjects.description` و`subjects.icon` و`folders.name_ar`، بينما `lib/storage.ts` يقرأ ويكتب `subjects.section_slug` ولا يعرض أو يعدّل تلك الأعمدة حاليًا.
5. **مكون `components/BulkAdd.tsx`**:
   - يوجد كملف مستقل داخل `components/`، لكن واجهة `AdminPanel.tsx` الحالية تنفذ منطق الإضافة المجمعة مباشرة دون استيراده.

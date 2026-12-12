# دليلي | Daleeli — PWA

دليل طرمبات الوقود في **مدينة القضارف**: الزائر يشوف حالة كل طرمبة
(بنزين/جازولين: متوفر، زحمة، صف طويل، غير متوفر، مغلقة) على قائمة
وخريطة حية، من غير حساب. صاحب الطرمبة يحدّث حالة طرمبته من لوحته،
والأدمن يضيف الطرمبات ويدير حسابات أصحابها. وصاحب الطرمبة يقدر
يسجل طرمبته بنفسه، لكنها بتنتظر موافقة الأدمن وما بتظهر للزوار
قبل الاعتماد. حالة الوقود مؤكدة بتحديث صاحب الطرمبة نفسه وتظهر
كما هي مع وقت آخر تحديث (لا انتهاء تلقائي ولا كمية ولا سجل تاريخي —
قرار صاحب المشروع).

تطبيق ويب قابل للتثبيت (PWA): بيشتغل من المتصفح، وبيتثبت على التلفون
زي التطبيق، وواجهته بتفتح أوفلاين بعد أول زيارة.

## التقنيات

- HTML5 + CSS3 + Vanilla JavaScript (ES6+) فقط — بدون أي فريمورك
- عربي RTL، Mobile First
- الخريطة: OpenStreetMap + Leaflet
- PWA: `manifest.webmanifest` + Service Worker (`sw.js`) + أيقونات
- الباك إند المخطط: **Supabase** (PostgreSQL + Auth) — لسه ما اتربط،
  الشغال حالياً طبقة بيانات تجريبية محلية (شوف تحت)

## البنية

```
daleeli-pwa/
├── index.html              # كل العروض: رئيسية، خريطة، طرمبات، عن دليلي، تفاصيل، دخول مخفي، صاحب، أدمن
├── css/
│   └── style.css
├── js/
│   ├── data.js             # طبقة البيانات (demo الآن، Supabase بعدين)
│   ├── map.js              # خريطة Leaflet وعلامات الحالات
│   └── app.js              # التوجيه والعرض والفلاتر واللوحات
├── tests/
│   └── daleeli.test.mjs    # اختبارات jsdom (شوف تحت)
├── manifest.webmanifest
├── sw.js                   # Service Worker (أوفلاين للواجهة)
├── icons/                  # 192 + 512 + maskable
└── README.md
```

التنقل للزوار شريط سفلي ثابت مثل التطبيقات (أيقونة واسم، يحترم
safe-area): الرئيسية `#/` · الطرمبات `#/stations` · الخريطة `#/map` ·
عن دليلي `#/about`، والتفاصيل `#/station/:id`. الترويسة العلوية فيها
الشعار والاسم فقط. على الشاشات الكبيرة يبقى الشريط سفلياً متمركزاً
بعرض محدود (قرار مقصود عشان إحساس التطبيق يفضل ثابت).

**تسجيل الدخول مخفي عن الزوار** (ما في زر ولا رابط في الواجهة العامة)،
والوصول ليه برابط منفصل بس: `#/login` — شاركه مع الأدمن وأصحاب
الطرمبات فقط. بعد الدخول بتظهر لوحة صاحب الطرمبة `#/owner` أو لوحة
الأدمن `#/admin` وزر الخروج في الترويسة.

## صور الطرمبات والإعلانات المميزة (الجانب الربحي)

- **صورة لكل طرمبة** بتظهر في البطاقة وصفحة التفاصيل ولوحة صاحبها.
  الأدمن يضيفها أو يغيّرها من لوحته (نموذج «صورة الطرمبة والتمييز
  الإعلاني» أو عند إضافة طرمبة جديدة): رفع صورة من الجهاز (بتتصغّر
  تلقائياً قبل الحفظ) أو رابط صورة. لو ما في صورة، بتظهر صورة
  افتراضية مولّدة محلياً (رسم SVG لمحطة وقود بلون مختلف لكل طرمبة)،
  ولو رابط الصورة انكسر بترجع للافتراضية تلقائياً. كتابة «افتراضية»
  في خانة الرابط بتحذف الصورة المخصصة.
- **الطرمبات المميزة** هي المكان الإعلاني القابل للبيع: قسم
  «طرمبات مميزة» بارز في الرئيسية (بطاقات أكبر بصورة وشارة «مميزة»
  ومكتوب جنبه «مساحة إعلانية»)، والمميزة بتظهر أولاً في قائمة
  الطرمبات بنفس الشارة. من غير بانرات مزعجة.
- الأدمن يفعّل/يلغي «مميزة» لأي طرمبة من لوحته، مع تاريخ انتهاء
  اختياري (مثلاً اشتراك شهري): بعد التاريخ التمييز بيقيف تلقائياً
  والطرمبة ترجع مكانها الطبيعي. إحصائية «طرمبة مميزة» في لوحة
  الأدمن بتوريك كم إعلان شغال هسع.
- في النسخة التجريبية الصور المرفوعة بتتحفظ كـ data URL في
  `localStorage` المتصفح. الصور الحقيقية بعد ربط Supabase حتكون في
  **Supabase Storage** (تحت).

## بانر الإعلانات المنزلق (الجانب الربحي)

- أعلى الرئيسية في بانر إعلاني منزلق (carousel): شرائح عريضة بصورة،
  تبديل تلقائي هادئ كل 5 ثوانٍ، سحب باللمس ونقاط تنقّل، وبيقيف
  عند اللمس أو التمرير فوقه، وما بيتحرك تلقائياً مع
  `prefers-reduced-motion`.
- **أول شريحة دائماً «مكان إعلانك هنا»** بتصميم بهوية دليلي وزر
  «احجز مساحتك» بيفتح واتساب الإدارة برسالة جاهزة عن حجز إعلان —
  يعني المساحة نفسها معروضة للبيع حتى لو ما في إعلانات شغالة.
- الأدمن يدير الإعلانات من لوحته (نموذج «إعلانات البانر»): إضافة
  إعلان بعنوان وصورة (رفع من الجهاز أو رابط) ووجهة ضغط (رابط أو
  رقم واتساب) وتاريخ انتهاء اختياري، وحذف. الإعلان المنتهي بيختفي
  من البانر تلقائياً وبيفضل ظاهر في لوحة الأدمن بعلامة «منتهي».
- البيانات التجريبية فيها إعلانان بصور SVG مولّدة محلياً مكتوب
  عليها «إعلان تجريبي». صور الإعلانات الحقيقية بعد ربط Supabase
  حتكون في **Supabase Storage** (تحت).

## التشغيل محلياً

لازم خادم محلي (الـ Service Worker ما بيشتغل من `file://`):

```bash
cd daleeli-pwa
python3 -m http.server 8000
# افتح http://localhost:8000
```

أو VS Code Live Server. للنشر: أي استضافة ثابتة بـ HTTPS
(Vercel / GitHub Pages / Netlify) — الـ HTTPS شرط لتثبيت الـ PWA.

## حسابات تجريبية (Demo فقط)

| الدور | البريد | كلمة المرور |
|---|---|---|
| الأدمن | `admin@daleeli.demo` | `admin123` |
| صاحب طرمبة | `owner1@daleeli.demo` | `owner123` |
| صاحب طرمبة | `owner2@daleeli.demo` | `owner123` |
| صاحب طرمبة | `owner3@daleeli.demo` | `owner123` |

> ⚠️ دي بيانات عرض محلية في `js/data.js` والتخزين في `localStorage`
> المتصفح — **ما حماية حقيقية**. أي زول يقدر يشوفها في الكود.
> الحماية الفعلية بتيجي مع Supabase Auth + RLS (تحت).
> البيانات التجريبية 8 طرمبات معتمدة + واحدة قيد المراجعة وواحدة
> مرفوضة للتجربة، كلها بأسماء عامة مكتوب عليها «تجريبية».

## ربط Supabase (الخطوة الجاية)

### 1) إنشاء الجداول

```sql
create type user_role as enum ('admin', 'owner');
create type fuel_type as enum ('petrol', 'diesel');
create type fuel_status_type as enum
  ('available', 'crowded', 'long_queue', 'unavailable', 'closed');

-- ملف المستخدم (مرتبط بـ auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role user_role not null default 'owner',
  created_at timestamptz not null default now()
);

create type approval_status_type as enum ('approved', 'pending', 'rejected');

create table public.stations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  neighborhood text not null,
  lat double precision not null,
  lng double precision not null,
  owner_id uuid references public.profiles(id) on delete set null,
  approval_status approval_status_type not null default 'pending',
  contact text,                         -- رقم تواصل اختياري يظهر في التفاصيل
  photo_url text,                       -- رابط صورة الطرمبة في Storage
  featured boolean not null default false,   -- إعلان مميز مدفوع
  featured_until timestamptz,           -- نهاية مدة التمييز (null = بدون نهاية)
  created_at timestamptz not null default now()
);

-- المميزة بتتقرأ أولاً في القائمة والرئيسية
create index stations_featured_idx
  on public.stations (featured, featured_until);

create table public.fuel_status (
  station_id uuid not null references public.stations(id) on delete cascade,
  fuel fuel_type not null,
  status fuel_status_type not null default 'unavailable',
  updated_at timestamptz not null default now(),
  primary key (station_id, fuel)
);

-- إعلانات البانر المنزلق أعلى الرئيسية
create table public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  photo_url text,                       -- رابط صورة الإعلان في Storage
  link text,                            -- وجهة الضغط: رابط أو wa.me
  expires_at timestamptz,               -- نهاية مدة الإعلان (null = بدون نهاية)
  created_at timestamptz not null default now()
);

create index ads_active_idx on public.ads (expires_at, created_at desc);
```

### 2) سياسات RLS المقترحة

```sql
alter table public.profiles enable row level security;
alter table public.stations enable row level security;
alter table public.fuel_status enable row level security;
alter table public.ads enable row level security;

-- دالة مساعدة: هل المستخدم الحالي أدمن؟
create or replace function public.is_admin()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- القراءة العامة للمعتمدة فقط؛ صاحب الطرمبة يشوف طرمبته بأي حالة،
-- والأدمن يشوف الكل (قيد المراجعة والمرفوضة في لوحته)
create policy "approved stations are public" on public.stations
  for select using (
    approval_status = 'approved'
    or owner_id = auth.uid()
    or public.is_admin()
  );
create policy "fuel status of approved stations is public" on public.fuel_status
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.stations s
      where s.id = fuel_status.station_id
        and (s.approval_status = 'approved' or s.owner_id = auth.uid())
    )
  );
create policy "profiles readable by owner or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

-- الطرمبات: الأدمن يدير الكل ويعتمد/يرفض، وصاحب الطرمبة يسجل
-- طرمبته بنفسه (pending حتماً) ويعدّل بيانات طرمبته فقط
create policy "admin manages stations" on public.stations
  for all using (public.is_admin()) with check (public.is_admin());
create policy "owner registers own station pending" on public.stations
  for insert with check (
    owner_id = auth.uid()
    and approval_status = 'pending'
    and featured = false
  );
create policy "owner updates own station" on public.stations
  for update using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and featured = false);
-- ملحوظة: منع الصاحب من اعتماد نفسه أو تمييز نفسه يحتاج trigger
-- يحفظ approval_status/featured/featured_until عند تعديل غير الأدمن،
-- لأن RLS وحدها ما بتقارن القيم القديمة بالجديدة.

-- الحالة: صاحب الطرمبة لطرمبته فقط، أو الأدمن.
-- قراءة الحالة العامة للمعتمدة فقط (عبر join ضمني في الاستعلام)،
-- والصاحب/الأدمن يشوفوا حالة غير المعتمدة في لوحاتهم.
create policy "owner updates own station status" on public.fuel_status
  for update using (
    public.is_admin() or exists (
      select 1 from public.stations s
      where s.id = fuel_status.station_id and s.owner_id = auth.uid()
    )
  );
create policy "admin inserts status rows" on public.fuel_status
  for insert with check (public.is_admin());
-- عند تسجيل الصاحب لطرمبته يحتاج صفّي حالة أوليين:
create policy "owner inserts own status rows" on public.fuel_status
  for insert with check (
    exists (
      select 1 from public.stations s
      where s.id = fuel_status.station_id and s.owner_id = auth.uid()
    )
  );

-- الملفات: الأدمن يدير، والمستخدم يعدل اسمه بس
create policy "admin manages profiles" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- الإعلانات: الزوار يشوفوا النشطة بس، والأدمن يدير الكل
create policy "active ads are public" on public.ads
  for select using (expires_at is null or expires_at > now());
create policy "admin manages ads" on public.ads
  for all using (public.is_admin()) with check (public.is_admin());
```

ملحوظات أمان:
- مفتاح `anon` في الفرونت إند آمن **بس** لأن RLS مفعّلة؛
  مفتاح `service_role` ممنوع يصل الفرونت إند نهائياً.
- إنشاء حسابات أصحاب الطرمبات يتم من لوحة Supabase أو Edge Function
  بصلاحية أدمن، ما من المتصفح مباشرة.
- حدّث `updated_at` بـ trigger أو من الكود عند كل تغيير حالة.
- الصورة والتمييز (`photo_url`/`featured`/`featured_until`) داخل جدول
  `stations` نفسه، فسياسة «الأدمن فقط يدير الطرمبات» بتغطيهم:
  صاحب الطرمبة ما يقدر يميّز نفسه ولا يغيّر صورته إلا عن طريق الأدمن.
- صور الطرمبات الحقيقية في **Supabase Storage**: اعمل bucket اسمه
  `station-photos`، القراءة عامة (public) والرفع/الحذف للأدمن فقط
  بسياسة Storage تعتمد على `is_admin()`، واحفظ الرابط العام في
  `photo_url`. صغّر الصورة في المتصفح قبل الرفع (الكود الحالي بيعمل
  كده أصلاً) عشان التخزين والتحميل يفضلوا خفيفين.
- صور إعلانات البانر بنفس النمط: bucket اسمه `ad-photos`، قراءة
  عامة ورفع/حذف للأدمن فقط، والرابط في `ads.photo_url`. سياسة
  القراءة العامة بتوري الزوار الإعلانات النشطة بس، وسياسة
  «الأدمن يدير الإعلانات» بتخلي الأدمن يشوف المنتهية كمان في لوحته.

### 3) استبدال طبقة البيانات

واجهة `js/data.js` مصممة بنفس أسماء وشكل نتائج Supabase، فالاستبدال
محصور فيها بس، وباقي التطبيق ما بيتغير:

```js
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// getStations:  supabase.from('stations').select('*, fuel_status(*)')
//                 .eq('approval_status', 'approved')
//                 .order('featured', { ascending: false })
// registerStation: insert بـ approval_status='pending' و owner_id=auth.uid()
// setStationApproval: update approval_status (أدمن فقط بـ RLS)
// getActivity:  fuel_status مرتبة بـ updated_at desc مع join للطرمبة
// updateStationMarketing:
//               supabase.from('stations')
//                 .update({ photo_url, featured, featured_until })
//                 .eq('id', stationId)
//               + رفع الصورة لـ Storage bucket station-photos أولاً
// updateFuelStatus: supabase.from('fuel_status')
//                     .update({ status, updated_at: new Date().toISOString() })
//                     .eq('station_id', stationId).eq('fuel', fuel)
// getAds:       supabase.from('ads').select('*')
//                 .order('created_at', { ascending: false })
//                 (RLS بتخفي المنتهي عن الزوار براها)
// addAd/deleteAd: supabase.from('ads').insert({...}) / .delete().eq('id', adId)
//                 + رفع صورة الإعلان لـ Storage bucket ad-photos أولاً
// login:        supabase.auth.signInWithPassword({ email, password })
```

واختيارياً: اشتراك Realtime على جدول `fuel_status` عشان الحالات
تتحدث عند الزوار لحظياً من غير تحديث الصفحة.

## الاختبارات

```bash
npm install jsdom
NODE_PATH=<مجلد node_modules> node tests/daleeli.test.mjs
```

السويت بتغطي: الناف السفلي وترتيبه، إخفاء الدخول، الرئيسية
والبانر والمميزة وآخر التحديثات، البحث والفلاتر والترتيب، تبديل
قائمة/خريطة، التفاصيل والتواصل، تسجيل صاحب الطرمبة وانتظار
الموافقة، تحديث الوقود، موافقة/رفض الأدمن بحوار تأكيد، وإضافة
الأدمن المعتمدة فوراً. الخريطة نفسها (Leaflet) ما بتتختبر في jsdom.

## ملحوظات

- الخريطة والخطوط من CDN؛ لو الشبكة قطعت أول مرة، القائمة بتشتغل
  والخريطة بتظهر لما الشبكة ترجع (الـ Service Worker بيخزنهم بعدها).
- زر «الاتجاهات» بيفتح Google Maps بإحداثيات الطرمبة.
- زر «موقعي الحالي» بيستخدم Geolocation المتصفح بإذن المستخدم.

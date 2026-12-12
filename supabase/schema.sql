-- ============================================================
-- دليلي | Daleeli — مخطط قاعدة البيانات على Supabase
-- الصق الملف ده كامل في: Supabase Dashboard → SQL Editor → Run
-- الملف قابل لإعادة التشغيل (if not exists / drop policy if exists)
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- الأنواع ----------
do $$ begin
  create type public.user_role as enum ('admin', 'owner');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.fuel_type as enum ('petrol', 'diesel');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.fuel_status_type as enum
    ('available', 'crowded', 'long_queue', 'unavailable', 'closed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.approval_status_type as enum ('approved', 'pending', 'rejected');
exception when duplicate_object then null; end $$;

-- ---------- الجداول ----------
-- ملف المستخدم، مرتبط بـ auth.users وبيتعمل تلقائياً عند التسجيل
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text,
  role public.user_role not null default 'owner',
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists email text;

create table if not exists public.stations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  neighborhood text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  owner_id uuid references public.profiles(id) on delete set null,
  approval_status public.approval_status_type not null default 'pending',
  contact text,
  photo_url text,
  featured boolean not null default false,
  featured_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.stations add column if not exists approval_status public.approval_status_type not null default 'pending';
alter table public.stations add column if not exists contact text;
alter table public.stations add column if not exists photo_url text;
alter table public.stations add column if not exists featured boolean not null default false;
alter table public.stations add column if not exists featured_until timestamptz;

create index if not exists stations_featured_idx
  on public.stations (featured, featured_until);
create index if not exists stations_approval_idx
  on public.stations (approval_status);
create index if not exists stations_owner_idx
  on public.stations (owner_id);

-- حالة كل وقود مستقلة، وآخر تحديث مؤكد من صاحب الطرمبة
create table if not exists public.fuel_status (
  station_id uuid not null references public.stations(id) on delete cascade,
  fuel public.fuel_type not null,
  status public.fuel_status_type not null default 'unavailable',
  updated_at timestamptz not null default now(),
  primary key (station_id, fuel)
);

-- إعلانات البانر المنزلق أعلى الرئيسية
create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  photo_url text,
  link text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ads_active_idx
  on public.ads (expires_at, created_at desc);

-- ---------- دوال وتريغرات ----------
-- هل المستخدم الحالي أدمن؟ (security definer عشان ما تلف في RLS)
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- إنشاء profile تلقائياً عند تسجيل مستخدم جديد (owner افتراضياً)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''),
             split_part(new.email, '@', 1),
             'صاحب طرمبة'),
    new.email,
    'owner'
  )
  on conflict (id) do update
    set email = excluded.email,
        name = case when public.profiles.name is null or public.profiles.name = ''
                    then excluded.name else public.profiles.name end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- منع صاحب الطرمبة من اعتماد نفسه أو تمييز نفسه أو نقل الملكية.
-- المسموح له: تعديل بيانات طرمبته، وإرجاع المرفوضة لقيد المراجعة.
create or replace function public.guard_station_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;
  new.owner_id := old.owner_id;
  new.featured := old.featured;
  new.featured_until := old.featured_until;
  if not (old.approval_status = 'rejected' and new.approval_status = 'pending') then
    new.approval_status := old.approval_status;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_station_update on public.stations;
create trigger guard_station_update
  before update on public.stations
  for each row execute function public.guard_station_update();

-- منع المستخدم من ترقية نفسه لأدمن أو تغيير بريده من الفرونت إند
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;
  new.id := old.id;
  new.role := old.role;
  new.email := old.email;
  return new;
end;
$$;

drop trigger if exists guard_profile_update on public.profiles;
create trigger guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- وقت آخر تحديث يتجدد تلقائياً عند كل تغيير حالة
create or replace function public.touch_fuel_status()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists touch_fuel_status on public.fuel_status;
create trigger touch_fuel_status
  before insert or update on public.fuel_status
  for each row execute function public.touch_fuel_status();

-- ---------- تفعيل RLS ----------
alter table public.profiles enable row level security;
alter table public.stations enable row level security;
alter table public.fuel_status enable row level security;
alter table public.ads enable row level security;

-- ---------- سياسات profiles ----------
drop policy if exists "profiles readable by owner or admin" on public.profiles;
create policy "profiles readable by owner or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "user updates own profile" on public.profiles;
create policy "user updates own profile" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "admin manages profiles" on public.profiles;
create policy "admin manages profiles" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- سياسات stations ----------
-- القراءة العامة للمعتمدة فقط؛ الصاحب يشوف طرمبته بأي حالة؛ الأدمن يشوف الكل
drop policy if exists "approved stations are public" on public.stations;
create policy "approved stations are public" on public.stations
  for select using (
    approval_status = 'approved'
    or owner_id = auth.uid()
    or public.is_admin()
  );

-- الأدمن يضيف ويدير ويعتمد ويرفض ويحذف
drop policy if exists "admin manages stations" on public.stations;
create policy "admin manages stations" on public.stations
  for all using (public.is_admin()) with check (public.is_admin());

-- صاحب الطرمبة يسجل طرمبته بنفسه: pending حتماً وبدون تمييز
drop policy if exists "owner registers own station pending" on public.stations;
create policy "owner registers own station pending" on public.stations
  for insert with check (
    owner_id = auth.uid()
    and approval_status = 'pending'
    and featured = false
    and featured_until is null
  );

-- صاحب الطرمبة يعدّل بيانات طرمبته فقط
-- (التريغر بيحفظ الاعتماد والتمييز والملكية من التلاعب)
drop policy if exists "owner updates own station" on public.stations;
create policy "owner updates own station" on public.stations
  for update using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------- سياسات fuel_status ----------
drop policy if exists "fuel status of approved stations is public" on public.fuel_status;
create policy "fuel status of approved stations is public" on public.fuel_status
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.stations s
      where s.id = fuel_status.station_id
        and (s.approval_status = 'approved' or s.owner_id = auth.uid())
    )
  );

drop policy if exists "admin manages fuel status" on public.fuel_status;
create policy "admin manages fuel status" on public.fuel_status
  for all using (public.is_admin()) with check (public.is_admin());

-- صاحب الطرمبة ينشئ صفّي الحالة الأوليين ويحدّث حالة طرمبته فقط
drop policy if exists "owner inserts own status rows" on public.fuel_status;
create policy "owner inserts own status rows" on public.fuel_status
  for insert with check (
    exists (
      select 1 from public.stations s
      where s.id = fuel_status.station_id and s.owner_id = auth.uid()
    )
  );

drop policy if exists "owner updates own station status" on public.fuel_status;
create policy "owner updates own station status" on public.fuel_status
  for update using (
    exists (
      select 1 from public.stations s
      where s.id = fuel_status.station_id and s.owner_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.stations s
      where s.id = fuel_status.station_id and s.owner_id = auth.uid()
    )
  );

-- ---------- سياسات ads ----------
-- الزوار يشوفوا الإعلانات النشطة بس؛ الأدمن يشوف ويدير الكل
drop policy if exists "active ads are public" on public.ads;
create policy "active ads are public" on public.ads
  for select using (
    public.is_admin()
    or expires_at is null
    or expires_at > now()
  );

drop policy if exists "admin manages ads" on public.ads;
create policy "admin manages ads" on public.ads
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Storage: صور الطرمبات والإعلانات ----------
insert into storage.buckets (id, name, public)
values ('station-photos', 'station-photos', true),
       ('ad-photos', 'ad-photos', true)
on conflict (id) do update set public = true;

-- قراءة عامة للصور في الحاويتين
drop policy if exists "station photos are public" on storage.objects;
create policy "station photos are public" on storage.objects
  for select using (bucket_id = 'station-photos');

drop policy if exists "ad photos are public" on storage.objects;
create policy "ad photos are public" on storage.objects
  for select using (bucket_id = 'ad-photos');

-- الأدمن يرفع ويعدّل ويحذف في الحاويتين
drop policy if exists "admin manages station photos" on storage.objects;
create policy "admin manages station photos" on storage.objects
  for all using (bucket_id = 'station-photos' and public.is_admin())
  with check (bucket_id = 'station-photos' and public.is_admin());

drop policy if exists "admin manages ad photos" on storage.objects;
create policy "admin manages ad photos" on storage.objects
  for all using (bucket_id = 'ad-photos' and public.is_admin())
  with check (bucket_id = 'ad-photos' and public.is_admin());

-- صاحب الطرمبة يرفع صورة طرمبته في مجلده الخاص فقط
-- (المسار: <user-id>/<file> — أول مجلد لازم يكون معرّفه)
drop policy if exists "owner uploads own station photo" on storage.objects;
create policy "owner uploads own station photo" on storage.objects
  for insert with check (
    bucket_id = 'station-photos'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "owner updates own station photo" on storage.objects;
create policy "owner updates own station photo" on storage.objects
  for update using (
    bucket_id = 'station-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'station-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "owner deletes own station photo" on storage.objects;
create policy "owner deletes own station photo" on storage.objects
  for delete using (
    bucket_id = 'station-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================
-- بعد تشغيل الملف ده:
-- 1) افتح التطبيق واعمل حسابك من رابط الدخول المخفي #/login
--    (إنشاء حساب جديد ببريدك وكلمة مرور).
-- 2) ارجع هنا في SQL Editor وشغّل السطر ده بعد تغيير البريد
--    لبريدك، عشان حسابك يبقى أدمن:
--
-- update public.profiles set role = 'admin'
-- where email = 'YOUR-EMAIL@example.com';
--
-- 3) سجل دخول من جديد في التطبيق، وحتلقى لوحة الأدمن.
-- ============================================================

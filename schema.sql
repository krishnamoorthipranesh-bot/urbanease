-- UrbanEase secure Supabase schema
-- Safe to re-run. Create a staff account in Supabase Auth, then insert its UUID
-- into public.staff_users using the SQL Editor. Never expose service_role keys.

create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create table if not exists public.staff_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique default ('UE-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  category text not null check (char_length(category) between 2 and 80),
  priority text not null default 'Normal' check (priority in ('Normal','High','Urgent')),
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 5 and 2000),
  location text not null check (char_length(location) between 2 and 300),
  ward text, landmark text, contact_phone text, reporter_email text,
  resolution_note text, resolution_image_urls text[] not null default '{}', resolved_at timestamptz,
  image_urls text[] not null default '{}',
  status text not null default 'submitted' check (status in ('submitted','in_progress','resolved','rejected')),
  staff_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.volunteers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) between 5 and 254),
  area text, message text,
  created_at timestamptz not null default now()
);
create table if not exists public.complaint_tracking (
  reference_code text primary key, category text not null, title text not null,
  description text not null, location text not null,
  status text not null check (status in ('submitted','in_progress','resolved','rejected')),
  created_at timestamptz not null, updated_at timestamptz not null, staff_note text,
  resolution_note text, resolution_image_urls text[] not null default '{}', resolved_at timestamptz
);

create or replace function private.is_staff()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.staff_users s where s.user_id=(select auth.uid())); $$;
revoke all on function private.is_staff() from public, anon;
grant execute on function private.is_staff() to authenticated;

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at=now(); return new; end; $$;
revoke all on function private.touch_updated_at() from public, anon, authenticated;

create or replace function private.sync_complaint_tracking()
returns trigger language plpgsql set search_path = ''
as $$
begin
 insert into public.complaint_tracking
 (reference_code,category,title,description,location,status,created_at,updated_at,staff_note,resolution_note,resolution_image_urls,resolved_at)
 values (new.reference_code,new.category,new.title,new.description,new.location,new.status,new.created_at,new.updated_at,new.staff_note,new.resolution_note,new.resolution_image_urls,new.resolved_at)
 on conflict (reference_code) do update set category=excluded.category,title=excluded.title,
 description=excluded.description,location=excluded.location,status=excluded.status,
 updated_at=excluded.updated_at,staff_note=excluded.staff_note,
 resolution_note=excluded.resolution_note,resolution_image_urls=excluded.resolution_image_urls,resolved_at=excluded.resolved_at;
 return new;
end;
$$;
revoke all on function private.sync_complaint_tracking() from public, anon, authenticated;

drop trigger if exists complaints_touch_updated_at on public.complaints;
create trigger complaints_touch_updated_at before update on public.complaints
for each row execute function private.touch_updated_at();
drop trigger if exists complaints_sync_tracking on public.complaints;
create trigger complaints_sync_tracking after insert or update on public.complaints
for each row execute function private.sync_complaint_tracking();

alter table public.staff_users enable row level security;
alter table public.complaints enable row level security;
alter table public.volunteers enable row level security;
alter table public.complaint_tracking enable row level security;

drop policy if exists "public can submit complaints" on public.complaints;
drop policy if exists "public can track by reference" on public.complaints;
drop policy if exists "staff can manage complaints" on public.complaints;
drop policy if exists "staff can read complaints" on public.complaints;
drop policy if exists "staff can update complaints" on public.complaints;
drop policy if exists "public can register volunteer" on public.volunteers;
drop policy if exists "staff can view volunteers" on public.volunteers;
drop policy if exists "staff can read staff list" on public.staff_users;
drop policy if exists "public can read tracking records" on public.complaint_tracking;
drop policy if exists "staff can read tracking table" on public.complaint_tracking;

create policy "public can submit complaints" on public.complaints
for insert to anon, authenticated with check (
 status='submitted' and staff_note is null and reporter_email is not null
 and reporter_email ~* '^[A-Z0-9._%+%-]+@[A-Z0-9.-]+\\.[A-Z]{2,}
create policy "staff can read complaints" on public.complaints
for select to authenticated using ((select private.is_staff()));
create policy "staff can update complaints" on public.complaints
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "public can register volunteer" on public.volunteers
for insert to anon, authenticated with check (true);
create policy "staff can view volunteers" on public.volunteers
for select to authenticated using ((select private.is_staff()));
create policy "staff can read staff list" on public.staff_users
for select to authenticated using (user_id=(select auth.uid()));
create policy "staff can read tracking table" on public.complaint_tracking
for select to authenticated using ((select private.is_staff()));

grant insert on public.complaints to anon, authenticated;
grant select, update on public.complaints to authenticated;
grant insert on public.volunteers to anon, authenticated;
grant select on public.volunteers to authenticated;
grant select on public.staff_users to authenticated;
grant select on public.complaint_tracking to authenticated;
revoke all on public.complaint_tracking from anon;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('complaint-images','complaint-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,
allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "public upload complaint photos" on storage.objects;
drop policy if exists "public read complaint photos" on storage.objects;
drop policy if exists "complaint photo uploads" on storage.objects;
create policy "complaint photo uploads" on storage.objects
for insert to anon, authenticated with check (bucket_id='complaint-images');

-- Staff bootstrap (run after creating the staff user in Authentication):
-- insert into public.staff_users(user_id) values ('AUTH_USER_UUID');

-- Public tracking is intentionally limited to one high-entropy reference-code lookup.
drop function if exists public.track_complaint(text);
create function public.track_complaint(p_reference_code text)
returns table (
 reference_code text, category text, title text, description text, location text,
 status text, created_at timestamptz, updated_at timestamptz, staff_note text,
 resolution_note text, resolution_image_urls text[], resolved_at timestamptz
)
language sql stable security definer
set search_path = ''
as $
 select c.reference_code,c.category,c.title,c.description,c.location,c.status,
        c.created_at,c.updated_at,c.staff_note,c.resolution_note,c.resolution_image_urls,c.resolved_at
 from public.complaints c
 where c.reference_code=upper(trim(p_reference_code))
 limit 1;
$;
revoke all on function public.track_complaint(text) from public;
grant execute on function public.track_complaint(text) to anon, authenticated;

);
create policy "staff can read complaints" on public.complaints
for select to authenticated using ((select private.is_staff()));
create policy "staff can update complaints" on public.complaints
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "public can register volunteer" on public.volunteers
for insert to anon, authenticated with check (true);
create policy "staff can view volunteers" on public.volunteers
for select to authenticated using ((select private.is_staff()));
create policy "staff can read staff list" on public.staff_users
for select to authenticated using (user_id=(select auth.uid()));
create policy "staff can read tracking table" on public.complaint_tracking
for select to authenticated using ((select private.is_staff()));

grant insert on public.complaints to anon, authenticated;
grant select, update on public.complaints to authenticated;
grant insert on public.volunteers to anon, authenticated;
grant select on public.volunteers to authenticated;
grant select on public.staff_users to authenticated;
grant select on public.complaint_tracking to authenticated;
revoke all on public.complaint_tracking from anon;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('complaint-images','complaint-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,
allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "public upload complaint photos" on storage.objects;
drop policy if exists "public read complaint photos" on storage.objects;
drop policy if exists "complaint photo uploads" on storage.objects;
create policy "complaint photo uploads" on storage.objects
for insert to anon, authenticated with check (bucket_id='complaint-images');

-- Staff bootstrap (run after creating the staff user in Authentication):
-- insert into public.staff_users(user_id) values ('AUTH_USER_UUID');

-- Public tracking is intentionally limited to one high-entropy reference-code lookup.
create or replace function public.track_complaint(p_reference_code text)
returns table (
 reference_code text, category text, title text, description text, location text,
 status text, created_at timestamptz, updated_at timestamptz, staff_note text
)
language sql stable security definer
set search_path = ''
as $$
 select c.reference_code,c.category,c.title,c.description,c.location,c.status,
        c.created_at,c.updated_at,c.staff_note
 from public.complaints c
 where c.reference_code=upper(trim(p_reference_code))
 limit 1;
$$;
revoke all on function public.track_complaint(text) from public;
grant execute on function public.track_complaint(text) to anon, authenticated;

-- Run in Supabase SQL Editor. Create a private staff account in Supabase Auth,
-- then add its UUID to staff_users. Never expose the service_role key in the browser.
create extension if not exists pgcrypto;

create table if not exists public.staff_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique default ('UE-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  category text not null,
  priority text not null default 'Normal' check (priority in ('Normal','High','Urgent')),
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 5 and 2000),
  location text not null,
  ward text,
  landmark text,
  contact_phone text,
  image_urls text[] not null default '{}',
  status text not null default 'submitted' check (status in ('submitted','in_progress','resolved','rejected')),
  staff_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.volunteers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  area text,
  message text,
  created_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean language sql stable security definer
set search_path = public
as $$ select exists(select 1 from public.staff_users where user_id = auth.uid()); $$;

alter table public.complaints enable row level security;
alter table public.volunteers enable row level security;
alter table public.staff_users enable row level security;

create policy "public can submit complaints"
on public.complaints for insert to anon, authenticated
with check (status = 'submitted');

create policy "public can track by reference"
on public.complaints for select to anon, authenticated
using (true);

create policy "staff can manage complaints"
on public.complaints for all to authenticated
using (public.is_staff()) with check (public.is_staff());

create policy "public can register volunteer"
on public.volunteers for insert to anon, authenticated
with check (true);

create policy "staff can view volunteers"
on public.volunteers for select to authenticated
using (public.is_staff());

create policy "staff can read staff list"
on public.staff_users for select to authenticated
using (user_id = auth.uid());

-- Create storage bucket for report photos. Public read is required by this
-- starter's public photo URLs; use private storage + signed URLs for sensitive deployments.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('complaint-images','complaint-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "public upload complaint photos"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'complaint-images');

create policy "public read complaint photos"
on storage.objects for select to anon, authenticated
using (bucket_id = 'complaint-images');

-- After creating your staff user in Supabase Authentication, run:
-- insert into public.staff_users(user_id) values ('PASTE_AUTH_USER_UUID_HERE');
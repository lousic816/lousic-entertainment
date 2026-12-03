-- LOUSIC ENTERTAINMENT: run this entire script in Supabase SQL Editor.
-- It creates public music/news tables and an admin-only write policy.
-- The media bucket is public for playback; uploads/deletes are admin-only.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_lousic_admin()
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_lousic_admin() from public;
grant execute on function public.is_lousic_admin() to anon, authenticated;

create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null,
  audio_path text not null,
  cover_path text,
  spotify_url text,
  youtube_url text,
  audiomack_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  image_path text,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.songs enable row level security;
alter table public.news enable row level security;

drop policy if exists "Admins can read admin list" on public.admin_users;
create policy "Admins can read admin list" on public.admin_users
for select to authenticated using (public.is_lousic_admin());

drop policy if exists "Anyone can read songs" on public.songs;
create policy "Anyone can read songs" on public.songs
for select to anon, authenticated using (true);

drop policy if exists "Admins can insert songs" on public.songs;
create policy "Admins can insert songs" on public.songs
for insert to authenticated with check (public.is_lousic_admin());

drop policy if exists "Admins can delete songs" on public.songs;
create policy "Admins can delete songs" on public.songs
for delete to authenticated using (public.is_lousic_admin());

drop policy if exists "Anyone can read news" on public.news;
create policy "Anyone can read news" on public.news
for select to anon, authenticated using (true);

drop policy if exists "Admins can insert news" on public.news;
create policy "Admins can insert news" on public.news
for insert to authenticated with check (public.is_lousic_admin());

drop policy if exists "Admins can delete news" on public.news;
create policy "Admins can delete news" on public.news
for delete to authenticated using (public.is_lousic_admin());

insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', true, 31457280)
on conflict (id) do update set public = true, file_size_limit = 31457280;

drop policy if exists "Public can view Lousic media" on storage.objects;
create policy "Public can view Lousic media" on storage.objects
for select to anon, authenticated using (bucket_id = 'media');

drop policy if exists "Admins can upload Lousic media" on storage.objects;
create policy "Admins can upload Lousic media" on storage.objects
for insert to authenticated with check (bucket_id = 'media' and public.is_lousic_admin());

drop policy if exists "Admins can delete Lousic media" on storage.objects;
create policy "Admins can delete Lousic media" on storage.objects
for delete to authenticated using (bucket_id = 'media' and public.is_lousic_admin());

-- After you create/confirm your admin account in Supabase Authentication,
-- run this separately, replacing the email with your own account email:
-- insert into public.admin_users (user_id)
-- select id from auth.users where email = 'YOUR-ADMIN-EMAIL'
-- on conflict (user_id) do nothing;

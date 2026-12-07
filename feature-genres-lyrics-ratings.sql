-- LOUSIC ENTERTAINMENT
-- Genres, lyrics and visitor song ratings

-- Add genre and lyrics to existing songs.
alter table public.songs
  add column if not exists genre text,
  add column if not exists lyrics text;

-- Create visitor ratings.
create table if not exists public.song_ratings (
  id uuid primary key default gen_random_uuid(),

  song_id uuid not null
    references public.songs(id)
    on delete cascade,

  visitor_id text not null
    check (char_length(visitor_id) between 1 and 100),

  rating integer not null
    check (rating between 1 and 5),

  created_at timestamptz not null default now(),

  updated_at timestamptz not null default now(),

  constraint song_ratings_one_per_visitor
    unique (song_id, visitor_id)
);

-- Enable row-level security.
alter table public.song_ratings
  enable row level security;

-- Visitors can read ratings.
drop policy if exists "Public can read song ratings"
  on public.song_ratings;

create policy "Public can read song ratings"
  on public.song_ratings
  for select
  to anon, authenticated
  using (true);

-- Visitors can submit ratings.
drop policy if exists "Public can submit song ratings"
  on public.song_ratings;

create policy "Public can submit song ratings"
  on public.song_ratings
  for insert
  to anon, authenticated
  with check (rating between 1 and 5);

-- Visitors can update their browser's rating record.
drop policy if exists "Public can update song ratings"
  on public.song_ratings;

create policy "Public can update song ratings"
  on public.song_ratings
  for update
  to anon, authenticated
  using (true)
  with check (rating between 1 and 5);

-- Allow public visitors to read and submit ratings.
grant select, insert, update
  on public.song_ratings
  to anon, authenticated;

-- Keep the table available to the admin account too.
grant all
  on public.song_ratings
  to service_role;

-- Refresh Supabase API schema.
notify pgrst, 'reload schema';

-- Automatic artist profiles and song links for Lousic Entertainment.
-- Safe to run once in the Supabase SQL Editor. Existing profile text and images are preserved.

create or replace function public.sync_song_artist_profile()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  clean_artist text;
  profile_id bigint;
begin
  clean_artist := nullif(btrim(new.artist), '');

  if clean_artist is null then
    return new;
  end if;

  -- Keep this limited to the authorised Lousic admin upload/edit workflow.
  if not public.is_lousic_admin() then
    return new;
  end if;

  insert into public.artist_profiles (artist_name, biography, active)
  values (clean_artist, '', true)
  on conflict (artist_name) do nothing;

  select id into profile_id
  from public.artist_profiles
  where artist_name = clean_artist
  limit 1;

  if profile_id is null then
    return new;
  end if;

  -- If a song's credited artist changed, remove only its outdated association.
  delete from public.artist_profile_songs aps
  using public.artist_profiles ap
  where aps.artist_profile_id = ap.id
    and aps.song_id = new.id
    and ap.artist_name <> clean_artist;

  insert into public.artist_profile_songs (artist_profile_id, song_id)
  values (profile_id, new.id)
  on conflict (artist_profile_id, song_id) do nothing;

  return new;
end;
$$;

drop trigger if exists songs_sync_artist_profile on public.songs;
create trigger songs_sync_artist_profile
after insert or update of artist on public.songs
for each row
execute function public.sync_song_artist_profile();

-- Backfill every existing song, including unpublished/scheduled catalogue entries.
insert into public.artist_profiles (artist_name, biography, active)
select distinct btrim(artist), '', true
from public.songs
where nullif(btrim(artist), '') is not null
on conflict (artist_name) do nothing;

insert into public.artist_profile_songs (artist_profile_id, song_id)
select ap.id, s.id
from public.songs s
join public.artist_profiles ap
  on ap.artist_name = btrim(s.artist)
where nullif(btrim(s.artist), '') is not null
on conflict (artist_profile_id, song_id) do nothing;

notify pgrst, 'reload schema';

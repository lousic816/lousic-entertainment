-- Lousic Entertainment: treat X, FT, FEAT and FEATURING as artist separators.
-- Safe to rerun. Existing songs and audio files are never duplicated or deleted.

create or replace function public.sync_song_artist_profile()
returns trigger
language plpgsql
set search_path = public
as $function$
declare
  clean_artist text;
  old_artist text;
  profile_id bigint;
begin
  clean_artist := nullif(btrim(regexp_replace(
    new.artist,
    '(?i)\s+(x|ft\.?|feat\.?|featuring)\s+.*$',
    ''
  )), '');

  if clean_artist is null then
    return new;
  end if;

  if not public.is_lousic_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    old_artist := nullif(btrim(regexp_replace(
      old.artist,
      '(?i)\s+(x|ft\.?|feat\.?|featuring)\s+.*$',
      ''
    )), '');
    if old_artist is distinct from clean_artist then
      delete from public.artist_profile_songs aps
      using public.artist_profiles ap
      where aps.artist_profile_id = ap.id
        and aps.song_id = new.id
        and lower(btrim(ap.artist_name)) = lower(old_artist);
    end if;
  end if;

  insert into public.artist_profiles (artist_name, biography, active)
  values (clean_artist, '', true)
  on conflict (artist_name) do update set active = true;

  select id into profile_id
  from public.artist_profiles
  where lower(btrim(artist_name)) = lower(clean_artist)
  order by active desc, id
  limit 1;

  if profile_id is not null then
    insert into public.artist_profile_songs (artist_profile_id, song_id)
    values (profile_id, new.id)
    on conflict (artist_profile_id, song_id) do nothing;
  end if;

  return new;
end;
$function$;

-- Create individual profiles for every name in existing artist credits.
with split_names as (
  select distinct on (lower(btrim(credit_name)))
    btrim(credit_name) as artist_name
  from public.songs s
  cross join lateral regexp_split_to_table(
    coalesce(s.artist, ''),
    '(?i)\s+(x|ft\.?|feat\.?|featuring)\s+'
  ) as credit_name
  where btrim(credit_name) <> ''
  order by lower(btrim(credit_name)), btrim(credit_name)
)
insert into public.artist_profiles (artist_name, biography, active)
select artist_name, '', true
from split_names
on conflict (artist_name) do update set active = true;

-- Link every individual credited artist to the existing song.
with split_names as (
  select distinct
    s.id as song_id,
    btrim(credit_name) as artist_name
  from public.songs s
  cross join lateral regexp_split_to_table(
    coalesce(s.artist, ''),
    '(?i)\s+(x|ft\.?|feat\.?|featuring)\s+'
  ) as credit_name
  where btrim(credit_name) <> ''
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select ap.id, sn.song_id
from split_names sn
join public.artist_profiles ap
  on lower(btrim(ap.artist_name)) = lower(sn.artist_name)
on conflict (artist_profile_id, song_id) do nothing;

-- Hide legacy combined-name profiles from the artist directory and admin picker.
-- Their old links are retained for audit/history; no artist/song records are deleted.
update public.artist_profiles
set active = false
where artist_name ~* '\s+(x|ft\.?|feat\.?|featuring)\s+';

-- Lousic Entertainment: preserve featured artist links and backfill credited artists.
-- Safe to run more than once. Existing song/audio records are not duplicated.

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
  clean_artist := nullif(btrim(regexp_replace(new.artist, '(?i)\m(featuring|feat|ft)\M\.?\s*.*$', '')), '');

  if clean_artist is null then
    return new;
  end if;

  if not public.is_lousic_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    old_artist := nullif(btrim(regexp_replace(old.artist, '(?i)\m(featuring|feat|ft)\M\.?\s*.*$', '')), '');
    if old_artist is distinct from clean_artist then
      delete from public.artist_profile_songs aps
      using public.artist_profiles ap
      where aps.artist_profile_id = ap.id
        and aps.song_id = new.id
        and ap.artist_name = old_artist;
    end if;
  end if;

  insert into public.artist_profiles (artist_name, biography, active)
  values (clean_artist, '', true)
  on conflict (artist_name) do nothing;

  select id into profile_id
  from public.artist_profiles
  where artist_name = clean_artist
  limit 1;

  if profile_id is not null then
    insert into public.artist_profile_songs (artist_profile_id, song_id)
    values (profile_id, new.id)
    on conflict (artist_profile_id, song_id) do nothing;
  end if;

  return new;
end;
$function$;

-- Add the primary artist association where an exact existing profile is available.
with primary_credits as (
  select
    s.id as song_id,
    btrim(regexp_replace(s.artist, '(?i)\m(featuring|feat|ft)\M\.?\s*.*$', '')) as primary_name
  from public.songs s
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select ap.id, pc.song_id
from primary_credits pc
join public.artist_profiles ap
  on lower(btrim(ap.artist_name)) = lower(pc.primary_name)
on conflict (artist_profile_id, song_id) do nothing;

-- Match names after ft/feat/featuring in either the artist credit or song title.
-- Profile names are matched as whole words/phrases, not partial substrings.
with credit_sources as (
  select s.id as song_id, s.artist as credit_text from public.songs s
  union all
  select s.id as song_id, s.title as credit_text from public.songs s
),
featured_suffixes as (
  select
    cs.song_id,
    (regexp_match(cs.credit_text, '(?i)\m(featuring|feat|ft)\M\.?\s*(.*)$'))[2] as suffix
  from credit_sources cs
),
matches as (
  select distinct fs.song_id, ap.id as artist_profile_id
  from featured_suffixes fs
  join public.artist_profiles ap on fs.suffix is not null
  cross join lateral (
    select strpos(lower(fs.suffix), lower(btrim(ap.artist_name))) as name_pos
  ) pos
  where btrim(ap.artist_name) <> ''
    and pos.name_pos > 0
    and (
      pos.name_pos = 1
      or substring(lower(fs.suffix) from pos.name_pos - 1 for 1) !~ '[[:alnum:]]'
    )
    and (
      pos.name_pos + char_length(btrim(ap.artist_name)) > char_length(fs.suffix)
      or substring(lower(fs.suffix) from pos.name_pos + char_length(btrim(ap.artist_name)) for 1) !~ '[[:alnum:]]'
    )
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select artist_profile_id, song_id
from matches
on conflict (artist_profile_id, song_id) do nothing;
, '')), '');

  if clean_artist is null then
    return new;
  end if;

  if not public.is_lousic_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    old_artist := nullif(btrim(old.artist), '');
    if old_artist is distinct from clean_artist then
      delete from public.artist_profile_songs aps
      using public.artist_profiles ap
      where aps.artist_profile_id = ap.id
        and aps.song_id = new.id
        and ap.artist_name = old_artist;
    end if;
  end if;

  insert into public.artist_profiles (artist_name, biography, active)
  values (clean_artist, '', true)
  on conflict (artist_name) do nothing;

  select id into profile_id
  from public.artist_profiles
  where artist_name = clean_artist
  limit 1;

  if profile_id is not null then
    insert into public.artist_profile_songs (artist_profile_id, song_id)
    values (profile_id, new.id)
    on conflict (artist_profile_id, song_id) do nothing;
  end if;

  return new;
end;
$function$;

-- Add the primary artist association where an exact existing profile is available.
with primary_credits as (
  select
    s.id as song_id,
    btrim(regexp_replace(s.artist, '(?i)\m(featuring|feat|ft)\M\.?\s*.*$', '')) as primary_name
  from public.songs s
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select ap.id, pc.song_id
from primary_credits pc
join public.artist_profiles ap
  on lower(btrim(ap.artist_name)) = lower(pc.primary_name)
on conflict (artist_profile_id, song_id) do nothing;

-- Match names after ft/feat/featuring in either the artist credit or song title.
-- Profile names are matched as whole words/phrases, not partial substrings.
with credit_sources as (
  select s.id as song_id, s.artist as credit_text from public.songs s
  union all
  select s.id as song_id, s.title as credit_text from public.songs s
),
featured_suffixes as (
  select
    cs.song_id,
    (regexp_match(cs.credit_text, '(?i)\m(featuring|feat|ft)\M\.?\s*(.*)$'))[2] as suffix
  from credit_sources cs
),
matches as (
  select distinct fs.song_id, ap.id as artist_profile_id
  from featured_suffixes fs
  join public.artist_profiles ap on fs.suffix is not null
  cross join lateral (
    select strpos(lower(fs.suffix), lower(btrim(ap.artist_name))) as name_pos
  ) pos
  where btrim(ap.artist_name) <> ''
    and pos.name_pos > 0
    and (
      pos.name_pos = 1
      or substring(lower(fs.suffix) from pos.name_pos - 1 for 1) !~ '[[:alnum:]]'
    )
    and (
      pos.name_pos + char_length(btrim(ap.artist_name)) > char_length(fs.suffix)
      or substring(lower(fs.suffix) from pos.name_pos + char_length(btrim(ap.artist_name)) for 1) !~ '[[:alnum:]]'
    )
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select artist_profile_id, song_id
from matches
on conflict (artist_profile_id, song_id) do nothing;
, '')), '');
    if old_artist is distinct from clean_artist then
      delete from public.artist_profile_songs aps
      using public.artist_profiles ap
      where aps.artist_profile_id = ap.id
        and aps.song_id = new.id
        and ap.artist_name = old_artist;
    end if;
  end if;

  insert into public.artist_profiles (artist_name, biography, active)
  values (clean_artist, '', true)
  on conflict (artist_name) do nothing;

  select id into profile_id
  from public.artist_profiles
  where artist_name = clean_artist
  limit 1;

  if profile_id is not null then
    insert into public.artist_profile_songs (artist_profile_id, song_id)
    values (profile_id, new.id)
    on conflict (artist_profile_id, song_id) do nothing;
  end if;

  return new;
end;
$function$;

-- Add the primary artist association where an exact existing profile is available.
with primary_credits as (
  select
    s.id as song_id,
    btrim(regexp_replace(s.artist, '(?i)\m(featuring|feat|ft)\M\.?\s*.*$', '')) as primary_name
  from public.songs s
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select ap.id, pc.song_id
from primary_credits pc
join public.artist_profiles ap
  on lower(btrim(ap.artist_name)) = lower(pc.primary_name)
on conflict (artist_profile_id, song_id) do nothing;

-- Match names after ft/feat/featuring in either the artist credit or song title.
-- Profile names are matched as whole words/phrases, not partial substrings.
with credit_sources as (
  select s.id as song_id, s.artist as credit_text from public.songs s
  union all
  select s.id as song_id, s.title as credit_text from public.songs s
),
featured_suffixes as (
  select
    cs.song_id,
    (regexp_match(cs.credit_text, '(?i)\m(featuring|feat|ft)\M\.?\s*(.*)$'))[2] as suffix
  from credit_sources cs
),
matches as (
  select distinct fs.song_id, ap.id as artist_profile_id
  from featured_suffixes fs
  join public.artist_profiles ap on fs.suffix is not null
  cross join lateral (
    select strpos(lower(fs.suffix), lower(btrim(ap.artist_name))) as name_pos
  ) pos
  where btrim(ap.artist_name) <> ''
    and pos.name_pos > 0
    and (
      pos.name_pos = 1
      or substring(lower(fs.suffix) from pos.name_pos - 1 for 1) !~ '[[:alnum:]]'
    )
    and (
      pos.name_pos + char_length(btrim(ap.artist_name)) > char_length(fs.suffix)
      or substring(lower(fs.suffix) from pos.name_pos + char_length(btrim(ap.artist_name)) for 1) !~ '[[:alnum:]]'
    )
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select artist_profile_id, song_id
from matches
on conflict (artist_profile_id, song_id) do nothing;
, '')), '');

  if clean_artist is null then
    return new;
  end if;

  if not public.is_lousic_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    old_artist := nullif(btrim(old.artist), '');
    if old_artist is distinct from clean_artist then
      delete from public.artist_profile_songs aps
      using public.artist_profiles ap
      where aps.artist_profile_id = ap.id
        and aps.song_id = new.id
        and ap.artist_name = old_artist;
    end if;
  end if;

  insert into public.artist_profiles (artist_name, biography, active)
  values (clean_artist, '', true)
  on conflict (artist_name) do nothing;

  select id into profile_id
  from public.artist_profiles
  where artist_name = clean_artist
  limit 1;

  if profile_id is not null then
    insert into public.artist_profile_songs (artist_profile_id, song_id)
    values (profile_id, new.id)
    on conflict (artist_profile_id, song_id) do nothing;
  end if;

  return new;
end;
$function$;

-- Add the primary artist association where an exact existing profile is available.
with primary_credits as (
  select
    s.id as song_id,
    btrim(regexp_replace(s.artist, '(?i)\m(featuring|feat|ft)\M\.?\s*.*$', '')) as primary_name
  from public.songs s
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select ap.id, pc.song_id
from primary_credits pc
join public.artist_profiles ap
  on lower(btrim(ap.artist_name)) = lower(pc.primary_name)
on conflict (artist_profile_id, song_id) do nothing;

-- Match names after ft/feat/featuring in either the artist credit or song title.
-- Profile names are matched as whole words/phrases, not partial substrings.
with credit_sources as (
  select s.id as song_id, s.artist as credit_text from public.songs s
  union all
  select s.id as song_id, s.title as credit_text from public.songs s
),
featured_suffixes as (
  select
    cs.song_id,
    (regexp_match(cs.credit_text, '(?i)\m(featuring|feat|ft)\M\.?\s*(.*)$'))[2] as suffix
  from credit_sources cs
),
matches as (
  select distinct fs.song_id, ap.id as artist_profile_id
  from featured_suffixes fs
  join public.artist_profiles ap on fs.suffix is not null
  cross join lateral (
    select strpos(lower(fs.suffix), lower(btrim(ap.artist_name))) as name_pos
  ) pos
  where btrim(ap.artist_name) <> ''
    and pos.name_pos > 0
    and (
      pos.name_pos = 1
      or substring(lower(fs.suffix) from pos.name_pos - 1 for 1) !~ '[[:alnum:]]'
    )
    and (
      pos.name_pos + char_length(btrim(ap.artist_name)) > char_length(fs.suffix)
      or substring(lower(fs.suffix) from pos.name_pos + char_length(btrim(ap.artist_name)) for 1) !~ '[[:alnum:]]'
    )
)
insert into public.artist_profile_songs (artist_profile_id, song_id)
select artist_profile_id, song_id
from matches
on conflict (artist_profile_id, song_id) do nothing;

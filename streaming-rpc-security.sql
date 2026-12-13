-- Keep SECURITY DEFINER implementation functions outside the exposed public API schema.
create schema if not exists lousic_private;
revoke all on schema lousic_private from public;
grant usage on schema lousic_private to anon, authenticated;

create or replace function lousic_private.get_weekly_song_charts_impl()
returns table (
  song_id bigint,
  title text,
  artist text,
  genre text,
  cover_url text,
  weekly_streams bigint,
  total_streams bigint,
  chart_position bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_week_start date;
begin
  v_week_start :=
    (date_trunc('week', (timezone('Africa/Blantyre', now())::date + 1)::timestamp)::date - 1);

  return query
  with weekly as (
    select s.id, s.title, s.artist, s.genre, s.cover_url,
      count(e.id)::bigint as weekly_streams,
      coalesce(s.stream_count, 0)::bigint as total_streams
    from public.songs s
    join public.song_stream_events e on e.song_id = s.id
    where s.published = true
      and e.streamed_at >= (v_week_start::timestamp at time zone 'Africa/Blantyre')
      and e.streamed_at <= now()
    group by s.id, s.title, s.artist, s.genre, s.cover_url, s.stream_count
  )
  select w.id, w.title, w.artist, w.genre, w.cover_url,
    w.weekly_streams, w.total_streams,
    row_number() over (order by w.weekly_streams desc, w.total_streams desc, w.title)::bigint
  from weekly w
  order by w.weekly_streams desc, w.total_streams desc, w.title
  limit 50;
end;
$$;

create or replace function lousic_private.cast_song_fan_vote_impl(p_song_id bigint, p_voter_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_start date;
  v_inserted integer;
begin
  if p_song_id is null or p_voter_id is null then return false; end if;
  if not exists (select 1 from public.songs where id=p_song_id and published=true) then return false; end if;
  v_week_start :=
    (date_trunc('week', (timezone('Africa/Blantyre', now())::date + 1)::timestamp)::date - 1);
  insert into public.song_fan_votes(song_id,voter_id,week_start)
  values(p_song_id,p_voter_id,v_week_start)
  on conflict(voter_id,week_start) do nothing;
  get diagnostics v_inserted = row_count;
  return v_inserted=1;
end;
$$;

create or replace function lousic_private.get_weekly_fan_votes_impl()
returns table(song_id bigint,title text,artist text,vote_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_week_start date;
begin
  v_week_start :=
    (date_trunc('week', (timezone('Africa/Blantyre', now())::date + 1)::timestamp)::date - 1);
  return query
  select v.song_id,s.title,s.artist,count(*)::bigint
  from public.song_fan_votes v
  join public.songs s on s.id=v.song_id
  where v.week_start=v_week_start and s.published=true
  group by v.song_id,s.title,s.artist
  order by count(*) desc,s.title
  limit 10;
end;
$$;

revoke all on function lousic_private.get_weekly_song_charts_impl() from public;
revoke all on function lousic_private.cast_song_fan_vote_impl(bigint,uuid) from public;
revoke all on function lousic_private.get_weekly_fan_votes_impl() from public;
grant execute on function lousic_private.get_weekly_song_charts_impl() to anon,authenticated;
grant execute on function lousic_private.cast_song_fan_vote_impl(bigint,uuid) to anon,authenticated;
grant execute on function lousic_private.get_weekly_fan_votes_impl() to anon,authenticated;

create or replace function public.get_weekly_song_charts()
returns table (
  song_id bigint,title text,artist text,genre text,cover_url text,
  weekly_streams bigint,total_streams bigint,chart_position bigint
)
language sql
stable
security invoker
set search_path = ''
as $$ select * from lousic_private.get_weekly_song_charts_impl(); $$;

create or replace function public.cast_song_fan_vote(p_song_id bigint,p_voter_id uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$ select lousic_private.cast_song_fan_vote_impl(p_song_id,p_voter_id); $$;

create or replace function public.get_weekly_fan_votes()
returns table(song_id bigint,title text,artist text,vote_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$ select * from lousic_private.get_weekly_fan_votes_impl(); $$;

revoke all on function public.get_weekly_song_charts() from public;
revoke all on function public.cast_song_fan_vote(bigint,uuid) from public;
revoke all on function public.get_weekly_fan_votes() from public;
grant execute on function public.get_weekly_song_charts() to anon,authenticated;
grant execute on function public.cast_song_fan_vote(bigint,uuid) to anon,authenticated;
grant execute on function public.get_weekly_fan_votes() to anon,authenticated;

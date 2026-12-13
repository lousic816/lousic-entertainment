-- LOUSIC SECURITY REVIEW (READ ONLY)
-- This script does not change policies or data.
-- Run in Supabase SQL Editor and inspect the results before applying
-- any further security changes.

-- 1. Check whether Row Level Security is enabled and forced.
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- 2. Review policies for Lousic application tables and storage.
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where (schemaname = 'public' and tablename in (
  'songs','news','admin_users','song_ratings','music_submissions',
  'upcoming_releases','artist_of_week','albums','album_tracks',
  'artist_profiles','homepage_sections'
))
or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;

-- 3. Review grants on application tables.
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in (
    'songs','news','admin_users','song_ratings','music_submissions',
    'upcoming_releases','artist_of_week','albums','album_tracks',
    'artist_profiles','homepage_sections'
  )
order by table_name, grantee, privilege_type;

-- 4. Review functions callable by public roles.
select routine_schema, routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in (
    'is_lousic_admin','increment_song_stream',
    'increment_song_download','increment_news_view'
  )
order by routine_name, grantee;

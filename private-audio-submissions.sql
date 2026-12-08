
-- LOUSIC: PRIVATE AUDIO SUBMISSION STORAGE
-- Run once in Supabase SQL Editor.

alter table public.music_submissions
  alter column demo_url drop not null,
  add column if not exists audio_path text,
  add column if not exists cover_path text;

drop policy if exists "Visitors can submit music"
on public.music_submissions;

create policy "Visitors can submit music"
on public.music_submissions
for insert to anon, authenticated
with check (
  status = 'pending'
  and audio_path is not null
  and char_length(artist_name) between 1 and 100
  and char_length(song_title) between 1 and 120
  and char_length(contact_email) between 3 and 254
);

-- Create a private bucket for unreleased music.
insert into storage.buckets
  (id, name, public, file_size_limit, allowed_mime_types)
values (
  'music-submissions',
  'music-submissions',
  false,
  31457280,
  array[
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/mp4',
    'audio/aac',
    'application/octet-stream',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 31457280,
    allowed_mime_types = excluded.allowed_mime_types;

-- Visitors can upload, but cannot read submitted files.
drop policy if exists "Visitors can upload Lousic submissions"
on storage.objects;

create policy "Visitors can upload Lousic submissions"
on storage.objects
for insert to anon, authenticated
with check (
  bucket_id = 'music-submissions'
  and (storage.foldername(name))[1] = 'incoming'
);

-- Only authorised admins can review submitted files.
drop policy if exists "Admins can review Lousic submissions"
on storage.objects;

create policy "Admins can review Lousic submissions"
on storage.objects
for select to authenticated
using (
  bucket_id = 'music-submissions'
  and public.is_lousic_admin()
);

drop policy if exists "Admins can delete Lousic submissions"
on storage.objects;

create policy "Admins can delete Lousic submissions"
on storage.objects
for delete to authenticated
using (
  bucket_id = 'music-submissions'
  and public.is_lousic_admin()
);

grant insert on public.music_submissions to anon, authenticated;
grant select, update, delete on public.music_submissions to authenticated;

notify pgrst, 'reload schema';

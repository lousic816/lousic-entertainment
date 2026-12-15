alter table public.song_comments
  add column if not exists parent_comment_id bigint
  references public.song_comments(id) on delete cascade;

create index if not exists song_comments_parent_created_idx
  on public.song_comments(parent_comment_id, created_at asc)
  where parent_comment_id is not null;

drop policy if exists "Visitors can submit pending song comments" on public.song_comments;

create policy "Visitors can submit pending song comments"
on public.song_comments
for insert
to anon, authenticated
with check (
  approved = false
  and approved_at is null
  and char_length(btrim(display_name)) between 2 and 60
  and char_length(btrim(body)) between 2 and 500
  and exists (
    select 1
    from public.songs s
    where s.id = song_comments.song_id
      and s.published = true
  )
  and (
    parent_comment_id is null
    or exists (
      select 1
      from public.song_comments parent
      where parent.id = song_comments.parent_comment_id
        and parent.song_id = song_comments.song_id
        and parent.approved = true
        and parent.parent_comment_id is null
    )
  )
);

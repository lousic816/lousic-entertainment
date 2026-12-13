-- Explicitly deny direct API access to individual fan-vote records.
-- Public voting and aggregated results are exposed only through the validated RPC functions.
drop policy if exists "No direct fan vote table access" on public.song_fan_votes;
create policy "No direct fan vote table access"
  on public.song_fan_votes
  for all
  to anon, authenticated
  using (false)
  with check (false);

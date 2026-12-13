# Lousic Entertainment platform upgrades

This upgrade set is additive. Existing songs, news, albums, storage objects, counters and bigint song IDs are preserved.

## Public website additions

- Search songs by title or artist.
- Filter by genre, favourites or a saved playlist.
- Save favourites and playlists in the visitor's browser.
- Show a Top 50 table and a trending list based on published song counters.
- Show an artist directory summary based on the current catalogue.
- Improve lyrics readability and add a copy-lyrics action.
- Add a managed artist-profile section.
- Add homepage section visibility controls.
- Improve countdown accessibility and pause the one-second timer while the tab is hidden.
- Lazy-load cover artwork and add connection hints for major page dependencies.

Playlists and favourites are stored in the visitor's browser. They are not shared across devices or stored in Supabase.

## Admin additions

- Add stream charts grouped by artist and song.
- Add searchable and status-filtered submission inbox controls.
- Add artist profile create/edit/delete controls.
- Add homepage section visibility controls.

## Supabase migration required

Before using Artist Profiles and Homepage Content Manager:

1. Open the Supabase project.
2. Open SQL Editor.
3. Open platform-upgrades-migration.sql from this repository.
4. Review it, then run it once.
5. Refresh the public website and admin dashboard.

The migration creates only artist_profiles and homepage_sections, enables RLS, and limits management to accounts accepted by public.is_lousic_admin(). Public visitors can read active artist profiles and homepage visibility settings. It does not change the existing songs/news schema.

## Security review

security-audit.sql contains read-only queries. Run it and review the policies/grants for existing tables before changing them. The current public rating and anonymous submission design needs a separate review against the live Supabase policy output; this upgrade does not silently replace those existing policies.

Never put a Supabase service-role key in browser code. The public publishable/anon key in config.js is intended for browser use and relies on RLS for access control.

## Safe rollout

Changes are committed to feature/lousic-platform-upgrades, not main. Review and test the pull request before merging. The feature branch does not publish to the live GitHub Pages site until merged into the configured publishing branch.

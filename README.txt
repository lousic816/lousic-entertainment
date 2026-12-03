LOUSIC ENTERTAINMENT — WEBSITE STARTER

FILES
- index.html: public website
- admin.html: private admin login and dashboard
- styles.css: website design
- app.js: loads published songs and news
- admin.js: login, uploads, publishing and delete controls
- config.js: Supabase project URL and public anon/publishable key
- setup.sql: database tables and security policies

IMPORTANT
Keep your Supabase project. Do not put a Supabase service_role/secret key in config.js.
The anon/publishable key is intended for browser use; the SQL policies protect writes.
The media bucket is public so visitors can play songs and view covers/news images.
Only the user IDs listed in public.admin_users can upload, publish or delete.

SETUP OVERVIEW
1. In Supabase, open SQL Editor, create a new query, paste all of setup.sql and run it.
2. In Supabase Authentication > Users, create or keep your admin email/password account.
   Confirm the account's email if Supabase requires it.
3. In Supabase SQL Editor, run the final INSERT statement shown at the bottom of setup.sql,
   replacing YOUR-ADMIN-EMAIL with the exact admin email address.
4. In Supabase Project Settings > API (or API Keys), copy the Project URL and anon/public
   publishable key. Never copy the service_role or secret key.
5. Open config.js and replace PASTE_YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY_HERE with that key.
6. Upload all these files to the root of your GitHub Pages repository. Keep filenames exactly.
7. Open the website URL. The public page will show published content. Use /admin.html to log in.

UPLOAD LIMITS
- Audio: 30 MB maximum per file.
- Images: 8 MB maximum per file.
Accepted audio: MP3/WAV/M4A (browser support may vary by format).

SECURITY NOTES
- Never publish config.js with a service_role/secret key.
- Do not make storage uploads public to everyone.
- The admin page is visible as a page, but the database and storage enforce admin-only changes.
- Anyone can listen to published audio because the media bucket is public.
- Deleting a post removes its database row. It does not automatically remove the associated
  uploaded file from storage, so unused files may remain in the bucket.

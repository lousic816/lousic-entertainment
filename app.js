(() => {
  const cfg = window.LOUSIC_CONFIG || {};
  const ready = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseAnonKey.includes("PASTE_");
  const musicEl = document.getElementById("music-list");
  const newsEl = document.getElementById("news-list");
  document.getElementById("year").textContent = new Date().getFullYear();

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const link = (url, label) => url ? `<a class="text-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>` : "";
  if (!ready) {
    musicEl.innerHTML = '<p class="empty-state">Add your Supabase anon/publishable key in <strong>config.js</strong> to show published music.</p>';
    newsEl.innerHTML = '<p class="empty-state">Add your Supabase key in <strong>config.js</strong> to show published news.</p>';
    return;
  }
  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const media = (path) => {
    if (!path) return "";
    return db.storage.from("media").getPublicUrl(path).data.publicUrl;
  };
  async function load() {
    const [songs, news] = await Promise.all([
      db.from("songs").select("*").order("created_at", {ascending:false}),
      db.from("news").select("*").order("created_at", {ascending:false})
    ]);
    if (songs.error) musicEl.innerHTML = `<p class="empty-state">Could not load music: ${escapeHtml(songs.error.message)}</p>`;
    else if (!songs.data.length) musicEl.innerHTML = '<p class="empty-state">No releases published yet. Check back soon.</p>';
    else musicEl.innerHTML = songs.data.map(s => `
      <article class="music-card">
        <div class="cover">${s.cover_path ? `<img src="${escapeHtml(media(s.cover_path))}" alt="Cover for ${escapeHtml(s.title)}">` : '<span class="cover-placeholder">L</span>'}</div>
        <div class="card-content"><p class="eyebrow">LATEST RELEASE</p><h3>${escapeHtml(s.title)}</h3><p class="muted">${escapeHtml(s.artist)}</p>
          <audio controls preload="none" src="${escapeHtml(media(s.audio_path))}">Your browser does not support audio.</audio>
          <div class="link-row">${link(s.spotify_url,"Spotify")}${link(s.youtube_url,"YouTube")}${link(s.audiomack_url,"Audiomack")}</div>
        </div>
      </article>`).join("");
    if (news.error) newsEl.innerHTML = `<p class="empty-state">Could not load news: ${escapeHtml(news.error.message)}</p>`;
    else if (!news.data.length) newsEl.innerHTML = '<p class="empty-state">No news posted yet.</p>';
    else newsEl.innerHTML = news.data.map(n => `
      <article class="news-card">${n.image_path ? `<img class="news-image" src="${escapeHtml(media(n.image_path))}" alt="">` : ""}
        <div class="news-copy"><p class="eyebrow">${new Date(n.created_at).toLocaleDateString()}</p><h3>${escapeHtml(n.title)}</h3><p>${escapeHtml(n.body).replace(/\n/g,"<br>")}</p></div>
      </article>`).join("");
  }
  load();
})();

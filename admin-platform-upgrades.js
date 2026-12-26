(() => {
  "use strict";
  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.appwriteEndpoint || !cfg.appwriteProjectId) return;
  const db = window.supabase.createClient(cfg.appwriteEndpoint, cfg.appwriteProjectId);
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));

  function ensureAnalyticsPanel() {
    const panel = $("analytics-panel");
    if (!panel || $("advanced-analytics")) return;
    const section = document.createElement("section");
    section.id = "advanced-analytics";
    section.className = "admin-panel analytics-extra";
    section.innerHTML = '<p class="eyebrow">DEEPER PERFORMANCE</p><h2>Performance charts</h2>' +
      '<p class="muted">Rankings are calculated from published songs and their current counters.</p>' +
      '<div class="analytics-chart-grid"><div><h3>Streams by artist</h3><div id="artist-stream-chart" class="horizontal-chart"><p class="muted">Loading…</p></div></div>' +
      '<div><h3>Top songs: streams vs downloads</h3><div id="song-performance-chart" class="horizontal-chart"><p class="muted">Loading…</p></div></div></div>';
    panel.appendChild(section);
  }

  async function loadCharts() {
    ensureAnalyticsPanel();
    const streamsEl = $("artist-stream-chart");
    const songsEl = $("song-performance-chart");
    if (!streamsEl || !songsEl) return;
    streamsEl.textContent = "Loading artist performance…";
    songsEl.textContent = "Loading song performance…";
    try {
      const [songResult, sessionResult] = await Promise.all([
        db.from("songs").select("id,title,artist,stream_count,download_count,published"),
        db.auth.getSession()
      ]);
      if (sessionResult.error || !sessionResult.data.session) {
        streamsEl.textContent = "Sign in as admin to view analytics.";
        songsEl.textContent = "Admin access required.";
        return;
      }
      const access = await db.rpc("is_lousic_admin");
      if (access.error || access.data !== true) {
        streamsEl.textContent = "Admin access required.";
        songsEl.textContent = "Admin access required.";
        return;
      }
      if (songResult.error) throw songResult.error;
      const songs = (songResult.data || []).filter(song => song.published === true || song.published === 1 || String(song.published).toLowerCase() === "true");
      const artistMap = new Map();
      songs.forEach(song => {
        const name = song.artist || "Unknown artist";
        const row = artistMap.get(name) || { streams: 0, downloads: 0, songs: 0 };
        row.streams += Number(song.stream_count || 0);
        row.downloads += Number(song.download_count || 0);
        row.songs += 1;
        artistMap.set(name, row);
      });
      const artists = [...artistMap.entries()].sort((a,b) => b[1].streams-a[1].streams).slice(0,8);
      const maxArtist = Math.max(1, ...artists.map(item => item[1].streams));
      streamsEl.innerHTML = artists.length ? artists.map(([name,data]) =>
        '<div class="chart-row"><div class="chart-label"><strong>' + esc(name) + '</strong><small>' + data.songs + ' songs · ' + data.streams.toLocaleString() + ' streams</small></div><div class="chart-track"><span style="width:' + Math.max(data.streams ? 2 : 0, data.streams / maxArtist * 100) + '%"></span></div></div>'
      ).join("") : '<p class="muted">No published songs to chart yet.</p>';
      const topSongs = [...songs].sort((a,b) => Number(b.stream_count||0)-Number(a.stream_count||0)).slice(0,8);
      const maxValue = Math.max(1, ...topSongs.flatMap(song => [Number(song.stream_count||0),Number(song.download_count||0)]));
      songsEl.innerHTML = topSongs.length ? topSongs.map(song =>
        '<div class="chart-row"><div class="chart-label"><strong>' + esc(song.title) + '</strong><small>' + esc(song.artist) + ' · ' + Number(song.stream_count||0).toLocaleString() + ' streams · ' + Number(song.download_count||0).toLocaleString() + ' downloads</small></div><div class="chart-dual"><span class="chart-streams" style="width:' + Math.max(1,Number(song.stream_count||0)/maxValue*100) + '%"></span><span class="chart-downloads" style="width:' + Math.max(1,Number(song.download_count||0)/maxValue*100) + '%"></span></div></div>'
      ).join("") : '<p class="muted">No published songs to chart yet.</p>';
    } catch (error) {
      console.error("Lousic performance charts failed:", error);
      streamsEl.textContent = "Artist performance could not load: " + (error?.message || "Unknown error");
      songsEl.textContent = "Song performance could not load: " + (error?.message || "Unknown error");
    }
  }

  function setupSubmissionFilters() {
    const list = $("submissions-list");
    const panel = $("submissions-panel");
    if (!list || !panel || $("submission-inbox-tools")) return;
    const tools = document.createElement("div");
    tools.id = "submission-inbox-tools";
    tools.className = "submission-inbox-tools";
    tools.innerHTML = '<input id="submission-search" type="search" placeholder="Search artist, song or email…" aria-label="Search submissions">' +
      '<select id="submission-filter" aria-label="Filter submissions"><option value="">All statuses</option><option value="pending">Pending</option><option value="reviewing">Reviewing</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>' +
      '<p id="submission-counts" class="muted" aria-live="polite"></p>';
    list.parentNode.insertBefore(tools, list);
    function filter() {
      const query = ($("submission-search").value || "").trim().toLowerCase();
      const status = $("submission-filter").value;
      const cards = Array.from(list.querySelectorAll(".feature-admin-card"));
      let shown = 0;
      const counts = { pending:0, reviewing:0, approved:0, rejected:0 };
      cards.forEach(card => {
        const label = card.querySelector(".eyebrow");
        const state = (label ? label.textContent : "").trim().toLowerCase();
        if (counts[state] !== undefined) counts[state] += 1;
        const matchStatus = !status || state === status;
        const matchText = !query || card.textContent.toLowerCase().includes(query);
        card.hidden = !(matchStatus && matchText);
        if (!card.hidden) shown += 1;
      });
      $("submission-counts").textContent = shown + " shown · " +
        counts.pending + " pending · " + counts.reviewing + " reviewing · " +
        counts.approved + " approved · " + counts.rejected + " rejected";
    }
    $("submission-search").addEventListener("input", filter);
    $("submission-filter").addEventListener("change", filter);
    const observer = new MutationObserver(filter);
    observer.observe(list, { childList:true, subtree:true, characterData:true });
    filter();
  }

  async function start() {
    ensureAnalyticsPanel();
    setupSubmissionFilters();
    const session = await db.auth.getSession();
    if (!session.error && session.data.session) loadCharts();
    const refresh = $("refresh-analytics-btn");
    if (refresh) refresh.addEventListener("click", () => loadCharts());
    const login = $("login-form");
    if (login) login.addEventListener("submit", () => window.setTimeout(loadCharts, 500));
    const logout = $("logout-btn");
    if (logout) logout.addEventListener("click", () => {
      const section = $("advanced-analytics");
      if (section) section.hidden = true;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
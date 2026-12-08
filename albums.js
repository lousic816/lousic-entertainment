(() => {
  "use strict";

  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;

  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const container = document.getElementById("albums-list");

  if (!container) return;

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;",
      '"': "&quot;", "'": "&#39;"
    }[c]);

  const mediaUrl = path =>
    path ? db.storage.from("media").getPublicUrl(path).data.publicUrl : "";

  async function loadAlbums() {
    container.innerHTML = '<p class="empty-state">Loading albums…</p>';

    const { data, error } = await db
      .from("albums")
      .select(`
        id,title,artist,release_type,genre,release_date,cover_path,
        album_tracks(
          track_number,
          songs(id,title,audio_path)
        )
      `)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Albums:", error);
      container.innerHTML =
        '<p class="empty-state">Albums could not be loaded right now.</p>';
      return;
    }

    if (!data || !data.length) {
      container.innerHTML =
        '<p class="empty-state">Albums and EPs will appear here when released.</p>';
      return;
    }

    container.innerHTML = data.map(album => {
      const tracks = [...(album.album_tracks || [])]
        .sort((a, b) => a.track_number - b.track_number);

      const cover = mediaUrl(album.cover_path);

      return `
        <article class="album-card">
          <div class="album-cover">
            ${cover
              ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(album.title)} cover">`
              : `<span>L</span>`}
          </div>

          <div class="album-info">
            <p class="eyebrow">${escapeHtml(album.release_type.toUpperCase())}</p>
            <h3>${escapeHtml(album.title)}</h3>
            <p class="muted">${escapeHtml(album.artist)}</p>
            <p class="album-meta">
              ${escapeHtml(album.genre || "Music")}
              ${album.release_date ? " · " + escapeHtml(album.release_date) : ""}
              · ${tracks.length} tracks
            </p>

            <details class="album-tracklist">
              <summary>View tracklist</summary>
              <div class="album-tracks">
                ${tracks.map(track => {
                  const song = track.songs;
                  if (!song || !song.audio_path) return "";

                  const audio = mediaUrl(song.audio_path);

                  return `
                    <div class="album-track">
                      <span class="track-number">${track.track_number}.</span>
                      <div class="track-details">
                        <strong>${escapeHtml(song.title)}</strong>
                        <audio controls preload="none"
                          src="${escapeHtml(audio)}"></audio>
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            </details>
          </div>
        </article>
      `;
    }).join("");
  }

  loadAlbums();
})();


(() => {
  "use strict";

  const cfg = window.LOUSIC_CONFIG || {};

  const container = document.getElementById("albums-list");

  if (!container) return;

  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    container.innerHTML =
      '<p class="empty-state">The music database is not configured correctly.</p>';
    return;
  }

  const db = window.supabase.createClient(
    cfg.supabaseUrl,
    cfg.supabaseAnonKey
  );

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[character]));

  function mediaUrl(path) {
    if (!path) return "";

    const result = db.storage
      .from("media")
      .getPublicUrl(path);

    return result.data?.publicUrl || "";
  }

  function showError(message) {
    console.error("Albums loading error:", message);

    container.innerHTML = `
      <p class="empty-state">
        Albums could not be loaded: ${escapeHtml(message)}
      </p>
    `;
  }

  async function loadAlbums() {
    container.innerHTML =
      '<p class="empty-state">Loading albums…</p>';

    try {
      // STEP 1: Load the albums.
      const { data: albums, error: albumsError } = await db
        .from("albums")
        .select("*")
        .order("created_at", { ascending: false });

      if (albumsError) throw albumsError;

      if (!albums || albums.length === 0) {
        container.innerHTML =
          '<p class="empty-state">Albums and EPs will appear here when released.</p>';
        return;
      }

      const albumIds = albums.map(album => album.id);

      // STEP 2: Load the track order separately.
      const { data: trackRows, error: tracksError } = await db
        .from("album_tracks")
        .select("album_id,song_id,track_number")
        .in("album_id", albumIds)
        .order("track_number", { ascending: true });

      if (tracksError) throw tracksError;

      const tracks = trackRows || [];
      const songIds = [...new Set(tracks.map(track => track.song_id))];

      // STEP 3: Load the actual song information.
      let songs = [];

      if (songIds.length > 0) {
        const { data: songRows, error: songsError } = await db
          .from("songs")
          .select("id,title,artist,audio_path")
          .in("id", songIds);

        if (songsError) throw songsError;

        songs = songRows || [];
      }

      const songMap = new Map(
        songs.map(song => [String(song.id), song])
      );

      // STEP 4: Build the album cards.
      container.innerHTML = albums.map(album => {
        const albumTracks = tracks
          .filter(track => String(track.album_id) === String(album.id))
          .sort((a, b) => a.track_number - b.track_number);

        const cover = mediaUrl(album.cover_path);

        const trackMarkup = albumTracks.map(track => {
          const song = songMap.get(String(track.song_id));

          if (!song) {
            return `
              <div class="album-track">
                <span class="track-number">${track.track_number}.</span>
                <div class="track-details">
                  <strong>Track information unavailable</strong>
                </div>
              </div>
            `;
          }

          const audio = mediaUrl(song.audio_path);

          return `
            <div class="album-track">
              <span class="track-number">${track.track_number}.</span>

              <div class="track-details">
                <strong>${escapeHtml(song.title)}</strong>

                ${
                  audio
                    ? `
                      <audio
                        controls
                        preload="none"
                        src="${escapeHtml(audio)}">
                      </audio>
                      <small class="audio-error" hidden>
                        This audio file could not be played.
                      </small>
                    `
                    : `
                      <small class="audio-error">
                        Audio file path is missing.
                      </small>
                    `
                }
              </div>
            </div>
          `;
        }).join("");

        return `
          <article class="album-card">
            <div class="album-cover">
              ${
                cover
                  ? `<img src="${escapeHtml(cover)}"
                      alt="${escapeHtml(album.title)} cover">`
                  : `<span>L</span>`
              }
            </div>

            <div class="album-info">
              <p class="eyebrow">
                ${escapeHtml((album.release_type || "album").toUpperCase())}
              </p>

              <h3>${escapeHtml(album.title)}</h3>

              <p class="muted">${escapeHtml(album.artist)}</p>

              <p class="album-meta">
                ${escapeHtml(album.genre || "Music")}
                ${
                  album.release_date
                    ? " · " + escapeHtml(album.release_date)
                    : ""
                }
                · ${albumTracks.length} tracks
              </p>

              <details class="album-tracklist">
                <summary>View tracklist</summary>

                <div class="album-tracks">
                  ${
                    trackMarkup ||
                    '<p class="muted">No tracks have been linked to this project yet.</p>'
                  }
                </div>
              </details>
            </div>
          </article>
        `;
      }).join("");

      // Show a helpful message if an audio file fails to load.
      container.querySelectorAll(".album-track audio").forEach(audio => {
        audio.addEventListener("error", () => {
          const message = audio.nextElementSibling;
          if (message) message.hidden = false;
        });
      });

    } catch (error) {
      showError(error.message || "An unexpected error occurred.");
    }
  }

  loadAlbums();
})();

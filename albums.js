(() => {
  const cfg = window.LOUSIC_CONFIG || {};
  const container = document.getElementById("albums-list");

  if (!container) return;

  const ready = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseAnonKey.includes("PASTE_");

  if (!ready) {
    container.innerHTML =
      '<p class="empty-state">Connect Supabase in config.js to load albums.</p>';
    return;
  }

  const db = window.supabase.createClient(
    cfg.supabaseUrl,
    cfg.supabaseAnonKey
  );

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const mediaUrl = path => {
    if (!path) return "";
    return db.storage.from("media").getPublicUrl(path).data.publicUrl;
  };

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return "0:00";
    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);
    return `${minutes}:${String(remaining).padStart(2, "0")}`;
  }

  function setupAlbumPlayer(track) {
    const audio = track.querySelector(".song-audio");
    const playButton = track.querySelector(".player-play");
    const progress = track.querySelector(".player-progress");
    const currentTime = track.querySelector(".current-time");
    const duration = track.querySelector(".total-time");

    if (!audio || !playButton || !progress) return;

    // Count the first successful play of this track on this page.
    let streamCounted = false;

    audio.addEventListener("playing", async () => {
      if (streamCounted) return;
      streamCounted = true;

      const songId = track.dataset.songId;

      if (!songId) {
        console.error("Album track is missing its song ID.");
        return;
      }

      const { error } = await db.rpc("record_song_stream", {
        p_song_id: songId
      });

      if (error) {
        console.error("Album stream counter error:", error.message);
      }
    });

    playButton.addEventListener("click", async () => {
      if (audio.paused) {
        try {
          await audio.play();
        } catch (error) {
          console.error("Album playback error:", error);
        }
      } else {
        audio.pause();
      }
    });

    audio.addEventListener("play", () => {
      playButton.textContent = "Ⅱ";
      playButton.setAttribute("aria-label", "Pause track");
    });

    audio.addEventListener("pause", () => {
      playButton.textContent = "▶";
      playButton.setAttribute("aria-label", "Play track");
    });

    audio.addEventListener("ended", () => {
      playButton.textContent = "▶";
      playButton.setAttribute("aria-label", "Play track");
      progress.value = 0;
      currentTime.textContent = "0:00";
    });

    audio.addEventListener("loadedmetadata", () => {
      duration.textContent = formatTime(audio.duration);
    });

    audio.addEventListener("timeupdate", () => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;

      progress.value = (audio.currentTime / audio.duration) * 100;
      currentTime.textContent = formatTime(audio.currentTime);
      duration.textContent = formatTime(audio.duration);
    });

    progress.addEventListener("input", () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime =
          (Number(progress.value) / 100) * audio.duration;
      }
    });

    audio.addEventListener("error", () => {
      const message = track.querySelector(".audio-error");
      if (message) message.hidden = false;
    });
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

      const { data: trackRows, error: tracksError } = await db
        .from("album_tracks")
        .select("album_id,song_id,track_number")
        .in("album_id", albumIds)
        .order("track_number", { ascending: true });

      if (tracksError) throw tracksError;

      const tracks = trackRows || [];
      const songIds = [...new Set(tracks.map(track => track.song_id))];

      let songs = [];

      if (songIds.length > 0) {
        const { data: songRows, error: songsError } = await db
          .from("songs")
          .select("id,title,artist,audio_path,cover_path")
          .in("id", songIds);

        if (songsError) throw songsError;

        songs = songRows || [];
      }

      const songMap = new Map(
        songs.map(song => [String(song.id), song])
      );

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

          const audioUrl = mediaUrl(song.audio_path);

          return `
            <div class="album-track"
              data-song-id="${escapeHtml(song.id)}">

              <span class="track-number">${track.track_number}.</span>

              <div class="track-details">
                <strong>${escapeHtml(song.title)}</strong>

                ${
                  audioUrl
                    ? `
                      <audio
                        class="song-audio"
                        preload="none"
                        src="${escapeHtml(audioUrl)}">
                      </audio>

                      <div class="custom-player">
                        <div class="player-controls">
                          <button
                            type="button"
                            class="player-play"
                            aria-label="Play track">
                            ▶
                          </button>
                        </div>

                        <input
                          type="range"
                          class="player-progress"
                          min="0"
                          max="100"
                          value="0"
                          step="0.1"
                          aria-label="Track progress">

                        <div class="player-time">
                          <span class="current-time">0:00</span>
                          <span class="total-time">0:00</span>
                        </div>
                      </div>

                      <button type="button" class="button button-light album-download-button">
                        Download
                      </button>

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
          <article class="album-card" data-album-id="${escapeHtml(album.id)}">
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

      container.querySelectorAll(".album-track").forEach(setupAlbumPlayer);

      container.querySelectorAll(".album-track").forEach(track => {
        const song = songMap.get(String(track.dataset.songId));
        const album = albums.find(item =>
          String(item.id) === String(track.closest(".album-card")?.dataset.albumId)
        );
        const button = track.querySelector(".album-download-button");
        if (!song || !button) return;

        button.addEventListener("click", async () => {
          button.disabled = true;
          button.textContent = "Preparing...";
          try {
            const result = await window.LOUSIC_DOWNLOADS.download({
              audioUrl: mediaUrl(song.audio_path),
              coverUrl: mediaUrl(album?.cover_path || song.cover_path),
              artist: song.artist || album?.artist || "",
              title: song.title,
              album: album?.title || "",
              audioPath: song.audio_path
            });
            button.textContent = result.embeddedArtwork
              ? "Downloaded with artwork"
              : "Downloaded";
          } catch (error) {
            console.error("Album track download:", error);
            button.textContent = "Download failed";
          } finally {
            button.disabled = false;
            setTimeout(() => { button.textContent = "Download"; }, 3000);
          }
        });
      });

    } catch (error) {
      showError(error.message || "An unexpected error occurred.");
    }
  }

  loadAlbums();
})();

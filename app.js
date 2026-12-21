
(() => {
  const cfg = window.LOUSIC_CONFIG || {};
  const ready = window.supabase && cfg.appwriteEndpoint && cfg.appwriteProjectId &&
    !cfg.appwriteProjectId.includes("PASTE_");

  const pageView = new URLSearchParams(location.search).get("view");
  if (pageView && !["music", "charts"].includes(pageView)) return;

  const musicEl = document.getElementById("music-list");
  const yearEl = document.getElementById("year");
  const themeToggle = document.getElementById("theme-toggle");

  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // LIGHT AND DARK THEME
  function setTheme(theme) {
    document.body.dataset.theme = theme;

    if (themeToggle) {
      themeToggle.textContent =
        theme === "dark" ? "☀️ Light mode" : "🌙 Dark mode";

      themeToggle.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
      );
    }

    try {
      localStorage.setItem("lousic-theme", theme);
    } catch (error) {
      console.warn("Theme preference could not be saved.");
    }
  }

  let savedTheme = "light";

  try {
    savedTheme = localStorage.getItem("lousic-theme") || "light";
  } catch (error) {}

  setTheme(savedTheme === "dark" ? "dark" : "light");

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const nextTheme =
        document.body.dataset.theme === "dark" ? "light" : "dark";

      setTheme(nextTheme);
    });
  }

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const link = (url, label) => url
    ? `<a class="text-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`
    : "";

  if (!ready) {
    if (musicEl) {
      musicEl.innerHTML =
        '<p class="empty-state">Add your Appwrite project settings in <strong>config.js</strong> to show published music.</p>';
    }

    return;
  }

  const db = window.supabase.createClient(
    cfg.appwriteEndpoint,
    cfg.appwriteProjectId
  );

  const media = path => {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) return path;

    return db.storage.from("media").getPublicUrl(path).data.publicUrl;
  };

  const safeFilename = value =>
    String(value || "").replace(/[\\/:*?"<>|]/g, "-").trim();

  async function countEvent(functionName, id) {
    const { error } = await db.rpc(functionName, {
      [functionName === "increment_news_view"
        ? "p_news_id"
        : "p_song_id"]: id
    });

    if (error) {
      console.error("Counter error:", error.message);
      return false;
    }

    return true;
  }

  // CREATE A BROWSER ID FOR VISITOR RATINGS
  function getVisitorId() {
    const key = "lousic-rating-visitor";

    try {
      let id = localStorage.getItem(key);

      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(key, id);
      }

      return id;
    } catch (error) {
      let id = sessionStorage.getItem(key);

      if (!id) {
        id = crypto.randomUUID();
        sessionStorage.setItem(key, id);
      }

      return id;
    }
  }

  const visitorId = getVisitorId();

  // LOAD RATINGS
  async function getRatings(songIds) {
    if (!songIds.length) return [];

    const { data, error } = await db
      .from("song_ratings")
      .select("song_id,rating,visitor_id")
      .in("song_id", songIds);

    if (error) {
      console.error("Could not load song ratings:", error.message);
      return [];
    }

    return data || [];
  }

  // LOAD ALBUM ARTWORK FOR SONGS THAT BELONG TO ALBUMS
  async function getAlbumArtwork(songIds) {
    const albumInfoBySong = new Map();

    if (!songIds.length) return albumInfoBySong;

    try {
      const { data: trackRows, error: tracksError } = await db
        .from("album_tracks")
        .select("song_id,album_id")
        .in("song_id", songIds);

      if (tracksError) throw tracksError;

      if (!trackRows || !trackRows.length) {
        return albumInfoBySong;
      }

      const albumIds = [
        ...new Set(trackRows.map(row => row.album_id))
      ];

      const { data: albums, error: albumsError } = await db
        .from("albums")
        .select("id,title,artist,cover_path,created_at")
        .in("id", albumIds)
        .order("created_at", { ascending: false });

      if (albumsError) throw albumsError;

      const albumMap = new Map(
        (albums || []).map(album => [
          String(album.id),
          album
        ])
      );

      // If a song belongs to more than one album,
      // use the newest album's artwork.
      for (const row of trackRows) {
        const songKey = String(row.song_id);

        if (albumInfoBySong.has(songKey)) continue;

        const album = albumMap.get(String(row.album_id));

        if (!album) continue;

        albumInfoBySong.set(songKey, {
          title: album.title || "",
          artist: album.artist || "",
          cover_path: album.cover_path || ""
        });
      }

    } catch (error) {
      console.error(
        "Could not load album artwork mapping:",
        error.message
      );
    }

    return albumInfoBySong;
  }

  function ratingSummary(songId, ratings) {
    const songRatings = ratings.filter(r => r.song_id === songId);
    const total = songRatings.length;

    const average = total
      ? songRatings.reduce((sum, item) => sum + Number(item.rating), 0) / total
      : 0;

    const ownRating = songRatings.find(
      item => item.visitor_id === visitorId
    )?.rating || 0;

    return { total, average, ownRating };
  }

  function ratingMarkup(song, ratings) {
    const summary = ratingSummary(song.id, ratings);
    const average = summary.average.toFixed(1);

    return `
      <div class="song-rating" data-song-rating="${escapeHtml(song.id)}">
        <div class="rating-summary">
          <span class="rating-average">${summary.total ? average : "—"}</span>
          <span class="rating-stars-display" aria-label="${summary.total ? average + " out of 5 stars" : "Not rated yet"}">
            ${summary.total ? "★".repeat(Math.round(summary.average)) + "☆".repeat(5 - Math.round(summary.average)) : "☆☆☆☆☆"}
          </span>
          <span class="rating-total">
            ${summary.total} ${summary.total === 1 ? "rating" : "ratings"}
          </span>
        </div>

        <div class="rating-controls">
          <span>Rate this song:</span>
          <div class="rating-buttons" role="group" aria-label="Rate ${escapeHtml(song.title)}">
            ${[1, 2, 3, 4, 5].map(number => `
              <button
                type="button"
                class="rating-star ${number <= summary.ownRating ? "selected" : ""}"
                data-rating="${number}"
                aria-label="${number} star${number === 1 ? "" : "s"}"
                aria-pressed="${number === Number(summary.ownRating)}"
                title="${number} star${number === 1 ? "" : "s"}"
                ${summary.ownRating ? "disabled" : ""}
              >★</button>
            `).join("")}
          </div>
        </div>

        <p class="rating-message" aria-live="polite">
          ${summary.ownRating ? "Your rating: " + summary.ownRating + "/5" : "Choose a star to rate."}
        </p>
      </div>
    `;
  }

  // FORMAT PLAYER TIME
  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return "0:00";

    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);

    return `${minutes}:${String(remaining).padStart(2, "0")}`;
  }

  // ONLY ONE SONG CAN PLAY AT A TIME
  let activeAudio = null;

  function setupPlayer(card, song) {
    const audio = card.querySelector(".song-audio");
    const playButton = card.querySelector(".player-play");
    const progress = card.querySelector(".player-progress");
    const currentTime = card.querySelector(".current-time");
    const duration = card.querySelector(".total-time");

    let streamCounted = false;

    // Start loading only after the visitor explicitly presses Play.
    audio.preload = "none";
    playButton.addEventListener("click", async () => {
      if (audio.paused) {
        if (activeAudio && activeAudio !== audio) {
          activeAudio.pause();
        }

        activeAudio = audio;

        try {
          // Let the browser start the media request as part of this user gesture.
          // Calling load() immediately before play() can interrupt startup on mobile browsers.
          if (!audio.currentSrc && !audio.src) {
            throw new DOMException("This release has no audio source.", "NotSupportedError");
          }
          audio.playsInline = true;
          await audio.play();
        } catch (error) {
          console.error("Playback error:", error);
          let message = card.querySelector(".playback-error");
          if (!message) {
            message = document.createElement("p");
            message.className = "playback-error";
            message.setAttribute("role", "status");
            card.querySelector(".custom-player")?.appendChild(message);
          }
          message.textContent = error.name === "NotAllowedError"
            ? "Your browser blocked playback. Tap Play again and check your media permissions."
            : error.name === "NotSupportedError"
              ? "This release has no playable audio source or uses an unsupported format."
              : error.name === "AbortError"
                ? "The audio request was interrupted. Please tap Play to try again."
                : "Could not start this song. Check your connection and try again.";
        }
      } else {
        audio.pause();
      }
    });

    audio.addEventListener("play", () => {
      if (activeAudio && activeAudio !== audio) {
        activeAudio.pause();
      }

      activeAudio = audio;
    });

    audio.addEventListener("playing", async () => {
      card.querySelector(".playback-error")?.remove();
      window.dispatchEvent(new CustomEvent("lousic:song-played", { detail: { id: String(song.id), title: song.title, artist: song.artist } }));
      playButton.textContent = "Ⅱ";
      playButton.setAttribute("aria-label", "Pause song");

      if (streamCounted) return;
      streamCounted = true;

      const counter = card.querySelector(".stream-count");

      const counted = await countEvent(
        "increment_song_stream",
        song.id
      );

      if (counted) {
        counter.textContent = Number(counter.textContent) + 1;
      }
    });

    audio.addEventListener("pause", () => {
      playButton.textContent = "▶";
      playButton.setAttribute("aria-label", "Play song");
    });

    audio.addEventListener("error", () => {
      const message = card.querySelector(".playback-error") || document.createElement("p");
      message.className = "playback-error";
      message.setAttribute("role", "status");
      const code = audio.error?.code;
      message.textContent = code === 2
        ? "A network problem stopped this song from loading. Check your connection and try again."
        : code === 3
          ? "This audio file could not be decoded. The uploaded file may be damaged."
          : code === 4
            ? "This audio format or file address is not supported."
            : "This song could not be loaded. Please try again.";
      if (!message.parentNode) card.querySelector(".custom-player")?.appendChild(message);
      console.error("Audio element error:", audio.error?.code, audio.currentSrc);
    });

    audio.addEventListener("ended", () => {
      playButton.textContent = "▶";
      playButton.setAttribute("aria-label", "Play song");
      progress.value = 0;
      currentTime.textContent = "0:00";
      activeAudio = null;
      window.dispatchEvent(new CustomEvent("lousic:song-ended", { detail: { id: String(song.id) } }));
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
  }

  // DOWNLOAD SONG WITH ALBUM ARTWORK AND ID3 TAGS
  async function downloadSong(song, button, counter, albumInfo) {
    button.disabled = true;
    button.textContent = "Preparing...";

    try {
      if (!window.LOUSIC_DOWNLOADS) {
        throw new Error("Download service is unavailable.");
      }

      const albumCoverPath =
        albumInfo?.cover_path || song.cover_url || song.cover_path || "";

      const albumTitle = albumInfo?.title || "";

      const result = await window.LOUSIC_DOWNLOADS.download({
        audioUrl: media(song.audio_url || song.audio_path),
        coverUrl: albumCoverPath ? media(albumCoverPath) : "",
        artist: song.artist || albumInfo?.artist || "",
        title: song.title,
        album: albumTitle,
        audioPath: song.audio_url || song.audio_path
      });

      const counted = await countEvent(
        "increment_song_download",
        song.id
      );

      if (counted) {
        counter.textContent = Number(counter.textContent) + 1;
      }

      button.textContent = result.embeddedArtwork
        ? "Downloaded with artwork"
        : "Downloaded";

    } catch (error) {
      console.error("Song download failed:", error);
      button.textContent = "Download failed";

    } finally {
      button.disabled = false;

      setTimeout(() => {
        button.textContent = "Download";
      }, 3000);
    }
  }

  // SHARE SONG
  async function shareSong(song, button) {
    const songUrl = new URL(window.location.href);
    songUrl.hash = `song-${song.id}`;

    const shareData = {
      title: `${song.artist} - ${song.title}`,
      text: `Listen to ${song.title} by ${song.artist} on Lousic Entertainment.`,
      url: songUrl.href
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(songUrl.href);

        button.textContent = "Link copied!";

        setTimeout(() => {
          button.textContent = "↗ Share";
        }, 2000);
      } else {
        window.prompt("Copy this song link:", songUrl.href);
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Sharing failed:", error);
      }
    }
  }

  // SAVE A SONG RATING
  async function saveRating(song, rating, card) {
    const message = card.querySelector(".rating-message");
    const buttons = card.querySelectorAll(".rating-star");

    buttons.forEach(button => button.disabled = true);
    message.textContent = "Saving your rating…";

    const { error } = await db
      .from("song_ratings")
      .insert({
        song_id: song.id,
        visitor_id: visitorId,
        rating
      });

    if (error && error.code !== "23505") {
      console.error("Rating save failed:", error.message);
      message.textContent = "Could not save your rating. Please try again."; 
      buttons.forEach(button => button.disabled = false);
      return;
    }

    const { data, error: loadError } = await db
      .from("song_ratings")
      .select("song_id,rating,visitor_id")
      .eq("song_id", song.id);

    if (!loadError) {
      const ratingContainer = card.querySelector(".song-rating");
      ratingContainer.outerHTML = ratingMarkup(song, data || []);
      attachRatingEvents(card, song);
      if (error?.code === "23505") {
        const updatedMessage = card.querySelector(".rating-message");
        if (updatedMessage) updatedMessage.textContent = "You have already rated this song. Your first rating is kept.";
      }
    } else {
      message.textContent = error?.code === "23505"
        ? "You have already rated this song."
        : "Your rating was saved.";
      buttons.forEach(button => button.disabled = false);
    }
  }

  function attachRatingEvents(card, song) {
    card.querySelectorAll(".rating-star").forEach(button => {
      button.addEventListener("click", () => {
        saveRating(song, Number(button.dataset.rating), card);
      });
    });
  }

  // LOAD MUSIC
  async function load() {
    if (!musicEl) return;

    const songs = await db.from("songs")
      .select("id,title,artist,genre,lyrics,audio_url,cover_url,spotify,youtube,audiomack,published,created_at,stream_count,download_count")
      .eq("published", true)
      .order("created_at", { ascending: false });

    // MUSIC
    if (songs.error) {
      musicEl.innerHTML =
        `<p class="empty-state">Could not load music: ${escapeHtml(songs.error.message)}</p>`;

    } else if (!songs.data.length) {
      musicEl.innerHTML =
        '<p class="empty-state">No releases published yet. Check back soon.</p>';

    } else {
      // Render the music list immediately. Ratings and album artwork are
      // secondary data and must not delay playback cards from appearing.
      const ratings = [];
      const albumArtwork = new Map();

      musicEl.innerHTML = songs.data.map(s => `
        <article class="music-card" id="song-${escapeHtml(s.id)}">
          <div class="cover">
            ${(s.cover_url || s.cover_path)
              ? `<img src="${escapeHtml(media(s.cover_url || s.cover_path))}" alt="Cover for ${escapeHtml(s.title)}" loading="lazy" decoding="async">`
              : '<span class="cover-placeholder">L</span>'}
          </div>

          <div class="card-content">
            <h3><a class="seo-content-link" href="song.html?id=${encodeURIComponent(s.id)}">${escapeHtml(s.title)}</a></h3>
            <p class="muted">${escapeHtml(s.artist)}</p>
            <a class="seo-detail-link" href="song.html?id=${encodeURIComponent(s.id)}">Song details ↗</a>

            ${s.genre ? `
              <p class="song-genre">
                <span class="genre-label">${escapeHtml(s.genre)}</span>
              </p>
            ` : ""}

            <audio
              class="song-audio"
              preload="none"
              src="${escapeHtml(media(s.audio_url || s.audio_path))}">
            </audio>

            <div class="custom-player">
              <div class="player-controls song-action-row">
                <button type="button" class="player-play" aria-label="Play song">▶</button>
                <button type="button" class="button button-light download-button song-action-btn">↓ Download</button>
                <button type="button" class="share-btn share-button song-action-btn">↗ Share</button>
              </div>
              <input type="range" class="player-progress" min="0" max="100" value="0" step="0.1" aria-label="Song progress">
              <div class="player-time">
                <span class="current-time">0:00</span>
                <span class="total-time">0:00</span>
              </div>
            </div>

            <details class="song-more-menu">
              <summary aria-label="More song options" title="More options">⋮</summary>
              <div class="song-more-content">
                <p class="song-stats">
                  <span>▶ <span class="stream-count">${Number(s.stream_count || 0)}</span> streams</span>
                  ·
                  <span>↓ <span class="download-count">${Number(s.download_count || 0)}</span> downloads</span>
                </p>
                ${ratingMarkup(s, ratings)}
                ${s.lyrics ? `
                  <details class="lyrics-panel">
                    <summary>View lyrics</summary>
                    <div class="lyrics-text">${escapeHtml(s.lyrics)}</div>
                  </details>
                ` : ""}
                <div class="link-row">
                  ${link(s.spotify || s.spotify_url, "Spotify")}
                  ${link(s.youtube || s.youtube_url, "YouTube")}
                  ${link(s.audiomack || s.audiomack_url, "Audiomack")}
                </div>
                <div class="song-more-player-slot"></div>
              </div>
            </details>
          </div>
        </article>
      `).join("");

      const featuredContainer = document.getElementById("featured-track-content");
      if (featuredContainer && songs.data.length) {
        const featuredSong = [...songs.data].sort((left, right) =>
          Number(right.stream_count || 0) - Number(left.stream_count || 0) ||
          new Date(right.created_at || 0) - new Date(left.created_at || 0)
        )[0];
        const featuredCover = featuredSong.cover_url || featuredSong.cover_path;
        featuredContainer.innerHTML = `
          <div class="featured-track-inner">
            <div class="featured-track-art">${featuredCover ? `<img src="${escapeHtml(media(featuredCover))}" alt="" loading="lazy">` : '<span>L</span>'}</div>
            <div class="featured-track-copy">
              <p class="eyebrow">FEATURED ON LOUSIC</p>
              <h2>${escapeHtml(featuredSong.title)}</h2>
              <p>${escapeHtml(featuredSong.artist)}</p>
              <span class="featured-track-stats">${Number(featuredSong.stream_count || 0).toLocaleString()} streams</span>
              <a class="button button-primary" href="#song-${encodeURIComponent(featuredSong.id)}">Listen now ↘</a>
            </div>
            <div class="featured-track-mark">L</div>
          </div>`;
      }

      const cards = musicEl.querySelectorAll(".music-card");

      cards.forEach((card, index) => {
        const song = songs.data[index];

        const downloadButton = card.querySelector(".download-button");
        const downloadCounter = card.querySelector(".download-count");
        const shareButton = card.querySelector(".share-button");

        setupPlayer(card, song);

        downloadButton.addEventListener("click", () =>
          downloadSong(
            song,
            downloadButton,
            downloadCounter,
            albumArtwork.get(String(song.id)) || null
          )
        );

        shareButton.addEventListener("click", () =>
          shareSong(song, shareButton)
        );

        attachRatingEvents(card, song);
      });

      // OPEN THE CORRECT SONG WHEN SOMEONE VISITS A SHARED LINK.
      function scrollToSharedSong() {
        if (window.location.hash.startsWith("#song-")) {
          const target = document.getElementById(
            decodeURIComponent(window.location.hash.slice(1))
          );

          if (target) {
            target.scrollIntoView({ behavior: "smooth" });
          }
        }
      }

      scrollToSharedSong();
      window.addEventListener("hashchange", scrollToSharedSong);

      // Enrich cards after they are already usable. A slow ratings or album
      // query should never leave visitors staring at "Loading music…".
      const songIds = songs.data.map(song => song.id);
      Promise.all([
        getRatings(songIds),
        getAlbumArtwork(songIds)
      ]).then(([loadedRatings, loadedArtwork]) => {
        for (const [id, artwork] of loadedArtwork) {
          albumArtwork.set(id, artwork);
        }

        const cardsById = new Map(
          [...musicEl.querySelectorAll(".music-card")].map(card => [
            String(card.id.replace(/^song-/, "")),
            card
          ])
        );

        for (const song of songs.data) {
          const card = cardsById.get(String(song.id));
          const ratingContainer = card?.querySelector(".song-rating");
          if (!ratingContainer) continue;
          ratingContainer.outerHTML = ratingMarkup(song, loadedRatings);
          attachRatingEvents(card, song);
        }
      }).catch(error => {
        console.warn("Optional music details could not be loaded:", error);
      });
    }
  }

  load().catch(error => {
    console.error("Music loading failed:", error);
    if (musicEl) {
      musicEl.innerHTML =
        '<p class="empty-state">Music could not load right now. Please refresh and try again.</p>';
    }
  });
})();

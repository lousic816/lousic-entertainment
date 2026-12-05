
(() => {
  const cfg = window.LOUSIC_CONFIG || {};
  const ready = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseAnonKey.includes("PASTE_");

  const musicEl = document.getElementById("music-list");
  const newsEl = document.getElementById("news-list");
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
    musicEl.innerHTML =
      '<p class="empty-state">Add your Supabase anon/publishable key in <strong>config.js</strong> to show published music.</p>';

    newsEl.innerHTML =
      '<p class="empty-state">Add your Supabase key in <strong>config.js</strong> to show published news.</p>';

    return;
  }

  const db = window.supabase.createClient(
    cfg.supabaseUrl,
    cfg.supabaseAnonKey
  );

  const media = path => {
    if (!path) return "";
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

    playButton.addEventListener("click", async () => {
      if (audio.paused) {
        if (activeAudio && activeAudio !== audio) {
          activeAudio.pause();
        }

        activeAudio = audio;

        try {
          await audio.play();
        } catch (error) {
          console.error("Playback error:", error);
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

    audio.addEventListener("ended", () => {
      playButton.textContent = "▶";
      playButton.setAttribute("aria-label", "Play song");
      progress.value = 0;
      currentTime.textContent = "0:00";
      activeAudio = null;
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

  // DOWNLOAD SONG
  async function downloadSong(song, button, counter) {
    button.disabled = true;
    button.textContent = "Preparing...";

    try {
      const response = await fetch(media(song.audio_path));

      if (!response.ok) {
        throw new Error("Could not download this song.");
      }

      const blob = await response.blob();

      const extension = (
        song.audio_path.split(".").pop().split("?")[0] || "mp3"
      ).toLowerCase();

      const filename =
        `${safeFilename(song.artist)} - ${safeFilename(song.title)}.${extension}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = objectUrl;
      anchor.download = filename;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);

      const counted = await countEvent(
        "increment_song_download",
        song.id
      );

      if (counted) {
        counter.textContent = Number(counter.textContent) + 1;
      }

      button.textContent = "Downloaded";

    } catch (error) {
      console.error(error);
      button.textContent = "Download failed";

    } finally {
      button.disabled = false;

      setTimeout(() => {
        button.textContent = "Download";
      }, 2500);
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

  // LOAD MUSIC AND NEWS
  async function load() {
    const [songs, news] = await Promise.all([
      db.from("songs")
        .select("*")
        .order("created_at", { ascending: false }),

      db.from("news")
        .select("*")
        .order("created_at", { ascending: false })
    ]);

    // MUSIC
    if (songs.error) {
      musicEl.innerHTML =
        `<p class="empty-state">Could not load music: ${escapeHtml(songs.error.message)}</p>`;

    } else if (!songs.data.length) {
      musicEl.innerHTML =
        '<p class="empty-state">No releases published yet. Check back soon.</p>';

    } else {
      musicEl.innerHTML = songs.data.map(s => `
        <article class="music-card" id="song-${escapeHtml(s.id)}">
          <div class="cover">
            ${s.cover_path
              ? `<img src="${escapeHtml(media(s.cover_path))}" alt="Cover for ${escapeHtml(s.title)}">`
              : '<span class="cover-placeholder">L</span>'}
          </div>

          <div class="card-content">
            <p class="eyebrow">LATEST RELEASE</p>

            <h3>${escapeHtml(s.title)}</h3>
            <p class="muted">${escapeHtml(s.artist)}</p>

            <audio
              class="song-audio"
              preload="none"
              src="${escapeHtml(media(s.audio_path))}">
            </audio>

            <div class="custom-player">
              <div class="player-controls">
                <button
                  type="button"
                  class="player-play"
                  aria-label="Play song">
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
                aria-label="Song progress">

              <div class="player-time">
                <span class="current-time">0:00</span>
                <span class="total-time">0:00</span>
              </div>
            </div>

            <p class="song-stats">
              <span>▶ <span class="stream-count">${Number(s.stream_count || 0)}</span> streams</span>
              ·
              <span>↓ <span class="download-count">${Number(s.download_count || 0)}</span> downloads</span>
            </p>

            <button
              type="button"
              class="button button-light download-button">
              Download
            </button>

            <button
              type="button"
              class="share-btn share-button">
              ↗ Share
            </button>

            <div class="link-row">
              ${link(s.spotify_url, "Spotify")}
              ${link(s.youtube_url, "YouTube")}
              ${link(s.audiomack_url, "Audiomack")}
            </div>
          </div>
        </article>
      `).join("");

      const cards = musicEl.querySelectorAll(".music-card");

      cards.forEach((card, index) => {
        const song = songs.data[index];

        const downloadButton = card.querySelector(".download-button");
        const downloadCounter = card.querySelector(".download-count");
        const shareButton = card.querySelector(".share-button");

        setupPlayer(card, song);

        downloadButton.addEventListener("click", () =>
          downloadSong(song, downloadButton, downloadCounter)
        );

        shareButton.addEventListener("click", () =>
          shareSong(song, shareButton)
        );
      });

      // Open the correct song when someone visits a shared link.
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
    }

    // NEWS
    if (news.error) {
      newsEl.innerHTML =
        `<p class="empty-state">Could not load news: ${escapeHtml(news.error.message)}</p>`;

    } else if (!news.data.length) {
      newsEl.innerHTML =
        '<p class="empty-state">No news posted yet.</p>';

    } else {
      newsEl.innerHTML = news.data.map(n => `
        <article class="news-card">
          ${n.image_path
            ? `<img class="news-image" src="${escapeHtml(media(n.image_path))}" alt="">`
            : ""}

          <div class="news-copy">
            <p class="eyebrow">${new Date(n.created_at).toLocaleDateString()}</p>

            <h3>${escapeHtml(n.title)}</h3>

            <p>${escapeHtml(n.body).replace(/\n/g, "<br>")}</p>

            <p class="news-stats">
              👁 <span class="view-count">${Number(n.view_count || 0)}</span> views
            </p>
          </div>
        </article>
      `).join("");

      const cards = newsEl.querySelectorAll(".news-card");

      cards.forEach((card, index) => {
        const newsItem = news.data[index];
        const counter = card.querySelector(".view-count");

        let counted = false;

        const recordView = async () => {
          if (counted) return;

          counted = true;

          const success = await countEvent(
            "increment_news_view",
            newsItem.id
          );

          if (success) {
            counter.textContent = Number(counter.textContent) + 1;
          }
        };

        if ("IntersectionObserver" in window) {
          const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
              if (entry.isIntersecting) {
                recordView();
                observer.disconnect();
              }
            });
          }, { threshold: 0.4 });

          observer.observe(card);

        } else {
          recordView();
        }
      });
    }
  }

  load();
})();

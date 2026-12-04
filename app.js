
(() => {
  const cfg = window.LOUSIC_CONFIG || {};
  const ready = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseAnonKey.includes("PASTE_");

  const musicEl = document.getElementById("music-list");
  const newsEl = document.getElementById("news-list");
  document.getElementById("year").textContent = new Date().getFullYear();

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const link = (url, label) => url
    ? `<a class="text-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`
    : "";

  if (!ready) {
    musicEl.innerHTML = '<p class="empty-state">Add your Supabase anon/publishable key in <strong>config.js</strong> to show published music.</p>';
    newsEl.innerHTML = '<p class="empty-state">Add your Supabase key in <strong>config.js</strong> to show published news.</p>';
    return;
  }

  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  const media = path => {
    if (!path) return "";
    return db.storage.from("media").getPublicUrl(path).data.publicUrl;
  };

  const safeFilename = value =>
    String(value || "").replace(/[\\/:*?"<>|]/g, "-").trim();

  async function countEvent(functionName, id) {
    const { error } = await db.rpc(functionName, {
      [functionName === "increment_news_view" ? "p_news_id" : "p_song_id"]: id
    });

    if (error) {
      console.error("Counter error:", error.message);
      return false;
    }
    return true;
  }

  async function downloadSong(song, button, counter) {
    button.disabled = true;
    button.textContent = "Preparing...";

    try {
      const response = await fetch(media(song.audio_path));
      if (!response.ok) throw new Error("Could not download this song.");

      const blob = await response.blob();
      const extension = (song.audio_path.split(".").pop().split("?")[0] || "mp3").toLowerCase();
      const filename = `${safeFilename(song.artist)} - ${safeFilename(song.title)}.${extension}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);

      const counted = await countEvent("increment_song_download", song.id);
      if (counted) {
        counter.textContent = Number(counter.textContent) + 1;
      }

      button.textContent = "Downloaded";
    } catch (error) {
      console.error(error);
      button.textContent = "Download failed";
    } finally {
      button.disabled = false;
      setTimeout(() => button.textContent = "Download", 2500);
    }
  }

  async function load() {
    const [songs, news] = await Promise.all([
      db.from("songs").select("*").order("created_at", { ascending: false }),
      db.from("news").select("*").order("created_at", { ascending: false })
    ]);

    if (songs.error) {
      musicEl.innerHTML = `<p class="empty-state">Could not load music: ${escapeHtml(songs.error.message)}</p>`;
    } else if (!songs.data.length) {
      musicEl.innerHTML = '<p class="empty-state">No releases published yet. Check back soon.</p>';
    } else {
      musicEl.innerHTML = songs.data.map(s => `
        <article class="music-card">
          <div class="cover">
            ${s.cover_path
              ? `<img src="${escapeHtml(media(s.cover_path))}" alt="Cover for ${escapeHtml(s.title)}">`
              : '<span class="cover-placeholder">L</span>'}
          </div>
          <div class="card-content">
            <p class="eyebrow">LATEST RELEASE</p>
            <h3>${escapeHtml(s.title)}</h3>
            <p class="muted">${escapeHtml(s.artist)}</p>

            <audio controls preload="none" src="${escapeHtml(media(s.audio_path))}">
              Your browser does not support audio.
            </audio>

            <p class="song-stats">
              <span>▶ <span class="stream-count">${Number(s.stream_count || 0)}</span> streams</span>
              ·
              <span>↓ <span class="download-count">${Number(s.download_count || 0)}</span> downloads</span>
            </p>

            <button type="button" class="button button-light download-button">Download</button>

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
        const audio = card.querySelector("audio");
        const button = card.querySelector(".download-button");
        const streamCounter = card.querySelector(".stream-count");
        const downloadCounter = card.querySelector(".download-count");

        let streamCounted = false;

        audio.addEventListener("playing", async () => {
          if (streamCounted) return;
          streamCounted = true;

          const counted = await countEvent("increment_song_stream", song.id);
          if (counted) {
            streamCounter.textContent = Number(streamCounter.textContent) + 1;
          }
        });

        button.addEventListener("click", () =>
          downloadSong(song, button, downloadCounter)
        );
      });
    }

    if (news.error) {
      newsEl.innerHTML = `<p class="empty-state">Could not load news: ${escapeHtml(news.error.message)}</p>`;
    } else if (!news.data.length) {
      newsEl.innerHTML = '<p class="empty-state">No news posted yet.</p>';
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
            <p class="news-stats">👁 <span class="view-count">${Number(n.view_count || 0)}</span> views</p>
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

          const success = await countEvent("increment_news_view", newsItem.id);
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

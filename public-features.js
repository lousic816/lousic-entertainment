
(() => {
  "use strict";

  const config = window.LOUSIC_CONFIG || {};

  if (!window.supabase || !config.supabaseUrl || !config.supabaseAnonKey) {
    console.error("Lousic: Supabase configuration is missing.");
    return;
  }

  const db = window.supabase.createClient(
    config.supabaseUrl,
    config.supabaseAnonKey
  );

  const $ = id => document.getElementById(id);

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));

  const safeHttpUrl = value => {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  };

  const dateText = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
  };

  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = "public-features.css";
  document.head.appendChild(stylesheet);

  // UPCOMING RELEASES
  let countdownTimer = null;

  function countdownText(premiereAt) {
    const target = new Date(premiereAt).getTime();
    const difference = target - Date.now();

    if (!Number.isFinite(target)) return "Premiere date unavailable";
    if (difference <= 0) return "Premiere time reached";

    const seconds = Math.floor(difference / 1000);
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    return `${days}d ${hours}h ${minutes}m ${remainingSeconds}s`;
  }

  async function loadUpcomingReleases() {
    const container = $("upcoming-list");
    if (!container) return;

    container.innerHTML = '<p class="empty-state">Loading upcoming releases…</p>';

    const { data, error } = await db
      .from("upcoming_releases")
      .select("id,title,artist,genre,description,cover_url,premiere_at")
      .eq("published", true)
      .order("premiere_at", { ascending: true });

    if (error) {
      console.error("Upcoming releases:", error.message);
      container.innerHTML = '<p class="empty-state">Upcoming releases are temporarily unavailable.</p>';
      return;
    }

    if (!data || !data.length) {
      container.innerHTML = '<p class="empty-state">No upcoming releases announced yet. Check back soon!</p>';
      return;
    }

    container.innerHTML = data.map(release => {
      const image = safeHttpUrl(release.cover_url);
      const description = release.description
        ? `<p class="feature-description">${escapeHtml(release.description)}</p>`
        : "";

      return `
        <article class="release-card">
          ${image
            ? `<img class="release-image" src="${escapeHtml(image)}" alt="${escapeHtml(release.title)} cover" loading="lazy">`
            : `<div class="release-image release-placeholder">L</div>`}
          <div class="release-copy">
            <p class="eyebrow">UPCOMING RELEASE</p>
            <h3>${escapeHtml(release.title)}</h3>
            <p class="muted">${escapeHtml(release.artist)}</p>
            ${release.genre ? `<span class="genre-label">${escapeHtml(release.genre)}</span>` : ""}
            ${description}
            <time class="premiere-date" datetime="${escapeHtml(release.premiere_at)}">Premiere: ${escapeHtml(dateText(release.premiere_at))}</time>
            <div class="countdown-box">
              <span class="countdown-label">COUNTDOWN</span>
              <strong class="release-countdown" role="timer" aria-live="off" aria-label="Time until premiere" data-premiere="${escapeHtml(release.premiere_at)}">
                ${escapeHtml(countdownText(release.premiere_at))}
              </strong>
            </div>
          </div>
        </article>`;
    }).join("");

    if (countdownTimer) clearInterval(countdownTimer);

    const updateCountdowns = () => {
      container.querySelectorAll(".release-countdown").forEach(element => {
        element.textContent = countdownText(element.dataset.premiere);
      });
    };

    updateCountdowns();
    if (!document.hidden) countdownTimer = setInterval(updateCountdowns, 1000);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (countdownTimer) clearInterval(countdownTimer);
        countdownTimer = null;
      } else if (!countdownTimer) {
        updateCountdowns();
        countdownTimer = setInterval(updateCountdowns, 1000);
      }
    }, { once: true });
  }

  // ARTIST OF THE WEEK
  async function loadArtistOfWeek() {
    const container = $("artist-week-content");
    if (!container) return;

    container.innerHTML = '<p class="empty-state">Loading featured artist…</p>';

    const { data, error } = await db
      .from("artist_of_week")
      .select("*")
      .eq("active", true)
      .order("week_start", { ascending: false })
      .limit(1);

    if (error) {
      console.error("Artist of the Week:", error.message);
      container.innerHTML = '<p class="empty-state">The featured artist is temporarily unavailable.</p>';
      return;
    }

    if (!data || !data.length) {
      container.innerHTML = '<p class="empty-state">Our next featured artist will be announced soon.</p>';
      return;
    }

    const artist = data[0];
    const image = safeHttpUrl(artist.image_url);
    const songUrl = safeHttpUrl(artist.featured_song_url);

    container.innerHTML = `
      <article class="artist-feature-card">
        <div class="artist-feature-image">
          ${image
            ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(artist.artist_name)}" loading="lazy">`
            : `<div class="artist-placeholder">L</div>`}
        </div>
        <div class="artist-feature-copy">
          <p class="eyebrow">THIS WEEK'S FEATURED ARTIST</p>
          <h3>${escapeHtml(artist.artist_name)}</h3>
          <p class="artist-week-date">Week starting ${escapeHtml(artist.week_start)}</p>
          <p class="artist-biography">${escapeHtml(artist.biography)}</p>
          ${artist.featured_song_title ? `
            <div class="artist-feature-song">
              <span class="eyebrow">FEATURED SONG</span>
              <p>${escapeHtml(artist.featured_song_title)}</p>
              ${songUrl
                ? `<a class="button button-primary" href="${escapeHtml(songUrl)}" target="_blank" rel="noopener noreferrer">Listen to song ↗</a>`
                : ""}
            </div>` : ""}
        </div>
      </article>`;
  }

  // AUDIO FILE SUBMISSIONS
  const submissionForm = $("public-submission-form");

  function safeUploadName(name) {
    const cleaned = String(name || "file")
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .slice(-80);

    return cleaned || "file";
  }

  function validAudioFile(file) {
    const extension = file.name.split(".").pop().toLowerCase();
    return ["mp3", "wav", "m4a", "aac"].includes(extension);
  }

  function validCoverFile(file) {
    const extension = file.name.split(".").pop().toLowerCase();
    return ["jpg", "jpeg", "png", "webp"].includes(extension);
  }

  submissionForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const button = submissionForm.querySelector('button[type="submit"]');
    const status = $("public-submission-status");

    if (!button || !status) return;

    if ($("submission-website")?.value.trim()) {
      submissionForm.reset();
      status.textContent = "Thank you. Your submission has been received.";
      return;
    }

    const artist = $("submission-artist").value.trim();
    const title = $("submission-title").value.trim();
    const genre = $("submission-genre").value.trim();
    const email = $("submission-email").value.trim();
    const note = $("submission-message").value.trim();
    const audioFile = $("submission-audio").files[0];
    const coverFile = $("submission-cover").files[0];

    if (!artist || !title || !email || !audioFile) {
      status.textContent = "Please complete all required fields and choose an audio file.";
      status.className = "message error";
      return;
    }

    if (!validAudioFile(audioFile)) {
      status.textContent = "Choose an MP3, WAV, M4A or AAC audio file.";
      status.className = "message error";
      return;
    }

    if (audioFile.size > 30 * 1024 * 1024) {
      status.textContent = "Your audio file must be 30 MB or smaller.";
      status.className = "message error";
      return;
    }

    if (coverFile && !validCoverFile(coverFile)) {
      status.textContent = "Cover artwork must be JPG, PNG or WebP.";
      status.className = "message error";
      return;
    }

    if (coverFile && coverFile.size > 8 * 1024 * 1024) {
      status.textContent = "Cover artwork must be 8 MB or smaller.";
      status.className = "message error";
      return;
    }

    if (artist.length > 100 || title.length > 120 ||
        email.length > 254 || note.length > 1500) {
      status.textContent = "One or more fields are too long.";
      status.className = "message error";
      return;
    }

    button.disabled = true;
    button.textContent = "Uploading…";
    status.textContent = "Uploading your files. Please keep this page open.";
    status.className = "message";

    const folder = `incoming/${crypto.randomUUID()}`;
    const uploadedPaths = [];

    try {
      const audioPath = `${folder}/${safeUploadName(audioFile.name)}`;

      const { error: audioError } = await db.storage
        .from("music-submissions")
        .upload(audioPath, audioFile, {
          upsert: false,
          contentType: audioFile.type || "application/octet-stream"
        });

      if (audioError) throw audioError;
      uploadedPaths.push(audioPath);

      let coverPath = null;

      if (coverFile) {
        button.textContent = "Uploading artwork…";
        coverPath = `${folder}/cover-${safeUploadName(coverFile.name)}`;

        const { error: coverError } = await db.storage
          .from("music-submissions")
          .upload(coverPath, coverFile, {
            upsert: false,
            contentType: coverFile.type
          });

        if (coverError) throw coverError;
        uploadedPaths.push(coverPath);
      }

      button.textContent = "Sending submission…";

      const { error: insertError } = await db
        .from("music_submissions")
        .insert({
          artist_name: artist,
          song_title: title,
          genre: genre || null,
          contact_email: email,
          demo_url: null,
          audio_path: audioPath,
          cover_path: coverPath,
          message: note || null,
          status: "pending"
        });

      if (insertError) throw insertError;

      submissionForm.reset();
      status.textContent =
        "Your music has been submitted successfully! Our team will review it.";
      status.className = "message";

    } catch (error) {
      console.error("Music submission:", error);

      // Remove any files uploaded before a later step failed.
      if (uploadedPaths.length) {
        const { error: cleanupError } = await db.storage
          .from("music-submissions")
          .remove(uploadedPaths);

        if (cleanupError) {
          console.warn("Some unlinked upload files may need admin cleanup:", cleanupError.message);
        }
      }

      status.textContent =
        error.message || "We couldn't submit your music. Please try again.";
      status.className = "message error";

    } finally {
      button.disabled = false;
      button.textContent = "Submit audio file";
    }
  });

  async function start() {
    await Promise.all([
      loadUpcomingReleases(),
      loadArtistOfWeek()
    ]);
  }

  start();
})();

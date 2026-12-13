
(() => {
  const cfg = window.LOUSIC_CONFIG || {};
  const ready = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseAnonKey.includes("PASTE_");

  const $ = id => document.getElementById(id);

  $("year").textContent = new Date().getFullYear();

  const say = (id, message, bad = false) => {
    $(id).textContent = message;
    $(id).className = "message " + (bad ? "error" : "");
  };

  const safeName = name =>
    name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "-").slice(-90);

  const validUrl = value => {
    if (!value) return null;
    try {
      const u = new URL(value);
      return ["https:", "http:"].includes(u.protocol) ? u.href : null;
    } catch {
      return null;
    }
  };

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const numberFormat = value =>
    Number(value || 0).toLocaleString();

  if (!ready) {
    say("login-message", "Set your Supabase anon/publishable key in config.js first.", true);
    $("login-form").addEventListener("submit", e => e.preventDefault());
    return;
  }

  const db = window.supabase.createClient(
    cfg.supabaseUrl,
    cfg.supabaseAnonKey
  );

  const mediaUrl = path => path
    ? db.storage.from("media").getPublicUrl(path).data.publicUrl
    : null;

  let busy = false;

  async function checkSession() {
    const { data: { session } } = await db.auth.getSession();

    if (session) {
      const { data: allowed, error } = await db.rpc("is_lousic_admin");

      if (error || !allowed) {
        await db.auth.signOut();
        $("login-panel").hidden = false;
        $("dashboard").hidden = true;
        say("login-message", "This account is not authorised as an administrator.", true);
        return;
      }

      $("login-panel").hidden = true;
      $("dashboard").hidden = false;

      await Promise.all([
        loadManage(),
        loadAnalytics()
      ]);
    } else {
      $("login-panel").hidden = false;
      $("dashboard").hidden = true;
    }
  }

  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    say("login-message", "Signing in…");

    const { error } = await db.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) {
      say("login-message", error.message, true);
      return;
    }

    await checkSession();
  });

  $("logout-btn").addEventListener("click", async () => {
    await db.auth.signOut();
    $("dashboard").hidden = true;
    $("login-panel").hidden = false;
  });

  // FILE UPLOAD
  async function upload(file, folder) {
    if (!file) return null;

    const allowed = folder === "audio"
      ? /^(audio\/|application\/octet-stream)/.test(file.type)
      : file.type.startsWith("image/");

    if (!allowed) {
      throw new Error(
        folder === "audio"
          ? "Please choose an audio file."
          : "Please choose an image."
      );
    }

    const max = folder === "audio"
      ? 30 * 1024 * 1024
      : 8 * 1024 * 1024;

    if (file.size > max) {
      throw new Error(
        folder === "audio"
          ? "Audio file must be 30 MB or smaller."
          : "Image must be 8 MB or smaller."
      );
    }

    const path = `${folder}/${Date.now()}-${safeName(file.name)}`;

    const { error } = await db.storage
      .from("media")
      .upload(path, file, {
        upsert: false,
        contentType: file.type || undefined
      });

    if (error) throw error;
    return path;
  }

  // ANALYTICS DASHBOARD
  async function loadAnalytics() {
    say("analytics-message", "Loading analytics…");

    const [songsResult, newsResult] = await Promise.all([
      db.from("songs")
        .select("id,title,artist,stream_count,download_count,published"),

      db.from("news")
        .select("id,view_count,published")
    ]);

    if (songsResult.error || newsResult.error) {
      say(
        "analytics-message",
        songsResult.error?.message || newsResult.error?.message ||
          "Could not load analytics.",
        true
      );
      return;
    }

    const songs = songsResult.data || [];
    const news = newsResult.data || [];

    // Public-facing totals include only content marked as published.
    const publishedSongs = songs.filter(song => song.published === true);
    const publishedNews = news.filter(item => item.published === true);

    const totalStreams = publishedSongs.reduce(
      (sum, song) => sum + Number(song.stream_count || 0), 0
    );

    const totalDownloads = publishedSongs.reduce(
      (sum, song) => sum + Number(song.download_count || 0), 0
    );

    const totalViews = publishedNews.reduce(
      (sum, item) => sum + Number(item.view_count || 0), 0
    );

    $("analytics-streams").textContent = numberFormat(totalStreams);
    $("analytics-downloads").textContent = numberFormat(totalDownloads);
    $("analytics-views").textContent = numberFormat(totalViews);
    $("analytics-songs").textContent = numberFormat(publishedSongs.length);
    $("analytics-news").textContent = numberFormat(publishedNews.length);

    const topStreams = [...publishedSongs]
      .sort((a, b) =>
        Number(b.stream_count || 0) - Number(a.stream_count || 0)
      )
      .slice(0, 5);

    $("analytics-top-streams").innerHTML = topStreams.length
      ? topStreams.map((song, index) => `
          <div class="manage-row">
            <span>
              <b>${index + 1}. ${escapeHtml(song.title)}</b>
              <br>
              <small>${escapeHtml(song.artist)}</small>
            </span>
            <b>${numberFormat(song.stream_count)}</b>
          </div>
        `).join("")
      : '<p class="muted">No songs published yet.</p>';

    const topDownloads = [...publishedSongs]
      .sort((a, b) =>
        Number(b.download_count || 0) - Number(a.download_count || 0)
      )
      .slice(0, 5);

    $("analytics-top-downloads").innerHTML = topDownloads.length
      ? topDownloads.map((song, index) => `
          <div class="manage-row">
            <span>
              <b>${index + 1}. ${escapeHtml(song.title)}</b>
              <br>
              <small>${escapeHtml(song.artist)}</small>
            </span>
            <b>${numberFormat(song.download_count)}</b>
          </div>
        `).join("")
      : '<p class="muted">No songs published yet.</p>';

    say("analytics-message", "Analytics updated successfully.");
  }

  $("refresh-analytics-btn").addEventListener("click", async () => {
    const button = $("refresh-analytics-btn");
    button.disabled = true;
    button.textContent = "Refreshing…";

    try {
      await loadAnalytics();
    } finally {
      button.disabled = false;
      button.textContent = "Refresh";
    }
  });

  // UPLOAD NEW SONG
  $("song-form").addEventListener("submit", async e => {
    e.preventDefault();

    if (busy) return;
    busy = true;

    const button = $("song-form").querySelector('button[type="submit"]');
    button.disabled = true;

    let audioPath = null;
    let coverPath = null;
    let inserted = false;

    try {
      say("song-message", "Uploading files…");

      const audio = $("song-audio").files[0];
      audioPath = await upload(audio, "audio");
      coverPath = await upload($("song-cover").files[0], "covers");

      const links = [
        $("song-spotify").value.trim(),
        $("song-youtube").value.trim(),
        $("song-audiomack").value.trim()
      ];

      if (links.some(v => v && !validUrl(v))) {
        throw new Error("One of your streaming links is not a valid http/https URL.");
      }

      const payload = {
        title: $("song-title").value.trim(),
        artist: $("song-artist").value.trim(),
        genre: $("song-genre").value.trim() || null,
        lyrics: $("song-lyrics").value.trim() || null,
        audio_url: mediaUrl(audioPath),
        cover_url: mediaUrl(coverPath),
        spotify: validUrl(links[0]),
        youtube: validUrl(links[1]),
        audiomack: validUrl(links[2]),
        published: true
      };

      const { error } = await db.from("songs").insert(payload);
      if (error) throw error;

      inserted = true;
      $("song-form").reset();
      say("song-message", "Song published successfully.");

      await Promise.all([loadManage(), loadAnalytics()]);

    } catch (err) {
      if (!inserted && (audioPath || coverPath)) {
        await db.storage.from("media").remove(
          [audioPath, coverPath].filter(Boolean)
        );
      }

      say("song-message", err.message || "Upload failed.", true);

    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  // PUBLISH NEWS
  $("news-form").addEventListener("submit", async e => {
    e.preventDefault();

    if (busy) return;
    busy = true;

    const button = $("news-form").querySelector('button[type="submit"]');
    button.disabled = true;

    let imagePath = null;
    let inserted = false;

    try {
      say("news-message", "Publishing news…");
      imagePath = await upload($("news-image").files[0], "news");

      const { error } = await db.from("news").insert({
        title: $("news-title").value.trim(),
        body: $("news-body").value.trim(),
        image_path: imagePath
      });

      if (error) throw error;

      inserted = true;
      $("news-form").reset();
      say("news-message", "News published successfully.");

      await Promise.all([loadManage(), loadAnalytics()]);

    } catch (err) {
      if (!inserted && imagePath) {
        await db.storage.from("media").remove([imagePath]);
      }

      say("news-message", err.message || "Publishing failed.", true);

    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  // LOAD SONGS AND NEWS
  async function loadManage() {
    const [songs, news] = await Promise.all([
      db.from("songs")
        .select("id,title,artist,created_at")
        .order("created_at", { ascending: false }),

      db.from("news")
        .select("id,title,created_at")
        .order("created_at", { ascending: false })
    ]);

    if (songs.error || news.error) {
      $("manage-list").textContent = "Could not load content list.";
      return;
    }

    const rows = [
      ...songs.data.map(x => ({
        type: "Song",
        id: x.id,
        title: `${x.title} — ${x.artist}`
      })),

      ...news.data.map(x => ({
        type: "News",
        id: x.id,
        title: x.title
      }))
    ];

    $("manage-list").innerHTML = rows.length
      ? rows.map(x => `
          <div class="manage-row">
            <span>
              <b>${x.type}</b> · ${escapeHtml(x.title)}
            </span>

            ${x.type === "Song" ? `
              <button class="edit-btn" data-id="${escapeHtml(x.id)}">
                Edit
              </button>
            ` : ""}

            <button
              class="delete-btn"
              data-type="${x.type}"
              data-id="${escapeHtml(x.id)}"
            >
              Delete
            </button>
          </div>
        `).join("")
      : '<p class="muted">Nothing published yet.</p>';

    $("manage-list").querySelectorAll(".edit-btn").forEach(btn => {
      btn.addEventListener("click", () => openEdit(btn.dataset.id));
    });

    $("manage-list").querySelectorAll(".delete-btn").forEach(btn => {
      btn.addEventListener("click", () => removeItem(btn));
    });
  }

  // OPEN SONG EDITOR
  async function openEdit(id) {
    if (busy) return;

    say("edit-song-message", "Loading song…");

    const { data: song, error } = await db
      .from("songs")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      say("edit-song-message", error.message, true);
      return;
    }

    $("edit-song-id").value = song.id;
    $("edit-song-title").value = song.title || "";
    $("edit-song-artist").value = song.artist || "";
    $("edit-song-genre").value = song.genre || "";
    $("edit-song-lyrics").value = song.lyrics || "";
    $("edit-song-spotify").value = song.spotify || song.spotify_url || "";
    $("edit-song-youtube").value = song.youtube || song.youtube_url || "";
    $("edit-song-audiomack").value = song.audiomack || song.audiomack_url || "";
    $("edit-song-cover").value = "";

    $("edit-song-panel").hidden = false;
    say("edit-song-message", "Editing: " + song.title);

    $("edit-song-panel").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  // SAVE SONG EDITS
  $("edit-song-form").addEventListener("submit", async e => {
    e.preventDefault();

    if (busy) return;
    busy = true;

    const button = $("edit-song-form").querySelector('button[type="submit"]');
    button.disabled = true;

    let newCoverPath = null;

    try {
      say("edit-song-message", "Saving changes…");

      const links = [
        $("edit-song-spotify").value.trim(),
        $("edit-song-youtube").value.trim(),
        $("edit-song-audiomack").value.trim()
      ];

      if (links.some(v => v && !validUrl(v))) {
        throw new Error("One of your streaming links is not a valid http/https URL.");
      }

      const coverFile = $("edit-song-cover").files[0];

      if (coverFile) {
        newCoverPath = await upload(coverFile, "covers");
      }

      const updates = {
        title: $("edit-song-title").value.trim(),
        artist: $("edit-song-artist").value.trim(),
        genre: $("edit-song-genre").value.trim() || null,
        lyrics: $("edit-song-lyrics").value.trim() || null,
        spotify: validUrl(links[0]),
        youtube: validUrl(links[1]),
        audiomack: validUrl(links[2])
      };

      if (newCoverPath) {
        updates.cover_url = mediaUrl(newCoverPath);
      }

      // Audio path and counters are deliberately not changed.
      const { error } = await db
        .from("songs")
        .update(updates)
        .eq("id", $("edit-song-id").value);

      if (error) throw error;

      $("edit-song-form").reset();
      $("edit-song-panel").hidden = true;

      say("edit-song-message", "Song updated successfully.");

      await Promise.all([loadManage(), loadAnalytics()]);

    } catch (err) {
      if (newCoverPath) {
        await db.storage.from("media").remove([newCoverPath]);
      }

      say("edit-song-message", err.message || "Could not update song.", true);

    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  // CANCEL EDITING
  $("cancel-edit-btn").addEventListener("click", () => {
    $("edit-song-form").reset();
    $("edit-song-panel").hidden = true;
    say("edit-song-message", "");
  });

  // DELETE SONG OR NEWS
  async function removeItem(btn) {
    if (!confirm("Delete this published item?")) return;

    btn.disabled = true;

    const table = btn.dataset.type === "Song" ? "songs" : "news";

    const { error } = await db
      .from(table)
      .delete()
      .eq("id", btn.dataset.id);

    if (error) {
      alert(error.message);
      btn.disabled = false;
      return;
    }

    await Promise.all([loadManage(), loadAnalytics()]);
  }

  db.auth.onAuthStateChange(() => {
    setTimeout(checkSession, 0);
  });

  checkSession();
})();

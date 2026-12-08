
(() => {
  "use strict";

  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;

  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const $ = id => document.getElementById(id);

  const form = $("album-form");
  if (!form) return;

  const status = $("album-message");
  const list = $("admin-albums-list");
  const tracksInput = $("album-audio");
  const titlesBox = $("album-track-titles");
  const publishButton = $("album-publish-btn");

  let authorised = false;
  let busy = false;
  let selectedFiles = [];

  const say = (message, error = false) => {
    status.textContent = message;
    status.className = "message" + (error ? " error" : "");
  };

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;",
      '"': "&quot;", "'": "&#39;"
    }[c]));

  const safeName = name =>
    String(name || "file").normalize("NFKD")
      .replace(/[^a-zA-Z0-9._-]/g, "-").slice(-90);

  const audioExtensions = ["mp3", "wav", "m4a", "aac"];

  function renderTrackTitles() {
    titlesBox.innerHTML = "";

    selectedFiles.forEach((file, index) => {
      const title = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");

      const label = document.createElement("label");
      label.textContent = `Track ${index + 1}`;

      const input = document.createElement("input");
      input.type = "text";
      input.required = true;
      input.maxLength = 100;
      input.value = title;
      input.dataset.trackIndex = index;

      label.appendChild(input);
      titlesBox.appendChild(label);
    });
  }

  tracksInput.addEventListener("change", () => {
    selectedFiles = Array.from(tracksInput.files || []);

    if (selectedFiles.length > 30) {
      selectedFiles = [];
      tracksInput.value = "";
      titlesBox.innerHTML = "";
      say("Choose no more than 30 tracks at once.", true);
      return;
    }

    renderTrackTitles();
    say(`${selectedFiles.length} track(s) selected.`);
  });

  async function checkAccess() {
    const { data: sessionData } = await db.auth.getSession();

    if (!sessionData.session) {
      authorised = false;
      return;
    }

    const { data, error } = await db.rpc("is_lousic_admin");
    authorised = !error && data === true;

    if (authorised) await loadAlbums();
  }

  db.auth.onAuthStateChange((event, session) => {
    authorised = false;
    if (session) setTimeout(checkAccess, 200);
  });

  async function uploadFile(file, path) {
    const { error } = await db.storage.from("media").upload(path, file, {
      upsert: false,
      contentType: file.type || "application/octet-stream"
    });

    if (error) throw error;
    return path;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!authorised) {
      say("Please sign in with your administrator account first.", true);
      return;
    }

    if (busy) return;

    const title = $("album-title").value.trim();
    const artist = $("album-artist").value.trim();
    const genre = $("album-genre").value.trim();
    const type = $("album-type").value;
    const releaseDate = $("album-release-date").value || null;
    const coverFile = $("album-cover").files[0];

    if (!title || !artist || !selectedFiles.length || !coverFile) {
      say("Enter the project details, choose a cover and select your tracks.", true);
      return;
    }

    if (!["album", "ep"].includes(type)) {
      say("Choose Album or EP.", true);
      return;
    }

    for (const file of selectedFiles) {
      const ext = file.name.split(".").pop().toLowerCase();

      if (!audioExtensions.includes(ext)) {
        say(`Unsupported audio file: ${file.name}`, true);
        return;
      }

      if (file.size > 30 * 1024 * 1024) {
        say(`${file.name} is larger than 30 MB.`, true);
        return;
      }
    }

    if (!coverFile.type.startsWith("image/") ||
        coverFile.size > 8 * 1024 * 1024) {
      say("Choose a valid cover image no larger than 8 MB.", true);
      return;
    }

    const trackTitles = Array.from(
      titlesBox.querySelectorAll("input")
    ).map(input => input.value.trim());

    if (trackTitles.length !== selectedFiles.length ||
        trackTitles.some(value => !value)) {
      say("Please enter a title for every track.", true);
      return;
    }

    busy = true;
    publishButton.disabled = true;

    const uploadedPaths = [];
    const insertedSongIds = [];
    let albumId = null;

    try {
      say("Creating your project…");

      const coverPath =
        `albums/${crypto.randomUUID()}-${safeName(coverFile.name)}`;

      await uploadFile(coverFile, coverPath);
      uploadedPaths.push(coverPath);

      const { data: album, error: albumError } = await db
        .from("albums")
        .insert({
          title,
          artist,
          release_type: type,
          genre: genre || null,
          release_date: releaseDate,
          cover_path: coverPath
        })
        .select("id")
        .single();

      if (albumError) throw albumError;
      albumId = album.id;

      const trackRows = [];

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];

        say(`Uploading track ${i + 1} of ${selectedFiles.length}…`);

        const audioPath =
          `audio/${crypto.randomUUID()}-${safeName(file.name)}`;

        await uploadFile(file, audioPath);
        uploadedPaths.push(audioPath);

        const { data: song, error: songError } = await db
          .from("songs")
          .insert({
            title: trackTitles[i],
            artist,
            genre: genre || null,
            audio_path: audioPath,
            cover_path: coverPath
          })
          .select("id")
          .single();

        if (songError) throw songError;

        insertedSongIds.push(song.id);

        trackRows.push({
          album_id: albumId,
          song_id: song.id,
          track_number: i + 1
        });
      }

      say("Saving track order…");

      const { error: tracksError } = await db
        .from("album_tracks")
        .insert(trackRows);

      if (tracksError) throw tracksError;

      form.reset();
      selectedFiles = [];
      titlesBox.innerHTML = "";

      say(`${type.toUpperCase()} published successfully with ${trackRows.length} tracks!`);

      await loadAlbums();

    } catch (error) {
      console.error("Album upload:", error);

      if (insertedSongIds.length) {
        await db.from("songs").delete().in("id", insertedSongIds);
      }

      if (albumId) {
        await db.from("albums").delete().eq("id", albumId);
      }

      if (uploadedPaths.length) {
        await db.storage.from("media").remove(uploadedPaths);
      }

      say(error.message || "The project could not be published.", true);

    } finally {
      busy = false;
      publishButton.disabled = false;
    }
  });

  async function loadAlbums() {
    if (!authorised) return;

    list.innerHTML = "<p>Loading albums…</p>";

    const { data, error } = await db
      .from("albums")
      .select("id,title,artist,release_type,release_date,album_tracks(song_id)")
      .order("created_at", { ascending: false });

    if (error) {
      list.innerHTML = `<p class="message error">${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data.length) {
      list.innerHTML = "<p class='muted'>No albums or EPs yet.</p>";
      return;
    }

    list.innerHTML = data.map(album => `
      <div class="manage-row">
        <span>
          <b>${escapeHtml(album.title)}</b><br>
          <small>${escapeHtml(album.artist)} · ${escapeHtml(album.release_type.toUpperCase())} · ${(album.album_tracks || []).length} tracks</small>
        </span>
        <button class="delete-btn" data-delete-album="${album.id}" type="button">Delete</button>
      </div>
    `).join("");
  }

  list.addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-album]");
    if (!button || !authorised || busy) return;

    if (!confirm("Delete this album and all its tracks from the website?")) return;

    busy = true;
    button.disabled = true;

    try {
      const albumId = Number(button.dataset.deleteAlbum);

      const { data: tracks, error: readError } = await db
        .from("album_tracks")
        .select("song_id")
        .eq("album_id", albumId);

      if (readError) throw readError;

      const songIds = (tracks || []).map(track => track.song_id);

      const { data: album, error: albumReadError } = await db
        .from("albums")
        .select("cover_path")
        .eq("id", albumId)
        .single();

      if (albumReadError) throw albumReadError;

      const { data: songs, error: songsError } = songIds.length
        ? await db.from("songs")
            .select("id,audio_path")
            .in("id", songIds)
        : { data: [], error: null };

      if (songsError) throw songsError;

      const { error: deleteError } = await db
        .from("songs")
        .delete()
        .in("id", songIds);

      if (deleteError && songIds.length) throw deleteError;

      const { error: albumDeleteError } = await db
        .from("albums")
        .delete()
        .eq("id", albumId);

      if (albumDeleteError) throw albumDeleteError;

      const paths = [
        album.cover_path,
        ...(songs || []).map(song => song.audio_path)
      ].filter(Boolean);

      if (paths.length) {
        const { error: storageError } =
          await db.storage.from("media").remove(paths);

        if (storageError) {
          console.warn("Some media files could not be removed:", storageError.message);
        }
      }

      say("Album and its tracks deleted.");
      await loadAlbums();

    } catch (error) {
      say(error.message || "Could not delete the album.", true);
      button.disabled = false;
    } finally {
      busy = false;
    }
  });

  checkAccess();
})();

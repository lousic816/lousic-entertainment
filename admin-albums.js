
(() => {
  "use strict";

  const cfg = window.LOUSIC_CONFIG || {};

  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    console.error("Album manager: Supabase configuration is missing.");
    return;
  }

  const db = window.supabase.createClient(
    cfg.supabaseUrl,
    cfg.supabaseAnonKey
  );

  const $ = id => document.getElementById(id);

  const form = $("album-form");
  const status = $("album-message");
  const list = $("admin-albums-list");
  const tracksInput = $("album-audio");
  const titlesBox = $("album-track-titles");
  const publishButton = $("album-publish-btn");

  if (!form || !status || !list || !tracksInput || !titlesBox || !publishButton) {
    console.error("Album manager: Required admin HTML elements are missing.");
    return;
  }

  let authorised = false;
  let busy = false;
  let selectedFiles = [];
  let editingAlbumId = null;
  let editingTracks = [];
  let accessCheckNumber = 0;

  const audioExtensions = ["mp3", "wav", "m4a", "aac"];

  function say(message, error = false) {
    status.textContent = message;
    status.className = "message" + (error ? " error" : "");
  }

  function editSay(message, error = false) {
    const el = $("album-edit-status");
    if (!el) return;
    el.textContent = message;
    el.className = "message" + (error ? " error" : "");
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[character]));
  }

  function safeName(name) {
    return String(name || "file")
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .slice(-90);
  }

  function mediaUrl(path) {
    if (!path) return "";

    if (/^https?:\/\//i.test(path)) return path;

    return db.storage.from("media").getPublicUrl(path).data.publicUrl;
  }

  async function uploadFile(file, path) {
    const { error } = await db.storage
      .from("media")
      .upload(path, file, {
        upsert: false,
        contentType: file.type || "application/octet-stream"
      });

    if (error) throw error;
    return path;
  }

  async function checkAccess() {
    const checkNumber = ++accessCheckNumber;

    try {
      const { data: sessionData, error: sessionError } =
        await db.auth.getSession();

      if (checkNumber !== accessCheckNumber) return;

      if (sessionError || !sessionData?.session) {
        authorised = false;
        list.innerHTML = "<p class='muted'>Sign in as an administrator to manage albums.</p>";
        return;
      }

      const { data, error } = await db.rpc("is_lousic_admin");

      if (checkNumber !== accessCheckNumber) return;

      authorised = !error && data === true;

      if (!authorised) {
        list.innerHTML = "<p class='message error'>Administrator access could not be verified.</p>";
        return;
      }

      await loadAlbums();

    } catch (error) {
      console.error("Album access check:", error);
      authorised = false;
      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message || "Could not verify administrator access.")}</p>`;
    }
  }

  // Check an existing login immediately when this script starts.
  // This fixes the issue where the album list stayed on Loading albums.
  db.auth.onAuthStateChange((event, session) => {
    authorised = false;
    accessCheckNumber++;

    if (session) {
      setTimeout(() => checkAccess(), 150);
    } else {
      list.innerHTML = "<p class='muted'>Sign in as an administrator to manage albums.</p>";
    }
  });

  // Initial check is essential when the admin is already signed in.
  checkAccess();

  function renderTrackTitles() {
    titlesBox.innerHTML = "";

    selectedFiles.forEach((file, index) => {
      const title = file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ");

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

  // PUBLISH A NEW ALBUM OR EP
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
            audio_url: mediaUrl(audioPath),
            cover_path: coverPath,
            published: true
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

  // LOAD ALBUMS
  async function loadAlbums() {
    if (!authorised) return;

    list.innerHTML = "<p>Loading albums…</p>";

    try {
      const { data, error } = await db
        .from("albums")
        .select("id,title,artist,release_type,release_date,album_tracks(song_id)")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!data || !data.length) {
        list.innerHTML = "<p class='muted'>No albums or EPs yet.</p>";
        return;
      }

      list.innerHTML = data.map(album => `
        <div class="manage-row">
          <span>
            <b>${escapeHtml(album.title)}</b><br>
            <small>
              ${escapeHtml(album.artist)} ·
              ${escapeHtml((album.release_type || "album").toUpperCase())} ·
              ${(album.album_tracks || []).length} tracks
            </small>
          </span>
          <span class="album-admin-actions">
            <button type="button" class="button button-outline"
              data-edit-album="${escapeHtml(album.id)}">Edit</button>
            <button type="button" class="delete-btn"
              data-delete-album="${escapeHtml(album.id)}">Delete</button>
          </span>
        </div>
      `).join("");

    } catch (error) {
      console.error("Load albums:", error);
      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message || "Could not load albums.")}</p>`;
    }
  }

  // CREATE THE EDITOR
  function ensureEditor() {
    let editor = $("album-edit-panel");
    if (editor) return editor;

    editor = document.createElement("section");
    editor.id = "album-edit-panel";
    editor.className = "admin-panel album-edit-panel";
    editor.hidden = true;

    editor.innerHTML = `
      <div class="album-editor-heading">
        <div>
          <p class="eyebrow">PROJECT MANAGEMENT</p>
          <h2>Edit album / EP</h2>
          <p class="muted">Update project details, artwork and tracklist.</p>
        </div>
        <button type="button" class="button button-outline" id="album-edit-close">Close</button>
      </div>

      <form id="album-edit-form" class="form-stack">
        <label>Project title
          <input id="album-edit-title" maxlength="150" required>
        </label>
        <label>Artist
          <input id="album-edit-artist" maxlength="100" required>
        </label>
        <label>Project type
          <select id="album-edit-type">
            <option value="album">Album</option>
            <option value="ep">EP</option>
          </select>
        </label>
        <label>Genre
          <input id="album-edit-genre" maxlength="80">
        </label>
        <label>Release date
          <input id="album-edit-date" type="date">
        </label>
        <label>Replace cover artwork (optional)
          <input id="album-edit-cover" type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp">
          <small class="muted">Maximum 8 MB.</small>
        </label>

        <div class="album-edit-track-area">
          <h3>Tracklist</h3>
          <p class="muted">
            Rename tracks, change their order, or remove a track from this
            album. Removing a track here does not delete its song from the
            main music collection.
          </p>
          <div id="album-edit-tracks"></div>
        </div>

        <button type="submit" class="button button-primary" id="album-edit-save">
          Save album changes
        </button>
        <p id="album-edit-status" class="message" role="status"></p>
      </form>
    `;

    list.parentNode.insertBefore(editor, list);

    $("album-edit-close").addEventListener("click", closeEditor);
    $("album-edit-form").addEventListener("submit", saveAlbumChanges);

    return editor;
  }

  function closeEditor() {
    const editor = $("album-edit-panel");
    if (editor) editor.hidden = true;

    editingAlbumId = null;
    editingTracks = [];
  }

  function renderEditTracks() {
    const box = $("album-edit-tracks");

    if (!editingTracks.length) {
      box.innerHTML = "<p class='muted'>No tracks in this project.</p>";
      return;
    }

    box.innerHTML = editingTracks.map((track, index) => `
      <div class="album-edit-track" data-track-index="${index}">
        <span class="album-edit-track-number">${index + 1}</span>
        <input type="text" maxlength="100" required
          value="${escapeHtml(track.title)}"
          data-track-title="${index}"
          aria-label="Track ${index + 1} title">
        <div class="album-edit-track-actions">
          <button type="button" class="button button-outline"
            data-track-up="${index}" ${index === 0 ? "disabled" : ""}
            aria-label="Move track up">↑</button>
          <button type="button" class="button button-outline"
            data-track-down="${index}"
            ${index === editingTracks.length - 1 ? "disabled" : ""}
            aria-label="Move track down">↓</button>
          <button type="button" class="delete-btn"
            data-track-remove="${index}">Remove</button>
        </div>
      </div>
    `).join("");
  }

  // ALBUM LIST ACTIONS
  list.addEventListener("click", async event => {
    const editButton = event.target.closest("[data-edit-album]");

    if (editButton) {
      await openAlbumEditor(Number(editButton.dataset.editAlbum));
      return;
    }

    const deleteButton = event.target.closest("[data-delete-album]");
    if (!deleteButton || !authorised || busy) return;

    if (!confirm("Delete this album and all its tracks from the website?")) return;

    busy = true;
    deleteButton.disabled = true;

    try {
      const albumId = Number(deleteButton.dataset.deleteAlbum);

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
        ? await db.from("songs").select("id,audio_path").in("id", songIds)
        : { data: [], error: null };

      if (songsError) throw songsError;

      if (songIds.length) {
        const { error } = await db.from("songs").delete().in("id", songIds);
        if (error) throw error;
      }

      const { error: albumDeleteError } = await db
        .from("albums").delete().eq("id", albumId);

      if (albumDeleteError) throw albumDeleteError;

      const paths = [
        album.cover_path,
        ...(songs || []).map(song => song.audio_path)
      ].filter(Boolean);

      if (paths.length) {
        const { error } = await db.storage.from("media").remove(paths);
        if (error) console.warn("Some media files could not be removed:", error.message);
      }

      say("Album and its tracks deleted.");
      closeEditor();
      await loadAlbums();

    } catch (error) {
      console.error("Delete album:", error);
      say(error.message || "Could not delete the album.", true);
      deleteButton.disabled = false;

    } finally {
      busy = false;
    }
  });

  // OPEN AN EXISTING PROJECT
  async function openAlbumEditor(albumId) {
    if (!authorised || busy) return;

    say("Loading album details…");

    try {
      ensureEditor();

      const { data: album, error: albumError } = await db
        .from("albums").select("*").eq("id", albumId).single();

      if (albumError) throw albumError;

      const { data: rows, error: rowsError } = await db
        .from("album_tracks")
        .select("song_id,track_number")
        .eq("album_id", albumId)
        .order("track_number", { ascending: true });

      if (rowsError) throw rowsError;

      const songIds = (rows || []).map(row => row.song_id);

      const { data: songs, error: songsError } = songIds.length
        ? await db.from("songs").select("id,title").in("id", songIds)
        : { data: [], error: null };

      if (songsError) throw songsError;

      const songMap = new Map(
        (songs || []).map(song => [String(song.id), song])
      );

      editingAlbumId = albumId;

      editingTracks = (rows || []).map(row => ({
        song_id: row.song_id,
        track_number: row.track_number,
        title: songMap.get(String(row.song_id))?.title || "Untitled"
      }));

      $("album-edit-title").value = album.title || "";
      $("album-edit-artist").value = album.artist || "";
      $("album-edit-type").value = album.release_type || "album";
      $("album-edit-genre").value = album.genre || "";
      $("album-edit-date").value = album.release_date || "";
      $("album-edit-cover").value = "";
      editSay("");

      renderEditTracks();

      const editor = $("album-edit-panel");
      editor.hidden = false;
      editor.scrollIntoView({ behavior: "smooth", block: "start" });

      say("Album loaded. Make your changes and save.");

    } catch (error) {
      console.error("Album editor:", error);
      say(error.message || "Could not load this album.", true);
    }
  }

  // TRACKLIST CONTROLS
  document.addEventListener("click", event => {
    const up = event.target.closest("[data-track-up]");
    const down = event.target.closest("[data-track-down]");
    const remove = event.target.closest("[data-track-remove]");

    if (!editingAlbumId || busy) return;

    if (up) {
      const index = Number(up.dataset.trackUp);
      if (index > 0) {
        [editingTracks[index - 1], editingTracks[index]] =
          [editingTracks[index], editingTracks[index - 1]];
        renderEditTracks();
      }
    }

    if (down) {
      const index = Number(down.dataset.trackDown);
      if (index < editingTracks.length - 1) {
        [editingTracks[index + 1], editingTracks[index]] =
          [editingTracks[index], editingTracks[index + 1]];
        renderEditTracks();
      }
    }

    if (remove) {
      const index = Number(remove.dataset.trackRemove);
      editingTracks.splice(index, 1);
      renderEditTracks();
    }
  });

  // SAVE EDITED PROJECT
  async function saveAlbumChanges(event) {
    event.preventDefault();

    if (!authorised || !editingAlbumId || busy) return;

    const albumId = editingAlbumId;
    const title = $("album-edit-title").value.trim();
    const artist = $("album-edit-artist").value.trim();
    const type = $("album-edit-type").value;
    const genre = $("album-edit-genre").value.trim();
    const releaseDate = $("album-edit-date").value || null;
    const coverFile = $("album-edit-cover").files[0];
    const editButton = $("album-edit-save");

    const titleInputs = Array.from(
      $("album-edit-tracks").querySelectorAll("[data-track-title]")
    );

    titleInputs.forEach(input => {
      const index = Number(input.dataset.trackTitle);
      if (editingTrac

(() => {
  "use strict";

  const cfg = window.LOUSIC_CONFIG || {};
  const $ = id => document.getElementById(id);

  const form = $("album-form");
  const status = $("album-message");
  const list = $("admin-albums-list");
  const tracksInput = $("album-audio");
  const titlesBox = $("album-track-titles");
  const publishButton = $("album-publish-btn");

  if (!window.supabase || !cfg.appwriteEndpoint || !cfg.appwriteProjectId) {
    console.error("Album manager: Appwrite configuration missing.");
    if (list) list.textContent = "Appwrite configuration is missing.";
    return;
  }

  if (!form || !status || !list || !tracksInput || !titlesBox || !publishButton) {
    console.error("Album manager: Required HTML elements are missing.");
    return;
  }

  const db = window.supabase.createClient(
    cfg.appwriteEndpoint,
    cfg.appwriteProjectId
  );

  let authorised = false;
  let busy = false;
  let selectedFiles = [];
  let editingAlbumId = null;
  let editingTracks = [];
  let availableSongs = [];

  const audioExtensions = ["mp3", "wav", "m4a", "aac"];

  function say(message, error = false) {
    status.textContent = message;
    status.className = "message" + (error ? " error" : "");
  }

  function editSay(message, error = false) {
    const element = $("album-edit-status");
    if (!element) return;
    element.textContent = message;
    element.className = "message" + (error ? " error" : "");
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
    const { data: uploadData, error } = await db.storage
      .from("media")
      .upload(path, file, {
        upsert: false,
        contentType: file.type || "application/octet-stream"
      });

    if (error) throw error;
    return uploadData?.path || path;
  }

  async function checkAccess() {
    authorised = false;
    list.innerHTML = "<p class='muted'>Checking administrator access…</p>";

    try {
      const { data: sessionData, error: sessionError } =
        await db.auth.getSession();

      if (sessionError) throw sessionError;

      if (!sessionData?.session) {
        list.innerHTML =
          "<p class='muted'>Sign in as an administrator to manage albums.</p>";
        return;
      }

      const { data, error } = await db.rpc("is_lousic_admin");

      if (error) throw error;

      if (!data) {
        list.innerHTML =
          "<p class='message error'>Administrator access could not be verified.</p>";
        return;
      }

      authorised = true;
      await loadAlbums();

    } catch (error) {
      console.error("Album access check:", error);
      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message || "Could not verify administrator access.")}</p>`;
    }
  }

  db.auth.onAuthStateChange((event, session) => {
    authorised = false;

    if (session) {
      setTimeout(checkAccess, 100);
    } else {
      list.innerHTML =
        "<p class='muted'>Sign in as an administrator to manage albums.</p>";
    }
  });

  async function loadAlbums() {
    if (!authorised) return;

    list.innerHTML = "<p class='muted'>Loading albums…</p>";

    try {
      const { data: albums, error: albumsError } = await db
        .from("albums")
        .select("id,title,artist,release_type,genre,release_date,cover_path,created_at")
        .order("created_at", { ascending: false });

      if (albumsError) throw albumsError;

      if (!albums || albums.length === 0) {
        list.innerHTML =
          "<p class='muted'>No albums or EPs have been published yet.</p>";
        return;
      }

      const albumIds = albums.map(album => album.id);

      const { data: tracks, error: tracksError } = await db
        .from("album_tracks")
        .select("album_id,song_id,track_number")
        .in("album_id", albumIds);

      if (tracksError) throw tracksError;

      const trackCounts = {};

      (tracks || []).forEach(track => {
        const id = String(track.album_id);
        trackCounts[id] = (trackCounts[id] || 0) + 1;
      });

      list.innerHTML = albums.map(album => {
        const cover = mediaUrl(album.cover_path);
        const count = trackCounts[String(album.id)] || 0;

        return `
          <article class="manage-row album-admin-row">
            <div>
              ${cover ? `
                <img
                  src="${escapeHtml(cover)}"
                  alt=""
                  style="width:64px;height:64px;object-fit:cover;border-radius:8px"
                >
              ` : ""}
              <strong>${escapeHtml(album.title)}</strong>
              <p class="muted">
                ${escapeHtml(album.artist)} ·
                ${escapeHtml((album.release_type || "album").toUpperCase())} ·
                ${count} tracks
              </p>
            </div>

            <div class="link-row">
              <button type="button" class="button button-outline" data-share-album-admin="${escapeHtml(album.id)}">Share</button>
              <button
                type="button"
                class="button button-outline"
                data-edit-album="${escapeHtml(album.id)}"
              >Edit</button>

              <button
                type="button"
                class="button button-outline"
                data-delete-album="${escapeHtml(album.id)}"
              >Delete</button>
            </div>
          </article>
        `;
      }).join("");

    } catch (error) {
      console.error("Albums loading error:", error);
      list.innerHTML =
        `<p class="message error">Albums could not be loaded: ${escapeHtml(error.message || "Unknown error")}</p>`;
    }
  }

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

    if (!title || !artist || !selectedFiles.length) {
      say("Enter the project details and select your tracks.", true);
      return;
    }

    if (!["album", "ep"].includes(type)) {
      say("Choose Album or EP.", true);
      return;
    }

    for (const file of selectedFiles) {
      const extension = file.name.split(".").pop().toLowerCase();

      if (!audioExtensions.includes(extension)) {
        say(`Unsupported audio file: ${file.name}`, true);
        return;
      }

      if (file.size > 30 * 1024 * 1024) {
        say(`${file.name} is larger than 30 MB.`, true);
        return;
      }
    }

    if (coverFile && (!coverFile.type.startsWith("image/") ||
        coverFile.size > 8 * 1024 * 1024)) {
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

      const coverPath = coverFile
        ? `albums/${crypto.randomUUID()}-${safeName(coverFile.name)}`
        : new URL("icons/lousic.svg", window.location.href).href;
      let publicCoverUrl = coverPath;

      if (coverFile) {
        publicCoverUrl = await uploadFile(coverFile, coverPath);
        uploadedPaths.push(coverPath);
      }

      const { data: album, error: albumError } = await db
        .from("albums")
        .insert({
          title,
          artist,
          release_type: type,
          genre: genre || null,
          release_date: releaseDate,
          cover_path: coverFile ? publicCoverUrl : coverPath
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
            audio_url: mediaUrl(audioPath),
            cover_url: mediaUrl(coverPath),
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

  function ensureEditor() {
    let panel = $("album-edit-panel");
    if (panel) return panel;

    panel = document.createElement("section");
    panel.id = "album-edit-panel";
    panel.className = "admin-panel content-manager";
    panel.hidden = true;

    panel.innerHTML = `
      <h3>Edit album / EP</h3>

      <form id="album-edit-form" class="form-stack">
        <label>Project title
          <input id="album-edit-title" maxlength="120" required>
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

        <label>Replace cover (optional)
          <input id="album-edit-cover" type="file" accept="image/*">
        </label>

        <h4>Current tracklist</h4>
        <p class="muted">Remove tracks or change their order. Removing a track only unlinks it from this album; the song remains in your library.</p>
        <div id="album-edit-tracks" class="form-stack"></div>
        <div class="album-add-songs">
          <h4>Add songs from your library</h4>
          <input id="album-song-search" type="search" placeholder="Search your published songs…" autocomplete="off">
          <div id="album-available-songs" class="album-available-songs"><p class="muted">Loading songs…</p></div>
          <button id="album-add-selected" class="button button-outline" type="button">Add selected songs</button>
        </div>

        <p id="album-edit-status" class="message" role="status"></p>

        <div class="link-row">
          <button id="album-edit-save" class="button button-primary" type="submit">
            Save changes
          </button>
          <button id="album-edit-cancel" class="button button-outline" type="button">
            Cancel
          </button>
        </div>
      </form>
    `;

    list.parentNode.insertBefore(panel, list.nextSibling);

    $("album-edit-form").addEventListener("submit", saveAlbumChanges);
    $("album-edit-cancel").addEventListener("click", closeEditor);
    $("album-song-search").addEventListener("input", renderAvailableSongs);
    $("album-add-selected").addEventListener("click", addSelectedSongs);

    return panel;
  }

  function renderEditTracks() {
    const container = $("album-edit-tracks");
    if (!container) return;

    if (!editingTracks.length) {
      container.innerHTML = "<p class='muted'>No tracks in this project.</p>";
      return;
    }

    container.innerHTML = editingTracks.map((track, index) => `
      <div class="manage-row" data-edit-track="${index}">
        <label>
          Track ${index + 1}
          <input
            type="text"
            maxlength="100"
            required
            data-track-title="${index}"
            value="${escapeHtml(track.title)}"
          >
        </label>

        <div class="link-row">
          <button type="button" class="button button-outline"
            data-track-up="${index}" ${index === 0 ? "disabled" : ""}>
            ↑
          </button>

          <button type="button" class="button button-outline"
            data-track-down="${index}"
            ${index === editingTracks.length - 1 ? "disabled" : ""}>
            ↓
          </button>

          <button type="button" class="button button-outline"
            data-track-remove="${index}">
            Remove
          </button>
        </div>
      </div>
    `).join("");
  }

  function renderAvailableSongs() {
    const root = $("album-available-songs");
    if (!root) return;
    const q = $("album-song-search").value.trim().toLowerCase();
    const linked = new Set(editingTracks.map(track => String(track.song_id)));
    const matches = availableSongs.filter(song => !linked.has(String(song.id)) &&
      (!q || (String(song.title) + " " + String(song.artist)).toLowerCase().includes(q)));
    root.innerHTML = matches.length ? matches.map(song =>
      '<label class="album-library-song"><input type="checkbox" value="' + escapeHtml(song.id) + '">' +
      '<span><strong>' + escapeHtml(song.title) + '</strong><small>' +
      escapeHtml(song.artist || "Unknown artist") + '</small></span></label>'
    ).join("") : '<p class="muted">No additional matching songs in your library.</p>';
  }

  function addSelectedSongs() {
    const root = $("album-available-songs");
    const ids = [...root.querySelectorAll('input[type="checkbox"]:checked')].map(input => String(input.value));
    if (!ids.length) { editSay("Select at least one song to add.", true); return; }
    ids.forEach(id => {
      const song = availableSongs.find(item => String(item.id) === id);
      if (song && !editingTracks.some(track => String(track.song_id) === id)) {
        editingTracks.push({ song_id: song.id, title: song.title });
      }
    });
    renderEditTracks();
    renderAvailableSongs();
    editSay(ids.length + " song(s) added to the draft tracklist. Save changes to apply.");
  }

  async function openAlbumEditor(albumId) {
    if (!authorised || busy) return;

    say("Loading album details…");

    try {
      ensureEditor();

      const { data: album, error: albumError } = await db
        .from("albums")
        .select("*")
        .eq("id", albumId)
        .single();

      if (albumError) throw albumError;

      const { data: rows, error: rowsError } = await db
        .from("album_tracks")
        .select("song_id,track_number")
        .eq("album_id", albumId)
        .order("track_number", { ascending: true });

      if (rowsError) throw rowsError;

      const { data: songs, error: songsError } = await db
        .from("songs")
        .select("id,title,artist,published")
        .eq("published", true)
        .order("title", { ascending: true });

      if (songsError) throw songsError;
      availableSongs = songs || [];
      const songMap = new Map(availableSongs.map(song => [String(song.id), song]));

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

      $("album-song-search").value = "";
      editSay("");
      renderEditTracks();
      renderAvailableSongs();

      const panel = $("album-edit-panel");
      panel.hidden = false;
      panel.scrollIntoView({ behavior: "smooth", block: "start" });

      say("Album loaded. Make your changes and save.");

    } catch (error) {
      console.error("Album editor:", error);
      say(error.message || "Could not load album details.", true);
    }
  }

  function closeEditor() {
    const panel = $("album-edit-panel");
    if (panel) panel.hidden = true;

    editingAlbumId = null;
    editingTracks = [];
  }

  $("admin-albums-list").addEventListener("click", async event => {
    const shareButton = event.target.closest("[data-share-album-admin]");
    if (shareButton) {
      const albumId = shareButton.dataset.shareAlbumAdmin;
      const { data: album, error } = await db.from("albums").select("id,title,artist,release_type").eq("id", albumId).single();
      if (error) { say(error.message || "Could not prepare album link.", true); return; }
      const url = new URL("index.html", window.location.href);
      url.hash = "album-" + encodeURIComponent(album.id);
      const message = [album.title, album.artist, String(album.release_type || "album").toUpperCase(), "Listen on Lousic Entertainment"].join("\\n");
      if (navigator.share) navigator.share({title: album.title + " — Lousic Entertainment", text: message, url: url.href}).catch(() => {});
      else if (navigator.clipboard?.writeText) navigator.clipboard.writeText(message + "\\n" + url.href).then(() => say("Album link copied.")).catch(() => say("Could not copy album link.", true));
      else say(url.href);
      return;
    }
    const editButton = event.target.closest("[data-edit-album]");

    if (editButton) {
      await openAlbumEditor(Number(editButton.dataset.editAlbum));
      return;
    }

    const deleteButton = event.target.closest("[data-delete-album]");

    if (!deleteButton || !authorised || busy) return;

    if (!confirm("Delete this album / EP and its track links?")) return;

    busy = true;
    deleteButton.disabled = true;

    try {
      const albumId = Number(deleteButton.dataset.deleteAlbum);

      const { data: rows, error: rowsError } = await db
        .from("album_tracks")
        .select("song_id")
        .eq("album_id", albumId);

      if (rowsError) throw rowsError;

      const { data: album, error: albumError } = await db
        .from("albums")
        .select("cover_path")
        .eq("id", albumId)
        .single();

      if (albumError) throw albumError;

      const songIds = (rows || []).map(row => row.song_id);
      const orphanSongIds = [];
      const paths = [album.cover_path].filter(Boolean);

      for (const songId of songIds) {
        const { data: otherLinks, error } = await db
          .from("album_tracks")
          .select("album_id")
          .eq("song_id", songId)
          .neq("album_id", albumId);

        if (error) throw error;

        if (!otherLinks || otherLinks.length === 0) {
          orphanSongIds.push(songId);
        }
      }

      if (orphanSongIds.length) {
        const { data: songs, error } = await db
          .from("songs")
          .select("id,audio_url")
          .in("id", orphanSongIds);

        if (error) throw error;

        (songs || []).forEach(song => {
          if (song.audio_url) {
            const mediaPath = song.audio_url.includes("/storage/v1/object/public/media/")
              ? decodeURIComponent(song.audio_url.split("/storage/v1/object/public/media/")[1].split("?")[0])
              : song.audio_url;
            if (!/^https?:\/\//i.test(mediaPath)) paths.push(mediaPath);
          }
        });
      }

      const { error: linkDeleteError } = await db
        .from("album_tracks")
        .delete()
        .eq("album_id", albumId);

      if (linkDeleteError) throw linkDeleteError;

      if (orphanSongIds.length) {
        const { error } = await db
          .from("songs")
          .delete()
          .in("id", orphanSongIds);

        if (error) throw error;
      }

      const { error: albumDeleteError } = await db
        .from("albums")
        .delete()
        .eq("id", albumId);

      if (albumDeleteError) throw albumDeleteError;

      if (paths.length) {
        const { error } = await db.storage.from("media").remove(paths);
        if (error) {
          console.warn("Some album media could not be removed:", error.message);
        }
      }

      closeEditor();
      say("Album / EP deleted successfully.");
      await loadAlbums();

    } catch (error) {
      console.error("Album deletion:", error);
      say(error.message || "Could not delete this album.", true);

    } finally {
      busy = false;
    }
  });

  document.addEventListener("click", event => {
    if (!editingAlbumId || busy) return;

    const up = event.target.closest("[data-track-up]");
    const down = event.target.closest("[data-track-down]");
    const remove = event.target.closest("[data-track-remove]");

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
    const saveButton = $("album-edit-save");

    $("album-edit-tracks").querySelectorAll("[data-track-title]")
      .forEach(input => {
        const index = Number(input.dataset.trackTitle);
        if (editingTracks[index]) {
          editingTracks[index].title = input.value.trim();
        }
      });

    if (!title || !artist || !["album", "ep"].includes(type)) {
      editSay("Enter a valid title, artist and project type.", true);
      return;
    }

    if (editingTracks.some(track => !track.title)) {
      editSay("Every track must have a title.", true);
      return;
    }

    if (coverFile &&
        (!coverFile.type.startsWith("image/") ||
         coverFile.size > 8 * 1024 * 1024)) {
      editSay("Choose a valid image no larger than 8 MB.", true);
      return;
    }

    busy = true;
    saveButton.disabled = true;

    let newCoverPath = null;

    try {
      editSay("Saving album changes…");

      const updateData = {
        title,
        artist,
        release_type: type,
        genre: genre || null,
        release_date: releaseDate
      };

      if (coverFile) {
        newCoverPath =
          `albums/${crypto.randomUUID()}-${safeName(coverFile.name)}`;

        await uploadFile(coverFile, newCoverPath);
        updateData.cover_path = newCoverPath;
      }

      // Request the updated row back. Supabase can return no error when an
      // UPDATE matches zero rows, so checking only "error" can show a false
      // success message while leaving the old artist name in the database.
      const { data: updatedAlbum, error: albumUpdateError } = await db
        .from("albums")
        .update(updateData)
        .eq("id", albumId)
        .select("id,title,artist")
        .single();

      if (albumUpdateError) throw albumUpdateError;

      if (!updatedAlbum || String(updatedAlbum.id) !== String(albumId)) {
        throw new Error("The album was not found or could not be updated. Please reload the album and try again.");
      }

      if (String(updatedAlbum.artist || "").trim() !== artist) {
        throw new Error("The database did not confirm the new artist name. No success message was shown.");
      }

      for (let i = 0; i < editingTracks.length; i++) {
        const track = editingTracks[i];

        const songUpdate = {
          title: track.title,
          artist,
          genre: genre || null
        };

        if (newCoverPath) songUpdate.cover_url = mediaUrl(newCoverPath);

        const { error } = await db
          .from("songs")
          .update(songUpdate)
          .eq("id", track.song_id);

        if (error) throw error;
      }

      const { data: existingRows, error: existingError } = await db
        .from("album_tracks")
        .select("song_id")
        .eq("album_id", albumId);

      if (existingError) throw existingError;

      const keepIds = new Set(
        editingTracks.map(track => String(track.song_id))
      );

      const removedIds = (existingRows || [])
        .map(row => row.song_id)
        .filter(id => !keepIds.has(String(id)));

      if (removedIds.length) {
        const { error } = await db
          .from("album_tracks")
          .delete()
          .eq("album_id", albumId)
          .in("song_id", removedIds);

        if (error) throw error;
      }

      const existingIds = new Set((existingRows || []).map(row => String(row.song_id)));
      const newRows = editingTracks
        .filter(track => !existingIds.has(String(track.song_id)))
        .map(track => ({
          album_id: albumId,
          song_id: track.song_id,
          track_number: editingTracks.findIndex(item => String(item.song_id) === String(track.song_id)) + 1
        }));

      if (newRows.length) {
        const { error } = await db.from("album_tracks").insert(newRows);
        if (error) throw error;
      }

      for (let i = 0; i < editingTracks.length; i++) {
        const { error } = await db
          .from("album_tracks")
          .update({ track_number: i + 1 })
          .eq("album_id", albumId)
          .eq("song_id", editingTracks[i].song_id);
        if (error) throw error;
      }

      editSay("Album changes saved successfully.");
      say("Album updated successfully.");

      closeEditor();
      await loadAlbums();

    } catch (error) {
      console.error("Save album:", error);

      if (newCoverPath) {
        await db.storage.from("media").remove([newCoverPath]);
      }

      editSay(error.message || "Could not save album changes.", true);

    } finally {
      busy = false;
      saveButton.disabled = false;
    }
  }

})();

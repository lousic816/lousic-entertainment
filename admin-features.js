
(() => {
  "use strict";

  const cfg = window.LOUSIC_CONFIG || {};

  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    console.error("Lousic: Supabase configuration is missing.");
    return;
  }

  const db = window.supabase.createClient(
    cfg.supabaseUrl,
    cfg.supabaseAnonKey
  );

  const $ = id => document.getElementById(id);

  let authorised = false;
  let busy = false;
  let checkingAccess = false;

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));

  function message(id, text, error = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.className = "message" + (error ? " error" : "");
  }

  function formatDate(value) {
    if (!value) return "Date not set";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Invalid date"
      : date.toLocaleString();
  }

  function today() {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset)
      .toISOString()
      .slice(0, 10);
  }

  function localDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset)
      .toISOString()
      .slice(0, 16);
  }

  function safeFileName(name) {
    return String(name || "file")
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .slice(-90);
  }

  function validUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol)
        ? url.href
        : null;
    } catch {
      return null;
    }
  }

  async function uploadImage(file, folder) {
    if (!file) return null;

    if (!file.type.startsWith("image/")) {
      throw new Error("Please select a valid image.");
    }

    if (file.size > 8 * 1024 * 1024) {
      throw new Error("Images must be 8 MB or smaller.");
    }

    const path = `${folder}/${Date.now()}-${safeFileName(file.name)}`;

    const { error } = await db.storage
      .from("media")
      .upload(path, file, {
        upsert: false,
        contentType: file.type
      });

    if (error) throw error;

    const { data } = db.storage.from("media").getPublicUrl(path);

    return {
      path,
      url: data.publicUrl
    };
  }

  async function removeUploaded(path) {
    if (!path) return;

    const { error } = await db.storage
      .from("media")
      .remove([path]);

    if (error) {
      console.warn("Could not remove uploaded file:", error.message);
    }
  }

  // ==========================================
  // ADMIN ACCESS
  // ==========================================

  async function checkFeatureAccess() {
    if (checkingAccess) return;
    checkingAccess = true;

    try {
      const { data: sessionData, error: sessionError } =
        await db.auth.getSession();

      if (sessionError) throw sessionError;

      if (!sessionData.session) {
        authorised = false;
        [
          ["submissions-list", "submissions-message"],
          ["admin-releases-list", "release-message"],
          ["admin-artist-week-list", "artist-week-message"]
        ].forEach(([listId, messageId]) => {
          const list = $(listId);
          if (list) list.innerHTML = '<p class="muted">Sign in to load this section.</p>';
          message(messageId, "Sign in as the administrator to manage this section.");
        });
        return;
      }

      const { data, error } = await db.rpc("is_lousic_admin");

      if (error) throw error;

      authorised = data === true;

      if (!authorised) {
        throw new Error("This account is not authorised as an administrator.");
      }

      await loadAllFeatures();

    } catch (error) {
      authorised = false;
      console.error("Admin feature access:", error);

      const errorText = error.message || "Could not verify administrator access.";

      const panels = [
        ["submissions-list", "submissions-message"],
        ["admin-releases-list", "release-message"],
        ["admin-artist-week-list", "artist-week-message"]
      ];

      panels.forEach(([listId, messageId]) => {
        const list = $(listId);
        if (list) {
          list.innerHTML =
            `<p class="message error">${escapeHtml(errorText)}</p>`;
        }
        message(messageId, errorText, true);
      });

    } finally {
      checkingAccess = false;
    }
  }

  async function loadAllFeatures() {
    if (!authorised) return;

    await Promise.allSettled([
      loadSubmissions(),
      loadReleases(),
      loadArtists()
    ]);
  }

  db.auth.onAuthStateChange((event, session) => {
    authorised = false;

    if (session) {
      setTimeout(checkFeatureAccess, 150);
    }
  });

  // ==========================================
  // MUSIC SUBMISSIONS
  // ==========================================

  async function getPrivateFileUrl(path) {
    if (!path) return null;

    const { data, error } = await db.storage
      .from("music-submissions")
      .createSignedUrl(path, 3600);

    if (error) throw error;

    return data.signedUrl;
  }

  async function deletePrivateFiles(item) {
    const paths = [
      item.audio_path,
      item.cover_path
    ].filter(Boolean);

    if (!paths.length) return;

    const { error } = await db.storage
      .from("music-submissions")
      .remove(paths);

    if (error) throw error;
  }

  async function loadSubmissions() {
    if (!authorised) return;

    const list = $("submissions-list");
    if (!list) return;

    list.innerHTML = '<p class="muted">Loading submissions…</p>';

    try {
      const { data, error } = await db
        .from("music_submissions")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!data || !data.length) {
        list.innerHTML =
          '<p class="muted">No submissions yet.</p>';
        message("submissions-message", "Your submissions inbox is empty.");
        return;
      }

      const cards = await Promise.all(data.map(async item => {
        let audioUrl = null;
        let coverUrl = null;
        let fileError = null;

        try {
          if (item.audio_path) {
            audioUrl = await getPrivateFileUrl(item.audio_path);
          }

          if (item.cover_path) {
            coverUrl = await getPrivateFileUrl(item.cover_path);
          }
        } catch (error) {
          fileError = error.message;
        }

        const audioPreview = audioUrl
          ? `<div class="submission-audio-preview">
               <p class="muted">Audio preview</p>
               <audio controls preload="none"
                 src="${escapeHtml(audioUrl)}"></audio>
             </div>`
          : "";

        const coverPreview = coverUrl
          ? `<p><img src="${escapeHtml(coverUrl)}"
               alt="Submitted cover artwork"
               style="width:120px;height:120px;object-fit:cover;border-radius:10px"></p>`
          : "";

        const legacyLink = item.demo_url
          ? `<p><a class="text-link"
               href="${escapeHtml(item.demo_url)}"
               target="_blank" rel="noopener noreferrer">Open demo link</a></p>`
          : "";

        const fileMessage = fileError
          ? `<p class="message error">File preview unavailable: ${escapeHtml(fileError)}</p>`
          : "";

        const canPublish =
          !!item.audio_path && item.status !== "approved";

        return `
          <article class="feature-admin-card">
            <div>
              <p class="eyebrow">
                ${escapeHtml(String(item.status || "pending").toUpperCase())}
              </p>

              <h3>${escapeHtml(item.song_title)}</h3>

              <p class="muted">
                Artist: ${escapeHtml(item.artist_name)}
                ${item.genre ? " · " + escapeHtml(item.genre) : ""}
              </p>

              <p class="muted">
                Email: ${escapeHtml(item.contact_email)}
              </p>

              <p class="muted">
                Submitted: ${escapeHtml(formatDate(item.created_at))}
              </p>

              ${item.message
                ? `<p>${escapeHtml(item.message)}</p>`
                : ""}

              ${coverPreview}
              ${audioPreview}
              ${legacyLink}
              ${fileMessage}
            </div>

            <div class="feature-actions">
              <label class="feature-status-label">
                Submission status

                <select class="submission-status"
                  data-id="${escapeHtml(item.id)}">

                  <option value="pending"
                    ${item.status === "pending" ? "selected" : ""}>
                    Pending
                  </option>

                  <option value="reviewing"
                    ${item.status === "reviewing" ? "selected" : ""}>
                    Reviewing
                  </option>

                  <option value="approved"
                    ${item.status === "approved" ? "selected" : ""}>
                    Approved
                  </option>

                  <option value="rejected"
                    ${item.status === "rejected" ? "selected" : ""}>
                    Rejected
                  </option>
                </select>
              </label>

              ${canPublish
                ? `<button class="button button-primary submission-publish"
                     type="button"
                     data-id="${escapeHtml(item.id)}">
                     Upload to website
                   </button>`
                : ""}

              <button class="delete-btn submission-delete"
                type="button"
                data-id="${escapeHtml(item.id)}">
                Delete
              </button>
            </div>
          </article>
        `;
      }));

      list.innerHTML = cards.join("");

      list.querySelectorAll(".submission-status").forEach(select => {
        select.dataset.previous = select.value;

        select.addEventListener("change", async () => {
          const previous = select.dataset.previous;
          select.disabled = true;

          try {
            const { error } = await db
              .from("music_submissions")
              .update({ status: select.value })
              .eq("id", select.dataset.id);

            if (error) throw error;

            select.dataset.previous = select.value;
            message("submissions-message", "Submission status updated.");

          } catch (error) {
            select.value = previous;
            message("submissions-message", error.message, true);

          } finally {
            select.disabled = false;
          }
        });
      });

      list.querySelectorAll(".submission-publish").forEach(button => {
        button.addEventListener("click", () => {
          publishSubmission(button.dataset.id, button);
        });
      });

      list.querySelectorAll(".submission-delete").forEach(button => {
        button.addEventListener("click", () => {
          deleteSubmission(button.dataset.id, button);
        });
      });

      message(
        "submissions-message",
        `${data.length} submission(s) found.`
      );

    } catch (error) {
      console.error("Load submissions:", error);
      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message)}</p>`;
      message("submissions-message", error.message, true);
    }
  }

  async function copyPrivateFileToMedia(privatePath, destinationPath) {
    const signedUrl = await getPrivateFileUrl(privatePath);

    const response = await fetch(signedUrl);

    if (!response.ok) {
      throw new Error("Could not retrieve a submitted file.");
    }

    const blob = await response.blob();

    const extension = privatePath.split(".").pop().toLowerCase();

    const contentTypes = {
      mp3: "audio/mpeg",
      wav: "audio/wav",
      m4a: "audio/mp4",
      aac: "audio/aac",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp"
    };

    const { error } = await db.storage
      .from("media")
      .upload(destinationPath, blob, {
        upsert: false,
        contentType:
          contentTypes[extension] ||
          blob.type ||
          "application/octet-stream"
      });

    if (error) throw error;
  }

  async function publishSubmission(id, button) {
    if (!authorised || busy) return;

    const { data: item, error: loadError } = await db
      .from("music_submissions")
      .select("*")
      .eq("id", id)
      .single();

    if (loadError || !item) {
      message(
        "submissions-message",
        loadError?.message || "Submission not found.",
        true
      );
      return;
    }

    if (!item.audio_path) {
      message(
        "submissions-message",
        "This submission has no uploaded audio file.",
        true
      );
      return;
    }

    if (item.status === "approved") {
      message(
        "submissions-message",
        "This submission is already marked as published.",
        true
      );
      return;
    }

    if (!confirm(
      `Publish "${item.song_title}" by ${item.artist_name} on the public website?`
    )) return;

    busy = true;
    button.disabled = true;
    button.textContent = "Publishing…";

    const folder =
      `songs/${Date.now()}-${safeFileName(item.artist_name)}`;

    const extension = item.audio_path.split(".").pop().toLowerCase();

    const audioDestination =
      `${folder}/${safeFileName(item.song_title)}.${extension}`;

    let coverDestination = null;
    let uploadedAudio = false;
    let uploadedCover = false;
    let songInserted = false;

    try {
      await copyPrivateFileToMedia(
        item.audio_path,
        audioDestination
      );
      uploadedAudio = true;

      if (item.cover_path) {
        const coverExtension =
          item.cover_path.split(".").pop().toLowerCase();

        coverDestination = `${folder}/cover.${coverExtension}`;

        await copyPrivateFileToMedia(
          item.cover_path,
          coverDestination
        );

        uploadedCover = true;
      }

      const { error: songError } = await db
        .from("songs")
        .insert({
          title: item.song_title,
          artist: item.artist_name,
          genre: item.genre || null,
          audio_url: db.storage.from("media").getPublicUrl(audioDestination).data.publicUrl,
          cover_url: coverDestination
            ? db.storage.from("media").getPublicUrl(coverDestination).data.publicUrl
            : null,
          published: true
        });

      if (songError) throw songError;
      songInserted = true;

      const { error: statusError } = await db
        .from("music_submissions")
        .update({ status: "approved" })
        .eq("id", id);

      if (statusError) {
        throw new Error(
          "Song uploaded, but the submission status could not be updated. Check the public music page before trying again."
        );
      }

      try {
        await deletePrivateFiles(item);

        await db
          .from("music_submissions")
          .delete()
          .eq("id", id);

      } catch (cleanupError) {
        console.warn("Private file cleanup failed:", cleanupError);
      }

      message("submissions-message", "Song published successfully!");
      await loadSubmissions();

    } catch (error) {
      console.error("Publish submission:", error);

      // Only remove public files if the song was not inserted.
      if (!songInserted) {
        if (uploadedAudio) await removeUploaded(audioDestination);
        if (uploadedCover && coverDestination) {
          await removeUploaded(coverDestination);
        }
      }

      message(
        "submissions-message",
        error.message || "Could not publish this submission.",
        true
      );

    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = "Upload to website";
    }
  }

  async function deleteSubmission(id, button) {
    if (!authorised || busy) return;

    if (!confirm(
      "Permanently delete this submission and its uploaded files?"
    )) return;

    busy = true;
    button.disabled = true;

    try {
      const { data: item, error: loadError } = await db
        .from("music_submissions")
        .select("*")
        .eq("id", id)
        .single();

      if (loadError) throw loadError;

      await deletePrivateFiles(item);

      const { error } = await db
        .from("music_submissions")
        .delete()
        .eq("id", id);

      if (error) throw error;

      message(
        "submissions-message",
        "Submission and uploaded files deleted."
      );

      await loadSubmissions();

    } catch (error) {
      message(
        "submissions-message",
        error.message || "Could not delete submission.",
        true
      );

    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  $("refresh-submissions-btn")?.addEventListener(
    "click",
    loadSubmissions
  );

  // ==========================================
  // UPCOMING RELEASES
  // ==========================================

  function clearReleaseForm() {
    $("release-form").reset();
    $("release-id").value = "";
    $("release-published").checked = true;
    $("release-cover").value = "";
    message("release-message", "Form cleared.");
  }

  $("cancel-release-btn")?.addEventListener(
    "click",
    clearReleaseForm
  );

  $("release-form")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!authorised || busy) return;

    busy = true;

    const button = $("release-form")
      .querySelector('button[type="submit"]');

    button.disabled = true;

    let newImagePath = null;
    let saved = false;

    try {
      message("release-message", "Saving release…");

      const premiereValue = $("release-premiere").value;
      const premiereDate = new Date(premiereValue);

      if (!premiereValue || Number.isNaN(premiereDate.getTime())) {
        throw new Error("Choose a valid premiere date and time.");
      }

      const releaseId = $("release-id").value;
      const coverFile = $("release-cover").files[0];

      let coverUrl = null;

      if (coverFile) {
        const uploaded = await uploadImage(
          coverFile,
          "upcoming"
        );

        newImagePath = uploaded.path;
        coverUrl = uploaded.url;
      }

      const payload = {
        title: $("release-title").value.trim(),
        artist: $("release-artist").value.trim(),
        genre: $("release-genre").value.trim() || null,
        description:
          $("release-description").value.trim() || null,
        premiere_at: premiereDate.toISOString(),
        published: $("release-published").checked
      };

      if (!payload.title || !payload.artist) {
        throw new Error("Enter the song title and artist.");
      }

      if (coverUrl) {
        payload.cover_url = coverUrl;
      }

      const result = releaseId
        ? await db
            .from("upcoming_releases")
            .update(payload)
            .eq("id", releaseId)
        : await db
            .from("upcoming_releases")
            .insert(payload);

      if (result.error) throw result.error;

      saved = true;
      clearReleaseForm();

      message(
        "release-message",
        "Upcoming release saved successfully."
      );

      await loadReleases();

    } catch (error) {
      if (!saved && newImagePath) {
        await removeUploaded(newImagePath);
      }

      message(
        "release-message",
        error.message || "Could not save release.",
        true
      );

    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  async function loadReleases() {
    if (!authorised) return;

    const list = $("admin-releases-list");
    if (!list) return;

    list.innerHTML = '<p class="muted">Loading releases…</p>';

    try {
      const { data, error } = await db
        .from("upcoming_releases")
        .select("*")
        .order("premiere_at", { ascending: true });

      if (error) throw error;

      if (!data || !data.length) {
        list.innerHTML =
          '<p class="muted">No upcoming releases scheduled.</p>';
        return;
      }

      list.innerHTML = data.map(item => `
        <article class="feature-admin-card">
          <div>
            <p class="eyebrow">
              ${item.published ? "PUBLIC" : "HIDDEN"}
            </p>

            <h3>${escapeHtml(item.title)}</h3>
            <p class="muted">${escapeHtml(item.artist)}</p>

            <p class="muted">
              Premiere: ${escapeHtml(formatDate(item.premiere_at))}
            </p>

            ${item.genre
              ? `<p class="muted">${escapeHtml(item.genre)}</p>`
              : ""}
          </div>

          <div class="feature-actions">
            <button class="button button-outline release-edit"
              type="button" data-id="${escapeHtml(item.id)}">
              Edit
            </button>

            <button class="delete-btn release-delete"
              type="button" data-id="${escapeHtml(item.id)}">
              Delete
            </button>
          </div>
        </article>
      `).join("");

      list.querySelectorAll(".release-edit").forEach(button => {
        button.addEventListener("click", () => {
          editRelease(button.dataset.id);
        });
      });

      list.querySelectorAll(".release-delete").forEach(button => {
        button.addEventListener("click", () => {
          deleteRelease(button.dataset.id);
        });
      });

    } catch (error) {
      console.error("Load releases:", error);

      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message)}</p>`;

      message("release-message", error.message, true);
    }
  }

  async function editRelease(id) {
    try {
      const { data, error } = await db
        .from("upcoming_releases")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;

      $("release-id").value = data.id;
      $("release-title").value = data.title || "";
      $("release-artist").value = data.artist || "";
      $("release-genre").value = data.genre || "";
      $("release-description").value = data.description || "";
      $("release-premiere").value =
        localDateTime(data.premiere_at);
      $("release-published").checked = !!data.published;
      $("release-cover").value = "";

      message("release-message", "Editing: " + data.title);

      $("releases-panel").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

    } catch (error) {
      message("release-message", error.message, true);
    }
  }

  async function deleteRelease(id) {
    if (!confirm("Delete this scheduled release?")) return;

    try {
      const { error } = await db
        .from("upcoming_releases")
        .delete()
        .eq("id", id);

      if (error) throw error;

      message("release-message", "Release deleted.");
      await loadReleases();

    } catch (error) {
      message("release-message", error.message, true);
    }
  }

  // ==========================================
  // ARTIST OF THE WEEK
  // ==========================================

  function clearArtistForm() {
    $("artist-week-form").reset();
    $("artist-week-id").value = "";
    $("artist-week-start").value = today();
    $("artist-week-active").checked = true;
    $("artist-week-image").value = "";

    message("artist-week-message", "Form cleared.");
  }

  $("artist-week-start").value = today();

  $("cancel-artist-week-btn")?.addEventListener(
    "click",
    clearArtistForm
  );

  $("artist-week-form")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!authorised || busy) return;

    busy = true;

    const button = $("artist-week-form")
      .querySelector('button[type="submit"]');

    button.disabled = true;

    let newImagePath = null;
    let saved = false;

    try {
      message("artist-week-message", "Saving artist…");

      const artistId = $("artist-week-id").value;
      const imageFile = $("artist-week-image").files[0];

      let imageUrl = null;

      if (imageFile) {
        const uploaded = await uploadImage(
          imageFile,
          "artists"
        );

        newImagePath = uploaded.path;
        imageUrl = uploaded.url;
      }

      const payload = {
        artist_name: $("artist-week-name").value.trim(),
        biography: $("artist-week-bio").value.trim(),
        featured_song_title:
          $("artist-week-song-title").value.trim() || null,
        featured_song_url:
          validUrl($("artist-week-song-url").value.trim()),
        week_start: $("artist-week-start").value,
        active: $("artist-week-active").checked
      };

      if (!payload.artist_name || !payload.biography) {
        throw new Error("Enter the artist name and biography.");
      }

      if (!payload.week_start) {
        throw new Error("Choose the week starting date.");
      }

      if ($("artist-week-song-url").value.trim() &&
          !payload.featured_song_url) {
        throw new Error("Enter a valid featured song link.");
      }

      if (imageUrl) {
        payload.image_url = imageUrl;
      }

      const result = artistId
        ? await db
            .from("artist_of_week")
            .update(payload)
            .eq("id", artistId)
        : await db
            .from("artist_of_week")
            .insert(payload);

      if (result.error) throw result.error;

      saved = true;
      clearArtistForm();

      message(
        "artist-week-message",
        "Artist of the Week saved successfully."
      );

      await loadArtists();

    } catch (error) {
      if (!saved && newImagePath) {
        await removeUploaded(newImagePath);
      }

      message(
        "artist-week-message",
        error.message || "Could not save artist.",
        true
      );

    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  async function loadArtists() {
    if (!authorised) return;

    const list = $("admin-artist-week-list");
    if (!list) return;

    list.innerHTML = '<p class="muted">Loading artists…</p>';

    try {
      const { data, error } = await db
        .from("artist_of_week")
        .select("*")
        .order("week_start", { ascending: false });

      if (error) throw error;

      if (!data || !data.length) {
        list.innerHTML =
          '<p class="muted">No Artist of the Week entries yet.</p>';
        return;
      }

      list.innerHTML = data.map(item => `
        <article class="feature-admin-card">
          <div>
            <p class="eyebrow">
              ${item.active ? "ACTIVE" : "INACTIVE"}
            </p>

            <h3>${escapeHtml(item.artist_name)}</h3>

            <p class="muted">
              Week starting: ${escapeHtml(item.week_start)}
            </p>

            <p>${escapeHtml(
              String(item.biography || "").slice(0, 220)
            )}${String(item.biography || "").length > 220 ? "…" : ""}</p>

            ${item.featured_song_title
              ? `<p class="muted">Featured song: ${escapeHtml(item.featured_song_title)}</p>`
              : ""}
          </div>

          <div class="feature-actions">
            <button class="button button-outline artist-edit"
              type="button" data-id="${escapeHtml(item.id)}">
              Edit
            </button>

            <button class="delete-btn artist-delete"
              type="button" data-id="${escapeHtml(item.id)}">
              Delete
            </button>
          </div>
        </article>
      `).join("");

      list.querySelectorAll(".artist-edit").forEach(button => {
        button.addEventListener("click", () => {
          editArtist(button.dataset.id);
        });
      });

      list.querySelectorAll(".artist-delete").forEach(button => {
        button.addEventListener("click", () => {
          deleteArtist(button.dataset.id);
        });
      });

    } catch (error) {
      console.error("Load artists:", error);

      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message)}</p>`;

      message("artist-week-message", error.message, true);
    }
  }

  async function editArtist(id) {
    try {
      const { data, error } = await db
        .from("artist_of_week")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;

      $("artist-week-id").value = data.id;
      $("artist-week-name").value = data.artist_name || "";
      $("artist-week-bio").value = data.biography || "";
      $("artist-week-song-title").value =
        data.featured_song_title || "";
      $("artist-week-song-url").value =
        data.featured_song_url || "";
      $("artist-week-start").value = data.week_start || today();
      $("artist-week-active").checked = !!data.active;
      $("artist-week-image").value = "";

      message(
        "artist-week-message",
        "Editing: " + data.artist_name
      );

      $("artist-week-panel").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

    } catch (error) {
      message("artist-week-message", error.message, true);
    }
  }

  async function deleteArtist(id) {
    if (!confirm("Delete this Artist of the Week entry?")) return;

    try {
      const { error } = await db
        .from("artist_of_week")
        .delete()
        .eq("id", id);

      if (error) throw error;

      message("artist-week-message", "Artist entry deleted.");
      await loadArtists();

    } catch (error) {
      message("artist-week-message", error.message, true);
    }
  }

  // ==========================================
  // START
  // ==========================================

  checkFeatureAccess();

})();

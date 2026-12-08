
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

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));

  const message = (id, text, error = false) => {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.className = "message" + (error ? " error" : "");
  };

  const validUrl = value => {
    if (!value) return null;
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  };

  const safeFileName = name =>
    String(name || "file")
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .slice(-90);

  function localDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  }

  function formatDate(value) {
    if (!value) return "Date not set";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Invalid date" : date.toLocaleString();
  }

  function today() {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 10);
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

    return { path, url: data.publicUrl };
  }

  async function removeUploaded(path) {
    if (!path) return;
    const { error } = await db.storage.from("media").remove([path]);
    if (error) console.warn("Could not remove media file:", error.message);
  }

  // ADMIN ACCESS
  async function checkFeatureAccess() {
    const { data: { session } } = await db.auth.getSession();

    if (!session) {
      authorised = false;
      return;
    }

    const { data, error } = await db.rpc("is_lousic_admin");
    authorised = !error && data === true;

    if (authorised) await loadAllFeatures();
  }

  async function loadAllFeatures() {
    if (!authorised) return;

    await Promise.all([
      loadSubmissions(),
      loadReleases(),
      loadArtists()
    ]);
  }

  db.auth.onAuthStateChange((event, session) => {
    authorised = false;
    if (session) setTimeout(checkFeatureAccess, 100);
  });

  checkFeatureAccess();

  // MUSIC SUBMISSIONS
  async function getPrivateFileUrl(path) {
    if (!path) return null;

    const { data, error } = await db.storage
      .from("music-submissions")
      .createSignedUrl(path, 3600);

    if (error) throw error;
    return data.signedUrl;
  }

  async function deletePrivateFiles(item) {
    const paths = [item.audio_path, item.cover_path].filter(Boolean);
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

    const { data, error } = await db
      .from("music_submissions")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      list.innerHTML = `<p class="message error">${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data || !data.length) {
      list.innerHTML = '<p class="muted">No submissions yet.</p>';
      message("submissions-message", "Your submissions inbox is empty.");
      return;
    }

    const cards = await Promise.all(data.map(async item => {
      let audioUrl = null;
      let coverUrl = null;
      let fileError = null;

      if (item.audio_path) {
        try {
          audioUrl = await getPrivateFileUrl(item.audio_path);
          if (item.cover_path) {
            coverUrl = await getPrivateFileUrl(item.cover_path);
          }
        } catch (err) {
          fileError = err.message;
        }
      }

      const legacyLink = item.demo_url
        ? `<p><a class="text-link" href="${escapeHtml(item.demo_url)}" target="_blank" rel="noopener noreferrer">Open demo link ↗</a></p>`
        : "";

      const audioPreview = audioUrl
        ? `<div class="submission-audio-preview">
             <p class="muted">Audio preview</p>
             <audio controls preload="none" src="${escapeHtml(audioUrl)}"></audio>
           </div>`
        : "";

      const coverPreview = coverUrl
        ? `<p><img src="${escapeHtml(coverUrl)}" alt="Submitted cover artwork"
             style="width:120px;height:120px;object-fit:cover;border-radius:10px"></p>`
        : "";

      const fileMessage = fileError
        ? `<p class="message error">File preview unavailable: ${escapeHtml(fileError)}</p>`
        : "";

      const canPublish = !!item.audio_path && item.status !== "approved";

      return `
        <article class="feature-admin-card">
          <div>
            <p class="eyebrow">${escapeHtml(String(item.status || "pending").toUpperCase())}</p>
            <h3>${escapeHtml(item.song_title)}</h3>
            <p class="muted">
              Artist: ${escapeHtml(item.artist_name)}
              ${item.genre ? " · " + escapeHtml(item.genre) : ""}
            </p>
            <p class="muted">Email: ${escapeHtml(item.contact_email)}</p>
            <p class="muted">Submitted: ${escapeHtml(formatDate(item.created_at))}</p>
            ${item.message ? `<p>${escapeHtml(item.message)}</p>` : ""}
            ${coverPreview}
            ${audioPreview}
            ${legacyLink}
            ${fileMessage}
            ${item.status === "approved" && item.audio_path
              ? '<p class="muted">This submission has already been published.</p>'
              : ""}
          </div>

          <div class="feature-actions">
            <label class="feature-status-label">
              Submission status
              <select class="submission-status" data-id="${escapeHtml(item.id)}">
                <option value="pending" ${item.status === "pending" ? "selected" : ""}>Pending</option>
                <option value="reviewing" ${item.status === "reviewing" ? "selected" : ""}>Reviewing</option>
                <option value="approved" ${item.status === "approved" ? "selected" : ""}>Approved</option>
                <option value="rejected" ${item.status === "rejected" ? "selected" : ""}>Rejected</option>
              </select>
            </label>

            ${canPublish
              ? `<button class="button button-primary submission-publish"
                   type="button" data-id="${escapeHtml(item.id)}">Upload to website</button>`
              : ""}

            <button class="delete-btn submission-delete"
              type="button" data-id="${escapeHtml(item.id)}">Delete</button>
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

        const { error } = await db
          .from("music_submissions")
          .update({ status: select.value })
          .eq("id", select.dataset.id);

        select.disabled = false;

        if (error) {
          message("submissions-message", error.message, true);
          select.value = previous;
          return;
        }

        select.dataset.previous = select.value;
        message("submissions-message", "Submission status updated.");
        await loadSubmissions();
      });
    });

    list.querySelectorAll(".submission-publish").forEach(button => {
      button.addEventListener("click", () => publishSubmission(button.dataset.id, button));
    });

    list.querySelectorAll(".submission-delete").forEach(button => {
      button.addEventListener("click", () => deleteSubmission(button.dataset.id, button));
    });

    message("submissions-message", `${data.length} submission(s) found.`);
  }

  async function copyPrivateFileToMedia(privatePath, destinationPath) {
    const signedUrl = await getPrivateFileUrl(privatePath);

    const response = await fetch(signedUrl);
    if (!response.ok) throw new Error("Could not retrieve a submitted file.");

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
        contentType: contentTypes[extension] || blob.type || "application/octet-stream"
      });

    if (error) throw error;
    return destinationPath;
  }

  async function publishSubmission(id, button) {
    if (!authorised || busy) return;

    const { data: item, error: loadError } = await db
      .from("music_submissions")
      .select("*")
      .eq("id", id)
      .single();

    if (loadError || !item) {
      message("submissions-message", loadError?.message || "Submission not found.", true);
      return;
    }

    if (!item.audio_path) {
      message("submissions-message", "This submission has no uploaded audio file.", true);
      return;
    }

    if (item.status === "approved") {
      message("submissions-message", "This submission is already marked as published.", true);
      return;
    }

    if (!confirm(`Publish "${item.song_title}" by ${item.artist_name} on the public website?`)) {
      return;
    }

    busy = true;
    button.disabled = true;
    button.textContent = "Publishing…";

    const folder = `songs/${Date.now()}-${safeFileName(item.artist_name)}`;
    const extension = item.audio_path.split(".").pop().toLowerCase();
    const audioDestination = `${folder}/${safeFileName(item.song_title)}.${extension}`;
    let coverDestination = null;
    let uploadedAudio = false;
    let uploadedCover = false;

    try {
      await copyPrivateFileToMedia(item.audio_path, audioDestination);
      uploadedAudio = true;

      if (item.cover_path) {
        const coverExtension = item.cover_path.split(".").pop().toLowerCase();
        coverDestination = `${folder}/cover.${coverExtension}`;
        await copyPrivateFileToMedia(item.cover_path, coverDestination);
        uploadedCover = true;
      }

      const { error: songError } = await db
        .from("songs")
        .insert({
          title: item.song_title,
          artist: item.artist_name,
          genre: item.genre || null,
          audio_path: audioDestination,
          cover_path: coverDestination
        });

      if (songError) throw songError;

      // Mark approved before cleanup, so the same submission cannot
      // accidentally be published again from the normal admin screen.
      const { error: statusError } = await db
        .from("music_submissions")
        .update({ status: "approved" })
        .eq("id", id);

      if (statusError) {
        message(
          "submissions-message",
          "The song was published, but its submission status could not be updated. Check the public music page before trying again.",
          true
        );
        return;
      }

      try {
        await deletePrivateFiles(item);
        await db.from("music_submissions").delete().eq("id", id);
      } catch (cleanupError) {
        console.warn("Published files are safe, but private cleanup failed:", cleanupError);
      }

      message("submissions-message", "Song published successfully!");
      await loadSubmissions();

    } catch (error) {
      console.error("Publish submission:", error);

      if (uploadedAudio) await removeUploaded(audioDestination);
      if (uploadedCover && coverDestination) await removeUploaded(coverDestination);

      message(
        "submissions-message",
        error.message || "Could not publish this submission.",
        true
      );

      button.disabled = false;
      button.textContent = "Upload to website";

    } finally {
      busy = false;
    }
  }

  async function deleteSubmission(id, button) {
    if (!authorised || busy) return;
    if (!confirm("Permanently delete this submission and its uploaded files?")) return;

    busy = true;
    button.disabled = true;

    try {
      const { data: item, error: loadError } = await db
        .from("music_submissions")
        .select("*")
        .eq("id", id)
        .single();

      if (loadError) throw loadError;

      if (item.audio_path || item.cover_path) {
        await deletePrivateFiles(item);
      }

      const { error } = await db
        .from("music_submissions")
        .delete()
        .eq("id", id);

      if (error) throw error;

      message("submissions-message", "Submission and uploaded files deleted.");
      await loadSubmissions();

    } catch (error) {
      message("submissions-message", error.message || "Could not delete submission.", true);
      button.disabled = false;

    } finally {
      busy = false;
    }
  }

  $("refresh-submissions-btn")?.addEventListener("click", loadSubmissions);

  // UPCOMING RELEASES
  function clearReleaseForm() {
    $("release-form").reset();
    $("release-id").value = "";
    $("release-published").checked = true;
    $("release-cover").value = "";
    message("release-message", "Form cleared.");
  }

  $("cancel-release-btn")?.addEventListener("click", clearReleaseForm);

  $("release-form")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!authorised || busy) return;
    busy = true;

    const button = $("release-form").querySelector('button[type="submit"]');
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
        const uploaded = await uploadImage(coverFile, "upcoming");
        newImagePath = uploaded.path;
        coverUrl = uploaded.url;
      }

      const payload = {
        title: $("release-title").value.trim(),
        artist: $("release-artist").value.trim(),
        genre: $("release-genre").value.trim() || null,
        description: $("release-description").value.trim() || null,
        premiere_at: premiereDate.toISOString(),
        published: $("release-published").checked
      };

      if (!payload.title || !payload.artist) {
        throw new Error("Enter the song title and artist.");
      }

      if (coverUrl) payload.cover_url = coverUrl;

      const result = releaseId
        ? await db.from("upcoming_releases").update(payload).eq("id", releaseId)
        : await db.from("upcoming_releases").insert(payload);

      if (result.error) throw result.error;

      saved = true;
      clearReleaseForm();
      message("release-message", "Upcoming release saved successfully.");
      await loadReleases();

    } catch (error) {
      if (!saved && newImagePath) await removeUploaded(newImagePath);
      message("release-message", error.message || "Could not save release.", true);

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

    const { data, error } = await db
      .from("upcoming_releases")
      .select("*")
      .order("premiere_at", { ascending: true });

    if (error) {
      list.innerHTML = `<p class="message error">${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data || !data.length) {
      list.innerHTML = '<p class="muted">No upcoming releases scheduled.</p>';
      return;
    }

    list.innerHTML = data.map(item => `
      <article class="feature-admin-card">
        <div>
          <p class="eyebrow">${item.published ? "PUBLIC" : "HIDDEN"}</p>
          <h3>${escapeHtml(item.title)}</h3>
          <p class="muted">${escapeHtml(item.artist)}</p>
          <p class="muted">Premiere: ${escapeHtml(formatDate(item.premiere_at))}</p>
          ${item.genre ? `<p class="muted">${escapeHtml(item.genre)}</p>` : ""}
        </div>
        <div class="feature-actions">
          <button class="button button-outline release-edit" type="button" data-id="${escapeHtml(item.id)}">Edit</button>
          <button class="delete-btn release-delete" type="button" data-id="${escapeHtml(item.id)}">Delete</button>
        </div>
      </article>
    `).join("");

    list.querySelectorAll(".release-edit").forEach(button => {
      button.addEventListener("click", () => editRelease(button.dataset.id));
    });

    list.querySelectorAll(".release-delete").forEach(button => {
      button.addEventListener("click", () => deleteRelease(button.dataset.id));
    });
  }

  async function editRelease(id) {
    const { data, error } = await db
      .from("upcoming_releases")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      message("release-message", error.message, true);
      return;
    }

    $("release-id").value = data.id;
    $("release-title").value = data.title || "";
    $("release-artist").value = data.artist || "";
    $("release-genre").value = data.genre || "";
    $("release-description").value = data.description || "";
    $("release-premiere").value = localDateTime(data.premiere_at);
    $("release-published").checked = !!data.published;
    $("release-cover").value = "";

    message("release-message", "Editing: " + data.title);
    $("releases-panel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function deleteRelease(id) {
    if (!confirm("Delete this scheduled release?")) return;

    const { error } = await db
      .from("upcoming_releases")
      .delete()
      .eq("id", id);

    if (error) {
      message("release-message", error.message, true);
      return;
    }

    message("release-message", "Release deleted.");
    await loadReleases();
  }

  // ARTIST OF THE WEEK
  function clearArtistForm() {
    $("artist-week-form").reset();
    $("artist-week-id").value = "";
    $("artist-week-start").value = today();
    $("artist-week-active").checked = true;
    $("artist-week-image").value = "";
    message("artist-week-message", "Form cleared.");
  }

  $("artist-week-start").value = today();
  $("cancel-artist-week-btn")?.addEventListener("click", clearArtistForm);

  $("artist-week-form")?.addE

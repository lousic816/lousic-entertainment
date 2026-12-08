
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
      return ["https:", "http:"].includes(url.protocol)
        ? url.href
        : null;
    } catch {
      return null;
    }
  };

  const safeFileName = name =>
    name.normalize("NFKD")
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .slice(-90);

  function localDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";

    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset)
      .toISOString()
      .slice(0, 16);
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

  async function uploadImage(file, folder) {
    if (!file) return null;

    if (!file.type.startsWith("image/")) {
      throw new Error("Please select a valid image.");
    }

    if (file.size > 8 * 1024 * 1024) {
      throw new Error("Images must be 8 MB or smaller.");
    }

    const path =
      `${folder}/${Date.now()}-${safeFileName(file.name)}`;

    const { error } = await db.storage
      .from("media")
      .upload(path, file, {
        upsert: false,
        contentType: file.type
      });

    if (error) throw error;

    const { data } = db.storage
      .from("media")
      .getPublicUrl(path);

    return {
      path,
      url: data.publicUrl
    };
  }

  async function removeUploaded(path) {
    if (!path) return;
    await db.storage.from("media").remove([path]);
  }

  // --------------------------------------------------
  // ADMIN ACCESS
  // --------------------------------------------------

  async function checkFeatureAccess() {
    const { data: { session } } = await db.auth.getSession();

    if (!session) {
      authorised = false;
      return;
    }

    const { data, error } = await db.rpc("is_lousic_admin");

    authorised = !error && data === true;

    if (authorised) {
      await loadAllFeatures();
    }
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

    if (session) {
      setTimeout(checkFeatureAccess, 100);
    }
  });

  checkFeatureAccess();

  // --------------------------------------------------
  // MUSIC SUBMISSIONS
  // --------------------------------------------------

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
      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data || !data.length) {
      list.innerHTML = '<p class="muted">No submissions yet.</p>';
      message("submissions-message", "Your submissions inbox is empty.");
      return;
    }

    list.innerHTML = data.map(item => `
      <article class="feature-admin-card">
        <div>
          <p class="eyebrow">${escapeHtml(item.status.toUpperCase())}</p>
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
          ${item.message ? `<p>${escapeHtml(item.message)}</p>` : ""}
          <p><a class="text-link" href="${escapeHtml(item.demo_url)}"
            target="_blank" rel="noopener noreferrer">Open demo ↗</a></p>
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
          <button class="delete-btn submission-delete"
            type="button" data-id="${escapeHtml(item.id)}">Delete</button>
        </div>
      </article>
    `).join("");

    list.querySelectorAll(".submission-status").forEach(select => {
      select.addEventListener("change", async () => {
        const previous = select.dataset.previous || "pending";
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
      });

      select.dataset.previous = select.value;
    });

    list.querySelectorAll(".submission-delete").forEach(button => {
      button.addEventListener("click", async () => {
        if (!confirm("Delete this music submission?")) return;

        button.disabled = true;

        const { error } = await db
          .from("music_submissions")
          .delete()
          .eq("id", button.dataset.id);

        if (error) {
          message("submissions-message", error.message, true);
          button.disabled = false;
          return;
        }

        message("submissions-message", "Submission deleted.");
        await loadSubmissions();
      });
    });

    message("submissions-message", `${data.length} submission(s) found.`);
  }

  $("refresh-submissions-btn")?.addEventListener("click", loadSubmissions);

  // --------------------------------------------------
  // UPCOMING RELEASES
  // --------------------------------------------------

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

      let result;

      if (releaseId) {
        result = await db
          .from("upcoming_releases")
          .update(payload)
          .eq("id", releaseId);
      } else {
        result = await db
          .from("upcoming_releases")
          .insert(payload);
      }

      if (result.error) throw result.error;

      saved = true;
      clearReleaseForm();
      message("release-message", "Upcoming release saved successfully.");

      await loadReleases();

    } catch (error) {
      if (!saved && newImagePath) {
        await removeUploaded(newImagePath);
      }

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
      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message)}</p>`;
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
          <button class="button button-outline release-edit"
            type="button" data-id="${escapeHtml(item.id)}">Edit</button>
          <button class="delete-btn release-delete"
            type="button" data-id="${escapeHtml(item.id)}">Delete</button>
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

    $("releases-panel").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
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

  // --------------------------------------------------
  // ARTIST OF THE WEEK
  // --------------------------------------------------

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

  $("artist-week-form")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!authorised || busy) return;
    busy = true;

    const button = $("artist-week-form").querySelector('button[type="submit"]');
    button.disabled = true;

    let newImagePath = null;
    let saved = false;

    try {
      message("artist-week-message", "Saving artist…");

      const songUrlInput = $("artist-week-song-url").value.trim();
      const songUrl = validUrl(songUrlInput);

      if (songUrlInput && !songUrl) {
        throw new Error("Enter a valid featured song link beginning with http:// or https://.");
      }

      const artistId = $("artist-week-id").value;
      const imageFile = $("artist-week-image").files[0];

      let imageUrl = null;

      if (imageFile) {
        const uploaded = await uploadImage(imageFile, "artists");
        newImagePath = uploaded.path;
        imageUrl = uploaded.url;
      }

      const payload = {
        artist_name: $("artist-week-name").value.trim(),
        biography: $("artist-week-bio").value.trim(),
        featured_song_title: $("artist-week-song-title").value.trim() || null,
        featured_song_url: songUrl,
        week_start: $("artist-week-start").value,
        active: $("artist-week-active").checked
      };

      if (!payload.artist_name || !payload.biography || !payload.week_start) {
        throw new Error("Complete the artist name, biography and week starting date.");
      }

      if (imageUrl) payload.image_url = imageUrl;

      let result;

      if (artistId) {
        result = await db
          .from("artist_of_week")
          .update(payload)
          .eq("id", artistId);
      } else {
        result = await db
          .from("artist_of_week")
          .insert(payload);
      }

      if (result.error) throw result.error;

      saved = true;
      clearArtistForm();
      message("artist-week-message", "Artist of the Week saved successfully.");

      await loadArtists();

    } catch (error) {
      if (!saved && newImagePath) {
        await removeUploaded(newImagePath);
      }

      message("artist-week-message", error.message || "Could not save artist.", true);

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

    const { data, error } = await db
      .from("artist_of_week")
      .select("*")
      .order("week_start", { ascending: false });

    if (error) {
      list.innerHTML =
        `<p class="message error">${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data || !data.length) {
      list.innerHTML = '<p class="muted">No Artist of the Week entries yet.</p>';
      return;
    }

    list.innerHTML = data.map(item => `
      <article class="feature-admin-card">
        <div>
          <p class="eyebrow">${item.active ? "ACTIVE" : "HIDDEN"}</p>
          <h3>${escapeHtml(item.artist_name)}</h3>
          <p class="muted">Week starting: ${escapeHtml(item.week_start)}</p>
          <p>${escapeHtml(item.biography)}</p>
          ${item.featured_song_title
            ? `<p class="muted">Featured song: ${escapeHtml(item.featured_song_title)}</p>`
            : ""}
        </div>
        <div class="feature-actions">
          <button class="button button-outline artist-edit"
            type="button" data-id="${escapeHtml(item.id)}">Edit</button>
          <button class="delete-btn artist-delete"
            type="button" data-id="${escapeHtml(item.id)}">Delete</button>
        </div>
      </article>
    `).join("");

    list.querySelectorAll(".artist-edit").forEach(button => {
      button.addEventListener("click", () => editArtist(button.dataset.id));
    });

    list.querySelectorAll(".artist-delete").forEach(button => {
      button.addEventListener("click", () => deleteArtist(button.dataset.id));
    });
  }

  async function editArtist(id) {
    const { data, error } = await db
      .from("artist_of_week")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      message("artist-week-message", error.message, true);
      return;
    }

    $("artist-week-id").value = data.id;
    $("artist-week-name").value = data.artist_name || "";
    $("artist-week-bio").value = data.biography || "";
    $("artist-week-song-title").value = data.featured_song_title || "";
    $("artist-week-song-url").value = data.featured_song_url || "";
    $("artist-week-start").value = data.week_start || today();
    $("artist-week-active").checked = !!data.active;
    $("artist-week-image").value = "";

    message("artist-week-message", "Editing: " + data.artist_name);

    $("artist-week-panel").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  async function deleteArtist(id) {
    if (!confirm("Delete this Artist of the Week entry?")) return;

    const { error } = await db
      .from("artist_of_week")
      .delete()
      .eq("id", id);

    if (error) {
      message("artist-week-message", error.message, true);
      return;
    }

    message("artist-week-message", "Artist entry deleted.");
    await loadArtists();
  }

})();

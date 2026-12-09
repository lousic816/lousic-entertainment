
(() => {
  "use strict";

  const cfg = window.LOUSIC_CONFIG || {};

  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    console.error("Weekly Artist: Supabase configuration is missing.");
    return;
  }

  const db = window.supabase.createClient(
    cfg.supabaseUrl,
    cfg.supabaseAnonKey
  );

  const TIME_ZONE = "Africa/Blantyre";
  const $ = id => document.getElementById(id);

  let authorised = false;
  let busy = false;
  let currentWinner = null;

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[character]));

  function safeUrl(value) {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol)
        ? url.href
        : null;
    } catch {
      return null;
    }
  }

  function malawiDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());

    const get = type => parts.find(part => part.type === type).value;

    return `${get("year")}-${get("month")}-${get("day")}`;
  }

  function shiftDate(dateString, days) {
    const [year, month, day] = dateString.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString().slice(0, 10);
  }

  function getSunday(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return shiftDate(dateString, -date.getUTCDay());
  }

  function weekLabel(start) {
    const end = shiftDate(start, 6);
    return `${start} to ${end}`;
  }

  function numberFormat(value) {
    return Number(value || 0).toLocaleString();
  }

  function showMessage(text, error = false) {
    const element = $("weekly-artist-message");
    if (!element) return;

    element.textContent = text;
    element.className = "message" + (error ? " error" : "");
  }

  function createPanel() {
    if ($("weekly-artist-dashboard")) return;

    const dashboard = $("dashboard");
    const analytics = $("analytics-panel");

    if (!dashboard || !analytics) return;

    const panel = document.createElement("section");
    panel.id = "weekly-artist-dashboard";
    panel.className = "admin-panel content-manager";

    panel.innerHTML = `
      <div class="dashboard-top">
        <div>
          <p class="eyebrow">AUTOMATIC WEEKLY RANKING</p>
          <h2>Artist of the Week</h2>
          <p class="muted">
            Rankings use recorded streams from Sunday to Saturday,
            using Malawi time.
          </p>
        </div>

        <button
          id="weekly-artist-refresh"
          class="button button-outline"
          type="button">
          Refresh rankings
        </button>
      </div>

      <p id="weekly-artist-message" class="message" role="status">
        Checking administrator access…
      </p>

      <div class="admin-columns">
        <section class="admin-panel">
          <p class="eyebrow">CURRENT WEEK</p>
          <h2 id="weekly-current-period">Loading…</h2>
          <p class="muted">Live stream leaderboard</p>
          <div id="weekly-current-board">
            <p class="muted">Loading rankings…</p>
          </div>
        </section>

        <section class="admin-panel">
          <p class="eyebrow">COMPLETED WEEK</p>
          <h2 id="weekly-completed-period">Loading…</h2>
          <p class="muted">The winner is selected automatically.</p>
          <div id="weekly-completed-board">
            <p class="muted">Loading winner…</p>
          </div>
        </section>
      </div>

      <section class="admin-panel" id="weekly-winner-panel" hidden>
        <p class="eyebrow">PUBLISH THE WINNER</p>
        <h2 id="weekly-winner-name">Artist</h2>

        <p class="muted">
          The artist is selected from the completed week's stream totals.
          Upload their picture to feature them publicly.
        </p>

        <form id="weekly-winner-form" class="form-stack">
          <label>Artist picture
            <input
              id="weekly-winner-image"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              required>
            <small class="muted">JPG, PNG or WebP. Maximum 8 MB.</small>
          </label>

          <label>Biography (optional)
            <textarea
              id="weekly-winner-bio"
              rows="5"
              maxlength="3000"
              placeholder="Write a short biography about the artist…"></textarea>
          </label>

          <label>Featured song title (optional)
            <input
              id="weekly-winner-song"
              maxlength="120"
              placeholder="Song title">
          </label>

          <label>Featured song link (optional)
            <input
              id="weekly-winner-url"
              type="url"
              placeholder="https://…">
          </label>

          <button
            id="weekly-winner-publish"
            class="button button-primary"
            type="submit">
            Publish Artist of the Week
          </button>
        </form>
      </section>
    `;

    analytics.after(panel);

    $("weekly-artist-refresh").addEventListener("click", loadBoards);
    $("weekly-winner-form").addEventListener("submit", publishWinner);
  }

  function renderBoard(containerId, rows) {
    const container = $(containerId);

    if (!container) return;

    if (!rows || !rows.length) {
      container.innerHTML =
        '<p class="muted">No tracked streams for this week yet.</p>';
      return;
    }

    container.innerHTML = rows.map((artist, index) => `
      <div class="manage-row">
        <span>
          <b>${index + 1}. ${escapeHtml(artist.artist_name)}</b>
          <br>
          <small>
            Top song: ${escapeHtml(artist.top_song_title || "Not available")}
          </small>
        </span>

        <b>${numberFormat(artist.stream_total)} streams</b>
      </div>
    `).join("");
  }

  async function loadBoards() {
    if (!authorised || busy) return;

    const button = $("weekly-artist-refresh");
    if (button) {
      button.disabled = true;
      button.textContent = "Refreshing…";
    }

    showMessage("Updating weekly rankings…");

    try {
      const currentWeek = getSunday(malawiDate());
      const completedWeek = shiftDate(currentWeek, -7);

      $("weekly-current-period").textContent =
        weekLabel(currentWeek);

      $("weekly-completed-period").textContent =
        weekLabel(completedWeek);

      const [currentResult, completedResult] = await Promise.all([
        db.rpc("get_weekly_artist_leaderboard", {
          p_week_start: currentWeek
        }),

        db.rpc("get_weekly_artist_leaderboard", {
          p_week_start: completedWeek
        })
      ]);

      if (currentResult.error) throw currentResult.error;
      if (completedResult.error) throw completedResult.error;

      const currentRows = currentResult.data || [];
      const completedRows = completedResult.data || [];

      renderBoard("weekly-current-board", currentRows);
      renderBoard("weekly-completed-board", completedRows);

      currentWinner = completedRows.length
        ? completedRows[0]
        : null;

      const winnerPanel = $("weekly-winner-panel");

      if (currentWinner) {
        $("weekly-winner-name").textContent =
          currentWinner.artist_name;

        winnerPanel.hidden = false;

        showMessage(
          `Completed week winner: ${currentWinner.artist_name} with ${numberFormat(currentWinner.stream_total)} streams.`
        );

      } else {
        winnerPanel.hidden = true;

        showMessage(
          "No streams were recorded in the previous completed week yet."
        );
      }

    } catch (error) {
      console.error("Weekly Artist rankings:", error);

      showMessage(
        error.message || "Could not load weekly rankings.",
        true
      );

    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "Refresh rankings";
      }
    }
  }

  async function publishWinner(event) {
    event.preventDefault();

    if (!authorised || busy) return;

    if (!currentWinner) {
      showMessage("There is no completed-week winner to publish.", true);
      return;
    }

    const imageFile = $("weekly-winner-image").files[0];

    if (!imageFile) {
      showMessage("Please choose the artist's picture.", true);
      return;
    }

    const extension = imageFile.name.split(".").pop().toLowerCase();

    if (!["jpg", "jpeg", "png", "webp"].includes(extension)) {
      showMessage("Use a JPG, PNG or WebP image.", true);
      return;
    }

    if (imageFile.size > 8 * 1024 * 1024) {
      showMessage("The artist picture must be 8 MB or smaller.", true);
      return;
    }

    const biography = $("weekly-winner-bio").value.trim();
    const songTitle = $("weekly-winner-song").value.trim();
    const songLinkText = $("weekly-winner-url").value.trim();
    const songLink = songLinkText ? safeUrl(songLinkText) : null;

    if (songLinkText && !songLink) {
      showMessage("Enter a valid HTTP or HTTPS song link.", true);
      return;
    }

    busy = true;

    const button = $("weekly-winner-publish");
    button.disabled = true;
    button.textContent = "Uploading picture…";

    let uploadedPath = null;
    let saved = false;

    try {
      const weekStart = shiftDate(
        getSunday(malawiDate()),
        -7
      );

      const safeName = imageFile.name
        .normalize("NFKD")
        .replace(/[^a-zA-Z0-9._-]/g, "-")
        .slice(-80);

      uploadedPath =
        `artists/weekly-${weekStart}-${Date.now()}-${safeName}`;

      const { error: uploadError } = await db.storage
        .from("media")
        .upload(uploadedPath, imageFile, {
          upsert: false,
          contentType: imageFile.type
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = db.storage
        .from("media")
        .getPublicUrl(uploadedPath);

      const payload = {
        artist_name: currentWinner.artist_name,
        biography,
        image_url: publicData.publicUrl,
        featured_song_title: songTitle || null,
        featured_song_url: songLink,
        week_start: weekStart,
        active: true
      };

      button.textContent = "Publishing feature…";

      // Update the entry for this week if one already exists.
      const { data: existing, error: lookupError } = await db
        .from("artist_of_week")
        .select("id")
        .eq("week_start", weekStart)
        .limit(1);

      if (lookupError) throw lookupError;

      let saveResult;

      if (existing && existing.length) {
        saveResult = await db
          .from("artist_of_week")
          .update(payload)
          .eq("id", existing[0].id);
      } else {
        saveResult = await db
          .from("artist_of_week")
          .insert(payload);
      }

      if (saveResult.error) throw saveResult.error;

      saved = true;

      $("weekly-winner-form").reset();

      showMessage(
        `${currentWinner.artist_name} has been published as Artist of the Week!`
      );

    } catch (error) {
      console.error("Publishing Artist of the Week:", error);

      if (!saved && uploadedPath) {
        const { error: cleanupError } = await db.storage
          .from("media")
          .remove([uploadedPath]);

        if (cleanupError) {
          console.warn("Uploaded image cleanup failed:", cleanupError.message);
        }
      }

      showMessage(
        error.message || "Could not publish Artist of the Week.",
        true
      );

    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = "Publish Artist of the Week";
    }
  }

  async function checkAccess() {
    try {
      const { data: sessionData, error: sessionError } =
        await db.auth.getSession();

      if (sessionError) throw sessionError;

      if (!sessionData.session) return;

      const { data, error } = await db.rpc("is_lousic_admin");

      if (error) throw error;

      if (data !== true) {
        throw new Error("Administrator access is required.");
      }

      authorised = true;

      createPanel();
      await loadBoards();

    } catch (error) {
      console.error("Weekly Artist admin access:", error);
      showMessage(error.message || "Could not verify administrator access.", true);
    }
  }

  db.auth.onAuthStateChange((event, session) => {
    if (session) {
      setTimeout(checkAccess, 200);
    } else {
      authorised = false;
    }
  });

  function start() {
    checkAccess();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();

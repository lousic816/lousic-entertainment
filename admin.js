
(() => {
  const cfg = window.LOUSIC_CONFIG || {};
  const ready = window.supabase && cfg.appwriteEndpoint && cfg.appwriteProjectId &&
    !cfg.appwriteProjectId.includes("PASTE_");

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
    say("login-message", "Set your Appwrite project settings in config.js first.", true);
    $("login-form").addEventListener("submit", e => e.preventDefault());
    return;
  }

  const db = window.supabase.createClient(
    cfg.appwriteEndpoint,
    cfg.appwriteProjectId
  );

  const loadingCss=document.createElement("style");
  loadingCss.textContent="#lousic-admin-loading{position:fixed;inset:0;z-index:99999;display:none;place-items:center;background:radial-gradient(ellipse at 50% 25%,#123d70,#06152b 72%);color:#f4f8ff}#lousic-admin-loading.visible{display:grid}#lousic-admin-loading .card{padding:28px 34px;text-align:center;border:1px solid #28517b;border-radius:20px;background:#0a2039}#lousic-admin-loading .spinner{width:46px;height:46px;margin:0 auto 16px;border:3px solid #244b73;border-top-color:#80bdff;border-radius:50%;animation:lousic-spin .8s linear infinite}@keyframes lousic-spin{to{transform:rotate(360deg)}}";
  document.head.appendChild(loadingCss);
  const loadingLayer=document.createElement("div");
  loadingLayer.id="lousic-admin-loading";
  loadingLayer.innerHTML='<div class="card"><div class="spinner"></div><strong>Preparing your Studio</strong><p id="lousic-admin-loading-copy">Signing in securely…</p></div>';
  document.body.appendChild(loadingLayer);
  const showAdminLoading=message=>{document.getElementById("lousic-admin-loading-copy").textContent=message;loadingLayer.classList.add("visible");};
  const hideAdminLoading=()=>loadingLayer.classList.remove("visible");


  const mediaUrl = path => path
    ? db.storage.from("media").getPublicUrl(path).data.publicUrl
    : null;

  let busy = false;
  let featuredArtistProfiles = null;

  async function getFeaturedArtistProfiles() {
    if (featuredArtistProfiles) return featuredArtistProfiles;
    const { data, error } = await db.from("artist_profiles")
      .select("id,artist_name").eq("active", true).order("artist_name");
    if (error) throw error;
    featuredArtistProfiles = data || [];
    return featuredArtistProfiles;
  }

  async function loadFeaturedArtistOptions() {
    const picker = $("featured-artists-picker");
    if (!picker) return;
    try {
      const profiles = await getFeaturedArtistProfiles();
      picker.innerHTML = profiles.length ? profiles.map(profile => `
        <label class="featured-artist-option">
          <input type="checkbox" name="featured-artist" value="${escapeHtml(profile.id)}">
          <span>${escapeHtml(profile.artist_name)}</span>
        </label>
      `).join("") : '<p class="muted">No active artist profiles yet.</p>';
    } catch (error) {
      picker.textContent = "Artist profiles could not be loaded: " + (error.message || "Unknown error");
    }
  }

  function splitArtistCredits(value) {
    return String(value || "")
      .split(/\s+(?:x|ft\.?|feat\.?|featuring)\s+/i)
      .map(name => name.trim().replace(/^[,.;]+|[,.;]+$/g, "").trim())
      .filter(Boolean);
  }

  async function saveFeaturedArtistLinks(songId, title, artist, manualFeaturedText = "") {
    let profiles = await getFeaturedArtistProfiles();
    const selected = [...document.querySelectorAll('input[name="featured-artist"]:checked')]
      .map(input => Number(input.value)).filter(Number.isFinite);

    // Artist credits can use X, FT, FEAT or FEATURING.
    // The optional textbox accepts comma-, semicolon- or line-separated names.
    const manualNames = String(manualFeaturedText || "")
      .split(/[,;\n]+/)
      .flatMap(name => splitArtistCredits(name));
    const creditNames = [...new Set([
      ...splitArtistCredits(artist),
      ...manualNames
    ].map(name => name.trim()).filter(Boolean))];
    const knownNames = new Set(profiles.map(profile =>
      String(profile.artist_name || "").trim().toLocaleLowerCase()
    ));
    const missingNames = creditNames.filter(name => !knownNames.has(name.toLocaleLowerCase()));

    if (missingNames.length) {
      const { error: profileError } = await db.from("artist_profiles").upsert(
        missingNames.map(artist_name => ({ artist_name, active: true })),
        { onConflict: "artist_name" }
      );
      if (profileError) throw profileError;
      featuredArtistProfiles = null;
      profiles = await getFeaturedArtistProfiles();
    }

    const creditKeys = new Set(creditNames.map(name => name.toLocaleLowerCase()));
    const detected = profiles
      .filter(profile => creditKeys.has(String(profile.artist_name || "").trim().toLocaleLowerCase()))
      .map(profile => Number(profile.id))
      .filter(Number.isFinite);
    const ids = [...new Set([...selected, ...detected])];
    if (!ids.length) return 0;
    const rows = ids.map(artist_profile_id => ({ artist_profile_id, song_id: songId }));
    const { error } = await db.from("artist_profile_songs")
      .upsert(rows, { onConflict: "artist_profile_id,song_id", ignoreDuplicates: true });
    if (error) throw error;
    return ids.length;
  }

  let sessionCheckPromise = null;
  async function checkSession() {
    if (sessionCheckPromise) return sessionCheckPromise;
    sessionCheckPromise = (async () => {
      const { data: { session } } = await db.auth.getSession();
      if (session) {
        const { data: allowed, error } = await db.rpc("is_lousic_admin");
        if (error || !allowed) {
          await db.auth.signOut();
          $("login-panel").hidden = false;
          $("dashboard").hidden = true;
          $("login-form").hidden = false;
          $("admin-otp-panel").hidden = true;
          say("login-message", "This account is not authorised as an administrator.", true);
          return;
        }
        $("login-panel").hidden = true;
        $("dashboard").hidden = false;
        Promise.allSettled([loadManage(),loadAnalytics(),loadVerifiedArtists(),loadFeaturedArtistOptions()]).then(results => {
          const failed = results.filter(x => x.status === "rejected");
          if (failed.length) {
            console.error("Some admin panels did not finish loading:", failed);
            say("login-message", "Studio is open, but some panels could not load. You can still use the other sections.", true);
          }
        });
      } else {
        $("login-panel").hidden = false;
        $("dashboard").hidden = true;
        $("login-form").hidden = false;
        $("admin-otp-panel").hidden = true;
      }
    })();
    try { return await sessionCheckPromise; } finally { sessionCheckPromise = null; }
  }

  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    const button = $("login-form").querySelector('button[type="submit"]');
    if (button?.disabled) return;
    if (button) button.disabled = true;
    showAdminLoading("Checking your administrator session…");
    say("login-message", "Checking sign-in…");
    try {
      const current = await db.auth.getSession();
      if (current.error) throw current.error;
      if (!current.data?.session) {
        const { error } = await db.auth.signInWithPassword({
          email: $("email").value.trim(),
          password: $("password").value
        });
        if (error) throw error;
      }
      showAdminLoading("Verifying administrator access…");
      await checkSession();
      if (!$("dashboard").hidden) say("login-message", "Studio ready.");
    } catch (error) {
      console.error("Admin sign-in failed:", error);
      say("login-message", error.message || "Sign-in failed. Please try again.", true);
    } finally {
      hideAdminLoading();
      if (button) button.disabled = false;
    }
  });

  let adminOtpUserId = null;
  let adminOtpTokenId = null;
  $("admin-email-code").addEventListener("click", async () => {
    const email = $("email").value.trim();
    if (!email) { say("login-message", "Enter your administrator email first.", true); return; }
    const button = $("admin-email-code");
    button.disabled = true;
    say("login-message", "Sending a sign-in code…");
    const { data, error } = await db.auth.signInWithOtp({ email });
    button.disabled = false;
    if (error) { say("login-message", error.message || "Could not send a sign-in code.", true); return; }
    adminOtpUserId = data.userId;
    adminOtpTokenId = data.tokenId;
    $("login-form").hidden = true;
    $("admin-otp-panel").hidden = false;
    $("admin-otp-code").focus();
    say("login-message", "A 6-digit sign-in code has been sent to your email.");
  });

  $("admin-otp-panel").addEventListener("submit", async e => {
    e.preventDefault();
    if (!adminOtpUserId || !adminOtpTokenId) return;
    const secret = $("admin-otp-code").value.trim();
    if (!/^[0-9]{6}$/.test(secret)) { say("login-message", "Enter the 6-digit code from your email.", true); return; }
    const { error } = await db.auth.verifyOtp({ userId: adminOtpUserId, tokenId: adminOtpTokenId, secret });
    if (error) { say("login-message", error.message || "That code could not be verified.", true); return; }
    $("admin-otp-panel").hidden = true;
    $("admin-otp-panel").reset();
    await checkSession();
  });

  $("admin-otp-back").addEventListener("click", () => {
    adminOtpUserId = null;
    adminOtpTokenId = null;
    $("admin-otp-panel").hidden = true;
    $("login-form").hidden = false;
    $("admin-otp-panel").reset();
    say("login-message", "");
  });

  let adminExitStarted = false;
  async function signOutAdmin() {
    if (adminExitStarted) return;
    adminExitStarted = true;
    try { await db.auth.signOut(); }
    catch (error) { console.warn("Admin sign-out:", error); }
    $("dashboard").hidden = true;
    $("login-panel").hidden = false;
    $("login-form").hidden = false;
    $("admin-otp-panel").hidden = true;
  }

  $("logout-btn").addEventListener("click", signOutAdmin);

  // Leaving the admin page through its public-site link signs out before navigation.
  document.querySelectorAll('a[href="index.html"], a[href="./index.html"]').forEach(link => {
    link.addEventListener("click", async event => {
      event.preventDefault();
      const destination = link.href;
      await signOutAdmin();
      window.location.assign(destination);
    });
  });

  // Best-effort cleanup if the tab/window is closed or navigated away directly.
  window.addEventListener("pagehide", () => {
    if (!adminExitStarted) {
      adminExitStarted = true;
      db.auth.signOut().catch(error => console.warn("Admin exit sign-out:", error));
    }
  });

  $("admin-password-form").addEventListener("submit", async e => {
    e.preventDefault();

    const currentPassword = $("admin-current-password").value;
    const newPassword = $("admin-new-password").value;
    const confirmPassword = $("admin-confirm-password").value;
    const submit = $("admin-password-submit");

    if (newPassword.length < 8) {
      say("admin-password-message", "Use a password with at least 8 characters.", true);
      return;
    }
    if (newPassword !== confirmPassword) {
      say("admin-password-message", "The new passwords do not match.", true);
      return;
    }
    if (currentPassword === newPassword) {
      say("admin-password-message", "Choose a password different from your current one.", true);
      return;
    }

    submit.disabled = true;
    say("admin-password-message", "Updating password…");

    try {
      const { error } = await db.auth.updateUser({
        password: newPassword,
        current_password: currentPassword
      });

      if (error) throw error;

      $("admin-password-form").reset();
      say("admin-password-message", "Password updated successfully. Use your new password next time you sign in.");
    } catch (error) {
      say("admin-password-message", error.message || "Password could not be updated. Check your current password and try again.", true);
    } finally {
      submit.disabled = false;
    }
  });

  // FILE UPLOAD
  async function upload(file, folder, onProgress) {
    if (!file) return null;
    const isAudio = folder === "audio";
    const allowedExtensions = isAudio ? ["mp3", "wav", "m4a", "aac", "ogg", "flac"] : ["jpg", "jpeg", "png", "webp"];
    const extension = String(file.name.split(".").pop() || "").toLowerCase();
    const allowedMime = isAudio ? /^(audio\/|application\/octet-stream)/i.test(file.type || "") : /^image\//i.test(file.type || "");
    if (!allowedExtensions.includes(extension) || (!allowedMime && file.type)) throw new Error(isAudio ? "Choose MP3, WAV, M4A, AAC, OGG or FLAC audio." : "Choose a JPG, PNG or WebP cover image.");
    const max = isAudio ? 30 * 1024 * 1024 : 8 * 1024 * 1024;
    if (file.size > max) throw new Error(isAudio ? "Audio file must be 30 MB or smaller." : "Image must be 8 MB or smaller.");
    const path = folder + "/" + crypto.randomUUID() + "-" + safeName(file.name);
    const contentType = file.type || (isAudio ? "application/octet-stream" : "image/jpeg");
    const { data: uploadData, error } = await db.storage.from("media").upload(path, file, {
      upsert: false,
      cacheControl: "31536000",
      contentType
    });
    if (error) throw error;
    return uploadData?.path || path;
  }

  // ANALYTICS DASHBOARD
  async function loadAnalytics() {
    say("analytics-message", "Loading analytics…");
    try {
      const songsResult = await db.from("songs")
        .select("id,title,artist,stream_count,download_count,published");
      if (songsResult.error) throw songsResult.error;
      const songs = songsResult.data || [];
      const publishedSongs = songs.filter(song => song.published === true || song.published === 1 || String(song.published).toLowerCase() === "true");
      const ratingsResult = await db.from("song_ratings").select("rating");
      const ratingRows = ratingsResult.error ? [] : (ratingsResult.data || []);
      const ratingAverage = ratingRows.length ? ratingRows.reduce((sum, row) => sum + Number(row.rating || 0), 0) / ratingRows.length : 0;
      $("analytics-rating").textContent = ratingRows.length ? ratingAverage.toFixed(1) + "/5" : "—";
      $("analytics-rating-count").textContent = ratingRows.length.toLocaleString() + (ratingRows.length === 1 ? " rating" : " ratings");
      const totalStreams = publishedSongs.reduce((sum, song) => sum + Number(song.stream_count || 0), 0);
      const totalDownloads = publishedSongs.reduce((sum, song) => sum + Number(song.download_count || 0), 0);
      $("analytics-streams").textContent = numberFormat(totalStreams);
      $("analytics-downloads").textContent = numberFormat(totalDownloads);
      $("analytics-songs").textContent = numberFormat(publishedSongs.length);
      const topStreams = [...publishedSongs].sort((a,b) => Number(b.stream_count || 0) - Number(a.stream_count || 0)).slice(0,5);
      $("analytics-top-streams").innerHTML = topStreams.length ? topStreams.map((song,index) => `
        <div class="manage-row"><span><b>${index+1}. ${escapeHtml(song.title)}</b><br><small>${escapeHtml(song.artist)}</small></span><b>${numberFormat(song.stream_count)}</b></div>
      `).join("") : '<p class="muted">No songs published yet.</p>';
      const topDownloads = [...publishedSongs].sort((a,b) => Number(b.download_count || 0) - Number(a.download_count || 0)).slice(0,5);
      $("analytics-top-downloads").innerHTML = topDownloads.length ? topDownloads.map((song,index) => `
        <div class="manage-row"><span><b>${index+1}. ${escapeHtml(song.title)}</b><br><small>${escapeHtml(song.artist)}</small></span><b>${numberFormat(song.download_count)}</b></div>
      `).join("") : '<p class="muted">No songs published yet.</p>';
      say("analytics-message", ratingsResult.error ? "Analytics updated; ratings are temporarily unavailable." : "Analytics updated successfully.");
    } catch (error) {
      console.error("Lousic main analytics failed:", error);
      say("analytics-message", error?.message || "Could not load analytics. Please refresh and try again.", true);
    }
  }

  // VERIFIED ARTISTS
  async function loadVerifiedArtists() {
    const list = $("verified-artists-list");
    if (!list) return;
    const { data, error } = await db.from("verified_artists")
      .select("artist_name,verified,created_at")
      .order("artist_name", { ascending: true });
    if (error) { list.innerHTML = '<p class="muted">Could not load verified artists.</p>'; return; }
    list.innerHTML = data && data.length ? data.map(item => `
      <div class="manage-row">
        <span><b>${escapeHtml(item.artist_name)}</b><small> · Verified</small></span>
        <button type="button" class="delete-btn" data-unverify-artist="${escapeHtml(item.artist_name)}">Remove badge</button>
      </div>`).join("") : '<p class="muted">No verified artists yet.</p>';
    list.querySelectorAll("[data-unverify-artist]").forEach(button => {
      button.addEventListener("click", async () => {
        const artistName = button.dataset.unverifyArtist;
        if (!confirm("Remove the verified badge from " + artistName + "?")) return;
        button.disabled = true;
        const { error: removeError } = await db.from("verified_artists").delete().eq("artist_name", artistName);
        if (removeError) { say("verified-artist-message", removeError.message, true); button.disabled = false; return; }
        say("verified-artist-message", "Verified badge removed.");
        await loadVerifiedArtists();
      });
    });
  }

  $("verified-artist-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const name = $("verified-artist-name").value.trim();
    if (!name) return;
    const button = $("verified-artist-form").querySelector('button[type="submit"]');
    button.disabled = true;
    say("verified-artist-message", "Saving verified artist…");
    const { error } = await db.from("verified_artists").insert({ artist_name: name, verified: true });
    if (error) say("verified-artist-message", error.message, true);
    else { $("verified-artist-form").reset(); say("verified-artist-message", "Verified badge added."); await loadVerifiedArtists(); }
    button.disabled = false;
  });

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

  // UPLOAD NEW SONG — keep the form mounted and distinguish save success from refresh errors.
  $("song-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    const form = $("song-form");
    const button = form.querySelector('button[type="submit"]');
    const originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = "Uploading…";
    let audioPath = null, coverPath = null, inserted = false;
    try {
      const audioFile = $("song-audio").files[0];
      const coverFile = $("song-cover").files[0];
      if (!audioFile) throw new Error("Please choose an audio file before publishing.");
      if (!$("song-title").value.trim() || !$("song-artist").value.trim()) throw new Error("Enter both the song title and artist name.");

      say("song-message", "Step 1 of 3 · Uploading audio and artwork…");
      const uploadResults = await Promise.allSettled([
        upload(audioFile, "audio").then(path => { audioPath = path; return path; }),
        coverFile ? upload(coverFile, "covers").then(path => { coverPath = path; return path; }) : Promise.resolve(null)
      ]);
      const failedUpload = uploadResults.find(result => result.status === "rejected");
      if (failedUpload) throw failedUpload.reason;

      const links = [$("song-spotify").value.trim(), $("song-youtube").value.trim(), $("song-audiomack").value.trim()];
      if (links.some(v => v && !validUrl(v))) throw new Error("One of your streaming links is not a valid http/https URL.");
      const publishAt = $("song-publish-at").value;
      // Snapshot credits before form.reset() clears the artist chips and hidden legacy field.
      const credits = window.lousicCollectReleaseCredits?.() || { primary_artist: $("song-artist").value.trim(), featured_artists: [] };
      const payload = {
        title: $("song-title").value.trim(),
        artist: $("song-artist").value.trim(),
        featured_artists: (credits.featured_artists || []).join(", ") || null,
        credits_json: JSON.stringify(credits),
        genre: $("song-genre").value.trim() || null,
        lyrics: $("song-lyrics").value.trim() || null,
        audio_url: mediaUrl(audioPath),
        cover_url: mediaUrl(coverPath) || new URL("icons/lousic.svg", window.location.href).href,
        spotify: validUrl(links[0]),
        youtube: validUrl(links[1]),
        audiomack: validUrl(links[2]),
        published: !publishAt,
        scheduled_publish_at: publishAt ? new Date(publishAt).toISOString() : null
      };

      say("song-message", "Step 2 of 3 · Saving the song to your music library…");
      const { data: savedSong, error } = await db.from("songs").insert(payload).select("id").single();
      if (error) throw error;
      if (!savedSong?.id) throw new Error("The database did not return a song ID. Check the Published songs list before trying again.");
      inserted = true;

      const notice = payload.scheduled_publish_at
        ? "Song uploaded and scheduled successfully."
        : "Song uploaded and published successfully.";

      form.reset();
      say("song-message", "✓ " + notice + " Finishing artist credits and refreshing your dashboard…");
      button.textContent = "Publish another song";

      // Once Appwrite confirms the song record, release the form immediately.
      // Artist linking and dashboard refreshes are follow-up tasks, not part of saving.
      busy = false;
      button.disabled = false;
      window.dispatchEvent(new CustomEvent("lousic:song-saved", { detail: { id: savedSong.id } }));
      Promise.allSettled([
        saveFeaturedArtistLinks(savedSong.id, payload.title, payload.artist, (credits.featured_artists || []).join(", ")),
        loadManage(),
        loadAnalytics()
      ]).then(results => {
        const creditResult = results[0];
        if (creditResult.status === "rejected") {
          console.warn("Song saved; featured artist linking failed:", creditResult.reason);
          say("song-message", "✓ " + notice + " Artist links need attention: " + (creditResult.reason?.message || "linking failed."));
        } else if (creditResult.value) {
          say("song-message", "✓ " + notice + " Linked " + creditResult.value + " artist profile(s).");
        }
        results.slice(1).filter(result => result.status === "rejected")
          .forEach(result => console.warn("Song saved; dashboard refresh failed:", result.reason));
      });
    } catch (err) {
      if (!inserted && (audioPath || coverPath)) {
        const paths = [audioPath, coverPath].filter(Boolean);
        try {
          const { error: cleanupError } = await db.storage.from("media").remove(paths);
          if (cleanupError) console.warn("Upload cleanup failed:", cleanupError.message);
        } catch (cleanupError) { console.warn("Upload cleanup failed:", cleanupError); }
      }
      console.error("Lousic song upload failed:", err);
      say("song-message", "Upload not completed: " + (err.message || "Please try again."), true);
      button.textContent = "Try again";
    } finally {
      busy = false;
      button.disabled = false;
      if (!inserted) button.textContent = originalLabel;
      else button.textContent = "Publish another song";
    }
  });

  // LOAD SONGS
  async function loadManage() {
    const songs = await db.from("songs")
      .select("id,title,artist,created_at,published,scheduled_publish_at")
      .order("created_at", { ascending: false });
    if (songs.error) {
      $("manage-list").textContent = "Could not load songs.";
      return;
    }
    const rows = (songs.data || []).map(x => ({
      type: "Song", id: x.id, title: `${x.title} — ${x.artist}`, schedule: x.scheduled_publish_at
    }));

    $("manage-list").innerHTML = rows.length
      ? rows.map(x => `
          <div class="manage-row">
            <span>
              <b>${x.type}</b> · ${escapeHtml(x.title)}${x.schedule ? `<br><small>Scheduled: ${escapeHtml(new Date(x.schedule).toLocaleString())}</small>` : ""}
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
    const scheduled = song.scheduled_publish_at ? new Date(song.scheduled_publish_at) : null;
    $("edit-song-publish-at").value = scheduled ? new Date(scheduled.getTime() - scheduled.getTimezoneOffset() * 60000).toISOString().slice(0,16) : "";
    $("edit-song-published").checked = !!song.published || !!song.scheduled_publish_at;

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
        audiomack: validUrl(links[2]),
        scheduled_publish_at: $("edit-song-publish-at").value ? new Date($("edit-song-publish-at").value).toISOString() : null,
        published: $("edit-song-publish-at").value ? false : $("edit-song-published").checked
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

      say("edit-song-message", updates.scheduled_publish_at ? "Song updated and scheduled successfully." : "Song updated successfully.");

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

  // DELETE SONG ONLY
  async function removeItem(btn) {
    if (!confirm("Delete this published item?")) return;

    btn.disabled = true;

    const table = "songs";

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

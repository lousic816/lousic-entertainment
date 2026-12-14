(() => {
  "use strict";
  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const allowedUrl = value => {
    if (!value) return null;
    try {
      const url = new URL(value);
      return ["https:","http:"].includes(url.protocol) ? url.href : null;
    } catch (_) { return null; }
  };
  function say(id, value, error) {
    const element = $(id);
    if (!element) return;
    element.textContent = value || "";
    element.className = "message" + (error ? " error" : "");
  }
  function missingMigration(error) {
    return error && (
      error.code === "42P01" || error.code === "PGRST205" ||
      /artist_profiles|homepage_sections|schema cache|does not exist/i.test(error.message || "")
    );
  }
  function migrationMessage(error) {
    return missingMigration(error)
      ? "Database setup needed: run platform-upgrades-migration.sql in your Supabase SQL Editor, then refresh this page."
      : (error.message || "Could not load this feature.");
  }
  async function isAdmin() {
    const session = await db.auth.getSession();
    if (session.error || !session.data.session) return false;
    const result = await db.rpc("is_lousic_admin");
    return !result.error && result.data === true;
  }

  async function uploadArtistImage(file) {
    if (!file) return null;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
      throw new Error("Use a JPG, PNG or WebP image.");
    }
    if (file.size > 8 * 1024 * 1024) throw new Error("Artist images must be 8 MB or smaller.");
    const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"-").slice(-80);
    const path = "artist-profiles/" + Date.now() + "-" + safeName;
    const result = await db.storage.from("media").upload(path,file,{
      upsert:false,contentType:file.type
    });
    if (result.error) throw result.error;
    return db.storage.from("media").getPublicUrl(path).data.publicUrl;
  }

  async function loadArtistSongChoices(selectedIds = []) {
    const wrap = $("artist-profile-songs");
    if (!wrap) return;
    wrap.innerHTML = '<p class="muted">Loading published songs…</p>';
    try {
      // Keep this request small and independent of artist-profile joins/RLS.
      const result = await db.from("songs")
        .select("id,title,artist,stream_count,download_count")
        .eq("published", true)
        .order("title", { ascending: true })
        .limit(250);
      if (result.error) throw result.error;
      const songs = result.data || [];
      if (!songs.length) {
        wrap.innerHTML = '<p class="muted">No published songs yet. Publish songs first, then link them here.</p>';
        return;
      }
      const chosen = new Set(selectedIds.map(String));
      wrap.innerHTML = songs.map(song =>
        '<label class="artist-song-choice"><input type="checkbox" value="' + esc(song.id) + '"' +
        (chosen.has(String(song.id)) ? ' checked' : '') + '><span><strong>' + esc(song.title) +
        '</strong><small>' + esc(song.artist || 'Unknown artist') + ' · ' +
        Number(song.stream_count || 0).toLocaleString() + ' streams · ' +
        Number(song.download_count || 0).toLocaleString() + ' downloads</small></span></label>'
      ).join("");
    } catch (error) {
      console.error("Lousic artist song picker:", error);
      wrap.innerHTML = '<p class="message error">Could not load published songs: ' +
        esc(error.message || "Request failed") + '. Refresh this section to try again.</p>';
    }
  }

  async function loadArtistSongIds(profileId) {
    const result = await db.from("artist_profile_songs").select("song_id").eq("artist_profile_id",profileId);
    if (result.error) throw result.error;
    return (result.data || []).map(row => row.song_id);
  }

  async function saveArtistSongLinks(profileId) {
    const selected = Array.from($("artist-profile-songs").querySelectorAll('input[type="checkbox"]:checked'))
      .map(input => Number(input.value)).filter(Number.isSafeInteger);
    const removed = await db.from("artist_profile_songs").delete().eq("artist_profile_id",profileId);
    if (removed.error) throw removed.error;
    if (selected.length) {
      const inserted = await db.from("artist_profile_songs").insert(
        selected.map(songId => ({artist_profile_id:profileId,song_id:songId}))
      );
      if (inserted.error) throw inserted.error;
    }
  }

  function clearArtistForm() {
    $("artist-profile-form").reset();
    $("artist-profile-id").value = "";
    $("artist-profile-current-image").value = "";
    $("artist-profile-active").checked = true;
    if ($("artist-profile-songs")) $("artist-profile-songs").innerHTML = '<p class="muted">Choose songs to show on this artist profile.</p>';
    say("artist-profile-message","");
  }

  async function loadArtistProfiles() {
    const list = $("artist-profiles-list");
    if (!list) return;
    list.innerHTML = '<p class="muted">Loading artist profiles…</p>';
    const result = await db.from("artist_profiles").select("*").order("artist_name");
    if (result.error) {
      list.innerHTML = '<p class="message error">' + esc(migrationMessage(result.error)) + '</p>';
      return;
    }
    if (!result.data.length) {
      list.innerHTML = '<p class="muted">No artist profiles yet. Add your first artist above.</p>';
      return;
    }
    list.innerHTML = result.data.map(profile =>
      '<article class="profile-admin-row"><div><strong>' + esc(profile.artist_name) + '</strong>' +
      '<span>' + (profile.active ? "Public" : "Hidden") + '</span><p class="muted">' +
      esc((profile.biography || "").slice(0,180)) + '</p></div><div class="profile-admin-actions">' +
      '<button type="button" class="button button-outline profile-edit" data-id="' + esc(profile.id) + '">Edit</button>' +
      '<button type="button" class="delete-btn profile-delete" data-id="' + esc(profile.id) + '">Delete</button></div></article>'
    ).join("");
    list.querySelectorAll(".profile-edit").forEach(button => button.addEventListener("click", () => editArtistProfile(button.dataset.id)));
    list.querySelectorAll(".profile-delete").forEach(button => button.addEventListener("click", () => deleteArtistProfile(button.dataset.id)));
  }

  async function editArtistProfile(id) {
    const result = await db.from("artist_profiles").select("*").eq("id",id).single();
    if (result.error) { say("artist-profile-message",result.error.message,true); return; }
    const p = result.data;
    $("artist-profile-id").value = p.id;
    $("artist-profile-name").value = p.artist_name || "";
    $("artist-profile-bio").value = p.biography || "";
    $("artist-profile-current-image").value = p.image_url || "";
    $("artist-profile-image-url").value = p.image_url || "";
    $("artist-profile-website").value = p.website_url || "";
    $("artist-profile-instagram").value = p.instagram_url || "";
    $("artist-profile-youtube").value = p.youtube_url || "";
    $("artist-profile-active").checked = !!p.active;
    $("artist-profile-image").value = "";
    try { await loadArtistSongChoices(await loadArtistSongIds(id)); }
    catch (error) { say("artist-profile-message",error.message,true); }
    say("artist-profile-message","Editing " + p.artist_name + ".");
    $("artist-profiles-admin").scrollIntoView({behavior:"smooth",block:"start"});
  }

  async function deleteArtistProfile(id) {
    if (!window.confirm("Delete this artist profile?")) return;
    const result = await db.from("artist_profiles").delete().eq("id",id);
    if (result.error) { say("artist-profile-message",result.error.message,true); return; }
    say("artist-profile-message","Artist profile deleted.");
    await loadArtistProfiles();
  }

  async function saveArtistProfile(event) {
    event.preventDefault();
    const button = $("artist-profile-form").querySelector('button[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const name = $("artist-profile-name").value.trim();
      const biography = $("artist-profile-bio").value.trim();
      const website = allowedUrl($("artist-profile-website").value.trim());
      const instagram = allowedUrl($("artist-profile-instagram").value.trim());
      const youtube = allowedUrl($("artist-profile-youtube").value.trim());
      if (!name) throw new Error("Enter an artist name.");
      if ($("artist-profile-website").value && !website) throw new Error("Enter a valid website URL.");
      if ($("artist-profile-instagram").value && !instagram) throw new Error("Enter a valid Instagram URL.");
      if ($("artist-profile-youtube").value && !youtube) throw new Error("Enter a valid YouTube URL.");
      let imageUrl = $("artist-profile-current-image").value || null;
      const uploaded = await uploadArtistImage($("artist-profile-image").files[0]);
      if (uploaded) imageUrl = uploaded;
      else if ($("artist-profile-image-url").value.trim()) {
        imageUrl = allowedUrl($("artist-profile-image-url").value.trim());
        if (!imageUrl) throw new Error("Enter a valid image URL.");
      }
      const payload = {
        artist_name:name, biography:biography, image_url:imageUrl,
        website_url:website, instagram_url:instagram, youtube_url:youtube,
        active:$("artist-profile-active").checked, updated_at:new Date().toISOString()
      };
      let result;
      const id = $("artist-profile-id").value;
      if (id) {
        result = await db.from("artist_profiles").update(payload).eq("id",id).select("id").single();
      } else {
        result = await db.from("artist_profiles").insert(payload).select("id").single();
      }
      if (result.error) throw result.error;
      clearArtistForm();
      say("artist-profile-message","Artist profile saved. Songs are linked automatically using each song’s artist name.");
      await loadArtistProfiles();
    } catch (error) {
      say("artist-profile-message",migrationMessage(error),true);
    } finally {
      button.disabled = false;
      button.textContent = "Save artist profile";
    }
  }

  async function loadHomepageSections() {
    const list = $("homepage-sections-list");
    if (!list) return;
    list.innerHTML = '<p class="muted">Loading homepage settings…</p>';
    const result = await db.from("homepage_sections").select("*").order("display_order");
    if (result.error) {
      list.innerHTML = '<p class="message error">' + esc(migrationMessage(result.error)) + '</p>';
      return;
    }
    list.innerHTML = result.data.map(section =>
      '<label class="homepage-toggle-row"><span><strong>' + esc(section.label) +
      '</strong><small>' + esc(section.section_key) + '</small></span><input type="checkbox" class="homepage-visible-toggle" data-key="' +
      esc(section.section_key) + '"' + (section.visible ? " checked" : "") +
      ' aria-label="Show ' + esc(section.label) + '"></label>'
    ).join("") || '<p class="muted">No homepage sections configured.</p>';
    list.querySelectorAll(".homepage-visible-toggle").forEach(toggle => {
      toggle.addEventListener("change", async () => {
        toggle.disabled = true;
        const result = await db.from("homepage_sections")
          .update({visible:toggle.checked,updated_at:new Date().toISOString()})
          .eq("section_key",toggle.dataset.key);
        toggle.disabled = false;
        if (result.error) {
          toggle.checked = !toggle.checked;
          say("homepage-manager-message",result.error.message,true);
        } else {
          say("homepage-manager-message","Homepage setting saved. The public site will reflect it after its next refresh.");
        }
      });
    });
  }

  let startInProgress = false;
  async function start() {
    if (startInProgress) return;
    startInProgress = true;
    try {
      const authorised = await isAdmin();
      if (!authorised) return;
      await Promise.all([loadArtistProfiles(), loadHomepageSections(), loadArtistSongChoices()]);
    } catch (error) {
      console.error("Lousic admin content manager:", error);
      const wrap = $("artist-profile-songs");
      if (wrap) wrap.innerHTML = '<p class="message error">Admin content could not load: ' +
        esc(error.message || "Unknown error") + '.</p>';
    } finally {
      startInProgress = false;
    }
  }

  const form = $("artist-profile-form");
  if (form) form.addEventListener("submit",saveArtistProfile);
  const clear = $("artist-profile-clear");
  if (clear) clear.addEventListener("click",clearArtistForm);
  db.auth.onAuthStateChange((event,session) => {
    if (session) window.setTimeout(start,200);
  });
  start();
})();
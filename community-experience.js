(() => {
  "use strict";
  const pageView = new URLSearchParams(location.search).get("view");
  if (pageView && !["music", "charts"].includes(pageView)) return;

  const cfg = window.LOUSIC_CONFIG || {};
  const db = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;
  const music = document.getElementById("music-list");
  if (!music) return;

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
  const safeImage = value => {
    if (!value) return "";
    try {
      const url = new URL(value, location.href);
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch (_) { return ""; }
  };
  const store = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; }
      catch (_) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); }
      catch (_) { console.warn("Lousic could not save this preference in the browser."); }
    }
  };

  const LIKE_KEY = "lousic-community-likes-v1";
  const FOLLOW_KEY = "lousic-followed-artists-v1";
  const LIST_KEY = "lousic-playlists-v1";
  const SEEN_KEY = "lousic-followed-release-seen-v1";
  let likes = store.get(LIKE_KEY, []);
  let follows = store.get(FOLLOW_KEY, []);
  let lists = store.get(LIST_KEY, []);
  let followedReleases = [];
  let unseenReleaseIds = [];

  if (!Array.isArray(likes)) likes = [];
  if (!Array.isArray(follows)) follows = [];
  if (!Array.isArray(lists)) lists = [];
  lists = lists.filter(item => item && typeof item.name === "string" && Array.isArray(item.ids));

  const songs = () => [...music.querySelectorAll(".music-card")].map(card => ({
    id: String(card.id || "").replace(/^song-/, ""),
    title: card.querySelector(".card-content h3")?.textContent.trim() || "Untitled",
    artist: card.querySelector(".card-content > .muted")?.textContent.trim() || "Unknown artist",
    card
  }));

  function renderLists() {
    const el = $("lousic-playlist-items");
    if (!el) return;
    const all = songs();
    el.innerHTML = lists.length ? lists.map(list => {
      const tracks = list.ids.map(id => all.find(song => song.id === String(id))).filter(Boolean);
      return '<article class="community-playlist"><div class="community-playlist-info"><b>' + esc(list.name) +
        '</b><small>' + tracks.length + ' available song(s)</small>' +
        (tracks.length ? '<ol>' + tracks.map(song => '<li>' + esc(song.title) + ' · ' + esc(song.artist) + '</li>').join("") + '</ol>' : '<small>No matching published songs are currently available.</small>') +
        '</div><div class="community-playlist-actions"><button type="button" data-share-list="' + esc(list.id) + '">Share</button><button type="button" data-del-list="' + esc(list.id) + '">Delete</button></div></article>';
    }).join("") : '<p class="muted">Create a playlist, then add songs from each song card.</p>';
  }

  function playlistUrl(list) {
    const payload = { name: list.name, ids: list.ids.slice(0, 50).map(String) };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    const url = new URL(location.href);
    url.searchParams.set("playlist", encoded);
    url.hash = "lousic-community";
    return url.toString();
  }

  async function sharePlaylist(list) {
    const url = playlistUrl(list);
    const shareData = { title: list.name + " · Lousic playlist", text: "Listen to this playlist on Lousic Entertainment.", url };
    try {
      if (navigator.share) await navigator.share(shareData);
      else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        alert("Playlist link copied.");
      } else {
        window.prompt("Copy this playlist link:", url);
      }
    } catch (error) {
      if (error?.name !== "AbortError") window.prompt("Copy this playlist link:", url);
    }
  }

  function readSharedPlaylist() {
    const encoded = new URLSearchParams(location.search).get("playlist");
    if (!encoded) return null;
    try {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(encoded))));
      if (!parsed || typeof parsed.name !== "string" || !Array.isArray(parsed.ids)) return null;
      const ids = [...new Set(parsed.ids.map(String).filter(id => /^\d+$/.test(id)))].slice(0, 50);
      if (!ids.length) return null;
      return { name: parsed.name.slice(0, 50), ids };
    } catch (_) { return null; }
  }

  function showSharedPlaylist() {
    const shared = readSharedPlaylist();
    if (!shared || $("lousic-shared-playlist")) return;
    const currentSongs = songs();
    if (!currentSongs.length) return;
    const available = shared.ids.map(id => currentSongs.find(song => song.id === id)).filter(Boolean);
    const panel = document.createElement("section");
    panel.id = "lousic-shared-playlist";
    panel.className = "lousic-community-panel shared-playlist-panel";
    panel.innerHTML = '<p class="eyebrow">SHARED WITH YOU</p><h3>' + esc(shared.name) +
      '</h3><p class="muted">A playlist shared from Lousic Entertainment.</p>' +
      (available.length ? '<ol>' + available.map(song => '<li><a href="#song-' + encodeURIComponent(song.id) + '">' + esc(song.title) + ' · ' + esc(song.artist) + '</a></li>').join("") + '</ol>' : '<p class="muted">These songs are not currently available on this page. Open the Music page to check again.</p>') +
      '<div class="community-song-actions"><button type="button" id="lousic-save-shared">Save to my playlists</button></div><p id="lousic-shared-status" class="muted" role="status"></p>';
    $("lousic-community")?.insertAdjacentElement("beforebegin", panel);
    $("lousic-save-shared")?.addEventListener("click", () => {
      const name = shared.name;
      const existing = lists.find(item => item.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        existing.ids = [...new Set([...existing.ids.map(String), ...available.map(song => song.id)])].slice(0, 50);
      } else {
        lists.push({ id: Date.now().toString(36), name, ids: available.map(song => song.id) });
      }
      store.set(LIST_KEY, lists);
      renderLists();
      $("lousic-shared-status").textContent = "Saved in this browser.";
    });
  }

  function setup() {
    if (!$("lousic-community")) {
      const panel = document.createElement("section");
      panel.id = "lousic-community";
      panel.className = "lousic-community-panel";
      panel.innerHTML = '<div class="community-heading"><div><p class="eyebrow">YOUR MUSIC</p><h3>Playlists</h3><p class="muted">Build a collection and share it with a link.</p></div><form id="lousic-new-list"><input id="lousic-list-name" maxlength="50" required placeholder="Playlist name"><button type="submit">Create</button></form></div><div id="lousic-playlist-items"></div>';
      music.insertAdjacentElement("afterend", panel);
      $("lousic-new-list").addEventListener("submit", event => {
        event.preventDefault();
        const name = $("lousic-list-name").value.trim();
        if (!name) return;
        if (lists.some(item => item.name.toLowerCase() === name.toLowerCase())) {
          alert("A playlist with that name already exists.");
          return;
        }
        lists.push({ id: Date.now().toString(36), name, ids: [] });
        store.set(LIST_KEY, lists);
        $("lousic-list-name").value = "";
        renderLists();
      });
      panel.addEventListener("click", event => {
        const share = event.target.closest("[data-share-list]");
        const remove = event.target.closest("[data-del-list]");
        if (share) {
          const list = lists.find(item => item.id === share.dataset.shareList);
          if (list) sharePlaylist(list);
        }
        if (remove) {
          lists = lists.filter(item => item.id !== remove.dataset.delList);
          store.set(LIST_KEY, lists);
          renderLists();
        }
      });
    }

    songs().forEach(song => {
      const target = song.card.querySelector(".platform-song-actions") || song.card.querySelector(".card-content");
      if (!target) return;

      if (!song.card.querySelector(".community-song-actions")) {
        const row = document.createElement("div");
        row.className = "community-song-actions";
        row.innerHTML = '<button type="button" class="community-like">♡ Like</button><button type="button" class="community-add">＋ Playlist</button><button type="button" class="community-follow">＋ Follow artist</button>';
        target.appendChild(row);
        row.addEventListener("click", event => {
          if (event.target.closest(".community-like")) {
            likes = likes.includes(song.id) ? likes.filter(id => id !== song.id) : [...likes, song.id];
            store.set(LIKE_KEY, likes);
          } else if (event.target.closest(".community-follow")) {
            const key = song.artist.toLowerCase();
            follows = follows.includes(key) ? follows.filter(name => name !== key) : [...follows, key];
            store.set(FOLLOW_KEY, follows);
            renderFollowedFeed();
            sync(song);
          } else if (event.target.closest(".community-add")) {
            if (!lists.length) {
              alert("Create a playlist first.");
              return;
            }
            const chosen = window.prompt("Type a playlist name:\n" + lists.map(item => item.name).join("\n"));
            const list = lists.find(item => item.name.toLowerCase() === String(chosen || "").trim().toLowerCase());
            if (!list) return;
            if (!list.ids.includes(song.id)) list.ids.push(song.id);
            store.set(LIST_KEY, lists);
            renderLists();
          }
          sync(song);
        });
      }
      sync(song);

      const audio = song.card.querySelector("audio.song-audio");
      const player = song.card.querySelector(".custom-player");
      if (audio && player && !player.querySelector(".community-waveform")) {
        const waveform = document.createElement("div");
        waveform.className = "community-waveform";
        waveform.setAttribute("aria-hidden", "true");
        waveform.innerHTML = Array.from({ length: 24 }, (_, i) =>
          '<i style="--h:' + ((i * 13 % 20) + 5) + 'px"></i>'
        ).join("");
        player.appendChild(waveform);
        audio.addEventListener("play", () => waveform.classList.add("playing"));
        ["pause", "ended", "error"].forEach(name =>
          audio.addEventListener(name, () => waveform.classList.remove("playing"))
        );
      }

      if (db && !song.card.querySelector(".community-comments")) {
        const box = document.createElement("div");
        box.className = "community-comments";
        box.innerHTML = '<details><summary>Comments</summary><div class="community-comment-list">Open comments to load them.</div><form class="community-comment-form"><input name="display_name" maxlength="60" placeholder="Your name" required><textarea name="body" maxlength="500" rows="2" placeholder="Comment (reviewed before appearing)" required></textarea><button type="submit">Submit comment</button><small role="status"></small></form></details>';
        song.card.querySelector(".card-content")?.appendChild(box);

        const details = box.querySelector("details");
        details?.addEventListener("toggle", () => {
          if (!details.open || box.dataset.commentsLoaded === "true") return;
          box.dataset.commentsLoaded = "true";
          loadComments(song.id, box).catch(error => {
            box.dataset.commentsLoaded = "false";
            const list = box.querySelector(".community-comment-list");
            if (list) list.textContent = "Comments are temporarily unavailable.";
            console.warn("Could not load song comments:", error);
          });
        });
      }
    });
    renderLists();
    showSharedPlaylist();
  }

  function sync(song) {
    const like = song.card.querySelector(".community-like");
    const follow = song.card.querySelector(".community-follow");
    if (like) {
      const saved = likes.includes(song.id);
      const label = saved ? "♥ Liked" : "♡ Like";
      // Avoid replacing an unchanged text node: the Music-list observer
      // watches child-list changes and would otherwise trigger itself forever.
      if (like.textContent !== label) like.textContent = label;
      const pressed = String(saved);
      if (like.getAttribute("aria-pressed") !== pressed) {
        like.setAttribute("aria-pressed", pressed);
      }
    }
    if (follow) {
      const saved = follows.includes(song.artist.toLowerCase());
      const label = saved ? "✓ Following" : "＋ Follow artist";
      if (follow.textContent !== label) follow.textContent = label;
      const pressed = String(saved);
      if (follow.getAttribute("aria-pressed") !== pressed) {
        follow.setAttribute("aria-pressed", pressed);
      }
    }
  }

  async function loadComments(songId, box) {
    const list = box.querySelector(".community-comment-list");
    const { data, error } = await db.from("song_comments")
      .select("id,parent_comment_id,display_name,body,created_at")
      .eq("song_id", Number(songId))
      .eq("approved", true)
      .order("created_at", { ascending: true })
      .limit(100);
    if (error) {
      list.textContent = "Comments are temporarily unavailable.";
      return;
    }
    const comments = data || [];
    const roots = comments.filter(comment => !comment.parent_comment_id);
    const replies = comments.filter(comment => comment.parent_comment_id);
    list.innerHTML = roots.length ? roots.map(comment => {
      const children = replies.filter(reply => String(reply.parent_comment_id) === String(comment.id));
      return '<article class="community-comment"><p><b>' + esc(comment.display_name) + '</b><span>' + esc(comment.body) + '</span></p>' +
        (children.length ? '<div class="community-replies">' + children.map(reply =>
          '<p><b>' + esc(reply.display_name) + ' · reply</b><span>' + esc(reply.body) + '</span></p>'
        ).join("") + '</div>' : '') +
        '<form class="community-reply-form" data-parent="' + comment.id + '"><input name="display_name" maxlength="60" placeholder="Your name" required><input name="body" maxlength="500" placeholder="Write a reply…" required><button type="submit">Reply</button><small role="status"></small></form></article>';
    }).join("") : '<p class="muted">No comments yet. Start the conversation.</p>';

    box.querySelector(".community-comment-form")?.addEventListener("submit", event => submitComment(event, songId, null));
    list.querySelectorAll(".community-reply-form").forEach(form =>
      form.addEventListener("submit", event => submitComment(event, songId, form.dataset.parent))
    );
  }

  async function submitComment(event, songId, parentId) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const status = form.querySelector("small");
    const button = form.querySelector("button");
    button.disabled = true;
    const { error } = await db.from("song_comments").insert({
      song_id: Number(songId),
      parent_comment_id: parentId ? Number(parentId) : null,
      display_name: String(data.get("display_name") || "").trim(),
      body: String(data.get("body") || "").trim()
    });
    button.disabled = false;
    status.textContent = error ? "Could not submit. Please try again." : "Sent for review before appearing.";
    if (!error) form.reset();
  }

  function renderFollowedFeed() {
    const section = $("lousic-followed-feed");
    if (!section) return;
    const followed = followedReleases.filter(song => follows.includes(String(song.artist).toLowerCase()));
    unseenReleaseIds = followed.filter(song => !store.get(SEEN_KEY, []).includes(String(song.id))).map(song => String(song.id));
    const count = unseenReleaseIds.length;
    section.innerHTML = '<div class="community-heading"><div><p class="eyebrow">YOUR ARTISTS</p><h3>Followed artists</h3><p class="muted">' +
      (count ? count + ' new release update(s)' : 'Latest releases from artists you follow') +
      '</p></div>' + (count ? '<button type="button" id="lousic-mark-seen">Mark as seen</button>' : '') + '</div>' +
      (followed.length ? '<div class="community-feed-grid">' + followed.slice(0, 12).map(song =>
        '<a class="community-feed-item" href="#song-' + encodeURIComponent(song.id) + '"><b>' + esc(song.title) +
        '</b><small>' + esc(song.artist) + '</small><span>' + (song.release_date ? new Date(song.release_date + "T00:00:00").toLocaleDateString() : new Date(song.created_at).toLocaleDateString()) + '</span></a>'
      ).join("") + '</div>' : '<p class="muted">Follow artists from their songs to see their latest releases here.</p>');
    $("lousic-mark-seen")?.addEventListener("click", () => {
      const seen = store.get(SEEN_KEY, []);
      store.set(SEEN_KEY, [...new Set([...seen, ...unseenReleaseIds])]);
      renderFollowedFeed();
    });
  }

  async function loadArtistsAndReleases() {
    if (!db) return;
    const [profileResult, songResult] = await Promise.all([
      db.from("artist_profiles").select("id,artist_name,biography,image_url,website_url,instagram_url,youtube_url").eq("active", true).order("artist_name").limit(100),
      db.from("songs").select("id,title,artist,stream_count,download_count,created_at,release_date").eq("published", true).order("created_at", { ascending: false }).limit(500)
    ]);
    const songRows = songResult.data || [];
    followedReleases = songRows;
    renderFollowedFeed();

    const target = $("lousic-artists");
    if (!target || profileResult.error || !profileResult.data?.length) return;

    const profileIds = profileResult.data.map(artist => artist.id);
    const relationResult = await db.from("artist_profile_songs")
      .select("artist_profile_id,song_id")
      .in("artist_profile_id", profileIds);
    const songById = new Map(songRows.map(song => [String(song.id), song]));
    const songsByProfile = new Map(profileIds.map(id => [String(id), []]));
    if (!relationResult.error) {
      relationResult.data.forEach(link => {
        const song = songById.get(String(link.song_id));
        const list = songsByProfile.get(String(link.artist_profile_id));
        if (song && list && !list.some(item => String(item.id) === String(song.id))) list.push(song);
      });
    } else {
      console.warn("Artist profile song links could not be loaded:", relationResult.error.message);
    }

    const stats = new Map();
    profileResult.data.forEach(artist => {
      const tracks = songsByProfile.get(String(artist.id)) || [];
      const streams = tracks.reduce((sum, song) => sum + Number(song.stream_count || 0), 0);
      const downloads = tracks.reduce((sum, song) => sum + Number(song.download_count || 0), 0);
      const top = [...tracks].sort((a, b) => Number(b.stream_count || 0) - Number(a.stream_count || 0))[0] || null;
      stats.set(String(artist.id), { streams, downloads, count: tracks.length, top, tracks });
    });

    target.innerHTML = '<p class="eyebrow">DISCOVER</p><h3>Artist profiles &amp; insights</h3><div class="community-artist-grid">' +
      profileResult.data.map(artist => {
        const key = String(artist.artist_name).trim().toLowerCase();
        const data = stats.get(String(artist.id)) || { streams: 0, downloads: 0, count: 0, top: null, tracks: [] };
        const image = safeImage(artist.image_url);
        const links = [
          artist.website_url ? '<a href="' + esc(safeImage(artist.website_url)) + '" target="_blank" rel="noopener noreferrer">Website</a>' : '',
          artist.instagram_url ? '<a href="' + esc(safeImage(artist.instagram_url)) + '" target="_blank" rel="noopener noreferrer">Instagram</a>' : '',
          artist.youtube_url ? '<a href="' + esc(safeImage(artist.youtube_url)) + '" target="_blank" rel="noopener noreferrer">YouTube</a>' : ''
        ].filter(Boolean).join(" · ");
        const trackList = data.tracks.length
          ? '<details class="artist-profile-releases"><summary>View songs (' + data.tracks.length.toLocaleString() + ')</summary><div class="artist-profile-song-list">' +
            data.tracks.map(song => '<a href="#song-' + encodeURIComponent(song.id) + '"><b>' + esc(song.title) + '</b><small>' + esc(song.artist) + '</small></a>').join("") +
            '</div></details>'
          : '<p class="artist-profile-empty">No published songs linked to this profile yet.</p>';
        return '<article><div class="artist-avatar">' + (image ? '<img src="' + esc(image) + '" alt="">' : 'L') +
          '</div><h4>' + esc(artist.artist_name) + '</h4><p>' + esc(artist.biography || "Artist on Lousic Entertainment.") +
          '</p><div class="artist-stat-row"><span><b>' + data.count.toLocaleString() + '</b><small>songs</small></span><span><b>' + data.streams.toLocaleString() + '</b><small>streams</small></span><span><b>' + data.downloads.toLocaleString() + '</b><small>downloads</small></span></div>' +
          (data.top ? '<small class="muted">Most streamed: ' + esc(data.top.title) + '</small>' : '') +
          trackList +
          (links ? '<p class="artist-social-links">' + links + '</p>' : '') +
          '<button type="button" data-follow="' + esc(artist.artist_name) + '">' +
          (follows.includes(key) ? '✓ Following' : '＋ Follow') + '</button></article>';
      }).join("") + '</div>';
    target.addEventListener("click", event => {
      const button = event.target.closest("[data-follow]");
      if (!button) return;
      const key = button.dataset.follow.toLowerCase();
      follows = follows.includes(key) ? follows.filter(name => name !== key) : [...follows, key];
      store.set(FOLLOW_KEY, follows);
      button.textContent = follows.includes(key) ? "✓ Following" : "＋ Follow";
      renderFollowedFeed();
      songs().filter(song => song.artist.toLowerCase() === key).forEach(sync);
    });
  }

  function addArtistPanels() {
    if (!$("lousic-artists")) {
      const artists = document.createElement("section");
      artists.id = "lousic-artists";
      artists.className = "lousic-community-panel";
      $("lousic-community")?.insertAdjacentElement("afterend", artists);
    }
    if (!$("lousic-followed-feed")) {
      const feed = document.createElement("section");
      feed.id = "lousic-followed-feed";
      feed.className = "lousic-community-panel";
      $("lousic-artists")?.insertAdjacentElement("afterend", feed);
    }
  }

  setup();
  addArtistPanels();
  loadArtistsAndReleases();
  const observer = new MutationObserver(() => {
    setup();
    if (!$("lousic-artists") || !$("lousic-followed-feed")) addArtistPanels();
  });
  observer.observe(music, { childList: true, subtree: true });
})();
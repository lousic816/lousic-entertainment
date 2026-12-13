(() => {
  "use strict";

  const MUSIC = document.getElementById("music-list");
  if (!MUSIC) return;

  const KEY_FAV = "lousic-favourites-v1";
  const KEY_LISTS = "lousic-playlists-v1";
  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));

  function readStore(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value && typeof value === "object" ? value : fallback;
    } catch (_) { return fallback; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (_) { showStatus("Your browser could not save this change. Check available storage."); }
  }

  let favourites = readStore(KEY_FAV, []);
  if (!Array.isArray(favourites)) favourites = [];
  let playlists = readStore(KEY_LISTS, {});
  if (Array.isArray(playlists) || typeof playlists !== "object") playlists = {};
  let activePlaylist = "";

  const toolbar = document.createElement("div");
  toolbar.className = "music-discovery";
  toolbar.innerHTML =
    '<div class="discovery-search"><label for="song-search">Search music</label><input id="song-search" type="search" placeholder="Search song or artist…" autocomplete="off"></div>' +
    '<div><label for="genre-filter">Genre</label><select id="genre-filter"><option value="">All genres</option></select></div>' +
    '<div><label for="playlist-filter">Show</label><select id="playlist-filter"><option value="">All songs</option><option value="__favourites">Favourites</option></select></div>' +
    '<div><label for="add-to-playlist-select">Add songs to</label><select id="add-to-playlist-select"><option value="">Choose playlist</option></select></div>' +
    '<label class="favourites-only"><input id="favourites-only" type="checkbox"> Favourites only</label>' +
    '<div class="playlist-create"><label for="new-playlist-name">New playlist</label><div class="playlist-create-row"><input id="new-playlist-name" maxlength="40" placeholder="Playlist name"><button type="button" id="create-playlist" class="button button-primary">Create</button></div></div>' +
    '<p id="discovery-status" class="discovery-status" role="status" aria-live="polite"></p>';

  MUSIC.parentNode.insertBefore(toolbar, MUSIC);

  const extra = document.createElement("section");
  extra.className = "section music-rankings";
  extra.id = "music-rankings";
  extra.innerHTML =
    '<div class="section-heading"><div><p class="eyebrow">THE LOUSIC COUNTDOWN</p><h2>Trending &amp; Top 50</h2></div><p class="section-note">Rankings update from the latest stream and download counts.</p></div>' +
    '<div class="ranking-columns"><div class="ranking-panel"><h3>Trending now</h3><div id="trending-list" class="ranking-list"><p class="muted">Waiting for music…</p></div></div>' +
    '<div class="ranking-panel"><h3>Top 50 songs</h3><div class="ranking-scroll"><table class="top50-table"><thead><tr><th>#</th><th>Song</th><th>Artist</th><th>Streams</th></tr></thead><tbody id="top50-list"></tbody></table></div></div></div>' +
    '<div class="ranking-panel artist-directory"><h3>Artists on Lousic</h3><div id="artist-directory" class="artist-directory-grid"><p class="muted">Loading artists…</p></div></div>' +
    '<div class="ranking-panel saved-playlists"><h3>Your playlists</h3><div id="saved-playlists-list"><p class="muted">Create a playlist to start collecting songs on this device.</p></div></div>';
  const musicSection = MUSIC.closest(".section") || MUSIC.parentNode;
  musicSection.insertAdjacentElement("afterend", extra);

  function showStatus(message) {
    const status = $("discovery-status");
    if (status) status.textContent = message || "";
  }

  function getSongs() {
    return Array.from(MUSIC.querySelectorAll(".music-card")).map(card => {
      const title = card.querySelector(".card-content h3");
      const artist = card.querySelector(".card-content > .muted");
      const streams = card.querySelector(".stream-count");
      const downloads = card.querySelector(".download-count");
      const genre = card.querySelector(".song-genre");
      return {
        id: card.id.replace(/^song-/, ""),
        title: title ? title.textContent.trim() : "Untitled",
        artist: artist ? artist.textContent.trim() : "Unknown artist",
        genre: genre ? genre.textContent.trim() : "",
        streams: Number(streams ? streams.textContent : 0) || 0,
        downloads: Number(downloads ? downloads.textContent : 0) || 0,
        card: card
      };
    });
  }

  function syncFavouriteButtons() {
    getSongs().forEach(song => {
      const button = song.card.querySelector(".favourite-song");
      if (!button) return;
      const saved = favourites.includes(song.id);
      button.textContent = saved ? "♥ Saved" : "♡ Favourite";
      button.setAttribute("aria-pressed", saved ? "true" : "false");
    });
  }

  function renderPlaylistOptions() {
    const select = $("playlist-filter");
    if (!select) return;
    const current = select.value;
    const target = $("add-to-playlist-select");
    const names = Object.keys(playlists).sort();
    const options = names.map(name =>
      '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>'
    ).join("");
    select.innerHTML = '<option value="">All songs</option><option value="__favourites">Favourites</option>' + options;
    if (current && (current === "__favourites" || playlists[current])) select.value = current;
    if (target) {
      const targetCurrent = target.value;
      target.innerHTML = '<option value="">Choose playlist</option>' + options;
      if (targetCurrent && playlists[targetCurrent]) target.value = targetCurrent;
    }
    activePlaylist = select.value;
  }

  function renderSavedPlaylists() {
    const container = $("saved-playlists-list");
    if (!container) return;
    const names = Object.keys(playlists).sort();
    if (!names.length) {
      container.innerHTML = '<p class="muted">Create a playlist to start collecting songs on this device.</p>';
      return;
    }
    const songs = getSongs();
    const byId = new Map(songs.map(song => [song.id, song]));
    container.innerHTML = names.map(name => {
      const entries = (Array.isArray(playlists[name]) ? playlists[name] : []).map(id => byId.get(String(id))).filter(Boolean);
      return '<article class="saved-playlist"><div><strong>' + escapeHtml(name) + '</strong><span>' + entries.length + ' saved songs</span></div>' +
        '<div class="saved-playlist-songs">' + (entries.length
          ? entries.map(song => '<a href="#song-' + encodeURIComponent(song.id) + '">' + escapeHtml(song.title) + ' — ' + escapeHtml(song.artist) + '</a>').join("")
          : '<span class="muted">No songs in this playlist yet.</span>') +
        '</div><button type="button" class="delete-playlist" data-playlist="' + escapeHtml(name) + '">Delete playlist</button></article>';
    }).join("");
    container.querySelectorAll(".delete-playlist").forEach(button => {
      button.addEventListener("click", () => {
        const name = button.dataset.playlist;
        if (!window.confirm('Delete playlist "' + name + '" from this device?')) return;
        delete playlists[name];
        writeStore(KEY_LISTS, playlists);
        renderPlaylistOptions();
        renderSavedPlaylists();
        applyFilters();
      });
    });
  }

  function renderRankings() {
    const songs = getSongs();
    const top = [...songs].sort((a, b) => b.streams - a.streams || b.downloads - a.downloads).slice(0, 50);
    const trending = [...songs].sort((a, b) =>
      (b.streams + b.downloads * 2) - (a.streams + a.downloads * 2)
    ).slice(0, 8);

    $("top50-list").innerHTML = top.length ? top.map((song, index) =>
      '<tr><td>' + (index + 1) + '</td><td><a href="#song-' + encodeURIComponent(song.id) + '">' + escapeHtml(song.title) + '</a></td><td>' + escapeHtml(song.artist) + '</td><td>' + song.streams.toLocaleString() + '</td></tr>'
    ).join("") : '<tr><td colspan="4">No published songs yet.</td></tr>';

    $("trending-list").innerHTML = trending.length ? trending.map((song, index) =>
      '<a class="trending-item" href="#song-' + encodeURIComponent(song.id) + '"><span class="trending-rank">' + (index + 1) + '</span><span><strong>' + escapeHtml(song.title) + '</strong><small>' + escapeHtml(song.artist) + '</small></span><b>' + song.streams.toLocaleString() + ' streams</b></a>'
    ).join("") : '<p class="muted">No songs available yet.</p>';

    const artists = new Map();
    songs.forEach(song => {
      const key = song.artist || "Unknown artist";
      const current = artists.get(key) || { count: 0, streams: 0 };
      current.count += 1;
      current.streams += song.streams;
      artists.set(key, current);
    });
    const directory = $("artist-directory");
    const artistRows = [...artists.entries()].sort((a, b) => b[1].streams - a[1].streams);
    directory.innerHTML = artistRows.length ? artistRows.map(([name, data]) =>
      '<article class="directory-artist"><strong>' + escapeHtml(name) + '</strong><span>' + data.count + ' song' + (data.count === 1 ? "" : "s") + '</span><small>' + data.streams.toLocaleString() + ' streams</small></article>'
    ).join("") : '<p class="muted">Artists will appear here when music is published.</p>';
  }

  function applyFilters() {
    const query = ($("song-search").value || "").trim().toLowerCase();
    const genre = $("genre-filter").value;
    const onlyFavourites = $("favourites-only").checked;
    const playlist = $("playlist-filter").value;
    const playlistIds = playlist && playlist !== "__favourites" ? (playlists[playlist] || []).map(String) : [];
    let visible = 0;

    getSongs().forEach(song => {
      const matchesText = !query || (song.title + " " + song.artist).toLowerCase().includes(query);
      const matchesGenre = !genre || song.genre.toLowerCase() === genre.toLowerCase();
      const matchesFavourites = (!onlyFavourites && playlist !== "__favourites") || favourites.includes(song.id);
      const matchesPlaylist = !playlist || playlist === "__favourites" || playlistIds.includes(song.id);
      const show = matchesText && matchesGenre && matchesFavourites && matchesPlaylist;
      song.card.hidden = !show;
      if (show) visible += 1;
    });
    showStatus(visible + " of " + getSongs().length + " songs shown.");
  }

  function decorateCards() {
    const songs = getSongs();
    const genreSelect = $("genre-filter");
    const knownGenres = new Set(Array.from(genreSelect.options).map(option => option.value));
    songs.forEach(song => {
      if (!song.card.querySelector(".platform-song-actions")) {
        const actions = document.createElement("div");
        actions.className = "platform-song-actions";
        actions.innerHTML = '<button type="button" class="favourite-song" aria-pressed="false">♡ Favourite</button><button type="button" class="add-playlist-song">＋ Add to playlist</button><button type="button" class="share-song">↗ Share song</button>';
        const content = song.card.querySelector(".card-content");
        if (content) content.appendChild(actions);
      }
      if (song.genre && !knownGenres.has(song.genre)) {
        const option = document.createElement("option");
        option.value = song.genre;
        option.textContent = song.genre;
        genreSelect.appendChild(option);
        knownGenres.add(song.genre);
      }
      const lyrics = song.card.querySelector(".lyrics-panel");
      if (lyrics && !lyrics.querySelector(".copy-lyrics")) {
        const copy = document.createElement("button");
        copy.type = "button";
        copy.className = "copy-lyrics";
        copy.textContent = "Copy lyrics";
        copy.addEventListener("click", async () => {
          const text = lyrics.querySelector(".lyrics-text");
          const value = text ? text.textContent : "";
          try {
            await navigator.clipboard.writeText(value);
            copy.textContent = "Copied";
          } catch (_) {
            window.prompt("Copy these lyrics:", value);
          }
          window.setTimeout(() => { copy.textContent = "Copy lyrics"; }, 1800);
        });
        lyrics.appendChild(copy);
      }
    });

    syncFavouriteButtons();
    renderRankings();
    renderSavedPlaylists();
    applyFilters();
    const requestedSong = new URLSearchParams(window.location.search).get("song");
    if (requestedSong && !window.__lousicSharedSongFocused) {
      const target = document.getElementById("song-" + requestedSong);
      if (target) {
        window.__lousicSharedSongFocused = true;
        window.setTimeout(() => {
          target.scrollIntoView({behavior:"smooth",block:"center"});
          target.classList.add("shared-song-highlight");
        },180);
      }
    }
  }

  $("song-search").addEventListener("input", applyFilters);
  $("genre-filter").addEventListener("change", applyFilters);
  $("playlist-filter").addEventListener("change", applyFilters);
  $("favourites-only").addEventListener("change", applyFilters);

  $("create-playlist").addEventListener("click", () => {
    const input = $("new-playlist-name");
    const name = (input.value || "").trim();
    if (!name) { showStatus("Enter a playlist name first."); input.focus(); return; }
    if (Object.keys(playlists).some(existing => existing.toLowerCase() === name.toLowerCase())) {
      showStatus("A playlist with that name already exists."); return;
    }
    playlists[name] = [];
    writeStore(KEY_LISTS, playlists);
    input.value = "";
    renderPlaylistOptions();
    $("add-to-playlist-select").value = name;
    applyFilters();
    renderSavedPlaylists();
    showStatus('Playlist "' + name + '" created on this device.');
  });

  MUSIC.addEventListener("click", event => {
    const card = event.target.closest(".music-card");
    if (!card) return;
    const id = card.id.replace(/^song-/, "");
    if (event.target.closest(".share-song")) {
      const title = card.querySelector(".card-content h3")?.textContent.trim() || "Song";
      const artist = card.querySelector(".card-content > .muted")?.textContent.trim() || "Lousic artist";
      const shareUrl = new URL(window.location.href);
      shareUrl.searchParams.set("song", id);
      shareUrl.hash = "song-" + id;
      const shareData = { title: title + " — " + artist, text: "Listen on Lousic Entertainment", url: shareUrl.href };
      if (navigator.share) navigator.share(shareData).catch(() => {});
      else if (navigator.clipboard?.writeText) navigator.clipboard.writeText(shareUrl.href).then(() => showStatus("Song link copied.")).catch(() => showStatus(shareUrl.href));
      else window.prompt("Copy this song link:", shareUrl.href);
      return;
    }
    if (event.target.closest(".favourite-song")) {
      favourites = favourites.includes(id) ? favourites.filter(item => item !== id) : [...favourites, id];
      writeStore(KEY_FAV, favourites);
      syncFavouriteButtons();
      applyFilters();
      return;
    }
    if (event.target.closest(".add-playlist-song")) {
      const name = $("add-to-playlist-select").value;
      if (!name || name === "__favourites" || !playlists[name]) {
        showStatus("Choose or create a playlist first, then add the song.");
        $("playlist-filter").focus();
        return;
      }
      playlists[name] = Array.isArray(playlists[name]) ? playlists[name] : [];
      if (!playlists[name].map(String).includes(id)) playlists[name].push(id);
      writeStore(KEY_LISTS, playlists);
      renderSavedPlaylists();
      showStatus('Added to "' + name + '".');
    }
  });

  const observer = new MutationObserver(() => {
    if (MUSIC.querySelector(".music-card")) decorateCards();
  });
  observer.observe(MUSIC, { childList: true });
  renderPlaylistOptions();
  if (MUSIC.querySelector(".music-card")) decorateCards();
})();
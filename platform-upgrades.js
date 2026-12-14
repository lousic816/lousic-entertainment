(() => {
  "use strict";

  const MUSIC = document.getElementById("music-list");
  if (!MUSIC) return;

  const KEY_FAV = "lousic-favourites-v1";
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

  const toolbar = document.createElement("div");
  toolbar.className = "music-discovery";
  toolbar.innerHTML =
    '<div class="discovery-search"><label for="song-search">Search music</label><input id="song-search" type="search" placeholder="Search song or artist…" autocomplete="off"></div>' +
    '<div><label for="genre-filter">Genre</label><select id="genre-filter"><option value="">All genres</option></select></div>' +
    '<label class="favourites-only"><input id="favourites-only" type="checkbox"> Favourites only</label>' +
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
    '';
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
    let visible = 0;

    getSongs().forEach(song => {
      const matchesText = !query || (song.title + " " + song.artist).toLowerCase().includes(query);
      const matchesGenre = !genre || song.genre.toLowerCase() === genre.toLowerCase();
      const matchesFavourites = !onlyFavourites || favourites.includes(song.id);
      const show = matchesText && matchesGenre && matchesFavourites;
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
        actions.innerHTML = '<button type="button" class="favourite-song" aria-pressed="false">♡ Favourite</button><button type="button" class="share-song">↗ Share song</button>';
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
  $("favourites-only").addEventListener("change", applyFilters);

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
      const shareMessage = "Listen to " + artist + " " + title + "\n" + shareUrl.href;
      const shareData = { title: "Listen to " + artist + " " + title, text: shareMessage };
      if (navigator.share) {
        navigator.share(shareData).catch(() => {});
      } else if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(shareMessage)
          .then(() => showStatus("Song message and link copied."))
          .catch(() => window.prompt("Copy this song message:", shareMessage));
      } else {
        window.prompt("Copy this song message:", shareMessage);
      }
      return;
    }
    if (event.target.closest(".favourite-song")) {
      favourites = favourites.includes(id) ? favourites.filter(item => item !== id) : [...favourites, id];
      writeStore(KEY_FAV, favourites);
      syncFavouriteButtons();
      applyFilters();
      return;
    }
  });

  const observer = new MutationObserver(() => {
    if (MUSIC.querySelector(".music-card")) decorateCards();
  });
  observer.observe(MUSIC, { childList: true });
  if (MUSIC.querySelector(".music-card")) decorateCards();
})();
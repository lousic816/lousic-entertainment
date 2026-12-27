(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const db = window.supabase?.createClient?.();
  const root = $("album-grid");
  if (!root || !db) return;
  let albums = [], songs = [], links = [];
  const coverUrl = album => {
    const value = album.cover_url || album.cover_path || album.image_url || "";
    if (!value) return "";
    if (/^https?:/i.test(value)) return value;
    return db.storage.from("lousic_images").getPublicUrl(value).data.publicUrl || "";
  };
  const songRow = (song, index) => '<div class="track-row"><span class="track-number">' + String(index + 1).padStart(2,"0") + '</span>' +
    (song.cover_url ? '<img src="' + esc(song.cover_url) + '" alt="">' : '<div class="track-placeholder"></div>') +
    '<div class="track-info"><b>' + esc(song.title || "Untitled") + '</b><span>' + esc(song.artist || "Unknown artist") + '</span></div>' +
    '<button type="button" data-album-play="' + esc(song.id) + '">▶</button></div>';
  const share = album => {
    const id = String(album.id);
    const url = location.origin + location.pathname + "#album-" + encodeURIComponent(id);
    const tracks = links.filter(item => String(item.album_id) === id).sort((a,b) => Number(a.track_number)-Number(b.track_number))
      .map(item => songs.find(song => String(song.id) === String(item.song_id))).filter(Boolean);
    const details = [album.title || "Untitled album", album.artist || "Unknown artist",
      String(album.release_type || "album").toUpperCase(), tracks.length + " tracks",
      ...tracks.slice(0,12).map((song,index) => (index+1) + ". " + song.title),
      "Listen on Lousic Entertainment"].join("\n");
    if (navigator.share) navigator.share({title:(album.title || "Album") + " — " + (album.artist || "Lousic Entertainment"), text:details, url}).catch(()=>{});
    else if (navigator.clipboard?.writeText) navigator.clipboard.writeText(details + "\n" + url).then(()=>window.dispatchEvent(new CustomEvent("lousic-toast",{detail:"Album details and link copied"}))).catch(()=>{});
  };
  const open = album => {
    const id = String(album.id);
    const tracks = links.filter(item => String(item.album_id) === id).sort((a,b) => Number(a.track_number)-Number(b.track_number))
      .map(item => songs.find(song => String(song.id) === String(item.song_id))).filter(Boolean);
    const detail = $("album-detail");
    if (!detail) return;
    const art = coverUrl(album);
    detail.innerHTML = '<div class="artist-hero album-hero">' + (art ? '<img class="cover" src="' + esc(art) + '" alt="">' : '<div class="cover">L</div>') +
      '<div><span class="eyebrow">' + esc(String(album.release_type || "album").toUpperCase()) + '</span><h1>' + esc(album.title) +
      '</h1><p>' + esc(album.artist || "Unknown artist") + '</p><button type="button" data-share-album="' + esc(id) + '">↗ Share album</button></div></div>' +
      '<h2 class="search-result-title">Tracklist</h2><div class="track-list">' +
      (tracks.length ? tracks.map(songRow).join("") : '<div class="empty-state">No tracks are linked to this album yet.</div>') + '</div>';
    document.querySelectorAll(".view").forEach(view => view.classList.toggle("active", view.id === "view-album"));
    location.hash = "album-" + encodeURIComponent(id);
  };
  const render = () => {
    root.innerHTML = albums.length ? albums.map(album => {
      const art = coverUrl(album);
      return '<article class="music-card album-card"><button type="button" class="album-open" data-open-album="' + esc(album.id) + '">' +
        (art ? '<img class="cover" loading="lazy" src="' + esc(art) + '" alt="">' : '<div class="cover">L</div>') +
        '</button><h3>' + esc(album.title || "Untitled album") + '</h3><p>' + esc(album.artist || "Unknown artist") +
        ' · ' + esc(String(album.release_type || "album").toUpperCase()) + '</p><div class="card-actions">' +
        '<button type="button" data-open-album="' + esc(album.id) + '">View album</button>' +
        '<button type="button" data-share-album="' + esc(album.id) + '">↗ Share</button></div></article>';
    }).join("") : '<div class="empty-state">No albums or EPs have been published yet.</div>';
  };
  document.addEventListener("click", event => {
    const openButton = event.target.closest("[data-open-album]");
    if (openButton) { const album = albums.find(item => String(item.id) === openButton.dataset.openAlbum); if (album) open(album); }
    const shareButton = event.target.closest("[data-share-album]");
    if (shareButton) { const album = albums.find(item => String(item.id) === shareButton.dataset.shareAlbum); if (album) share(album); }
    const playButton = event.target.closest("[data-album-play]");
    if (playButton) {
      const song = songs.find(item => String(item.id) === playButton.dataset.albumPlay);
      if (song) document.dispatchEvent(new CustomEvent("lousic-play-song",{detail:song}));
    }
  });
  (async () => {
    try {
      const results = await Promise.all([
        db.from("albums").select("*").order("created_at",{ascending:false}).limit(500),
        db.from("album_tracks").select("*").order("track_number",{ascending:true}).limit(5000),
        db.from("songs").select("*").eq("published",true).limit(5000)
      ]);
      for (const result of results) if (result.error) throw result.error;
      albums = (results[0].data || []).filter(album => album.published !== false && album.published !== 0);
      links = results[1].data || [];
      songs = results[2].data || [];
      render();
      if (location.hash.startsWith("#album-")) {
        const album = albums.find(item => String(item.id) === decodeURIComponent(location.hash.slice(7)));
        if (album) open(album);
      }
    } catch (error) {
      console.error("Lousic album catalogue:", error);
      root.innerHTML = '<div class="empty-state">Albums could not be loaded right now.</div>';
    }
  })();
})();
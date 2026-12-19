(() => {
  "use strict";

  const cfg = window.LOUSIC_CONFIG || {};
  const root = "https://lousic816.github.io/lousic-entertainment/";
  const params = new URLSearchParams(location.search);
  const id = params.get("id");
  const type = document.body.dataset.contentType;
  const titleNode = document.getElementById("seo-title");
  const artistNode = document.getElementById("seo-artist");
  const descriptionNode = document.getElementById("seo-description");
  const artworkNode = document.getElementById("seo-artwork");
  const contentNode = document.getElementById("seo-content");
  const statusNode = document.getElementById("seo-status");
  const playerNode = document.getElementById("seo-player");

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const absoluteMedia = path => {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) return path;
    if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return "";
    const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    return client.storage.from("media").getPublicUrl(path).data.publicUrl || "";
  };
  const setMeta = (selector, value) => {
    const node = document.querySelector(selector);
    if (node) node.setAttribute("content", value || "");
  };
  const setCanonical = url => {
    let node = document.querySelector('link[rel="canonical"]');
    if (!node) {
      node = document.createElement("link");
      node.rel = "canonical";
      document.head.appendChild(node);
    }
    node.href = url;
  };
  const setStructuredData = data => {
    let node = document.getElementById("seo-structured-data");
    if (!node) {
      node = document.createElement("script");
      node.id = "seo-structured-data";
      node.type = "application/ld+json";
      document.head.appendChild(node);
    }
    node.textContent = JSON.stringify(data);
  };
  const updateMetadata = ({title, description, image, url, type: ogType = "music.song"}) => {
    document.title = title;
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[property="og:type"]', ogType);
    setMeta('meta[property="og:url"]', url);
    setMeta('meta[property="og:image"]', image || root + "icons/lousic.svg");
    setMeta('meta[name="twitter:card"]', "summary_large_image");
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);
    setCanonical(url);
  };
  const showError = message => {
    statusNode.textContent = message;
    statusNode.hidden = false;
    contentNode.hidden = true;
    playerNode.hidden = true;
    document.querySelector('meta[name="robots"]')?.setAttribute("content", "noindex,follow");
  };

  if (!/^\d+$/.test(id || "")) {
    showError("This music page could not be found. Open Lousic and choose a published release.");
    return;
  }
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    showError("Music details are temporarily unavailable. Please try again later.");
    return;
  }

  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const songUrl = songId => root + "song.html?id=" + encodeURIComponent(songId);
  const albumUrl = albumId => root + "album.html?id=" + encodeURIComponent(albumId);

  async function loadSong() {
    const {data: song, error} = await db.from("songs")
      .select("id,title,artist,genre,lyrics,audio_url,cover_url,release_date,created_at")
      .eq("id", id).eq("published", true).maybeSingle();
    if (error || !song) {
      showError("This song is unavailable or is no longer published.");
      return;
    }
    const title = String(song.title || "Untitled song");
    const artist = String(song.artist || "Unknown artist");
    const description = "Listen to " + title + " by " + artist + " on Lousic Entertainment. Discover independent music from Malawi and beyond.";
    const image = absoluteMedia(song.cover_url);
    const url = songUrl(song.id);
    const audio = absoluteMedia(song.audio_url);
    titleNode.textContent = title;
    artistNode.textContent = artist;
    descriptionNode.textContent = description;
    artworkNode.src = image || "icons/lousic.svg";
    artworkNode.alt = title + " cover artwork";
    contentNode.innerHTML =
      (song.genre ? '<p class="seo-tag">' + escapeHtml(song.genre) + '</p>' : "") +
      (song.release_date ? '<p class="seo-muted">Release date: ' + escapeHtml(song.release_date) + '</p>' : "") +
      (song.lyrics ? '<details class="seo-lyrics"><summary>Lyrics</summary><p>' + escapeHtml(song.lyrics).replace(/\n/g, "<br>") + '</p></details>' : "");
    if (audio) {
      playerNode.innerHTML = '<audio controls preload="none" src="' + escapeHtml(audio) + '">Your browser does not support audio playback.</audio>';
      playerNode.hidden = false;
    }
    updateMetadata({title: title + " – " + artist + " | Lousic Entertainment", description, image, url});
    setStructuredData({
      "@context":"https://schema.org",
      "@type":"MusicRecording",
      "name":title,
      "byArtist":{"@type":"MusicGroup","name":artist},
      "genre":song.genre || undefined,
      "datePublished":song.release_date || undefined,
      "image":image || undefined,
      "url":url,
      "mainEntityOfPage":url,
      "publisher":{"@type":"Organization","name":"Lousic Entertainment","url":root}
    });
    statusNode.hidden = true;
    contentNode.hidden = false;
  }

  async function loadAlbum() {
    const {data: album, error} = await db.from("albums")
      .select("id,title,artist,release_type,genre,release_date,cover_path")
      .eq("id", id).maybeSingle();
    if (error || !album) {
      showError("This album or EP could not be found.");
      return;
    }
    const {data: trackRows, error: trackError} = await db.from("album_tracks")
      .select("song_id,track_number").eq("album_id", album.id).order("track_number");
    if (trackError) {
      showError("Track information is temporarily unavailable.");
      return;
    }
    const ids = [...new Set((trackRows || []).map(row => row.song_id))];
    let songs = [];
    if (ids.length) {
      const result = await db.from("songs")
        .select("id,title,artist,genre,audio_url,cover_url,release_date")
        .in("id", ids).eq("published", true);
      if (result.error) {
        showError("Track information is temporarily unavailable.");
        return;
      }
      songs = result.data || [];
    }
    const songMap = new Map(songs.map(song => [String(song.id), song]));
    const tracks = (trackRows || []).map(row => songMap.get(String(row.song_id))).filter(Boolean);
    if (!tracks.length) {
      showError("This album has no currently published tracks.");
      return;
    }
    const title = String(album.title || "Untitled album");
    const artist = String(album.artist || "Unknown artist");
    const description = "Explore " + title + " by " + artist + " on Lousic Entertainment. Listen to the published tracks online.";
    const image = absoluteMedia(album.cover_path);
    const url = albumUrl(album.id);
    titleNode.textContent = title;
    artistNode.textContent = artist;
    descriptionNode.textContent = description;
    artworkNode.src = image || "icons/lousic.svg";
    artworkNode.alt = title + " cover artwork";
    contentNode.innerHTML =
      '<p class="seo-tag">' + escapeHtml((album.release_type || "album").toUpperCase()) + '</p>' +
      (album.genre ? '<p class="seo-muted">' + escapeHtml(album.genre) + '</p>' : "") +
      (album.release_date ? '<p class="seo-muted">Release date: ' + escapeHtml(album.release_date) + '</p>' : "") +
      '<h2>Tracklist</h2><ol class="seo-tracklist">' + tracks.map((song, index) =>
        '<li><a href="' + songUrl(song.id) + '">' + escapeHtml(song.title) + '</a><span>' + escapeHtml(song.artist || artist) + '</span></li>'
      ).join("") + '</ol>';
    updateMetadata({title: title + " – " + artist + " | Lousic Entertainment", description, image, url, type:"music.album"});
    setStructuredData({
      "@context":"https://schema.org",
      "@type":"MusicAlbum",
      "name":title,
      "byArtist":{"@type":"MusicGroup","name":artist},
      "albumProductionType":"StudioAlbum",
      "genre":album.genre || undefined,
      "datePublished":album.release_date || undefined,
      "image":image || undefined,
      "url":url,
      "mainEntityOfPage":url,
      "numTracks":tracks.length,
      "track":tracks.map((song,index)=>({
        "@type":"MusicRecording",
        "position":index+1,
        "name":song.title,
        "byArtist":{"@type":"MusicGroup","name":song.artist || artist},
        "url":songUrl(song.id)
      })),
      "publisher":{"@type":"Organization","name":"Lousic Entertainment","url":root}
    });
    statusNode.hidden = true;
    contentNode.hidden = false;
  }

  (type === "album" ? loadAlbum() : loadSong()).catch(error => {
    console.error("Lousic SEO detail page:", error);
    showError("Music details could not be loaded. Please try again later.");
  });
})();
(() => {
  "use strict";
  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
  const db = window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g,c=>({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const http = value => {
    if (!value) return "";
    try {
      const url = new URL(value);
      return ["https:","http:"].includes(url.protocol) ? url.href : "";
    } catch (_) { return ""; }
  };

  async function loadArtistProfiles() {
    const section = $("artist-profiles");
    const container = $("artist-profiles-public");
    if (!section || !container) return;
    const result = await db.from("artist_profiles")
      .select("id,artist_name,biography,image_url,website_url,instagram_url,youtube_url")
      .eq("active",true).order("artist_name");
    if (result.error) { section.hidden = true; return; }
    const profiles = result.data || [];
    if (!profiles.length) { section.hidden = true; return; }

    const linksResult = await db.from("artist_profile_songs")
      .select("artist_profile_id,songs(id,title,artist,cover_url,stream_count,download_count,spotify,youtube,audiomack,apple_music)")
      .in("artist_profile_id",profiles.map(profile => profile.id));
    const links = linksResult.error ? [] : (linksResult.data || []);
    const byArtist = new Map();
    links.forEach(link => {
      if (!link.songs) return;
      const current = byArtist.get(String(link.artist_profile_id)) || [];
      current.push(link.songs);
      byArtist.set(String(link.artist_profile_id),current);
    });

    section.hidden = false;
    container.innerHTML = profiles.map(profile => {
      const image = http(profile.image_url);
      const social = [
        ["Website",profile.website_url],["Instagram",profile.instagram_url],["YouTube",profile.youtube_url]
      ].map(([label,value]) => {
        const url = http(value);
        return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + label + ' ↗</a>' : "";
      }).join("");
      const songs = byArtist.get(String(profile.id)) || [];
      const streams = songs.reduce((sum,song)=>sum+Number(song.stream_count||0),0);
      const downloads = songs.reduce((sum,song)=>sum+Number(song.download_count||0),0);
      const songMarkup = songs.length ? '<div class="artist-profile-music"><h4>Music on Lousic</h4>' +
        '<div class="artist-profile-stats"><span><strong>' + streams.toLocaleString() + '</strong> streams</span>' +
        '<span><strong>' + downloads.toLocaleString() + '</strong> downloads</span></div>' +
        '<ul>' + songs.map(song => {
          const cover = http(song.cover_url);
          const platforms = [
            ["Spotify",song.spotify],["YouTube",song.youtube],
            ["Audiomack",song.audiomack],["Apple Music",song.apple_music]
          ].map(([label,url]) => http(url) ? '<a href="' + esc(http(url)) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>' : "").join("");
          return '<li>' + (cover ? '<img src="' + esc(cover) + '" alt="" loading="lazy">' : '') +
            '<span><strong>' + esc(song.title) + '</strong><small>' + esc(song.artist || profile.artist_name) +
            ' · ' + Number(song.stream_count||0).toLocaleString() + ' streams</small>' +
            (platforms ? '<span class="artist-song-platforms">' + platforms + '</span>' : '') +
            '</span></li>';
        }).join("") + '</ul></div>' :
        '<p class="artist-profile-no-music">Music will be added to this profile soon.</p>';
      return '<article class="artist-profile-card">' +
        (image ? '<img src="' + esc(image) + '" alt="' + esc(profile.artist_name) + '" loading="lazy" decoding="async">' :
          '<div class="artist-profile-placeholder" aria-hidden="true">L</div>') +
        '<div class="artist-profile-copy"><h3>' + esc(profile.artist_name) + '</h3>' +
        '<p>' + esc(profile.biography || "Artist on Lousic Entertainment.") + '</p>' +
        (social ? '<div class="artist-profile-links">' + social + '</div>' : '') +
        songMarkup + '</div></article>';
    }).join("");
  }

  async function applyHomepageSettings() {
    const mapping = {
      hero:"hero-section", music:"music", albums:"albums", upcoming:"upcoming",
      "artist-week":"artist-week", "artist-profiles":"artist-profiles",
      rankings:"music-rankings", "submit-music":"submit-music"
    };
    const result = await db.from("homepage_sections")
      .select("section_key,visible,display_order").order("display_order");
    if (result.error) return;
    (result.data || []).forEach(setting => {
      const id = mapping[setting.section_key];
      const element = id ? $(id) : null;
      if (element) element.hidden = !setting.visible;
    });
  }

  loadArtistProfiles();
  applyHomepageSettings();
})();
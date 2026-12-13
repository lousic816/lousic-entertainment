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
      .select("artist_name,biography,image_url,website_url,instagram_url,youtube_url")
      .eq("active",true).order("artist_name");
    if (result.error) {
      section.hidden = true;
      return;
    }
    const profiles = result.data || [];
    if (!profiles.length) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    container.innerHTML = profiles.map(profile => {
      const image = http(profile.image_url);
      const links = [
        ["Website",profile.website_url],
        ["Instagram",profile.instagram_url],
        ["YouTube",profile.youtube_url]
      ].map(([label,value]) => {
        const url = http(value);
        return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + label + ' ↗</a>' : "";
      }).join("");
      return '<article class="artist-profile-card">' +
        (image ? '<img src="' + esc(image) + '" alt="' + esc(profile.artist_name) + '" loading="lazy" decoding="async">' :
          '<div class="artist-profile-placeholder" aria-hidden="true">L</div>') +
        '<div class="artist-profile-copy"><h3>' + esc(profile.artist_name) + '</h3>' +
        '<p>' + esc(profile.biography || "Artist on Lousic Entertainment.") + '</p>' +
        (links ? '<div class="artist-profile-links">' + links + '</div>' : "") +
        '</div></article>';
    }).join("");
  }

  async function applyHomepageSettings() {
    const mapping = {
      hero:"hero-section",
      music:"music",
      albums:"albums",
      upcoming:"upcoming",
      "artist-week":"artist-week",
      "artist-profiles":"artist-profiles",
      rankings:"music-rankings",
      "submit-music":"submit-music"
    };
    const result = await db.from("homepage_sections")
      .select("section_key,visible,display_order").order("display_order");
    if (result.error) return; // Keep the existing homepage defaults until migration is installed.
    (result.data || []).forEach(setting => {
      const id = mapping[setting.section_key];
      const element = id ? $(id) : null;
      if (element) element.hidden = !setting.visible;
    });
  }

  loadArtistProfiles();
  applyHomepageSettings();
})();
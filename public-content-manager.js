(() => {
  "use strict";
  // Homepage visibility settings are irrelevant on a focused section page.
  if (new URLSearchParams(location.search).has("view")) return;
  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
  const db = window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
  const $ = id => document.getElementById(id);

  async function applyHomepageSettings() {
    const mapping = {
      hero:"hero-section", music:"music", albums:"albums", upcoming:"upcoming",
      "artist-week":"artist-week", rankings:"music-rankings",
      "submit-music":"submit-music"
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

  applyHomepageSettings();
})();

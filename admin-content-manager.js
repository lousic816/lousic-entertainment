(() => {
  "use strict";
  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.appwriteEndpoint || !cfg.appwriteProjectId) return;
  const db = window.supabase.createClient(cfg.appwriteEndpoint, cfg.appwriteProjectId);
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
      ? "Database setup needed: run platform-upgrades-migration.sql in your Appwrite database, then refresh this page."
      : (error.message || "Could not load this feature.");
  }
  async function isAdmin() {
    const session = await db.auth.getSession();
    if (session.error || !session.data.session) return false;
    const result = await db.rpc("is_lousic_admin");
    return !result.error && result.data === true;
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
      await loadHomepageSections();
    } catch (error) {
      console.error("Lousic admin content manager:", error);
      say("homepage-manager-message", error.message || "Could not load homepage settings.", true);
    } finally {
      startInProgress = false;
    }
  }

  db.auth.onAuthStateChange((event,session) => {
    if (session) window.setTimeout(start,200);
  });
  start();
})();

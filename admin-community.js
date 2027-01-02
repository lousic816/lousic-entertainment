(() => {
  "use strict";
  const config = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !config.appwriteEndpoint || !config.appwriteProjectId) return;
  const db = window.supabase.createClient(config.appwriteEndpoint, config.appwriteProjectId);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

  async function start() {
    const dashboard = document.getElementById("dashboard");
    if (!dashboard || dashboard.hidden || dashboard.dataset.communityModeration) return;
    const { data: sessionData } = await db.auth.getSession();
    if (!sessionData?.session) return;
    const { data: allowed } = await db.rpc("is_lousic_admin");
    if (allowed !== true) return;

    dashboard.dataset.communityModeration = "1";
    const panel = document.createElement("section");
    panel.id = "community-comments-admin";
    panel.className = "admin-panel content-manager";
    panel.hidden = true;
    panel.innerHTML = '<p class="eyebrow">COMMUNITY</p><h2>Comment moderation</h2><p id="community-mod-status" class="message">Loading pending comments…</p><div id="community-mod-list"></div>';
    const studioContent = dashboard.querySelector(".studio-content");
    (studioContent || dashboard).appendChild(panel);
    const moderationLink = dashboard.querySelector('#admin-sections-menu a[href="#community-comments-admin"]');
    if (moderationLink) moderationLink.addEventListener("click", event => {
      event.preventDefault();
      const content = dashboard.querySelector(".studio-content");
      if (content) [...content.children].forEach(child => { child.hidden = child !== panel; });
      panel.hidden = false;
      dashboard.querySelectorAll("#admin-sections-menu a").forEach(link => link.classList.toggle("active", link === moderationLink));
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      dashboard.querySelector(".studio-sidebar")?.classList.remove("studio-sidebar-open");
    });

    async function load() {
      const target = document.getElementById("community-mod-list");
      const status = document.getElementById("community-mod-status");
      const { data, error } = await db.from("song_comments")
        .select("id,song_id,parent_comment_id,display_name,body,created_at")
        .eq("approved", false)
        .order("created_at", { ascending: true })
        .limit(150);
      if (error) {
        status.textContent = "Unable to load pending comments.";
        return;
      }
      status.textContent = (data || []).length + " pending comment(s) and replies.";
      target.innerHTML = data?.length ? data.map(item =>
        '<article class="feature-admin-card"><div><h3>' + esc(item.display_name) +
        (item.parent_comment_id ? ' · Reply to comment #' + item.parent_comment_id : ' · Song #' + item.song_id) +
        '</h3><p>' + esc(item.body) + '</p><small>' + new Date(item.created_at).toLocaleString() +
        '</small></div><div class="feature-actions"><button type="button" data-approve="' + item.id +
        '">Approve</button><button type="button" data-delete="' + item.id + '">Delete</button></div></article>'
      ).join("") : '<p class="muted">No comments awaiting review.</p>';
    }

    panel.addEventListener("click", async event => {
      const button = event.target.closest("[data-approve],[data-delete]");
      if (!button) return;
      button.disabled = true;
      const result = button.dataset.approve
        ? await db.from("song_comments").update({
            approved: true,
            approved_at: new Date().toISOString()
          }).eq("id", Number(button.dataset.approve))
        : await db.from("song_comments").delete().eq("id", Number(button.dataset.delete));
      if (result.error) {
        button.disabled = false;
        document.getElementById("community-mod-status").textContent = "Action failed. Please retry.";
        return;
      }
      await load();
    });

    await load();
  }

  const dashboard = document.getElementById("dashboard");
  if (dashboard) {
    new MutationObserver(start).observe(dashboard, { attributes: true, attributeFilter: ["hidden"] });
    if (!dashboard.hidden) start();
  }
  db.auth.onAuthStateChange(() => window.setTimeout(start, 150));
})();
(() => {
  "use strict";
  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.appwriteEndpoint || !cfg.appwriteProjectId) return;
  const db = window.supabase.createClient(cfg.appwriteEndpoint, cfg.appwriteProjectId);
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  let rows = [];
  let authorised = false;
  function say(message, error) {
    const el = $("release-subscribers-message");
    if (!el) return;
    el.textContent = message || "";
    el.className = "message" + (error ? " error" : "");
  }
  async function load() {
    if (!authorised) return;
    say("Loading subscribers…");
    const { data, error } = await db.from("release_subscribers").select("id,email,subscribed_at,active").order("subscribed_at",{ascending:false});
    if (error) { say(error.message,true); return; }
    rows = data || [];
    $("release-subscribers-list").innerHTML = rows.length ? rows.map(row =>
      '<div class="release-subscriber-row"><strong>' + esc(row.email) + '</strong><small>' +
      esc(new Date(row.subscribed_at).toLocaleString()) + (row.active ? " · Active" : " · Unsubscribed") +
      '</small></div>'
    ).join("") : '<p class="muted">No subscribers yet.</p>';
    $("export-release-subscribers").disabled = !rows.length;
    say(rows.length + " subscriber(s) loaded.");
  }
  async function checkAccess() {
    const { data, error } = await db.auth.getSession();
    if (error || !data.session) { authorised = false; rows = []; $("release-subscribers-list").textContent = "Sign in to view the subscriber list."; $("export-release-subscribers").disabled = true; say("Sign in as the Lousic administrator to view subscribers."); return; }
    const access = await db.rpc("is_lousic_admin");
    authorised = !access.error && access.data === true;
    if (!authorised) { rows = []; $("release-subscribers-list").textContent = "Administrator access required."; $("export-release-subscribers").disabled = true; say("Administrator access required.",true); return; }
    await load();
  }
  $("refresh-release-subscribers")?.addEventListener("click",load);
  $("export-release-subscribers")?.addEventListener("click",() => {
    if (!rows.length) return;
    const quote = value => '"' + String(value ?? "").replace(/"/g,'""') + '"';
    const csv = ["Email,Subscribed at,Status",...rows.map(row => [row.email,row.subscribed_at,row.active ? "Active" : "Unsubscribed"].map(quote).join(","))].join("\r\n");
    const blob = new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "lousic-release-subscribers.csv";
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  });
  db.auth.onAuthStateChange(() => window.setTimeout(checkAccess,150));
  checkAccess();
})();
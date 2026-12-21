(() => {
  "use strict";
  const pageView = new URLSearchParams(location.search).get("view");
  if (pageView && pageView !== "upcoming") return;
  const cfg = window.LOUSIC_CONFIG || {};
  if (!window.supabase || !cfg.appwriteEndpoint || !cfg.appwriteProjectId) return;
  const db = window.supabase.createClient(cfg.appwriteEndpoint, cfg.appwriteProjectId);
  const upcoming = document.getElementById("upcoming");
  if (!upcoming || document.getElementById("release-notification-signup")) return;
  const section = document.createElement("section");
  section.id = "release-notification-signup";
  section.className = "section release-notification-signup";
  section.innerHTML = '<div class="submission-box"><p class="eyebrow">STAY IN THE LOOP</p><h2>Get new release updates</h2><p class="muted">Subscribe by email to hear about new music from Lousic Entertainment. You can request removal at any time.</p><form id="release-notification-form" class="form-stack"><label>Email address<input id="release-notification-email" type="email" maxlength="254" autocomplete="email" required></label><label class="release-consent"><input id="release-notification-consent" type="checkbox" required> I agree to receive release announcements from Lousic Entertainment.</label><button class="button button-primary" type="submit">Subscribe for updates</button></form><p id="release-notification-status" class="message" role="status" aria-live="polite"></p></div>';
  upcoming.insertAdjacentElement("afterend", section);
  const form = document.getElementById("release-notification-form");
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const email = document.getElementById("release-notification-email").value.trim().toLowerCase();
    const status = document.getElementById("release-notification-status");
    const button = form.querySelector('button[type="submit"]');
    if (!document.getElementById("release-notification-consent").checked) return;
    button.disabled = true;
    button.textContent = "Subscribing…";
    status.textContent = "Saving your subscription…";
    try {
      const { error } = await db.from("release_subscribers").insert({ email, source:"website", active:true });
      if (error && error.code === "23505") {
        status.textContent = "That email is already subscribed.";
        status.className = "message";
      } else if (error) throw error;
      else {
        form.reset();
        status.textContent = "You're on the release updates list. Thanks for subscribing!";
        status.className = "message";
      }
    } catch (error) {
      status.textContent = error.message || "Subscription could not be saved. Please try again.";
      status.className = "message error";
    } finally {
      button.disabled = false;
      button.textContent = "Subscribe for updates";
    }
  });
})();
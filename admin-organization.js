/* Keeps the admin workspace focused: secondary tools are grouped into tidy accordions. */
(() => {
  "use strict";
  const organize = () => {
    const dashboard = document.getElementById("dashboard");
    if (!dashboard) return;
    const optional = [
      "release-subscribers-panel",
      "verified-artists-panel",
      "albums-admin-panel",
      "submissions-panel",
      "releases-panel",
      "artist-week-panel",
      "homepage-manager",
      "problem-reports-panel"
    ];
    optional.forEach(id => {
      const panel = document.getElementById(id);
      if (!panel || panel.dataset.organized === "true" || !panel.parentElement) return;
      const details = document.createElement("details");
      details.className = "admin-module";
      const summary = document.createElement("summary");
      const heading = panel.querySelector("h2");
      const label = document.createElement("span");
      label.textContent = heading ? heading.textContent.trim() : "More tools";
      const action = document.createElement("span");
      action.className = "admin-module-action";
      action.textContent = "Open";
      summary.append(label, action);
      details.append(summary);
      panel.parentElement.insertBefore(details, panel);
      details.append(panel);
      panel.dataset.organized = "true";
      details.addEventListener("toggle", () => {
        action.textContent = details.open ? "Close" : "Open";
      });
    });
    const profileTools = document.getElementById("artist-profiles-admin");
    if (profileTools) profileTools.hidden = true;
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", organize, { once: true });
  } else {
    organize();
  }
})();

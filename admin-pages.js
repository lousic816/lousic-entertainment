(() => {
  "use strict";
  const pages = {
    home: { title: "Admin home", description: "Choose an area to manage.", groups: ["home"] },
    community: { title: "Comment moderation", description: "Review visitor comments before they appear publicly.", groups: ["community"] },
    music: { title: "Music management", description: "Upload releases, manage songs and albums.", groups: ["music"] },
    submissions: { title: "Music submissions", description: "Review demos sent by visitors.", groups: ["submissions"] },
    releases: { title: "Upcoming releases", description: "Schedule and manage premieres.", groups: ["releases"] },
    analytics: { title: "Analytics", description: "Review streams, downloads and performance.", groups: ["analytics"] },
    website: { title: "Website settings", description: "Manage public website content and artist verification.", groups: ["website"] },
    reports: { title: "Problem reports", description: "Read feedback and issue reports.", groups: ["reports"] }
  };
  const links = [
    ["music", "Music management"], ["submissions", "Music submissions"],
    ["releases", "Upcoming releases"], ["analytics", "Analytics"],
    ["website", "Website settings"], ["community", "Comment moderation"], ["reports", "Problem reports"]
  ];
  function start() {
    const dashboard = document.getElementById("dashboard");
    if (!dashboard || dashboard.dataset.pagesReady) return;
    const top = dashboard.querySelector(":scope > .dashboard-top");
    if (!top) return;
    dashboard.dataset.pagesReady = "1";

    const nodes = {
      subscribers: document.getElementById("release-subscribers-panel"),
      analytics: document.getElementById("analytics-panel"),
      verified: document.getElementById("verified-artists-panel"),
      upload: dashboard.querySelector(":scope > .admin-columns"),
      albums: document.getElementById("albums-admin-panel"),
      submissions: document.getElementById("submissions-panel"),
      releases: document.getElementById("releases-panel"),
      homepage: document.getElementById("homepage-manager"),
      edit: document.getElementById("edit-song-panel"),
      reports: document.getElementById("problem-reports-panel"),
      manage: Array.from(dashboard.children).find(el => el.matches("section.admin-panel") && el.querySelector("#manage-list"))
    };
    const groups = {
      home: [nodes.subscribers],
      music: [nodes.upload, nodes.albums, nodes.manage],
      submissions: [nodes.submissions],
      releases: [nodes.releases],
      analytics: [nodes.analytics],
      website: [nodes.verified, nodes.homepage],
      reports: [nodes.reports],
      community: []
    };
    const menu = document.createElement("section");
    menu.className = "admin-page-menu";
    menu.id = "admin-page-menu";
    menu.innerHTML = '<p class="eyebrow">CONTROL ROOM</p><h2>Choose a section</h2><div class="admin-page-grid">' +
      links.map(([key, label]) => '<a class="admin-page-card" href="admin.html?page=' + key + '"><span>' + label + '</span><span aria-hidden="true">→</span></a>').join("") +
      '</div>';
    top.insertAdjacentElement("afterend", menu);

    const page = new URLSearchParams(location.search).get("page") || "home";
    const selected = pages[page] ? page : "home";
    const heading = top.querySelector("h1");
    const subtitle = top.querySelector(".muted");
    if (heading) heading.textContent = pages[selected].title;
    if (subtitle) subtitle.textContent = pages[selected].description;

    const allPanels = Object.values(groups).flat().filter(Boolean);
    allPanels.forEach(el => { el.hidden = !groups[selected].includes(el); });
    menu.hidden = selected !== "home";
    if (selected !== "home") {
      const back = document.createElement("a");
      back.className = "admin-page-back";
      back.href = "admin.html";
      back.textContent = "← All admin sections";
      menu.insertAdjacentElement("afterend", back);
    }
    const logout = document.getElementById("logout-btn");
    if (logout) logout.textContent = "Sign out";
  }

  function waitForDashboard() {
    const dashboard = document.getElementById("dashboard");
    if (!dashboard) return;
    if (!dashboard.hidden) { start(); return; }
    const observer = new MutationObserver(() => {
      if (!dashboard.hidden) { observer.disconnect(); start(); }
    });
    observer.observe(dashboard, { attributes: true, attributeFilter: ["hidden"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", waitForDashboard);
  else waitForDashboard();
})();
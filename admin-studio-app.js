(() => {
  "use strict";
  const dashboard = document.getElementById("dashboard");
  if (!dashboard || dashboard.dataset.studioBuilt === "1") return;
  dashboard.dataset.studioBuilt = "1";

  const topbar = dashboard.querySelector(":scope > .dashboard-top");
  const nav = dashboard.querySelector("#admin-sections-menu");
  const toggle = dashboard.querySelector(".admin-sections-toggle");
  if (!topbar || !nav) return;

  dashboard.classList.add("studio-dashboard");
  const layout = document.createElement("div");
  layout.className = "studio-layout";
  const sidebar = document.createElement("aside");
  sidebar.className = "studio-sidebar";
  sidebar.innerHTML = '<div class="studio-brand"><span class="studio-brand-mark">L</span><span><b>LOUSIC</b><small>STUDIO</small></span></div><div class="studio-side-label">WORKSPACE</div>';
  const main = document.createElement("div");
  main.className = "studio-main";
  const content = document.createElement("div");
  content.className = "studio-content";
  sidebar.appendChild(nav);
  main.appendChild(topbar);
  main.appendChild(content);
  layout.append(sidebar, main);

  const children = [...dashboard.children];
  dashboard.insertBefore(layout, toggle || null);
  for (const node of children) {
    if (node === topbar || node === nav || node === toggle || node === layout) continue;
    content.appendChild(node);
  }
  if (toggle) {
    toggle.classList.add("studio-mobile-sections-toggle");
    toggle.addEventListener("click", () => {
      const open = sidebar.classList.toggle("studio-sidebar-open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.querySelector("span").textContent = open ? "Close sections" : "Dashboard sections";
    });
  }

  const links = [...nav.querySelectorAll('a[href^="#"]')];
  links.forEach(link => {
    const id = decodeURIComponent(link.getAttribute("href").slice(1));
    const target = document.getElementById(id);
    if (!target) return;
    link.addEventListener("click", event => {
      event.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      links.forEach(item => item.classList.toggle("active", item === link));
      sidebar.classList.remove("studio-sidebar-open");
      if (toggle) {
        toggle.setAttribute("aria-expanded", "false");
        toggle.querySelector("span").textContent = "Dashboard sections";
      }
    });
  });

  const uploadForm = document.getElementById("song-form");
  if (uploadForm) {
    const message = document.getElementById("song-message");
    if (message) {
      message.setAttribute("aria-live", "polite");
      message.classList.add("studio-upload-status");
    }
    uploadForm.addEventListener("submit", () => {
      uploadForm.classList.add("studio-uploading");
      if (message) message.textContent = "Preparing your release…";
    });
    uploadForm.addEventListener("reset", () => uploadForm.classList.remove("studio-uploading"));
  }

  const sectionTitles = {
    "analytics-panel":"Overview & analytics",
    "song-upload-panel":"Upload music",
    "albums-admin-panel":"Albums & EPs",
    "submissions-panel":"Artist submissions",
    "releases-panel":"Upcoming releases",
    "verified-artists-panel":"Artist management",
    "homepage-manager":"Homepage settings",
    "problem-reports-panel":"Visitor reports",
    "release-subscribers-panel":"Subscribers",
    "admin-password-panel":"Account security",
    "edit-song-panel":"Edit song"
  };
  Object.entries(sectionTitles).forEach(([id,title]) => {
    const section = document.getElementById(id);
    if (section && !section.querySelector(".studio-section-heading")) {
      const heading = document.createElement("div");
      heading.className = "studio-section-heading";
      heading.textContent = title;
      section.insertBefore(heading, section.firstChild);
    }
  });

  window.addEventListener("lousic:song-saved", () => {
    const link = nav.querySelector('a[href="#manage-list"]');
    if (link) link.classList.add("studio-has-update");
  });
})();

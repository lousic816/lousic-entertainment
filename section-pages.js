(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const view = params.get("view");
  if (!document.body.classList.contains("section-page") || !view) return;
  const ids = { music: "music", charts: "music-rankings", albums: "albums", upcoming: "upcoming", submit: "submit-music", report: "report-problem", artists: "lousic-artists" };
  const targetId = ids[view] || "music";
  const main = document.querySelector("main");
  if (view === "artists" && !document.getElementById("lousic-artists")) {
    const artistSection = document.createElement("section");
    artistSection.id = "lousic-artists";
    artistSection.className = "lousic-community-panel";
    artistSection.innerHTML = '<p class="eyebrow">DISCOVER</p><h3>Artist profiles &amp; insights</h3><p class="muted">Loading artist profiles…</p>';
    const musicSection = document.getElementById("music");
    if (musicSection) musicSection.insertAdjacentElement("afterend", artistSection);
    else main.appendChild(artistSection);
  }
  const sections = [...main.querySelectorAll(":scope > section")];
  const target = sections.find(section => section.id === targetId);
  sections.forEach(section => section.classList.toggle("current-page-section", section === target));
  if (!target) {
    const message = document.createElement("section");
    message.className = "section current-page-section";
    message.innerHTML = '<div class="section-heading"><div><p class="eyebrow">LOUSIC ENTERTAINMENT</p><h2>Section unavailable</h2></div></div><p class="muted">This section could not be loaded. Please return to the homepage.</p><a class="button button-primary" href="index.html">Back home</a>';
    main.appendChild(message);
  }
  const names = { music: "Music", charts: "Charts", albums: "Albums & EPs", upcoming: "Upcoming releases", submit: "Submit Music", report: "Report a Problem", artists: "Artists" };
  document.title = (names[view] || "Explore") + " | Lousic Entertainment";
})();

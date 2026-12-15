(() => {
  "use strict";
  const pageView = new URLSearchParams(location.search).get("view");
  if (pageView && !["music", "charts"].includes(pageView)) return;
  const music = document.getElementById("music-list");
  if (!music) return;
  const toolbar = document.createElement("form");
  toolbar.className = "site-global-search simple-search";
  toolbar.setAttribute("role", "search");
  toolbar.innerHTML = '<div class="simple-search-row"><input id="lousic-site-search" type="search" placeholder="Search songs or artists…" aria-label="Search songs or artists" autocomplete="off"><button class="button button-primary" type="submit">Search</button></div>';
  music.parentNode.insertBefore(toolbar, music);
  const input = toolbar.querySelector("#lousic-site-search");
  toolbar.addEventListener("submit", event => {
    event.preventDefault();
    const query = input.value.trim().toLocaleLowerCase();
    const cards = [...music.querySelectorAll(".music-card")];
    let matches = 0;
    cards.forEach(card => {
      const found = !query || card.textContent.toLocaleLowerCase().includes(query);
      card.hidden = !found;
      if (found) matches++;
    });
  });
})();

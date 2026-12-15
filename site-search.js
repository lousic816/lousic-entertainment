(() => {
  "use strict";
  const music = document.getElementById("music-list");
  if (!music) return;
  const toolbar = document.createElement("form");
  toolbar.className = "music-discovery site-global-search simple-search";
  toolbar.setAttribute("role", "search");
  toolbar.innerHTML = '<label for="lousic-site-search">Search music</label><div class="simple-search-row"><input id="lousic-site-search" type="search" placeholder="Search songs or artists…" autocomplete="off"><button class="button button-primary" type="submit">Search</button></div><p id="site-search-status" class="muted" aria-live="polite"></p>';
  music.parentNode.insertBefore(toolbar, music);
  const input = toolbar.querySelector("#lousic-site-search");
  const status = toolbar.querySelector("#site-search-status");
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
    status.textContent = query ? matches + " matching song" + (matches === 1 ? "." : "s.") : "Showing all songs.";
  });
})();

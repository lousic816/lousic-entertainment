(() => {
  "use strict";
  const bottomNav = document.querySelector(".lousic-bottom-nav");
  if (!bottomNav) return;
  const accountButton = document.querySelector(".site-header nav .lousic-account-button");
  if (accountButton) {
    accountButton.textContent = "Profile";
    accountButton.setAttribute("aria-label", "Open your Lousic profile");
    bottomNav.appendChild(accountButton);
  }
  const currentView = new URLSearchParams(location.search).get("view");
  bottomNav.querySelectorAll("a[data-view]").forEach(link => {
    const active = link.dataset.view === (currentView || "music");
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
})();
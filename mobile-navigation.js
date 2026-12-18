(() => {
  "use strict";

  const mobileToggle = document.querySelector(".mobile-menu-toggle");
  const header = document.querySelector(".site-header");
  const headerNav = header?.querySelector("nav");

  if (mobileToggle && headerNav) {
    const closeHeaderMenu = () => {
      mobileToggle.setAttribute("aria-expanded", "false");
      mobileToggle.setAttribute("aria-label", "Open navigation menu");
      headerNav.classList.remove("mobile-menu-open");
    };

    mobileToggle.addEventListener("click", () => {
      const opening = mobileToggle.getAttribute("aria-expanded") !== "true";
      mobileToggle.setAttribute("aria-expanded", String(opening));
      mobileToggle.setAttribute("aria-label", opening ? "Close navigation menu" : "Open navigation menu");
      headerNav.classList.toggle("mobile-menu-open", opening);
    });

    headerNav.querySelectorAll("a").forEach(link => link.addEventListener("click", closeHeaderMenu));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeHeaderMenu();
    });
  }

  const sectionsToggle = document.querySelector(".admin-sections-toggle");
  const sectionsMenu = document.getElementById("admin-sections-menu");

  if (sectionsToggle && sectionsMenu) {
    sectionsToggle.addEventListener("click", () => {
      const opening = sectionsToggle.getAttribute("aria-expanded") !== "true";
      sectionsToggle.setAttribute("aria-expanded", String(opening));
      sectionsMenu.classList.toggle("mobile-sections-open", opening);
    });

    sectionsMenu.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        sectionsToggle.setAttribute("aria-expanded", "false");
        sectionsMenu.classList.remove("mobile-sections-open");
      });
    });
  }
})();
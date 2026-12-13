(() => {
  "use strict";
  const button = document.getElementById("admin-theme-toggle");
  if (!button) return;
  const key = "lousic-admin-theme";
  let theme = "light";
  try { theme = localStorage.getItem(key) || "light"; } catch (_) {}
  function apply(value) {
    theme = value === "dark" ? "dark" : "light";
    document.body.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    button.textContent = theme === "dark" ? "☀️ Light mode" : "🌙 Dark mode";
    button.setAttribute("aria-label", theme === "dark" ? "Switch admin to light mode" : "Switch admin to dark mode");
    try { localStorage.setItem(key,theme); } catch (_) {}
  }
  apply(theme);
  button.addEventListener("click",() => apply(theme === "dark" ? "light" : "dark"));
})();
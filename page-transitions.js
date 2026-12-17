(() => {
  "use strict";
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  document.body.classList.add("lousic-page-enter");
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    let next;
    try { next = new URL(link.href, location.href); } catch (_) { return; }
    if (next.origin !== location.origin || (next.pathname === location.pathname && next.search === location.search)) return;
    if (document.startViewTransition) return;
    event.preventDefault();
    document.body.classList.add("lousic-page-leaving");
    window.setTimeout(() => location.assign(next.href), 145);
  });
  window.addEventListener("pageshow", () => document.body.classList.remove("lousic-page-leaving"));
})();
(() => {
  // Installation remains available from the browser menu.
  // Do not inject install controls into either page's header.
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(error => {
        console.error("Lousic app setup failed:", error);
      });
    });
  }
})();

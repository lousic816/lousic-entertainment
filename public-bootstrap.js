// Start the Appwrite compatibility layer first and show a useful message if
// the browser cannot load its SDK. Never leave every public section spinning.
const showStartupError = (message) => {
  console.error("Lousic startup error:", message);
  const targets = ["music-list", "artists-list", "charts-list", "albums-list"];
  for (const id of targets) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '<p class="empty-state">Lousic could not connect to its music service. Refresh the page and try again.</p>';
  }
  let notice = document.getElementById("lousic-startup-error");
  if (!notice) {
    notice = document.createElement("p");
    notice.id = "lousic-startup-error";
    notice.className = "empty-state";
    notice.setAttribute("role", "alert");
    const host = document.querySelector("main") || document.body;
    host.prepend(notice);
  }
  notice.textContent = "The music service did not start. Please refresh the page. (" + String(message || "startup error").slice(0, 140) + ")";
};

try {
  await new Promise((resolve, reject) => {
    const sdk = document.createElement("script");
    sdk.src = "https://sdk.appwrite.io/web/30.1.0/sdk.min.js";
    sdk.onload = resolve;
    sdk.onerror = () => reject(new Error("Appwrite SDK download failed"));
    document.head.appendChild(sdk);
  });
  await import("./appwrite-bridge.js?v=7");
} catch (error) {
  showStartupError(error?.message || error);
  throw error;
}

const scripts = [
  "listener-auth.js?v=10",
  "downloads.js?v=2",
  "app.js?v=6",
  "albums.js?v=5",
  "public-features.js?v=5",
  "artist-discovery-platform.js?v=8",
  "platform-player.js?v=4",
  "platform-extras.js?v=7",
  "lousic-streaming-experience.js?v=3",
  "public-experience-v4.js?v=3",
  "streaming-suite.js?v=4",
  "audio-playback-engine.js?v=5",
  "problem-reports.js?v=2",
  "pwa-install.js?v=2",
  "lousic-enhancements.js?v=4",
  "lousic-platform-shell.js?v=1",
  "lousic-search-experience.js?v=4",
  "lousic-streaming-experience.js?v=1",
  "lousic-platform-experience.js?v=4"
];

const loads = scripts.map(src => new Promise(resolve => {
  const script = document.createElement("script");
  script.src = src;
  script.async = false;
  script.onload = () => resolve({src, ok:true});
  script.onerror = () => resolve({src, ok:false});
  document.head.appendChild(script);
}));

const results = await Promise.all(loads);
const failed = results.filter(result => !result.ok);
if (failed.length) {
  console.error("Lousic scripts failed to load:", failed.map(x => x.src));
  const appFailed = failed.some(x => x.src.startsWith("app.js"));
  if (appFailed) showStartupError("app.js failed to load");
}

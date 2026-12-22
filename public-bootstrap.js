import "./appwrite-bridge.js";

const scripts = [
  "listener-auth.js?v=10",
  "downloads.js?v=2",
  "app.js?v=6",
  "albums.js?v=5",
  "public-features.js?v=5",
  "artist-discovery-platform.js?v=4",
  "platform-player.js?v=3",
  "platform-extras.js?v=4",
  "public-experience-v4.js?v=3",
  "streaming-suite.js?v=3",
  "audio-playback-engine.js?v=5",
  "problem-reports.js?v=2",
  "pwa-install.js?v=2"
];

// Download scripts together, but preserve their execution order. A slow
// optional file must not prevent the music catalogue from starting.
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
  if (appFailed) {
    const music = document.getElementById("music-list");
    if (music) music.innerHTML = '<p class="empty-state">Music could not start. Please refresh the page.</p>';
  }
}

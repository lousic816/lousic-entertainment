import "./appwrite-bridge.js";
const scripts = [
  "listener-auth.js?v=9","downloads.js","app.js?v=5","albums.js?v=4",
  "public-features.js?v=4","artist-discovery-platform.js?v=3","platform-player.js?v=2",
  "platform-extras.js?v=3","public-experience-v4.js?v=2","streaming-suite.js?v=2",
  "audio-playback-engine.js?v=4","problem-reports.js","pwa-install.js"
];
for (const src of scripts) {
  await new Promise((resolve,reject) => {
    const script=document.createElement("script"); script.src=src; script.async=false;
    script.onload=resolve; script.onerror=()=>reject(new Error("Could not load "+src));
    document.head.appendChild(script);
  });
}

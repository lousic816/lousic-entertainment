import "./appwrite-bridge.js";
const scripts = [
  "admin.js?v=2","admin-pages.js","admin-community.js?v=3.1","admin-features.js?v=2",
  "admin-platform-upgrades.js","admin-performance-insights.js","admin-content-manager.js?v=20261221-appwrite",
  "admin-albums.js?v=2","admin-release-subscribers.js","admin-theme.js",
  "admin-command-center.js?v=3","problem-reports.js","admin-search.js","admin-organization.js",
  "pwa-install.js","mobile-navigation.js?v=2"
];
for (const src of scripts) {
  await new Promise((resolve,reject) => {
    const script=document.createElement("script"); script.src=src; script.async=false;
    script.onload=resolve; script.onerror=()=>reject(new Error("Could not load "+src));
    document.head.appendChild(script);
  });
}

// Load the same Appwrite browser SDK used by the working public site,
// then start the compatibility bridge before any admin modules.
try {
  await new Promise((resolve, reject) => {
    if (window.Appwrite?.Client && window.Appwrite?.TablesDB) return resolve();
    const sdk = document.createElement("script");
    sdk.src = "https://sdk.appwrite.io/web/30.1.0/sdk.min.js";
    sdk.onload = resolve;
    sdk.onerror = () => reject(new Error("Appwrite SDK download failed"));
    document.head.appendChild(sdk);
  });
  await import("./appwrite-bridge.js?v=20270102");
} catch (error) {
  console.error("Lousic admin startup error:", error);
  const message = document.getElementById("login-message");
  if (message) {
    message.textContent = "The admin music service could not start. Refresh the page and try again. " + String(error?.message || error).slice(0,120);
    message.className = "message error";
  }
  throw error;
}

const scripts = [
  "admin.js?v=20270102","admin-pages.js?v=20270102","admin-community.js?v=20270102","admin-features.js?v=20270102",
  "admin-platform-upgrades.js?v=20270102","admin-performance-insights.js?v=20270102","admin-content-manager.js?v=20270102",
  "admin-albums.js?v=20270102","admin-release-subscribers.js?v=20270102","admin-theme.js?v=20270102",
  "admin-command-center.js?v=20270102","problem-reports.js?v=20270102","admin-search.js?v=20270102","admin-organization.js?v=20270102",
  "pwa-install.js?v=20270102","mobile-navigation.js?v=20270102","admin-studio-app.js?v=20270102"
];
for (const src of scripts) {
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Could not load " + src));
    document.head.appendChild(script);
  });
}

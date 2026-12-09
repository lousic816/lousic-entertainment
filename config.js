
// LOUSIC ENTERTAINMENT SUPABASE CONFIGURATION
// These are public browser settings, NOT passwords or service-role keys.

window.LOUSIC_CONFIG = {
  supabaseUrl: "https://oktaqblyphsgbmhxogfj.supabase.co",
  supabaseAnonKey: "sb_publishable_wAdncASOQje6hXh2w2ctaA_oH4-xke2"
};

// Load the weekly Artist of the Week dashboard on the admin page only.
if (window.location.pathname.endsWith("/admin.html")) {
  const weeklyScript = document.createElement("script");
  weeklyScript.src = "weekly-artist-admin.js";
  weeklyScript.defer = true;
  document.head.appendChild(weeklyScript);
}

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const SITE_ROOT = "https://lousic816.github.io/lousic-entertainment/";

function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function numericId(value) {
  const id = String(value == null ? "" : value);
  return /^\d+$/.test(id) ? id : null;
}
function buildSitemap(input) {
  const songs = input.songs || [];
  const albumTracks = input.albumTracks || [];
  const publishedSongIds = new Set(songs.map(row => numericId(row.id)).filter(Boolean));
  const albumIdsWithPublishedTracks = new Set(
    albumTracks.filter(row => publishedSongIds.has(String(row.song_id)))
      .map(row => numericId(row.album_id)).filter(Boolean)
  );
  const urls = [
    SITE_ROOT,
    SITE_ROOT + "index.html",
    ...Array.from(publishedSongIds).map(id => SITE_ROOT + "song.html?id=" + id),
    ...Array.from(albumIdsWithPublishedTracks).map(id => SITE_ROOT + "album.html?id=" + id)
  ];
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(url => '  <url><loc>' + xmlEscape(url) + '</loc></url>').join("\n") +
    '\n</urlset>\n';
}
function readPublicConfig() {
  const configPath = path.resolve(__dirname, "..", "config.js");
  const source = fs.readFileSync(configPath, "utf8");
  const url = source.match(/supabaseUrl:\s*"([^"]+)"/);
  const key = source.match(/supabaseAnonKey:\s*"([^"]+)"/);
  if (!url || !key) throw new Error("Could not read the public Supabase configuration from config.js.");
  return { url: url[1].replace(/\/+$/, ""), key: key[1] };
}
async function fetchAll(baseUrl, key, table, query) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(baseUrl + "/rest/v1/" + table + "?" + query, {
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        Accept: "application/json",
        Range: offset + "-" + (offset + pageSize - 1)
      }
    });
    if (!response.ok) {
      throw new Error("Supabase " + table + " request failed (" + response.status + "): " + await response.text());
    }
    const batch = await response.json();
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}
async function syncSitemap() {
  const config = readPublicConfig();
  const results = await Promise.all([
    fetchAll(config.url, config.key, "songs", "select=id&published=eq.true&order=created_at.desc"),
    fetchAll(config.url, config.key, "album_tracks", "select=album_id,song_id")
  ]);
  const sitemap = buildSitemap({ songs: results[0], albumTracks: results[1] });
  const output = path.resolve(__dirname, "..", "sitemap.xml");
  fs.writeFileSync(output, sitemap, "utf8");
  console.log("Sitemap updated with " + results[0].length + " published songs.");
}
if (require.main === module) {
  syncSitemap().catch(error => {
    console.error("Sitemap generation failed:", error);
    process.exitCode = 1;
  });
}
module.exports = { buildSitemap, syncSitemap };

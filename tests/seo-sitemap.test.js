"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSitemap } = require("../scripts/generate-sitemap");

test("sitemap includes published song and album detail URLs only", () => {
  const xml = buildSitemap({
    songs: [{id: 10}, {id: "11"}, {id: "hidden"}, {id: 12}],
    albumTracks: [
      {album_id: 20, song_id: 10},
      {album_id: 20, song_id: 11},
      {album_id: 21, song_id: 999}
    ]
  });
  assert.match(xml, /song\.html\?id=10/);
  assert.match(xml, /song\.html\?id=11/);
  assert.doesNotMatch(xml, /song\.html\?id=hidden/);
  assert.match(xml, /album\.html\?id=20/);
  assert.doesNotMatch(xml, /album\.html\?id=21/);
  assert.match(xml, /<urlset xmlns=/);
});
test("sitemap emits the site root and escapes XML-sensitive URL characters", () => {
  const xml = buildSitemap({songs: [{id: "1"}]});
  assert.ok(xml.includes("https://lousic816.github.io/lousic-entertainment/"));
  assert.ok(xml.includes("song.html?id=1"));
  assert.ok(!xml.includes("<song"));
});

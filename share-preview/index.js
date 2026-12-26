import { randomUUID } from "node:crypto";

export default async ({ req, res, log, error }) => {
  const songId = String((req.query && req.query.song) || "").trim();
  const siteUrl = "https://lousic816.github.io/lousic-entertainment/";
  const fallbackImage = siteUrl + "assets/lousic-logo.png";
  const shareUrl = "https://lousic-song-share.fra.appwrite.run/?song=" + encodeURIComponent(songId);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
  const page = (status, title, description, image, destination) => {
    const safeTitle = esc(title);
    const safeDescription = esc(description);
    const safeImage = esc(image || fallbackImage);
    const safeDestination = esc(destination || siteUrl);
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<meta name="description" content="${safeDescription}">
<meta property="og:type" content="music.song">
<meta property="og:site_name" content="Lousic Entertainment">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${safeDescription}">
<meta property="og:image" content="${safeImage}">
<meta property="og:image:secure_url" content="${safeImage}">
<meta property="og:image:alt" content="${safeTitle} artwork">
<meta property="og:url" content="${esc(songId ? shareUrl : siteUrl)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${safeTitle}">
<meta name="twitter:description" content="${safeDescription}">
<meta name="twitter:image" content="${safeImage}">

<style>body{margin:0;background:#071326;color:#fff;font:16px Arial,sans-serif;display:grid;min-height:100vh;place-items:center}.card{text-align:center;padding:28px;max-width:420px}.art{width:min(72vw,280px);aspect-ratio:1;object-fit:cover;border-radius:18px;box-shadow:0 16px 50px #0008}h1{font-size:24px;margin:20px 0 6px}.muted{color:#a9bad2}.btn{display:inline-block;margin-top:22px;padding:13px 22px;border-radius:30px;background:#2478e8;color:#fff;text-decoration:none;font-weight:700}</style></head>
<body><main class="card"><img class="art" src="${safeImage}" alt=""><h1>${safeTitle}</h1><p class="muted">${safeDescription}</p><a class="btn" href="${safeDestination}">Listen on Lousic Entertainment</a></main></body></html>`;
    return res.send(html, status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=300" });
  };

  if (req.method === "POST" && req.path === "/stream") {
    try {
      const body = req.bodyJson && typeof req.bodyJson === "object" ? req.bodyJson : JSON.parse(req.body || "{}");
      const id = String(body.song_id || "").trim();
      const sessionId = String(body.session_id || "").slice(0, 100);
      const playedSeconds = Number(body.played_seconds || 0);
      const durationSeconds = Number(body.duration_seconds || 0);
      const requiredSeconds = durationSeconds > 0 ? Math.min(30, durationSeconds * 0.5) : 30;
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !sessionId || playedSeconds < requiredSeconds) {
        return res.json({ success: false, error: "The track has not reached its stream-count threshold." }, 400);
      }
      const apiKey = req.headers["x-appwrite-key"];
      if (!apiKey) return res.json({ success: false, error: "Function authorization is unavailable." }, 500);
      const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT || "https://fra.cloud.appwrite.io/v1";
      const headers = { "X-Appwrite-Project": "6b290898000fb1a817c8", "X-Appwrite-Key": apiKey, "Content-Type": "application/json" };
      const rowUrl = endpoint + "/tablesdb/lousic_db/tables/";
      const songResponse = await fetch(rowUrl + "songs/rows/" + encodeURIComponent(id), { headers });
      if (!songResponse.ok) return res.json({ success: false, error: "Song not found." }, 404);
      const song = await songResponse.json();
      if (!(song.published === true || song.published === 1 || String(song.published).toLowerCase() === "true")) {
        return res.json({ success: false, error: "Song is not published." }, 404);
      }
      const nextCount = Number(song.stream_count || 0) + 1;
      const updateResponse = await fetch(rowUrl + "songs/rows/" + encodeURIComponent(id), {
        method: "PATCH", headers, body: JSON.stringify({ data: { stream_count: nextCount } })
      });
      if (!updateResponse.ok) {
        log("Stream counter update failed: " + await updateResponse.text());
        return res.json({ success: false, error: "Could not update the stream counter." }, 502);
      }
      const eventResponse = await fetch(rowUrl + "stream_events/rows", {
        method: "POST", headers,
        body: JSON.stringify({ rowId: randomUUID(), data: { song_id: id, user_id: null, session_id: sessionId, played_at: new Date().toISOString() } })
      });
      if (!eventResponse.ok) log("Stream event insert failed: " + await eventResponse.text());
      return res.json({ success: true, stream_count: nextCount }, 200);
    } catch (err) {
      error(err);
      return res.json({ success: false, error: "Stream tracking failed." }, 500);
    }
  }

  if (!songId || !/^[a-zA-Z0-9_-]{1,64}$/.test(songId)) {
    return page(400, "Listen on Lousic Entertainment", "Discover music from Lousic Entertainment.", fallbackImage, siteUrl);
  }

  try {
    const endpoint = "https://fra.cloud.appwrite.io/v1";
    const response = await fetch(endpoint + "/tablesdb/lousic_db/tables/songs/rows/" + encodeURIComponent(songId), {
      headers: { "X-Appwrite-Project": "6b290898000fb1a817c8" }
    });
    if (!response.ok) {
      return page(response.status === 404 ? 404 : 502, "Song not found — Lousic Entertainment", "This song may no longer be available.", fallbackImage, siteUrl);
    }
    const song = await response.json();
    if (song.published !== true) {
      return page(404, "Song not available — Lousic Entertainment", "This song is not currently available.", fallbackImage, siteUrl);
    }
    const title = song.title || "Untitled";
    const artist = song.artist || "Lousic Entertainment";
    const description = "Listen to " + title + " by " + artist + " on Lousic Entertainment.";
    const image = song.cover_url || fallbackImage;
    const destination = siteUrl + "#song-" + encodeURIComponent(song.$id || songId);
    return page(200, title + " — " + artist + " | Lousic Entertainment", description, image, destination);
  } catch (err) {
    error(err);
    return page(500, "Lousic Entertainment", "Discover music on Lousic Entertainment.", fallbackImage, siteUrl);
  }
};


(() => {
  const cfg = window.LOUSIC_CONFIG || {};
  const ready = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseAnonKey.includes("PASTE_");

  const $ = id => document.getElementById(id);
  $("year").textContent = new Date().getFullYear();

  const say = (id, message, bad=false) => {
    $(id).textContent = message;
    $(id).className = "message " + (bad ? "error" : "");
  };

  const safeName = name => name.normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g,"-").slice(-90);

  const validUrl = value => {
    if (!value) return null;
    try {
      const u = new URL(value);
      return ["https:","http:"].includes(u.protocol) ? u.href : null;
    } catch {
      return null;
    }
  };

  if (!ready) {
    say("login-message", "Set your Supabase anon/publishable key in config.js first.", true);
    $("login-form").addEventListener("submit", e => e.preventDefault());
    return;
  }

  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  let busy = false;
  let ffmpeg = null;
  let ffmpegLoading = null;
  let ffmpegLogs = [];

  const TAG_URL =
    "https://oktaqblyphsgbmhxogfj.supabase.co/storage/v1/object/public/media/tags/lousic-producer-tag.mp3";

  async function getFFmpeg() {
    if (ffmpeg && ffmpeg.isLoaded()) return ffmpeg;

    if (!window.FFmpeg || !window.FFmpeg.createFFmpeg) {
      throw new Error("FFmpeg script is missing. Check the FFmpeg script in admin.html.");
    }

    if (!ffmpegLoading) {
      ffmpegLoading = (async () => {
        const engine = window.FFmpeg.createFFmpeg({
          log: true,
          corePath: "https://unpkg.com/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js",
          logger: ({message}) => {
            ffmpegLogs.push(message);
            if (ffmpegLogs.length > 30) ffmpegLogs.shift();
          }
        });

        await engine.load();
        ffmpeg = engine;
        return engine;
      })();
    }

    try {
      return await ffmpegLoading;
    } catch (error) {
      ffmpegLoading = null;
      throw new Error("FFmpeg could not load: " + error.message);
    }
  }

  function getAudioDuration(blob) {
    return new Promise((resolve, reject) => {
      const audio = document.createElement("audio");
      const url = URL.createObjectURL(blob);

      audio.preload = "metadata";

      audio.onloadedmetadata = () => {
        const duration = audio.duration;
        URL.revokeObjectURL(url);

        if (!Number.isFinite(duration) || duration <= 0) {
          reject(new Error("Could not read the audio duration."));
        } else {
          resolve(duration);
        }
      };

      audio.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Your browser could not read this audio file."));
      };

      audio.src = url;
    });
  }

  async function mixProducerTag(originalFile) {
    ffmpegLogs = [];

    say("song-message", "Downloading producer tag…");

    const response = await fetch(TAG_URL);
    if (!response.ok) {
      throw new Error("Could not download the producer tag from Supabase.");
    }

    const tagBlob = await response.blob();

    if (!tagBlob.size) {
      throw new Error("The producer tag file is empty.");
    }

    const [songDuration, tagDuration] = await Promise.all([
      getAudioDuration(originalFile),
      getAudioDuration(tagBlob)
    ]);

    if (songDuration <= tagDuration) {
      throw new Error("This song is too short for the producer tag.");
    }

    say("song-message", "Loading audio processor…");

    const engine = await getFFmpeg();
    const fetchFile = window.FFmpeg.fetchFile;

    if (!fetchFile) {
      throw new Error("FFmpeg file reader is unavailable.");
    }

    const extension = (originalFile.name.split(".").pop() || "mp3")
      .toLowerCase().replace(/[^a-z0-9]/g, "");

    const inputName = "lousic-input." + extension;
    const tagName = "lousic-tag.mp3";
    const outputName = "lousic-mixed.mp3";

    try {
      engine.FS("writeFile", inputName, await fetchFile(originalFile));
      engine.FS("writeFile", tagName, await fetchFile(tagBlob));

      const endDelay = Math.max(
        0,
        Math.floor((songDuration - tagDuration) * 1000)
      );

      say("song-message", "Mixing producer tag into the song…");

      await engine.run(
        "-y",
        "-i", inputName,
        "-i", tagName,
        "-i", tagName,
        "-filter_complex",
        `[2:a]adelay=${endDelay}|${endDelay}[endtag];[0:a][1:a][endtag]amix=inputs=3:duration=first:dropout_transition=0[out]`,
        "-map", "[out]",
        "-c:a", "libmp3lame",
        "-b:a", "192k",
        outputName
      );

      const files = engine.FS("readdir", "/");

      if (!files.includes(outputName)) {
        const details = ffmpegLogs.slice(-8).join(" | ");
        throw new Error(
          "FFmpeg did not create the mixed MP3. " +
          (details || "No additional FFmpeg information was returned.")
        );
      }

      const output = engine.FS("readFile", outputName);

      if (!output || !output.length) {
        throw new Error("FFmpeg created an empty audio file.");
      }

      const mixedBlob = new Blob([output], {type:"audio/mpeg"});

      const baseName = originalFile.name.replace(/\.[^.]+$/, "");

      return new File(
        [mixedBlob],
        safeName(baseName) + ".mp3",
        {type:"audio/mpeg"}
      );

    } catch (error) {
      throw new Error("Audio mixing failed: " + error.message);

    } finally {
      for (const name of [inputName, tagName, outputName]) {
        try {
          engine.FS("unlink", name);
        } catch (_) {}
      }
    }
  }

  async function checkSession() {
    const {data:{session}} = await db.auth.getSession();

    if (session) {
      const {data: allowed, error} = await db.rpc("is_lousic_admin");

      if (error || !allowed) {
        await db.auth.signOut();
        $("login-panel").hidden = false;
        $("dashboard").hidden = true;
        say("login-message", "This account is not authorised as an administrator.", true);
        return;
      }

      $("login-panel").hidden = true;
      $("dashboard").hidden = false;
      await loadManage();
    } else {
      $("login-panel").hidden = false;
      $("dashboard").hidden = true;
    }
  }

  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    say("login-message", "Signing in…");

    const {error} = await db.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) {
      say("login-message", error.message, true);
      return;
    }

    await checkSession();
  });

  $("logout-btn").addEventListener("click", async () => {
    await db.auth.signOut();
    $("dashboard").hidden = true;
    $("login-panel").hidden = false;
  });

  async function upload(file, folder) {
    if (!file) return null;

    const allowed = folder === "audio"
      ? /^(audio\/|application\/octet-stream)/.test(file.type)
      : file.type.startsWith("image/");

    if (!allowed) {
      throw new Error(folder === "audio"
        ? "Please choose an audio file."
        : "Please choose an image.");
    }

    const max = folder === "audio" ? 30*1024*1024 : 8*1024*1024;

    if (file.size > max) {
      throw new Error(folder === "audio"
        ? "Audio file must be 30 MB or smaller."
        : "Image must be 8 MB or smaller.");
    }

    const path = `${folder}/${Date.now()}-${safeName(file.name)}`;

    const {error} = await db.storage.from("media").upload(
      path,
      file,
      {upsert:false, contentType:file.type || undefined}
    );

    if (error) throw error;
    return path;
  }

  $("song-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (busy) return;

    busy = true;
    const button = $("song-form").querySelector("button[type=submit]");
    button.disabled = true;

    let audioPath = null;
    let coverPath = null;

    try {
      const originalAudio = $("song-audio").files[0];

      if (!originalAudio) {
        throw new Error("Please choose a song first.");
      }

      const links = [
        $("song-spotify").value,
        $("song-youtube").value,
        $("song-audiomack").value
      ];

      if (links.some(v => v.trim() && !validUrl(v.trim()))) {
        throw new Error("One of your streaming links is not a valid http/https URL.");
      }

      const mixedAudio = await mixProducerTag(originalAudio);

      say("song-message", "Uploading mixed song…");
      audioPath = await upload(mixedAudio, "audio");

      coverPath = await upload($("song-cover").files[0], "covers");

      const payload = {
        title: $("song-title").value.trim(),
        artist: $("song-artist").value.trim(),
        audio_path: audioPath,
        cover_path: coverPath,
        spotify_url: validUrl($("song-spotify").value.trim()),
        youtube_url: validUrl($("song-youtube").value.trim()),
        audiomack_url: validUrl($("song-audiomack").value.trim())
      };

      const {error} = await db.from("songs").insert(payload);
      if (error) throw error;

      audioPath = null;
      coverPath = null;

      $("song-form").reset();
      say("song-message", "Song published successfully with producer tag.");
      await loadManage();

    } catch (err) {
      const paths = [audioPath, coverPath].filter(Boolean);

      if (paths.length) {
        await db.storage.from("media").remove(paths);
      }

      say("song-message", err.message || "Upload failed.", true);

    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  $("news-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (busy) return;

    busy = true;
    const button = $("news-form").querySelector("button[type=submit]");
    button.disabled = true;

    try {
      say("news-message", "Publishing news…");

      const imagePath = await upload($("news-image").files[0], "news");

      const {error} = await db.from("news").insert({
        title: $("news-title").value.trim(),
        body: $("news-body").value.trim(),
        image_path: imagePath
      });

      if (error) {
        if (imagePath) await db.storage.from("media").remove([imagePath]);
        throw error;
      }

      $("news-form").reset();
      say("news-message", "News published successfully.");
      await loadManage();

    } catch (err) {
      say("news-message", err.message || "Publishing failed.", true);

    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  async function loadManage() {
    const [songs, news] = await Promise.all([
      db.from("songs").select("id,title,artist,created_at")
        .order("created_at", {ascending:false}),
      db.from("news").select("id,title,created_at")
        .order("created_at", {ascending:false})
    ]);

    if (songs.error || news.error) {
      $("manage-list").textContent = "Could not load content list.";
      return;
    }

    const rows = [
      ...songs.data.map(x => ({
        type:"Song",
        id:x.id,
        title:`${x.title} — ${x.artist}`
      })),
      ...news.data.map(x => ({
        type:"News",
        id:x.id,
        title:x.title
      }))
    ];

    $("manage-list").innerHTML = rows.length
      ? rows.map(x => `
          <div class="manage-row">
            <span><b>${x.type}</b> · ${escapeHtml(x.title)}</span>
            <button class="delete-btn" data-type="${x.type}" data-id="${x.id}">Delete</button>
          </div>
        `).join("")
      : '<p class="muted">Nothing published yet.</p>';

    $("manage-list").querySelectorAll(".delete-btn").forEach(btn => {
      btn.addEventListener("click", () => removeItem(btn));
    });
  }

  const escapeHtml = value => String(value ?? "").replace(
    /[&<>"']/g,
    c => ({
      "&":"&amp;",
      "<":"&lt;",
      ">":"&gt;",
      '"':"&quot;",
      "'":"&#39;"
    }[c])
  );

  async function removeItem(btn) {
    if (!confirm("Delete this published item?")) return;

    btn.disabled = true;

    const table = btn.dataset.type === "Song" ? "songs" : "news";
    const {error} = await db.from(table).delete().eq("id", btn.dataset.id);

    if (error) {
      alert(error.message);
      btn.disabled = false;
      return;
    }

    await loadManage();
  }

  db.auth.onAuthStateChange(() => {
    setTimeout(checkSession, 0);
  });

  checkSession();
})();

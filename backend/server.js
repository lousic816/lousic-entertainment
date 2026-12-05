
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { createClient } = require("@supabase/supabase-js");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;
const tagUrl = process.env.TAG_URL;

if (!supabaseUrl || !supabaseKey || !tagUrl) {
  throw new Error("Missing SUPABASE_URL, SUPABASE_ANON_KEY or TAG_URL.");
}

const supabase = createClient(supabaseUrl, supabaseKey);

app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || "https://lousic816.github.io",
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (
      file.mimetype.startsWith("audio/") ||
      file.mimetype === "application/octet-stream"
    ) {
      cb(null, true);
    } else {
      cb(new Error("Please upload an audio file."));
    }
  }
});

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args);
    let errorOutput = "";

    child.stderr.on("data", data => {
      errorOutput += data.toString();
    });

    child.on("error", reject);

    child.on("close", code => {
      if (code === 0) resolve();
      else reject(new Error(errorOutput.slice(-1500) || "Audio processing failed."));
    });
  });
}

async function requireAdmin(req, res, next) {
  try {
    const authorization = req.headers.authorization || "";
    const token = authorization.replace(/^Bearer\s+/i, "");

    if (!token) {
      return res.status(401).json({ error: "Sign in is required." });
    }

    const { data: userData, error: userError } =
      await supabase.auth.getUser(token);

    if (userError || !userData.user) {
      return res.status(401).json({ error: "Your session is invalid. Sign in again." });
    }

    const { data: allowed, error } = await supabase.rpc(
      "is_lousic_admin",
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (error || !allowed) {
      return res.status(403).json({ error: "Administrator access required." });
    }

    next();
  } catch (error) {
    res.status(500).json({ error: "Authentication failed." });
  }
}

app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "Lousic audio processor" });
});

app.post("/mix", requireAdmin, upload.single("audio"), async (req, res) => {
  let directory;

  try {
    if (!req.file) {
      return res.status(400).json({ error: "No audio file was supplied." });
    }

    directory = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), "lousic-")
    );

    const inputPath = path.join(directory, "original-audio");
    const tagPath = path.join(directory, "producer-tag.mp3");
    const outputPath = path.join(directory, "mixed-song.mp3");

    await fs.promises.writeFile(inputPath, req.file.buffer);

    const tagResponse = await fetch(tagUrl);

    if (!tagResponse.ok) {
      throw new Error("Could not retrieve the producer tag.");
    }

    const tagBuffer = Buffer.from(await tagResponse.arrayBuffer());

    if (!tagBuffer.length) {
      throw new Error("The producer tag file is empty.");
    }

    await fs.promises.writeFile(tagPath, tagBuffer);

    const getDuration = async file => {
      const result = await new Promise((resolve, reject) => {
        let output = "";
        const child = spawn("ffprobe", [
          "-v", "error",
          "-show_entries", "format=duration",
          "-of", "default=noprint_wrappers=1:nokey=1",
          file
        ]);

        child.stdout.on("data", data => output += data.toString());
        child.on("error", reject);
        child.on("close", code => {
          if (code === 0) resolve(Number(output.trim()));
          else reject(new Error("Could not read audio duration."));
        });
      });

      if (!Number.isFinite(result) || result <= 0) {
        throw new Error("Invalid audio duration.");
      }

      return result;
    };

    const [songDuration, tagDuration] = await Promise.all([
      getDuration(inputPath),
      getDuration(tagPath)
    ]);

    if (songDuration <= tagDuration) {
      throw new Error("The song is too short for the producer tag.");
    }

    const endDelay = Math.floor((songDuration - tagDuration) * 1000);

    await run("ffmpeg", [
      "-y",
      "-i", inputPath,
      "-i", tagPath,
      "-i", tagPath,
      "-filter_complex",
      `[2:a]adelay=${endDelay}:all=1[endtag];[0:a][1:a][endtag]amix=inputs=3:duration=first:dropout_transition=0[out]`,
      "-map", "[out]",
      "-c:a", "libmp3lame",
      "-b:a", "192k",
      outputPath
    ]);

    const output = await fs.promises.readFile(outputPath);

    if (!output.length) {
      throw new Error("The mixed MP3 file is empty.");
    }

    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="lousic-mixed.mp3"'
    );

    res.send(output);

  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message || "Audio mixing failed." });
    }
  } finally {
    if (directory) {
      await fs.promises.rm(directory, { recursive: true, force: true });
    }
  }
});

app.use((error, req, res, next) => {
  res.status(400).json({ error: error.message || "Request failed." });
});

app.listen(PORT, () => {
  console.log(`Lousic audio processor listening on port ${PORT}`);
});

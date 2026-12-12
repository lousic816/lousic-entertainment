(() => {
  "use strict";

  function combine(parts) {
    const length = parts.reduce(
      (total, part) => total + part.length, 0
    );

    const result = new Uint8Array(length);
    let offset = 0;

    for (const part of parts) {
      result.set(part, offset);
      offset += part.length;
    }

    return result;
  }

  function frame(id, data) {
    const result = new Uint8Array(10 + data.length);
    const size = data.length;

    for (let i = 0; i < 4; i++) {
      result[i] = id.charCodeAt(i);
    }

    result[4] = (size >>> 24) & 255;
    result[5] = (size >>> 16) & 255;
    result[6] = (size >>> 8) & 255;
    result[7] = size & 255;

    result.set(data, 10);
    return result;
  }

  function textFrame(id, value) {
    const content = new TextEncoder().encode(String(value || ""));
    const data = new Uint8Array(1 + content.length);

    data[0] = 3;
    data.set(content, 1);

    return frame(id, data);
  }

  function synchsafe(size) {
    return new Uint8Array([
      (size >> 21) & 127,
      (size >> 14) & 127,
      (size >> 7) & 127,
      size & 127
    ]);
  }

  function removeOldId3(bytes) {
    if (
      bytes.length >= 10 &&
      bytes[0] === 73 &&
      bytes[1] === 68 &&
      bytes[2] === 51
    ) {
      const size =
        ((bytes[6] & 127) << 21) |
        ((bytes[7] & 127) << 14) |
        ((bytes[8] & 127) << 7) |
        (bytes[9] & 127);

      return bytes.slice(Math.min(10 + size, bytes.length));
    }

    return bytes;
  }

  async function download(options) {
    const {
      audioUrl,
      coverUrl,
      artist,
      title,
      album,
      audioPath
    } = options;

    if (!audioUrl) {
      throw new Error("Audio file URL is missing.");
    }

    const audioResponse = await fetch(audioUrl);

    if (!audioResponse.ok) {
      throw new Error("Could not retrieve the audio file.");
    }

    const audioBlob = await audioResponse.blob();

    if (!audioBlob.size) {
      throw new Error("The audio file is empty.");
    }

    const extension = (
      String(audioPath || "").split(".").pop() || ""
    ).toLowerCase();

    const isMp3 =
      extension === "mp3" ||
      audioBlob.type === "audio/mpeg";

    const safe = value =>
      String(value || "")
        .replace(/[\\/:*?"<>|]/g, "-")
        .replace(/\s+/g, " ")
        .trim();

    const filename =
      `${safe(artist) || "Unknown Artist"} - ` +
      `${safe(title) || "Untitled"}.` +
      (isMp3 ? "mp3" : extension || "audio");

    let finalBlob = audioBlob;
    let embeddedArtwork = false;

    if (isMp3) {
      const original = new Uint8Array(
        await audioBlob.arrayBuffer()
      );

      const frames = [
        textFrame("TIT2", title),
        textFrame("TPE1", artist),
        textFrame("TALB", album)
      ];

      if (coverUrl) {
        const coverResponse = await fetch(coverUrl);

        if (!coverResponse.ok) {
          throw new Error("Could not retrieve the album artwork.");
        }

        const coverBlob = await coverResponse.blob();
        const coverBytes = new Uint8Array(
          await coverBlob.arrayBuffer()
        );

        const mime = coverBlob.type || "image/jpeg";
        const mimeBytes = new TextEncoder().encode(mime);

        // Correct ID3 APIC layout:
        // encoding, MIME, MIME terminator, picture type,
        // description terminator, image bytes.
        const pictureData = combine([
          new Uint8Array([0]),
          mimeBytes,
          new Uint8Array([0]),
          new Uint8Array([3]),
          new Uint8Array([0]),
          coverBytes
        ]);

        frames.push(frame("APIC", pictureData));
        embeddedArtwork = true;
      }
            const tagFrames = combine(frames);

      const header = combine([
        new Uint8Array([73, 68, 51, 3, 0, 0]),
        synchsafe(tagFrames.length)
      ]);

      const oldAudio = removeOldId3(original);

      finalBlob = new Blob(
        [header, tagFrames, oldAudio],
        { type: "audio/mpeg" }
      );
    }

    const objectUrl = URL.createObjectURL(finalBlob);
    const anchor = document.createElement("a");

    anchor.href = objectUrl;
    anchor.download = filename;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);

    return {
      embeddedArtwork,
      filename
    };
  }

  window.LOUSIC_DOWNLOADS = { download };
})();

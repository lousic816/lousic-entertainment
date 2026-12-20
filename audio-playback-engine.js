/* Lousic Entertainment — single-owner mobile-safe audio controller.
   This replaces the previous controller. It never force-pauses a song
   just because a mobile network is slow or temporarily stalls. */
(() => {
  "use strict";

  if (window.LOUSIC_AUDIO_ENGINE_VERSION === "v2") return;
  window.LOUSIC_AUDIO_ENGINE_VERSION = "v2";

  const AUDIO = "audio.song-audio";
  const BUTTON = ".player-play";
  let activeAudio = null;
  const bufferTimers = new WeakMap();

  const cardFor = audio => audio?.closest(".music-card,.album-track");
  const time = value => {
    if (!Number.isFinite(value) || value < 0) return "0:00";
    return Math.floor(value / 60) + ":" + String(Math.floor(value % 60)).padStart(2, "0");
  };

  function message(audio, text) {
    const card = cardFor(audio);
    if (!card) return;
    const host = card.querySelector(".custom-player") || card;
    let note = host.querySelector(".playback-error");
    if (!note) {
      note = document.createElement("p");
      note.className = "playback-error";
      note.setAttribute("role", "status");
      note.setAttribute("aria-live", "polite");
      host.appendChild(note);
    }
    note.textContent = text;
    note.hidden = false;
  }

  function clearMessage(audio) {
    cardFor(audio)?.querySelector(".playback-error")?.remove();
  }

  function setButton(audio, state) {
    const button = cardFor(audio)?.querySelector(BUTTON);
    if (!button) return;
    button.textContent = state === "playing" ? "Ⅱ" : state === "loading" ? "…" : "▶";
    button.setAttribute("aria-label", state === "playing" ? "Pause song" : state === "loading" ? "Loading song" : "Play song");
    if (state === "loading") button.setAttribute("aria-busy", "true");
    else button.removeAttribute("aria-busy");
  }

  function updateProgress(audio) {
    const card = cardFor(audio);
    if (!card) return;
    const progress = card.querySelector(".player-progress");
    const current = card.querySelector(".current-time");
    const duration = card.querySelector(".total-time");
    if (current) current.textContent = time(audio.currentTime);
    if (duration && Number.isFinite(audio.duration)) duration.textContent = time(audio.duration);
    if (progress && Number.isFinite(audio.duration) && audio.duration > 0) {
      progress.value = String(Math.max(0, Math.min(100, audio.currentTime / audio.duration * 100)));
    }
  }

  function clearBufferTimer(audio) {
    const timer = bufferTimers.get(audio);
    if (timer) clearTimeout(timer);
    bufferTimers.delete(audio);
  }

  function stopOthers(current) {
    document.querySelectorAll(AUDIO).forEach(audio => {
      if (audio !== current && !audio.paused) audio.pause();
    });
    if (activeAudio && activeAudio !== current && !activeAudio.paused) activeAudio.pause();
  }

  function start(audio) {
    if (!(audio instanceof HTMLAudioElement)) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }

    const source = audio.getAttribute("src") || audio.currentSrc;
    if (!source || source === window.location.href) {
      setButton(audio, "idle");
      message(audio, "This release does not have a playable audio file attached yet.");
      return;
    }

    stopOthers(audio);
    activeAudio = audio;
    clearBufferTimer(audio);
    clearMessage(audio);

    // Do not call load() here: doing so immediately before play() can cancel
    // startup on mobile browsers. Let the media element request the source.
    audio.preload = "auto";
    audio.playsInline = true;
    try {
      const speed = Number(localStorage.getItem("lousic-playback-speed") || 1);
      audio.playbackRate = [1, 1.25, 1.5, 1.75, 2].includes(speed) ? speed : 1;
    } catch (_) {
      audio.playbackRate = 1;
    }

    setButton(audio, "loading");
    const timer = setTimeout(() => {
      if (audio.paused || audio.ended || audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return;
      message(audio, "Your song is still buffering. Keep this page open; playback will continue when the connection catches up.");
    }, 9000);
    bufferTimers.set(audio, timer);

    try {
      const request = audio.play();
      if (request && typeof request.catch === "function") {
        request.catch(error => {
          clearBufferTimer(audio);
          setButton(audio, "idle");
          if (audio.error?.code === 2) message(audio, "The audio request failed because of a network problem. Check your connection and retry.");
          else if (audio.error?.code === 3) message(audio, "This audio file could not be decoded. The uploaded file may need to be re-exported.");
          else if (audio.error?.code === 4 || error?.name === "NotSupportedError") message(audio, "This audio format is not supported by this browser. Try an MP3 version.");
          else if (error?.name === "NotAllowedError") message(audio, "Your browser blocked playback. Tap Play again.");
          else if (error?.name === "AbortError") message(audio, "The audio request was interrupted. Tap Play to retry.");
          else message(audio, "The player could not start this song. Check your connection and try again.");
        });
      }
    } catch (error) {
      clearBufferTimer(audio);
      setButton(audio, "idle");
      message(audio, error?.name === "NotSupportedError"
        ? "This audio format is not supported by this browser."
        : "The player could not start this song. Check your connection and try again.");
    }
  }

  // Warm only the song a listener deliberately approaches. This avoids
  // downloading every visible track while reducing the first-play wait.
  const warmedAudio = new WeakSet();

  function warm(audio) {
    if (!(audio instanceof HTMLAudioElement) || warmedAudio.has(audio)) return;
    if (!audio.paused || audio.readyState >= HTMLMediaElement.HAVE_METADATA) return;
    const source = audio.getAttribute("src") || audio.currentSrc;
    if (!source || source === window.location.href) return;

    warmedAudio.add(audio);
    audio.preload = "auto";
    // load() is used only on an explicit song-intent event, never immediately
    // before play(). That keeps the mobile play gesture from being interrupted.
    try { audio.load(); } catch (_) { warmedAudio.delete(audio); }
  }

  function audioFromIntentTarget(target) {
    const button = target?.closest?.(BUTTON);
    const card = button?.closest(".music-card,.album-track") ||
      target?.closest?.(".music-card,.album-track");
    return card?.querySelector(AUDIO) || null;
  }

  document.addEventListener("pointerover", event => {
    if (event.pointerType === "mouse") warm(audioFromIntentTarget(event.target));
  }, true);

  document.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch" || event.pointerType === "pen") {
      warm(audioFromIntentTarget(event.target));
    }
  }, true);

  document.addEventListener("focusin", event => {
    warm(audioFromIntentTarget(event.target));
  }, true);

  document.addEventListener("click", event => {
    const button = event.target.closest?.(BUTTON);
    if (!button) return;
    const card = button.closest(".music-card,.album-track");
    const audio = card?.querySelector(AUDIO);
    if (!audio) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    start(audio);
  }, true);

  document.addEventListener("play", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO)) return;
    stopOthers(audio);
    activeAudio = audio;
  }, true);

  document.addEventListener("playing", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO)) return;
    activeAudio = audio;
    clearBufferTimer(audio);
    clearMessage(audio);
    setButton(audio, "playing");
  }, true);

  document.addEventListener("waiting", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO) || audio.paused) return;
    setButton(audio, "loading");
    clearBufferTimer(audio);
    const timer = setTimeout(() => {
      if (!audio.paused && audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
        message(audio, "Your connection is buffering this song. Playback will resume automatically when enough audio has loaded.");
      }
    }, 9000);
    bufferTimers.set(audio, timer);
  }, true);

  document.addEventListener("stalled", event => {
    const audio = event.target;
    if (audio.matches?.(AUDIO) && !audio.paused) setButton(audio, "loading");
  }, true);

  ["timeupdate", "loadedmetadata", "durationchange", "seeked"].forEach(type => {
    document.addEventListener(type, event => {
      const audio = event.target;
      if (audio.matches?.(AUDIO)) updateProgress(audio);
    }, true);
  });

  document.addEventListener("pause", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO)) return;
    clearBufferTimer(audio);
    setButton(audio, "idle");
    if (activeAudio === audio) activeAudio = null;
  }, true);

  document.addEventListener("ended", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO)) return;
    clearBufferTimer(audio);
    setButton(audio, "idle");
    const progress = cardFor(audio)?.querySelector(".player-progress");
    if (progress) progress.value = "0";
    if (activeAudio === audio) activeAudio = null;
    window.dispatchEvent(new CustomEvent("lousic:song-ended", {
      detail: { id: cardFor(audio)?.dataset.songId || cardFor(audio)?.id?.replace("song-", "") || "" }
    }));
  }, true);

  document.addEventListener("error", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO)) return;
    clearBufferTimer(audio);
    setButton(audio, "idle");
    const code = audio.error?.code;
    message(audio, code === 2
      ? "A network problem stopped this song from loading. Check your connection and retry."
      : code === 3
        ? "The browser could not decode this audio file. The uploaded file may be damaged."
        : code === 4
          ? "This audio format or file address is not supported by your browser."
          : "This song could not be loaded. Please try again.");
    console.error("Lousic audio error:", code, audio.currentSrc || audio.getAttribute("src"));
  }, true);

  document.addEventListener("input", event => {
    const progress = event.target;
    if (!progress.matches?.(".player-progress")) return;
    const card = progress.closest(".music-card,.album-track");
    const audio = card?.querySelector(AUDIO);
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = audio.duration * Number(progress.value) / 100;
    }
  }, true);

  window.LOUSIC_AUDIO_ENGINE_API = {
    getActiveAudio: () => activeAudio,
    retry: audio => { if (audio instanceof HTMLAudioElement) { audio.pause(); start(audio); return true; } return false; }
  };
})();

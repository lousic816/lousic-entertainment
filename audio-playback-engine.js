/* Lousic Entertainment — unified audio playback engine.
   One delegated controller owns every song and album play button. */
(() => {
  "use strict";

  if (window.LOUSIC_AUDIO_ENGINE) return;
  window.LOUSIC_AUDIO_ENGINE = true;

  const AUDIO_SELECTOR = "audio.song-audio";
  const BUTTON_SELECTOR = ".player-play";
  let activeAudio = null;
  const timers = new WeakMap();
  const bufferingTimers = new WeakMap();
  const lastProgress = new WeakMap();

  const formatTime = value => {
    if (!Number.isFinite(value) || value < 0) return "0:00";
    const minutes = Math.floor(value / 60);
    const seconds = Math.floor(value % 60);
    return minutes + ":" + String(seconds).padStart(2, "0");
  };

  function cardFor(audio) {
    return audio.closest(".music-card,.album-track");
  }

  function showMessage(audio, message) {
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
    note.textContent = message;
    note.hidden = false;
  }

  function clearMessage(audio) {
    cardFor(audio)?.querySelector(".playback-error")?.remove();
  }

  function clearBufferingTimer(audio) {
    const timer = bufferingTimers.get(audio);
    if (timer) clearTimeout(timer);
    bufferingTimers.delete(audio);
  }

  function beginBuffering(audio) {
    if (audio.paused || audio.ended) return;
    updateButton(audio, "loading");
    clearBufferingTimer(audio);
    const startedAt = audio.currentTime;
    const timer = setTimeout(() => {
      if (audio.paused || audio.ended || audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return;
      if (audio.currentTime !== startedAt) return;
      showMessage(audio, "Playback is waiting for more audio data. Check your connection, then tap Play to retry.");
      audio.pause();
      updateButton(audio, "idle");
    }, 20000);
    bufferingTimers.set(audio, timer);
  }

  function updateButton(audio, state) {
    const button = cardFor(audio)?.querySelector(BUTTON_SELECTOR);
    if (!button) return;
    if (state === "loading") {
      button.textContent = "…";
      button.setAttribute("aria-label", "Loading song");
      button.setAttribute("aria-busy", "true");
    } else if (state === "playing") {
      button.textContent = "Ⅱ";
      button.setAttribute("aria-label", "Pause song");
      button.removeAttribute("aria-busy");
    } else {
      button.textContent = "▶";
      button.setAttribute("aria-label", "Play song");
      button.removeAttribute("aria-busy");
    }
  }

  function updateProgress(audio) {
    const card = cardFor(audio);
    if (!card) return;
    const progress = card.querySelector(".player-progress");
    const current = card.querySelector(".current-time");
    const duration = card.querySelector(".total-time");
    if (current) current.textContent = formatTime(audio.currentTime);
    if (duration && Number.isFinite(audio.duration)) {
      duration.textContent = formatTime(audio.duration);
    }
    if (progress && Number.isFinite(audio.duration) && audio.duration > 0) {
      progress.value = String(Math.min(100, Math.max(0, audio.currentTime / audio.duration * 100)));
    }
  }

  function errorMessage(audio) {
    const code = audio.error?.code;
    if (code === 1) return "Playback was interrupted. Tap Play to try again.";
    if (code === 2) return "The audio request failed because of a network problem. Check your connection and retry.";
    if (code === 3) return "The browser received the file but could not decode it. The uploaded audio may need to be re-exported as MP3.";
    if (code === 4) return "The browser cannot play this audio source or format. Try an MP3 audio file.";
    return "The song could not start. Please retry, or report this song if the problem continues.";
  }

  function stopOtherAudio(audio) {
    document.querySelectorAll(AUDIO_SELECTOR).forEach(other => {
      if (other !== audio && !other.paused) other.pause();
    });
    if (activeAudio && activeAudio !== audio && !activeAudio.paused) {
      activeAudio.pause();
    }
  }

  async function start(audio) {
    if (!(audio instanceof HTMLAudioElement)) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }

    stopOtherAudio(audio);
    activeAudio = audio;
    clearMessage(audio);

    const source = audio.currentSrc || audio.getAttribute("src");
    if (!source || source === window.location.href) {
      updateButton(audio, "idle");
      showMessage(audio, "This release does not have a valid audio file attached yet.");
      return;
    }

    audio.preload = "auto";
    audio.playsInline = true;
    try {
      const speed = Number(localStorage.getItem("lousic-playback-speed") || 1);
      audio.playbackRate = [1, 1.25, 1.5, 1.75, 2].includes(speed) ? speed : 1;
    } catch (_) {
      audio.playbackRate = 1;
    }

    updateButton(audio, "loading");
    try {
      // Do not call load() here: it can cancel a media request on mobile browsers.
      await audio.play();
      if (!audio.paused && !audio.ended) updateButton(audio, "playing");
      const oldTimer = timers.get(audio);
      if (oldTimer) clearTimeout(oldTimer);
      const timer = setTimeout(() => {
        if (audio.paused || audio.ended || audio.currentTime > 0) return;
        if (audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
          showMessage(audio, "The song is taking too long to load. Check your connection and tap Play to retry.");
          updateButton(audio, "idle");
          audio.pause();
        }
      }, 15000);
      timers.set(audio, timer);
    } catch (error) {
      console.error("Lousic playback start failed:", error, audio.currentSrc || source);
      updateButton(audio, "idle");
      if (audio.error) showMessage(audio, errorMessage(audio));
      else if (error?.name === "NotAllowedError") showMessage(audio, "Your browser blocked playback. Tap Play again.");
      else if (error?.name === "NotSupportedError") showMessage(audio, "This audio file or its address is not supported by your browser.");
      else if (error?.name === "AbortError") showMessage(audio, "The audio request was interrupted. Tap Play to retry.");
      else showMessage(audio, "The player could not start this song. Check your connection and try again.");
    }
  }

  // Capture phase prevents the older per-card handlers from issuing a second play().
  document.addEventListener("click", event => {
    const button = event.target.closest?.(BUTTON_SELECTOR);
    if (!button) return;
    const card = button.closest(".music-card,.album-track");
    const audio = card?.querySelector(AUDIO_SELECTOR);
    if (!audio) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    start(audio);
  }, true);

  document.addEventListener("play", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO_SELECTOR)) return;
    stopOtherAudio(audio);
    activeAudio = audio;
  }, true);

  document.addEventListener("playing", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO_SELECTOR)) return;
    activeAudio = audio;
    clearBufferingTimer(audio);
    lastProgress.set(audio, audio.currentTime);
    updateButton(audio, "playing");
    clearMessage(audio);
  }, true);

  document.addEventListener("waiting", event => {
    const audio = event.target;
    if (audio.matches?.(AUDIO_SELECTOR)) beginBuffering(audio);
  }, true);

  document.addEventListener("stalled", event => {
    const audio = event.target;
    if (audio.matches?.(AUDIO_SELECTOR)) beginBuffering(audio);
  }, true);

  document.addEventListener("canplay", event => {
    const audio = event.target;
    if (audio.matches?.(AUDIO_SELECTOR) && !audio.paused) updateButton(audio, "playing");
  }, true);

  document.addEventListener("timeupdate", event => {
    const audio = event.target;
    if (audio.matches?.(AUDIO_SELECTOR)) {
      updateProgress(audio);
      if (!audio.paused && !audio.ended) {
        lastProgress.set(audio, audio.currentTime);
        if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) clearBufferingTimer(audio);
      }
    }
  }, true);

  document.addEventListener("loadedmetadata", event => {
    const audio = event.target;
    if (audio.matches?.(AUDIO_SELECTOR)) updateProgress(audio);
  }, true);

  document.addEventListener("durationchange", event => {
    const audio = event.target;
    if (audio.matches?.(AUDIO_SELECTOR)) updateProgress(audio);
  }, true);

  document.addEventListener("pause", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO_SELECTOR)) return;
    clearBufferingTimer(audio);
    updateButton(audio, "idle");
    if (activeAudio === audio) activeAudio = null;
  }, true);

  document.addEventListener("ended", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO_SELECTOR)) return;
    updateButton(audio, "idle");
    const card = cardFor(audio);
    const progress = card?.querySelector(".player-progress");
    if (progress) progress.value = "0";
    if (activeAudio === audio) activeAudio = null;
    window.dispatchEvent(new CustomEvent("lousic:song-ended", {
      detail: { id: card?.dataset.songId || card?.id?.replace("song-", "") || "" }
    }));
  }, true);

  document.addEventListener("error", event => {
    const audio = event.target;
    if (!audio.matches?.(AUDIO_SELECTOR)) return;
    clearBufferingTimer(audio);
    updateButton(audio, "idle");
    showMessage(audio, errorMessage(audio));
    console.error("Lousic audio element error:", audio.error?.code, audio.currentSrc);
  }, true);

  document.addEventListener("input", event => {
    const progress = event.target;
    if (!progress.matches?.(".player-progress")) return;
    const audio = cardFor(progress.closest(".music-card,.album-track")?.querySelector(AUDIO_SELECTOR));
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = audio.duration * Number(progress.value) / 100;
    }
  }, true);

  window.LOUSIC_AUDIO_ENGINE_API = {
    getActiveAudio: () => activeAudio,
    retry: audio => audio ? start(audio) : false
  };
})();

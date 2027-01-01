(function (global) {
  const SPEEDS = [1, 1.25, 1.5];
  const state = {
    manifest: { clips: {} },
    unlocked: false,
    currentAudio: null,
    bestHebrewVoice: null,
    basePath: "",
    speedIndex: 0,
    speedUiBound: false
  };

  function assetUrl(path) {
    if (!path) return path;
    if (/^https?:/i.test(path) || path.charAt(0) === "/") return path;
    return state.basePath + path;
  }

  function normalizeLang(lang) {
    return String(lang || "").toLowerCase().replace("_", "-");
  }

  function pickBestHebrewVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    const hebrewVoices = voices.filter(function (v) {
      const lang = normalizeLang(v.lang);
      const name = String(v.name || "").toLowerCase();
      return lang.indexOf("he") === 0 || name.indexOf("hebrew") !== -1 || name.indexOf("carmit") !== -1 || name.indexOf("hila") !== -1 || name.indexOf("avri") !== -1;
    });
    if (!hebrewVoices.length) return null;
    const preferred = ["leda", "neural", "google", "hila", "avri", "carmit", "natural"];
    for (let i = 0; i < preferred.length; i++) {
      const match = hebrewVoices.find(function (v) {
        return String(v.name || "").toLowerCase().indexOf(preferred[i]) !== -1;
      });
      if (match) return match;
    }
    return hebrewVoices.find(function (v) { return normalizeLang(v.lang) === "he-il"; }) || hebrewVoices[0];
  }

  function refreshVoice() {
    state.bestHebrewVoice = pickBestHebrewVoice();
  }

  function stripNikud(text) {
    return String(text || "").replace(/[\u0591-\u05C7]/g, "");
  }

  function currentSpeed() {
    return SPEEDS[state.speedIndex] || 1;
  }

  function speedLabel() {
    return currentSpeed() + "x";
  }

  function refreshSpeedButtons() {
    document.querySelectorAll(".speech-speed-btn").forEach(function (btn) {
      btn.textContent = speedLabel();
    });
  }

  function applyRateToCurrent() {
    if (state.currentAudio) state.currentAudio.playbackRate = currentSpeed();
  }

  function resetRate() {
    state.speedIndex = 0;
    applyRateToCurrent();
    refreshSpeedButtons();
    return currentSpeed();
  }

  function cycleRate() {
    state.speedIndex = (state.speedIndex + 1) % SPEEDS.length;
    applyRateToCurrent();
    refreshSpeedButtons();
    return currentSpeed();
  }

  function bindSpeedUi() {
    refreshSpeedButtons();
    if (state.speedUiBound) return;
    state.speedUiBound = true;
    document.addEventListener("click", function (event) {
      const btn = event.target.closest(".speech-speed-btn");
      if (!btn) return;
      unlock();
      cycleRate();
    });
  }

  function stop() {
    if (state.currentAudio) {
      state.currentAudio.pause();
      state.currentAudio = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function unlock() {
    state.unlocked = true;
    if ("speechSynthesis" in window) {
      const warm = new SpeechSynthesisUtterance(" ");
      warm.volume = 0;
      window.speechSynthesis.speak(warm);
      window.speechSynthesis.cancel();
    }
  }

  async function loadManifest(basePath) {
    state.basePath = basePath || "";
    try {
      const res = await fetch(assetUrl("audio/manifest.json"), { cache: "no-store" });
      if (res.ok) state.manifest = await res.json();
    } catch (err) {
      state.manifest = { clips: {} };
    }
    refreshVoice();
  }

  function clipFor(id) {
    if (!id || !state.manifest || !state.manifest.clips) return null;
    return state.manifest.clips[id] || null;
  }

  function speakBrowser(text) {
    return new Promise(function (resolve) {
      if (!("speechSynthesis" in window) || !text) {
        resolve(false);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(stripNikud(text));
      utterance.lang = "he-IL";
      utterance.rate = 0.9 * currentSpeed();
      utterance.pitch = 1.05;
      if (!state.bestHebrewVoice) refreshVoice();
      if (state.bestHebrewVoice) {
        utterance.voice = state.bestHebrewVoice;
        utterance.lang = state.bestHebrewVoice.lang || "he-IL";
      }
      utterance.onend = function () { resolve(true); };
      utterance.onerror = function () { resolve(false); };
      window.speechSynthesis.speak(utterance);
    });
  }

  function playClip(clip) {
    return new Promise(function (resolve) {
      const audio = new Audio(assetUrl(clip.file));
      audio.playbackRate = currentSpeed();
      state.currentAudio = audio;
      audio.onended = function () {
        state.currentAudio = null;
        resolve(true);
      };
      audio.onerror = function () {
        state.currentAudio = null;
        resolve(false);
      };
      const playPromise = audio.play();
      if (playPromise && playPromise.catch) {
        playPromise.catch(function () { resolve(false); });
      }
    });
  }

  async function speak(id, fallbackText) {
    stop();
    const clip = clipFor(id);
    if (clip && clip.file) {
      const played = await playClip(clip);
      if (played) return "leda";
    }
    await speakBrowser(fallbackText || (clip && clip.speechText) || "");
    return "browser";
  }

  if ("speechSynthesis" in window) {
    refreshVoice();
    window.speechSynthesis.onvoiceschanged = refreshVoice;
    setTimeout(refreshVoice, 400);
  }

  global.LimudSpeech = {
    loadManifest,
    speak,
    stop,
    unlock,
    clipFor,
    currentSpeed,
    speedLabel,
    cycleRate,
    resetRate,
    bindSpeedUi,
    refreshSpeedButtons
  };
})(window);

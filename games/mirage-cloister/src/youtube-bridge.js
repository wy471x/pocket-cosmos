/**
 * Mirage Cloister — YouTube Playables SDK Bridge
 *
 * Loaded immediately after `<script src="https://www.youtube.com/game_api/v1"></script>`
 * in YouTube Playables builds. Adapts `window.ytgame` to the internal game SDK interface:
 *   - ytgame.game.firstFrameReady() / gameReady()
 *   - ytgame.system.isAudioEnabled() / onAudioEnabledChange()
 *   - ytgame.system.onPause() / onResume()
 *   - ytgame.game.loadData() / saveData() (YouTube Cloud Save, < 3 MiB)
 *   - ytgame.engagement.sendScore({ value })
 */
(function initYouTubePlayablesBridge() {
  window.__YOUTUBE_PLAYABLES_BUILD__ = true;
  document.documentElement.classList.add('yt-playables-env');

  const MAX_SAVE_BYTES = 2.5 * 1024 * 1024;
  const audioCallbacks = [];
  const pauseCallbacks = [];

  const telemetry = {
    sdkDetected: false,
    inPlayablesEnv: false,
    firstFrameReadyCalled: false,
    gameReadyCalled: false,
    audioListenersBound: false,
    pauseListenersBound: false,
    lastAudioEnabled: true,
    paused: false,
    lastSavedBytes: 0,
    lastScoreSent: null,
    saveCount: 0,
    loadCount: 0,
  };

  function getYt() {
    return typeof window !== 'undefined' && window.ytgame ? window.ytgame : null;
  }

  function safeIsAudioEnabled() {
    const yt = getYt();
    try {
      if (yt?.system?.isAudioEnabled) {
        return Boolean(yt.system.isAudioEnabled());
      }
    } catch (_) {}
    return true;
  }

  function bindSystemListeners() {
    const yt = getYt();
    telemetry.sdkDetected = Boolean(yt);
    telemetry.inPlayablesEnv = Boolean(yt?.IN_PLAYABLES_ENV);
    telemetry.lastAudioEnabled = safeIsAudioEnabled();

    if (!yt?.system) return;

    if (!telemetry.audioListenersBound && typeof yt.system.onAudioEnabledChange === 'function') {
      telemetry.audioListenersBound = true;
      try {
        yt.system.onAudioEnabledChange((isEnabled) => {
          telemetry.lastAudioEnabled = Boolean(isEnabled);
          for (const cb of audioCallbacks) {
            try {
              cb(telemetry.lastAudioEnabled);
            } catch (_) {}
          }
        });
      } catch (_) {}
    }

    if (!telemetry.pauseListenersBound) {
      telemetry.pauseListenersBound = true;
      try {
        if (typeof yt.system.onPause === 'function') {
          yt.system.onPause(() => {
            telemetry.paused = true;
            for (const cb of pauseCallbacks) {
              try {
                cb(true);
              } catch (_) {}
            }
          });
        }
        if (typeof yt.system.onResume === 'function') {
          yt.system.onResume(() => {
            telemetry.paused = false;
            for (const cb of pauseCallbacks) {
              try {
                cb(false);
              } catch (_) {}
            }
          });
        }
      } catch (_) {}
    }
  }

  window.OpenDesignGameSDK = {
    isYouTubePlayables: true,

    async init() {
      bindSystemListeners();
      return { ok: true, inPlayablesEnv: telemetry.inPlayablesEnv };
    },

    lifecycle: {
      firstFrameReady() {
        if (telemetry.firstFrameReadyCalled) return;
        telemetry.firstFrameReadyCalled = true;
        try {
          getYt()?.game?.firstFrameReady?.();
        } catch (_) {}
      },
      ready() {
        if (telemetry.gameReadyCalled) return;
        telemetry.gameReadyCalled = true;
        try {
          getYt()?.game?.gameReady?.();
        } catch (_) {}
      },
      gameplayStart() {},
      gameplayStop() {},
    },

    platform: {
      isAudioEnabled() {
        return safeIsAudioEnabled();
      },
      onAudioChange(cb) {
        if (typeof cb !== 'function') return;
        audioCallbacks.push(cb);
        bindSystemListeners();
        try {
          cb(safeIsAudioEnabled());
        } catch (_) {}
      },
      onPauseChange(cb) {
        if (typeof cb !== 'function') return;
        pauseCallbacks.push(cb);
        bindSystemListeners();
      },
      async getLanguage() {
        try {
          const lang = await getYt()?.system?.getLanguage?.();
          return lang || 'en';
        } catch (_) {
          return 'en';
        }
      },
    },

    engagement: {
      async sendScore(value) {
        const numeric = Math.max(0, Math.round(Number(value) || 0));
        telemetry.lastScoreSent = numeric;
        try {
          await getYt()?.engagement?.sendScore?.({ value: numeric });
        } catch (_) {}
      },
    },

    storage: {
      async getJson(key, fallback = null) {
        telemetry.loadCount += 1;
        const yt = getYt();
        if (yt?.game?.loadData) {
          try {
            const raw = await yt.game.loadData();
            if (typeof raw === 'string' && raw.trim().length > 0) {
              const parsed = JSON.parse(raw);
              if (parsed && typeof parsed === 'object') {
                return key && Object.prototype.hasOwnProperty.call(parsed, key)
                  ? parsed[key]
                  : parsed;
              }
            }
          } catch (_) {}
          // Inside real YouTube Playables sandbox, rely exclusively on ytgame cloud save
          if (yt.IN_PLAYABLES_ENV) return fallback;
        }
        try {
          const local = window.localStorage?.getItem(key);
          if (local) return JSON.parse(local);
        } catch (_) {}
        return fallback;
      },

      async setJson(key, value) {
        telemetry.saveCount += 1;
        const payload = JSON.stringify(value);
        const bytes = new Blob([payload]).size;
        if (bytes > MAX_SAVE_BYTES) return false;
        telemetry.lastSavedBytes = bytes;

        const yt = getYt();
        if (yt?.game?.saveData) {
          try {
            await yt.game.saveData(payload);
            return true;
          } catch (_) {
            if (yt.IN_PLAYABLES_ENV) return false;
          }
        }
        try {
          window.localStorage?.setItem(key, payload);
          return true;
        } catch (_) {
          return false;
        }
      },
    },
  };

  window.__ytBridge = {
    getReport() {
      return { ...telemetry };
    },
  };
})();

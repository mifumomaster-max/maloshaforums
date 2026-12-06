const MCHART_SOUND_MUTED_KEY = 'malosha_mchart_sound_muted';

export interface ConfiguredNotificationSound {
  soundUrl: string;
  soundName: string;
}

let sharedAudioCtx: AudioContext | null = null;
let sharedCompressor: DynamicsCompressorNode | null = null;
let audioUnlockedOnce = false;
let lastPlayedAtMs = 0;
let pendingChimeOnUnlock = false;
let unlockInitialized = false;
let configuredSound: ConfiguredNotificationSound = {
  soundUrl: '',
  soundName: '',
};
let customAudioEl: HTMLAudioElement | null = null;
let customAudioSrc = '';

const SOUND_THROTTLE_MS = 280;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctx();
      sharedCompressor = sharedAudioCtx.createDynamicsCompressor();
      sharedCompressor.threshold.setValueAtTime(-14, sharedAudioCtx.currentTime);
      sharedCompressor.knee.setValueAtTime(12, sharedAudioCtx.currentTime);
      sharedCompressor.ratio.setValueAtTime(8, sharedAudioCtx.currentTime);
      sharedCompressor.attack.setValueAtTime(0.003, sharedAudioCtx.currentTime);
      sharedCompressor.release.setValueAtTime(0.15, sharedAudioCtx.currentTime);
      sharedCompressor.connect(sharedAudioCtx.destination);
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

function getOutputNode(ctx: AudioContext): AudioNode {
  if (sharedCompressor && sharedCompressor.context === ctx) {
    return sharedCompressor;
  }
  return ctx.destination;
}

function unlockSilentWebAudioBuffer(ctx: AudioContext): void {
  if (audioUnlockedOnce) return;
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    audioUnlockedOnce = true;
  } catch {
    // Retry on next gesture
  }
}

export function setConfiguredNotificationSound(config: {
  soundUrl?: string;
  soundName?: string;
}): void {
  const cleanUrl =
    typeof config.soundUrl === 'string' && config.soundUrl.startsWith('https://')
      ? config.soundUrl.trim()
      : '';
  const cleanName = typeof config.soundName === 'string' ? config.soundName.trim() : '';
  configuredSound = {
    soundUrl: cleanUrl,
    soundName: cleanName,
  };

  if (typeof Audio !== 'undefined' && cleanUrl) {
    if (!customAudioEl) {
      customAudioEl = new Audio();
      customAudioEl.preload = 'auto';
      customAudioEl.volume = 1.0;
    }
    if (customAudioSrc !== cleanUrl) {
      customAudioSrc = cleanUrl;
      customAudioEl.src = cleanUrl;
      try {
        customAudioEl.load();
      } catch {
        // Ignore preload error
      }
    }
  } else if (!cleanUrl && customAudioEl) {
    try {
      customAudioEl.pause();
      customAudioEl.removeAttribute('src');
    } catch {
      // Ignore cleanup error
    }
    customAudioSrc = '';
  }
}

export function getConfiguredNotificationSound(): ConfiguredNotificationSound {
  return { ...configuredSound };
}

export function isChatSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MCHART_SOUND_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setChatSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  if (muted) {
    pendingChimeOnUnlock = false;
  }
  try {
    window.localStorage.setItem(MCHART_SOUND_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage failures
  }
}

function scheduleDefaultChimeNotes(ctx: AudioContext): boolean {
  try {
    const start = ctx.currentTime + 0.01;
    const output = getOutputNode(ctx);

    const notes = [
      { freq: 1174.66, offset: 0, duration: 0.14, peakGain: 0.78 },
      { freq: 1567.98, offset: 0.09, duration: 0.16, peakGain: 0.85 },
      { freq: 2093.0, offset: 0.19, duration: 0.28, peakGain: 0.92 },
    ];

    for (const note of notes) {
      const oscMain = ctx.createOscillator();
      const oscHarmonic = ctx.createOscillator();
      const gainMain = ctx.createGain();
      const gainHarmonic = ctx.createGain();

      oscMain.type = 'triangle';
      oscMain.frequency.setValueAtTime(note.freq, start + note.offset);

      oscHarmonic.type = 'sine';
      oscHarmonic.frequency.setValueAtTime(note.freq * 1.5, start + note.offset);

      gainMain.gain.setValueAtTime(0.0001, start + note.offset);
      gainMain.gain.exponentialRampToValueAtTime(note.peakGain, start + note.offset + 0.014);
      gainMain.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.duration);

      gainHarmonic.gain.setValueAtTime(0.0001, start + note.offset);
      gainHarmonic.gain.exponentialRampToValueAtTime(
        note.peakGain * 0.34,
        start + note.offset + 0.014
      );
      gainHarmonic.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.duration);

      oscMain.connect(gainMain);
      gainMain.connect(output);

      oscHarmonic.connect(gainHarmonic);
      gainHarmonic.connect(output);

      oscMain.start(start + note.offset);
      oscMain.stop(start + note.offset + note.duration + 0.025);
      oscHarmonic.start(start + note.offset);
      oscHarmonic.stop(start + note.offset + note.duration + 0.025);
    }

    lastPlayedAtMs = Date.now();
    pendingChimeOnUnlock = false;
    return true;
  } catch {
    return false;
  }
}

function playLoudDefaultChime(force = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'running') {
    scheduleDefaultChimeNotes(ctx);
    return;
  }

  // Queue chime in case browser autoplay suspends AudioContext until next gesture
  if (!force) {
    pendingChimeOnUnlock = true;
  }

  void ctx
    .resume()
    .then(() => {
      if (ctx.state === 'running') {
        scheduleDefaultChimeNotes(ctx);
      } else {
        pendingChimeOnUnlock = true;
      }
    })
    .catch(() => {
      pendingChimeOnUnlock = true;
    });
}

export function initChatAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockInitialized) return;
  unlockInitialized = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => {
            unlockSilentWebAudioBuffer(ctx);
            if (pendingChimeOnUnlock && !isChatSoundMuted()) {
              pendingChimeOnUnlock = false;
              playIncomingMessageSound(true);
            }
          })
          .catch(() => {});
      } else if (ctx.state === 'running') {
        unlockSilentWebAudioBuffer(ctx);
        if (pendingChimeOnUnlock && !isChatSoundMuted()) {
          pendingChimeOnUnlock = false;
          playIncomingMessageSound(true);
        }
      }
    }

    if (configuredSound.soundUrl && customAudioEl && customAudioEl.readyState === 0) {
      try {
        customAudioEl.load();
      } catch {
        // Ignore preload error
      }
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
  window.addEventListener('touchstart', unlock, { passive: true, capture: true });
  window.addEventListener('touchend', unlock, { passive: true, capture: true });
  window.addEventListener('click', unlock, { passive: true, capture: true });
  window.addEventListener('keydown', unlock, { passive: true, capture: true });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        unlock();
      }
    });
  }
}

export function playIncomingMessageSound(force = false): void {
  if (!force && isChatSoundMuted()) return;

  const now = Date.now();
  if (!force && now - lastPlayedAtMs < SOUND_THROTTLE_MS) return;

  if (configuredSound.soundUrl && typeof Audio !== 'undefined') {
    try {
      if (!customAudioEl) {
        customAudioEl = new Audio(configuredSound.soundUrl);
        customAudioEl.preload = 'auto';
        customAudioSrc = configuredSound.soundUrl;
      } else if (customAudioSrc !== configuredSound.soundUrl) {
        customAudioEl.src = configuredSound.soundUrl;
        customAudioSrc = configuredSound.soundUrl;
      }
      customAudioEl.volume = 1.0;
      if (!customAudioEl.paused) {
        customAudioEl.pause();
      }
      customAudioEl.currentTime = 0;

      let settled = false;
      const fallbackTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          playLoudDefaultChime(force);
        }
      }, 750);

      const playPromise = customAudioEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            if (!settled) {
              settled = true;
              window.clearTimeout(fallbackTimer);
              lastPlayedAtMs = Date.now();
              pendingChimeOnUnlock = false;
            }
          })
          .catch(() => {
            if (!settled) {
              settled = true;
              window.clearTimeout(fallbackTimer);
              playLoudDefaultChime(force);
            }
          });
      } else {
        settled = true;
        window.clearTimeout(fallbackTimer);
        lastPlayedAtMs = Date.now();
        pendingChimeOnUnlock = false;
      }
      return;
    } catch {
      playLoudDefaultChime(force);
      return;
    }
  }

  playLoudDefaultChime(force);
}

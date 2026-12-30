import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  buildPublicTtsChunkUrlPairs,
  detectSpokenLanguageClient,
  prepareSpeechTextClient,
  splitSpeechSegmentsClient,
  synthesizeMaloshaSpeechDetailed,
} from '../services/maloshaAiService';

export type MaloshaVoiceEngine =
  | 'gemini-neural'
  | 'cloud-fallback'
  | 'device-fallback'
  | null;

interface UseMaloshaSpeechOptions {
  user?: User | null;
  defaultLang?: 'sw' | 'en';
  onError?: (message: string) => void;
  onFallbackNotice?: (
    message: string,
    details: {
      from: 'gemini-neural';
      to: 'cloud-fallback' | 'device-fallback';
      reason: string;
    }
  ) => void;
}

interface CachedSpeechEntry {
  urls: string[];
  engine: 'gemini-neural' | 'cloud-fallback';
}

const MAX_SPEECH_CACHE_ENTRIES = 20;
const NEURAL_CHUNK_MAX_CHARS = 460;
const NEURAL_MAX_CHUNKS = 28;
const SILENT_PRIMER_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

const FEMALE_VOICE_HINTS =
  /rehema|amani|asha|amina|zuri|hawa|neema|female|woman|kike|sfb|sfc|sonia|libby|maisie|jenny|aria|clara|samantha|victoria|karen|serena|hazel|susan|zira|fiona|moira|tessa|ava|allison|emma|amy|salli|kimberly|joanna|google uk english female/i;

const MALE_VOICE_HINTS =
  /\bmale\b|kiume|\bman\b|daudi|rafiki|sfd|sfa|daniel|ryan|george|oliver|arthur|thomas|mark|david|guy|christopher|eric|roger|steffan|brian|matthew|joey|justin|andrew|alex|fred|bruce/i;

// Global coordinator so concurrent useMaloshaSpeech instances never overlap audio.
let activeGlobalStopFn: (() => void) | null = null;

function revokeBlobUrls(urls: string[]): void {
  for (const url of urls) {
    if (!url || !url.startsWith('blob:')) continue;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke error
    }
  }
}

function scoreDeviceVoice(v: SpeechSynthesisVoice, targetLang: 'sw' | 'en'): number {
  const langLower = (v.lang || '').toLowerCase();
  const nameLower = (v.name || '').toLowerCase();

  if (targetLang === 'sw') {
    const isSwahili =
      langLower.startsWith('sw-tz') ||
      langLower.startsWith('sw-ke') ||
      langLower.startsWith('sw') ||
      /swahili|kiswahili|tanzania|kenya|rehema|daudi|rafiki/i.test(nameLower);
    if (!isSwahili) return -1;

    let score = 10;
    if (langLower.startsWith('sw-tz')) score += 60;
    else if (langLower.startsWith('sw-ke')) score += 35;
    if (/tanzania/i.test(nameLower)) score += 30;
    if (/google|natural|neural|online|enhanced/i.test(nameLower)) score += 20;
    if (FEMALE_VOICE_HINTS.test(nameLower)) score += 140;
    if (MALE_VOICE_HINTS.test(nameLower)) score -= 110;
    return score;
  }

  const isEnglish = langLower.startsWith('en');
  if (!isEnglish) return -1;

  let score = 10;
  if (langLower.startsWith('en-gb')) score += 35;
  else if (langLower.startsWith('en-us')) score += 25;
  if (/google|natural|neural|online|enhanced/i.test(nameLower)) score += 20;
  if (FEMALE_VOICE_HINTS.test(nameLower)) score += 150;
  if (MALE_VOICE_HINTS.test(nameLower)) score -= 140;
  return score;
}

function isVerifiedFemaleDeviceVoice(
  v: SpeechSynthesisVoice,
  targetLang: 'sw' | 'en'
): boolean {
  const langLower = (v.lang || '').toLowerCase();
  const nameLower = (v.name || '').toLowerCase();
  if (MALE_VOICE_HINTS.test(nameLower)) return false;
  if (targetLang === 'sw') {
    return (
      langLower.startsWith('sw-tz') ||
      langLower.startsWith('sw-ke') ||
      langLower.startsWith('sw') ||
      /swahili|kiswahili|tanzania|rehema|amani|asha|amina|zuri|hawa|neema/i.test(nameLower)
    );
  }
  if (!FEMALE_VOICE_HINTS.test(nameLower)) return false;
  return langLower.startsWith('en');
}

function pickBestDeviceVoice(targetLang: 'sw' | 'en'): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const s = scoreDeviceVoice(v, targetLang);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return bestScore >= 0 ? best : null;
}

export function useMaloshaSpeech({
  user = null,
  defaultLang = 'sw',
  onError,
  onFallbackNotice,
}: UseMaloshaSpeechOptions = {}) {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [pausedId, setPausedId] = useState<string | null>(null);
  const [loadingSpeakId, setLoadingSpeakId] = useState<string | null>(null);
  const [voiceEngine, setVoiceEngine] = useState<MaloshaVoiceEngine>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);

  const sessionRef = useRef<number>(0);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const sharedAudioRef = useRef<HTMLAudioElement | null>(null);
  const hiddenFrameRef = useRef<HTMLIFrameElement | null>(null);
  const blobCacheRef = useRef<Map<string, CachedSpeechEntry>>(new Map());
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechKeepAliveRef = useRef<number | null>(null);
  const isPausedRef = useRef<boolean>(false);
  const activeEngineModeRef = useRef<'html-audio' | 'web-speech' | null>(null);
  const speakingIdRef = useRef<string | null>(null);
  const loadingSpeakIdRef = useRef<string | null>(null);
  const onErrorRef = useRef(onError);
  const onFallbackNoticeRef = useRef(onFallbackNotice);

  onErrorRef.current = onError;
  onFallbackNoticeRef.current = onFallbackNotice;
  speakingIdRef.current = speakingId;
  loadingSpeakIdRef.current = loadingSpeakId;

  const ensureHiddenFrame = useCallback((): HTMLIFrameElement | null => {
    if (typeof document === 'undefined') return null;
    if (hiddenFrameRef.current && document.body.contains(hiddenFrameRef.current)) {
      return hiddenFrameRef.current;
    }
    const iframe = document.createElement('iframe');
    iframe.title = 'Malosha Audio Engine';
    iframe.setAttribute('allow', 'autoplay');
    iframe.setAttribute('referrerpolicy', 'no-referrer');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '-9999px';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0.001';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';
    iframe.src = 'about:blank';
    document.body.appendChild(iframe);
    try {
      const doc = iframe.contentDocument;
      if (doc) {
        doc.open();
        doc.write(
          '<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"></head><body></body></html>'
        );
        doc.close();
      }
    } catch {
      // Ignore document write errors
    }
    hiddenFrameRef.current = iframe;
    return iframe;
  }, []);

  const clearSpeechKeepAlive = useCallback(() => {
    if (speechKeepAliveRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(speechKeepAliveRef.current);
      speechKeepAliveRef.current = null;
    }
    activeUtteranceRef.current = null;
  }, []);

  const stopSpeaking = useCallback(() => {
    sessionRef.current += 1;
    isPausedRef.current = false;
    activeEngineModeRef.current = null;

    if (abortControllerRef.current) {
      try {
        abortControllerRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      abortControllerRef.current = null;
    }

    clearSpeechKeepAlive();

    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.onended = null;
        activeAudioRef.current.onerror = null;
        activeAudioRef.current.onplaying = null;
        activeAudioRef.current.removeAttribute('src');
        activeAudioRef.current.load();
      } catch {
        // Ignore cleanup errors
      }
      activeAudioRef.current = null;
    }

    if (sharedAudioRef.current && sharedAudioRef.current !== activeAudioRef.current) {
      try {
        sharedAudioRef.current.pause();
        sharedAudioRef.current.muted = false;
      } catch {
        // Ignore primer cleanup errors
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }

    setSpeakingId(null);
    setPausedId(null);
    setLoadingSpeakId(null);
    setVoiceEngine(null);
  }, [clearSpeechKeepAlive]);

  const pauseSpeaking = useCallback(() => {
    if (!speakingIdRef.current || isPausedRef.current) return;
    if (activeEngineModeRef.current === 'html-audio' && activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        isPausedRef.current = true;
        setPausedId(speakingIdRef.current);
      } catch {
        // Ignore pause error
      }
      return;
    }
    if (
      activeEngineModeRef.current === 'web-speech' &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        window.speechSynthesis.pause();
        isPausedRef.current = true;
        setPausedId(speakingIdRef.current);
      } catch {
        // Ignore synthesis pause error
      }
    }
  }, []);

  const resumeSpeaking = useCallback(() => {
    if (!speakingIdRef.current || !isPausedRef.current) return;
    if (activeEngineModeRef.current === 'html-audio' && activeAudioRef.current) {
      try {
        const p = activeAudioRef.current.play();
        isPausedRef.current = false;
        setPausedId(null);
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            stopSpeaking();
          });
        }
      } catch {
        stopSpeaking();
      }
      return;
    }
    if (
      activeEngineModeRef.current === 'web-speech' &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        isPausedRef.current = false;
        setPausedId(null);
        window.speechSynthesis.resume();
      } catch {
        stopSpeaking();
      }
    }
  }, [stopSpeaking]);

  const togglePauseResume = useCallback(
    (itemId?: string) => {
      if (itemId && speakingIdRef.current !== itemId) return;
      if (isPausedRef.current) {
        resumeSpeaking();
      } else {
        pauseSpeaking();
      }
    },
    [pauseSpeaking, resumeSpeaking]
  );

  useEffect(() => {
    ensureHiddenFrame();
    const cacheMap = blobCacheRef.current;
    return () => {
      if (activeGlobalStopFn === stopSpeaking) {
        activeGlobalStopFn = null;
      }
      stopSpeaking();
      cacheMap.forEach((entry) => revokeBlobUrls(entry.urls));
      cacheMap.clear();
      if (hiddenFrameRef.current && hiddenFrameRef.current.parentNode) {
        try {
          hiddenFrameRef.current.parentNode.removeChild(hiddenFrameRef.current);
        } catch {
          // Ignore detach error
        }
        hiddenFrameRef.current = null;
      }
    };
  }, [ensureHiddenFrame, stopSpeaking]);

  const toggleSpeak = useCallback(
    async (
      itemId: string,
      rawText: string,
      preferredLang: 'sw' | 'en' | 'auto' = 'auto'
    ): Promise<void> => {
      if (speakingIdRef.current === itemId || loadingSpeakIdRef.current === itemId) {
        stopSpeaking();
        return;
      }

      if (activeGlobalStopFn && activeGlobalStopFn !== stopSpeaking) {
        try {
          activeGlobalStopFn();
        } catch {
          // Ignore previous instance stop errors
        }
      }
      stopSpeaking();
      activeGlobalStopFn = stopSpeaking;

      const sessionId = sessionRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const trimmedInput = (rawText || '').trim();
      if (!trimmedInput) return;

      const preCleaned = prepareSpeechTextClient(trimmedInput, defaultLang).slice(0, 12000);
      if (!preCleaned) return;

      const detectedLang: 'sw' | 'en' =
        preferredLang === 'en'
          ? 'en'
          : preferredLang === 'sw'
            ? 'sw'
            : detectSpokenLanguageClient(preCleaned, defaultLang);

      const spokenText = prepareSpeechTextClient(trimmedInput, detectedLang).slice(0, 12000);
      if (!spokenText) return;

      // Synchronously prime the shared HTMLAudioElement during the user click stack
      // so mobile Chrome/Safari retain autoplay activation across async Tier 1 requests.
      const primeSharedAudioElementSync = () => {
        if (typeof window === 'undefined') return;
        try {
          if (!sharedAudioRef.current) {
            sharedAudioRef.current = new Audio();
          }
          const el = sharedAudioRef.current;
          el.setAttribute('playsinline', '');
          el.preload = 'auto';
          el.muted = true;
          el.src = SILENT_PRIMER_WAV_DATA_URI;
          const p = el.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (sessionRef.current === sessionId && activeAudioRef.current !== el) {
                el.pause();
                el.currentTime = 0;
              }
              el.muted = false;
            }).catch(() => {
              el.muted = false;
            });
          } else {
            el.pause();
            el.muted = false;
          }
        } catch {
          if (sharedAudioRef.current) {
            sharedAudioRef.current.muted = false;
          }
        }
      };

      primeSharedAudioElementSync();

      const frameEl = ensureHiddenFrame();
      setFallbackReason(null);
      setLoadingSpeakId(itemId);

      const getMainNoReferrerPlayer = (): HTMLAudioElement => {
        if (!sharedAudioRef.current) {
          sharedAudioRef.current = new Audio();
        }
        (sharedAudioRef.current as HTMLAudioElement & { referrerPolicy?: string }).referrerPolicy =
          'no-referrer';
        sharedAudioRef.current.setAttribute('referrerpolicy', 'no-referrer');
        sharedAudioRef.current.setAttribute('playsinline', '');
        sharedAudioRef.current.preload = 'auto';
        sharedAudioRef.current.muted = false;
        sharedAudioRef.current.volume = 1;
        return sharedAudioRef.current;
      };

      const getIframeNoReferrerPlayer = (): HTMLAudioElement => {
        try {
          const doc = frameEl?.contentDocument;
          if (doc && doc.body) {
            let meta = doc.head?.querySelector('meta[name="referrer"]');
            if (!meta && doc.head) {
              meta = doc.createElement('meta');
              meta.setAttribute('name', 'referrer');
              meta.setAttribute('content', 'no-referrer');
              doc.head.appendChild(meta);
            }
            let el = doc.getElementById('malosha-shared-tts-audio') as HTMLAudioElement | null;
            if (!el) {
              el = doc.createElement('audio');
              el.id = 'malosha-shared-tts-audio';
              el.preload = 'auto';
              (el as HTMLAudioElement & { referrerPolicy?: string }).referrerPolicy = 'no-referrer';
              el.setAttribute('playsinline', '');
              el.setAttribute('referrerpolicy', 'no-referrer');
              doc.body.appendChild(el);
            }
            el.muted = false;
            el.volume = 1;
            return el;
          }
        } catch {
          // Fallback to main window audio element
        }
        return getMainNoReferrerPlayer();
      };

      const getStandardPlayer = (): HTMLAudioElement => {
        if (!sharedAudioRef.current) {
          sharedAudioRef.current = new Audio();
        }
        sharedAudioRef.current.removeAttribute('referrerpolicy');
        sharedAudioRef.current.setAttribute('playsinline', '');
        sharedAudioRef.current.preload = 'auto';
        sharedAudioRef.current.muted = false;
        sharedAudioRef.current.volume = 1;
        return sharedAudioRef.current;
      };

      const base64ToBlobUrl = (base64: string, mimeType: string): string => {
        const binStr = window.atob(base64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i += 1) {
          bytes[i] = binStr.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
        return URL.createObjectURL(blob);
      };

      const storeCacheEntry = (key: string, entry: CachedSpeechEntry) => {
        const cache = blobCacheRef.current;
        const existing = cache.get(key);
        if (existing) {
          revokeBlobUrls(existing.urls);
          cache.delete(key);
        }
        while (cache.size >= MAX_SPEECH_CACHE_ENTRIES) {
          const oldestKey = cache.keys().next().value;
          if (!oldestKey) break;
          const oldest = cache.get(oldestKey);
          if (oldest) revokeBlobUrls(oldest.urls);
          cache.delete(oldestKey);
        }
        cache.set(key, entry);
      };

      const playSingleUrl = (
        url: string,
        playerMode: 'standard' | 'main_no_referrer' | 'iframe_no_referrer',
        engineLabel: Exclude<MaloshaVoiceEngine, null>,
        onFirstStart?: () => void
      ): Promise<boolean> =>
        new Promise<boolean>((resolve) => {
          if (sessionRef.current !== sessionId || controller.signal.aborted) {
            resolve(false);
            return;
          }
          const audio =
            playerMode === 'main_no_referrer'
              ? getMainNoReferrerPlayer()
              : playerMode === 'iframe_no_referrer'
                ? getIframeNoReferrerPlayer()
                : getStandardPlayer();
          activeAudioRef.current = audio;
          activeEngineModeRef.current = 'html-audio';

          let settled = false;
          let started = false;
          let startTimer: number | null = null;

          const clearTimer = () => {
            if (startTimer !== null) {
              window.clearTimeout(startTimer);
              startTimer = null;
            }
          };

          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            clearTimer();
            audio.onended = null;
            audio.onerror = null;
            audio.onplaying = null;
            resolve(ok);
          };

          startTimer = window.setTimeout(() => {
            if (!started && !isPausedRef.current && audio.paused) {
              finish(false);
            }
          }, 14000);

          audio.onplaying = () => {
            started = true;
            clearTimer();
            if (sessionRef.current === sessionId) {
              isPausedRef.current = false;
              setPausedId(null);
              setLoadingSpeakId(null);
              setSpeakingId(itemId);
              setVoiceEngine(engineLabel);
              onFirstStart?.();
            }
          };
          audio.onended = () => finish(true);
          audio.onerror = () => finish(false);

          try {
            audio.muted = false;
            audio.volume = 1;
            audio.defaultPlaybackRate = 1;
            audio.playbackRate = 1;
            audio.src = url;
            const p = audio.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                started = true;
                clearTimer();
                if (sessionRef.current === sessionId) {
                  isPausedRef.current = false;
                  setPausedId(null);
                  setLoadingSpeakId(null);
                  setSpeakingId(itemId);
                  setVoiceEngine(engineLabel);
                  onFirstStart?.();
                }
              }).catch(() => finish(false));
            }
          } catch {
            finish(false);
          }
        });

      const playUrlSequence = async (
        urls: string[],
        playerMode: 'standard' | 'main_no_referrer' | 'iframe_no_referrer',
        engineLabel: Exclude<MaloshaVoiceEngine, null>
      ): Promise<{ playedAny: boolean; completedAll: boolean }> => {
        if (!urls.length) return { playedAny: false, completedAll: false };
        let playedAny = false;
        for (let i = 0; i < urls.length; i += 1) {
          if (sessionRef.current !== sessionId || controller.signal.aborted) {
            return { playedAny, completedAll: false };
          }
          let ok = await playSingleUrl(urls[i], playerMode, engineLabel, () => {
            playedAny = true;
          });
          if (!ok && sessionRef.current === sessionId && !controller.signal.aborted) {
            await new Promise((r) => window.setTimeout(r, 250));
            if (sessionRef.current === sessionId && !controller.signal.aborted) {
              ok = await playSingleUrl(urls[i], playerMode, engineLabel, () => {
                playedAny = true;
              });
            }
          }
          if (!ok) {
            return { playedAny, completedAll: false };
          }
        }
        return { playedAny, completedAll: true };
      };

      const playPublicChunkPairs = async (
        pairs: string[][]
      ): Promise<{ playedAny: boolean; completedAll: boolean }> => {
        if (!pairs.length) return { playedAny: false, completedAll: false };
        let playedAny = false;
        for (let i = 0; i < pairs.length; i += 1) {
          if (sessionRef.current !== sessionId || controller.signal.aborted) {
            return { playedAny, completedAll: false };
          }
          const variants = pairs[i];
          let chunkOk = false;
          for (const url of variants) {
            if (sessionRef.current !== sessionId || controller.signal.aborted) break;
            chunkOk = await playSingleUrl(url, 'main_no_referrer', 'cloud-fallback', () => {
              playedAny = true;
            });
            if (chunkOk) break;
          }
          if (!chunkOk && sessionRef.current === sessionId && !controller.signal.aborted) {
            for (const url of variants) {
              if (sessionRef.current !== sessionId || controller.signal.aborted) break;
              chunkOk = await playSingleUrl(url, 'iframe_no_referrer', 'cloud-fallback', () => {
                playedAny = true;
              });
              if (chunkOk) break;
            }
          }
          if (!chunkOk) {
            return { playedAny, completedAll: false };
          }
        }
        return { playedAny, completedAll: true };
      };

      const waitForDeviceVoice = async (): Promise<SpeechSynthesisVoice | null> => {
        const immediate = pickBestDeviceVoice(detectedLang);
        if (immediate) return immediate;
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
        if (window.speechSynthesis.getVoices().length > 0) {
          return pickBestDeviceVoice(detectedLang);
        }
        return new Promise<SpeechSynthesisVoice | null>((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            window.clearTimeout(timer);
            resolve(pickBestDeviceVoice(detectedLang));
          };
          const timer = window.setTimeout(finish, 900);
          window.speechSynthesis.addEventListener?.('voiceschanged', finish, { once: true });
        });
      };

      const playChunkedWebSpeech = (preferred: SpeechSynthesisVoice): Promise<boolean> =>
        new Promise<boolean>((resolvePlayback) => {
          if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
            resolvePlayback(false);
            return;
          }
          const chunks = splitSpeechSegmentsClient(spokenText, 130);
          if (!chunks.length) {
            resolvePlayback(false);
            return;
          }

          activeEngineModeRef.current = 'web-speech';
          let settled = false;
          let startedAny = false;
          let idx = 0;

          const finishPlayback = (ok: boolean) => {
            if (settled) return;
            settled = true;
            clearSpeechKeepAlive();
            if (sessionRef.current === sessionId) {
              isPausedRef.current = false;
              setPausedId(null);
              setLoadingSpeakId((cur) => (cur === itemId ? null : cur));
              setSpeakingId((cur) => (cur === itemId ? null : cur));
            }
            resolvePlayback(ok);
          };

          try {
            window.speechSynthesis.cancel();
            window.speechSynthesis.resume?.();

            // Chromium keep-alive prevents long articles from stalling after ~15s
            // while respecting explicit user pause state.
            speechKeepAliveRef.current = window.setInterval(() => {
              if (sessionRef.current !== sessionId || controller.signal.aborted) {
                clearSpeechKeepAlive();
                return;
              }
              if (isPausedRef.current) return;
              try {
                if (window.speechSynthesis.paused) {
                  window.speechSynthesis.resume();
                }
              } catch {
                // ignore resume error
              }
            }, 3500);

            const speakNext = () => {
              if (sessionRef.current !== sessionId || controller.signal.aborted || settled) {
                finishPlayback(startedAny);
                return;
              }
              if (idx >= chunks.length) {
                finishPlayback(true);
                return;
              }

              const chunkText = chunks[idx];
              idx += 1;
              const utterance = new SpeechSynthesisUtterance(chunkText);
              activeUtteranceRef.current = utterance;
              utterance.voice = preferred;
              utterance.lang = preferred.lang || (detectedLang === 'sw' ? 'sw-TZ' : 'en-GB');
              utterance.rate = 0.96;

              let chunkDone = false;
              let chunkSafetyTimer: number | null = null;
              const clearChunkTimers = () => {
                window.clearTimeout(startWatchdog);
                if (chunkSafetyTimer !== null) {
                  window.clearTimeout(chunkSafetyTimer);
                  chunkSafetyTimer = null;
                }
              };
              const startWatchdog = window.setTimeout(() => {
                if (!startedAny && !chunkDone && sessionRef.current === sessionId) {
                  chunkDone = true;
                  clearChunkTimers();
                  try {
                    window.speechSynthesis.cancel();
                  } catch {
                    // ignore
                  }
                  finishPlayback(false);
                }
              }, 2400);

              utterance.onstart = () => {
                startedAny = true;
                window.clearTimeout(startWatchdog);
                if (chunkSafetyTimer !== null) window.clearTimeout(chunkSafetyTimer);
                chunkSafetyTimer = window.setTimeout(() => {
                  if (!chunkDone && !isPausedRef.current && sessionRef.current === sessionId) {
                    chunkDone = true;
                    speakNext();
                  }
                }, 22000);
                if (sessionRef.current === sessionId) {
                  setLoadingSpeakId(null);
                  setSpeakingId(itemId);
                  setVoiceEngine('device-fallback');
                }
              };
              utterance.onend = () => {
                if (chunkDone) return;
                chunkDone = true;
                clearChunkTimers();
                if (sessionRef.current === sessionId && !controller.signal.aborted) {
                  speakNext();
                } else {
                  finishPlayback(startedAny);
                }
              };
              utterance.onerror = () => {
                if (chunkDone) return;
                chunkDone = true;
                clearChunkTimers();
                if (startedAny) {
                  if (sessionRef.current === sessionId && !controller.signal.aborted) {
                    speakNext();
                  } else {
                    finishPlayback(startedAny);
                  }
                } else {
                  finishPlayback(false);
                }
              };

              window.speechSynthesis.speak(utterance);
            };

            setLoadingSpeakId(itemId);
            speakNext();
          } catch {
            finishPlayback(false);
          }
        });

      const resetStates = () => {
        if (sessionRef.current === sessionId) {
          isPausedRef.current = false;
          activeEngineModeRef.current = null;
          setPausedId(null);
          setLoadingSpeakId(null);
          setSpeakingId(null);
          setVoiceEngine(null);
          activeAudioRef.current = null;
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
        }
      };

      const notifyFallback = (
        targetTier: 'cloud-fallback' | 'device-fallback',
        reason: string
      ) => {
        setFallbackReason(reason);
        const msg =
          detectedLang === 'en'
            ? targetTier === 'cloud-fallback'
              ? 'Neural voice service is unavailable right now; using standard cloud fallback voice.'
              : 'Neural voice service is unavailable right now; using verified device voice fallback.'
            : targetTier === 'cloud-fallback'
              ? 'Huduma ya sauti halisi haipatikani kwa sasa; inatumia sauti mbadala ya mtandaoni.'
              : 'Huduma ya sauti halisi haipatikani kwa sasa; inatumia sauti mbadala ya kifaa.';
        console.warn(`[MaloshaTTS] Fallback to ${targetTier}: ${reason}`);
        onFallbackNoticeRef.current?.(msg, {
          from: 'gemini-neural',
          to: targetTier,
          reason,
        });
      };

      // Cache hit check (stores synthesized neural chunks in bounded LRU cache for instant replay)
      const cacheKey = `${itemId}:${preferredLang}:${detectedLang}:${spokenText.length}`;
      const cachedEntry = blobCacheRef.current.get(cacheKey);
      if (cachedEntry && cachedEntry.urls.length > 0) {
        // Refresh LRU order
        blobCacheRef.current.delete(cacheKey);
        blobCacheRef.current.set(cacheKey, cachedEntry);
        const cachedRes = await playUrlSequence(
          cachedEntry.urls,
          'standard',
          cachedEntry.engine
        );
        if (cachedRes.playedAny || sessionRef.current !== sessionId || controller.signal.aborted) {
          resetStates();
          return;
        }
      }

      // Unified Tier 1 -> Tier 2 -> Tier 3 execution path for both Development & Firebase Hosting
      const neuralChunks = splitSpeechSegmentsClient(spokenText, NEURAL_CHUNK_MAX_CHARS).slice(
        0,
        NEURAL_MAX_CHUNKS
      );
      const resolveChunkLang = (chunkText: string): 'sw' | 'en' => {
        if (preferredLang === 'sw' || preferredLang === 'en') {
          const guess = detectSpokenLanguageClient(chunkText, preferredLang);
          if (guess !== preferredLang) {
            const strongEn =
              (chunkText.toLowerCase().match(/\b(the|and|for|with|that|this|from|have|are|will|about)\b/g) || [])
                .length;
            const strongSw =
              (chunkText.toLowerCase().match(/\b(na|ya|wa|za|kwa|katika|kuwa|kwamba|hiyo|hii|leo|sana|lakini|au)\b/g) || [])
                .length;
            if (preferredLang === 'sw' && strongEn >= 4 && strongSw === 0) return 'en';
            if (preferredLang === 'en' && strongSw >= 3 && strongEn === 0) return 'sw';
          }
          return preferredLang;
        }
        return detectSpokenLanguageClient(chunkText, detectedLang);
      };

      const fetchNeuralChunkWithRetry = async (chunkText: string, chunkLang: 'sw' | 'en') => {
        let attempt = await synthesizeMaloshaSpeechDetailed(
          chunkText,
          chunkLang,
          user,
          controller.signal
        );
        if (
          !attempt.result?.audioBase64 &&
          sessionRef.current === sessionId &&
          !controller.signal.aborted &&
          attempt.failureReason !== 'offline' &&
          attempt.failureReason !== 'aborted' &&
          !attempt.failureReason?.startsWith('auth_rejected')
        ) {
          await new Promise((r) => window.setTimeout(r, 250));
          if (sessionRef.current === sessionId && !controller.signal.aborted) {
            attempt = await synthesizeMaloshaSpeechDetailed(
              chunkText,
              chunkLang,
              user,
              controller.signal
            );
          }
        }
        return attempt;
      };

      let tier1FailureReason = 'neural_tts_unavailable';

      if (neuralChunks.length > 0) {
        const createdUrls: string[] = [];
        try {
          const firstAttempt = await fetchNeuralChunkWithRetry(
            neuralChunks[0],
            resolveChunkLang(neuralChunks[0])
          );
          if (sessionRef.current !== sessionId || controller.signal.aborted) {
            return;
          }

          if (firstAttempt.result?.audioBase64) {
            const lockedEngine: 'gemini-neural' | 'cloud-fallback' =
              firstAttempt.result.engine === 'cloud-fallback'
                ? 'cloud-fallback'
                : 'gemini-neural';

            if (lockedEngine === 'cloud-fallback') {
              notifyFallback(
                'cloud-fallback',
                firstAttempt.result.fallbackReason || 'backend_cloud_fallback'
              );
            }

            createdUrls.push(
              base64ToBlobUrl(firstAttempt.result.audioBase64, firstAttempt.result.mimeType)
            );
            let nextPromise =
              neuralChunks.length > 1
                ? fetchNeuralChunkWithRetry(neuralChunks[1], resolveChunkLang(neuralChunks[1]))
                : null;
            let playedAny = false;
            let midStreamFailure = false;

            for (let i = 0; i < neuralChunks.length; i += 1) {
              if (sessionRef.current !== sessionId || controller.signal.aborted) {
                revokeBlobUrls(createdUrls);
                return;
              }

              let currentUrl = createdUrls[i];
              if (!currentUrl && nextPromise) {
                let resolved = await nextPromise;
                if (sessionRef.current !== sessionId || controller.signal.aborted) {
                  revokeBlobUrls(createdUrls);
                  return;
                }
                if (
                  resolved.result?.audioBase64 &&
                  lockedEngine === 'gemini-neural' &&
                  resolved.result.engine === 'cloud-fallback'
                ) {
                  // Strict voice consistency: never allow mid-article degradation to a different voice engine.
                  midStreamFailure = true;
                  tier1FailureReason =
                    resolved.result.fallbackReason || 'neural_voice_interrupted_mid_stream';
                  break;
                }
                if (!resolved.result?.audioBase64) {
                  resolved = await fetchNeuralChunkWithRetry(
                    neuralChunks[i],
                    resolveChunkLang(neuralChunks[i])
                  );
                  if (sessionRef.current !== sessionId || controller.signal.aborted) {
                    revokeBlobUrls(createdUrls);
                    return;
                  }
                  if (
                    resolved.result?.audioBase64 &&
                    lockedEngine === 'gemini-neural' &&
                    resolved.result.engine === 'cloud-fallback'
                  ) {
                    midStreamFailure = true;
                    tier1FailureReason =
                      resolved.result.fallbackReason || 'neural_voice_interrupted_mid_stream';
                    break;
                  }
                }
                if (!resolved.result?.audioBase64) {
                  if (playedAny) {
                    midStreamFailure = true;
                    tier1FailureReason = resolved.failureReason || 'neural_chunk_failed';
                  }
                  break;
                }
                currentUrl = base64ToBlobUrl(
                  resolved.result.audioBase64,
                  resolved.result.mimeType
                );
                createdUrls[i] = currentUrl;
              }
              if (!currentUrl) break;

              if (i + 1 < neuralChunks.length && i > 0) {
                nextPromise = fetchNeuralChunkWithRetry(
                  neuralChunks[i + 1],
                  resolveChunkLang(neuralChunks[i + 1])
                );
              } else if (i + 1 >= neuralChunks.length) {
                nextPromise = null;
              }

              const ok = await playSingleUrl(currentUrl, 'standard', lockedEngine, () => {
                playedAny = true;
              });
              if (sessionRef.current !== sessionId || controller.signal.aborted) {
                revokeBlobUrls(createdUrls);
                return;
              }
              if (!ok) {
                if (playedAny) {
                  midStreamFailure = true;
                  tier1FailureReason = 'audio_element_playback_interrupted';
                }
                break;
              }
            }

            if (createdUrls.length === neuralChunks.length && playedAny && !midStreamFailure) {
              storeCacheEntry(cacheKey, { urls: createdUrls, engine: lockedEngine });
            } else {
              revokeBlobUrls(createdUrls);
            }

            if (playedAny) {
              if (midStreamFailure) {
                setFallbackReason(tier1FailureReason);
                onErrorRef.current?.(
                  detectedLang === 'en'
                    ? 'Neural voice playback was interrupted mid-article. Please tap Listen again to continue.'
                    : 'Usomaji wa sauti halisi umekatizwa katikati. Tafadhali gusa Sikiliza tena kuendelea.'
                );
              }
              resetStates();
              return;
            }
          } else if (firstAttempt.failureReason) {
            tier1FailureReason = firstAttempt.failureReason;
          }
        } catch (err) {
          revokeBlobUrls(createdUrls);
          tier1FailureReason = err instanceof Error ? err.message : 'neural_tts_exception';
        }
      }

      if (sessionRef.current !== sessionId || controller.signal.aborted) return;

      // Tier 2: Explicit sequential cloud TTS fallback (sw / en-GB) ONLY when Tier 1 did not start playing.
      const publicPairs = buildPublicTtsChunkUrlPairs(spokenText, detectedLang);
      if (publicPairs.length > 0) {
        notifyFallback('cloud-fallback', tier1FailureReason);
        const publicRes = await playPublicChunkPairs(publicPairs);
        if (sessionRef.current !== sessionId || controller.signal.aborted) return;
        if (publicRes.playedAny) {
          resetStates();
          return;
        }
      }

      if (sessionRef.current !== sessionId || controller.signal.aborted) return;

      // Tier 3: Strictly verified female/Swahili offline device SpeechSynthesis fallback
      const deviceVoice = await waitForDeviceVoice();
      if (sessionRef.current !== sessionId || controller.signal.aborted) return;
      if (deviceVoice && isVerifiedFemaleDeviceVoice(deviceVoice, detectedLang)) {
        notifyFallback('device-fallback', tier1FailureReason);
        const playedWebSpeech = await playChunkedWebSpeech(deviceVoice);
        if (sessionRef.current !== sessionId || controller.signal.aborted) return;
        if (playedWebSpeech) {
          resetStates();
          return;
        }
      }

      setFallbackReason(tier1FailureReason);
      resetStates();
      onErrorRef.current?.(
        detectedLang === 'en'
          ? 'Unable to play standard voice audio right now. Please check connection and try again.'
          : 'Imeshindikana kusoma kwa sauti sanifu kwa sasa. Tafadhali kagua mtandao na ujaribu tena.'
      );
    },
    [defaultLang, ensureHiddenFrame, stopSpeaking, user]
  );

  return {
    speakingId,
    pausedId,
    loadingSpeakId,
    voiceEngine,
    fallbackReason,
    toggleSpeak,
    pauseSpeaking,
    resumeSpeaking,
    togglePauseResume,
    stopSpeaking,
  };
}

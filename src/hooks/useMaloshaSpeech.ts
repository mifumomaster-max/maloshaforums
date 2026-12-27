import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  buildPublicTtsUrls,
  detectSpokenLanguageClient,
  isStaticHostingForTts,
  prepareSpeechTextClient,
  splitSpeechSegmentsClient,
  synthesizeMaloshaSpeech,
} from '../services/maloshaAiService';

interface UseMaloshaSpeechOptions {
  user?: User | null;
  defaultLang?: 'sw' | 'en';
  onError?: (message: string) => void;
}

const FEMALE_VOICE_HINTS =
  /rehema|amani|asha|amina|zuri|hawa|neema|female|woman|kike|sfb|sfc|sonia|libby|maisie|jenny|aria|clara|samantha|victoria|karen|serena|hazel|susan|zira|fiona|moira|tessa|ava|allison|emma|amy|salli|kimberly|joanna|google uk english female/i;

const MALE_VOICE_HINTS =
  /\bmale\b|kiume|\bman\b|daudi|rafiki|sfd|sfa|daniel|ryan|george|oliver|arthur|thomas|mark|david|guy|christopher|eric|roger|steffan|brian|matthew|joey|justin|andrew|alex|fred|bruce/i;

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
  if (!FEMALE_VOICE_HINTS.test(nameLower)) return false;
  if (targetLang === 'sw') {
    return (
      langLower.startsWith('sw-tz') ||
      langLower.startsWith('sw') ||
      /tanzania|rehema|amani|asha|amina|zuri|hawa|neema/i.test(nameLower)
    );
  }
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
}: UseMaloshaSpeechOptions = {}) {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingSpeakId, setLoadingSpeakId] = useState<string | null>(null);

  const sessionRef = useRef<number>(0);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const sharedAudioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const hiddenFrameRef = useRef<HTMLIFrameElement | null>(null);
  const blobCacheRef = useRef<Map<string, string[]>>(new Map());
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechKeepAliveRef = useRef<number | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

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

    if (preloadAudioRef.current) {
      try {
        preloadAudioRef.current.pause();
        preloadAudioRef.current.removeAttribute('src');
      } catch {
        // Ignore preload cleanup
      }
      preloadAudioRef.current = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }

    setSpeakingId(null);
    setLoadingSpeakId(null);
  }, [clearSpeechKeepAlive]);

  useEffect(() => {
    ensureHiddenFrame();
    const cacheMap = blobCacheRef.current;
    return () => {
      stopSpeaking();
      cacheMap.forEach((urls) => {
        urls.forEach((u) => {
          try {
            URL.revokeObjectURL(u);
          } catch {
            // Ignore revoke error
          }
        });
      });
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
      if (speakingId === itemId || loadingSpeakId === itemId) {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      const sessionId = sessionRef.current;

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

      const frameEl = ensureHiddenFrame();

      const getNoReferrerPlayer = (): HTMLAudioElement => {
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
              el.setAttribute('playsinline', '');
              el.setAttribute('referrerpolicy', 'no-referrer');
              doc.body.appendChild(el);
            }
            return el;
          }
        } catch {
          // Fallback to regular audio element
        }
        if (!sharedAudioRef.current) {
          sharedAudioRef.current = new Audio();
        }
        sharedAudioRef.current.setAttribute('referrerpolicy', 'no-referrer');
        sharedAudioRef.current.setAttribute('playsinline', '');
        sharedAudioRef.current.preload = 'auto';
        return sharedAudioRef.current;
      };

      const getStandardPlayer = (): HTMLAudioElement => {
        if (!sharedAudioRef.current) {
          sharedAudioRef.current = new Audio();
        }
        sharedAudioRef.current.setAttribute('playsinline', '');
        sharedAudioRef.current.preload = 'auto';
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

      const playSingleUrl = (
        url: string,
        useNoReferrer: boolean,
        onFirstStart?: () => void
      ): Promise<boolean> =>
        new Promise<boolean>((resolve) => {
          if (sessionRef.current !== sessionId) {
            resolve(false);
            return;
          }
          const audio = useNoReferrer ? getNoReferrerPlayer() : getStandardPlayer();
          activeAudioRef.current = audio;

          let settled = false;
          let started = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(startTimer);
            audio.onended = null;
            audio.onerror = null;
            audio.onplaying = null;
            resolve(ok);
          };

          const startTimer = window.setTimeout(() => {
            if (!started && audio.paused) {
              finish(false);
            }
          }, 14000);

          audio.onplaying = () => {
            started = true;
            window.clearTimeout(startTimer);
            if (sessionRef.current === sessionId) {
              setLoadingSpeakId(null);
              setSpeakingId(itemId);
              onFirstStart?.();
            }
          };
          audio.onended = () => finish(true);
          audio.onerror = () => finish(false);

          try {
            audio.defaultPlaybackRate = 1;
            audio.playbackRate = 1;
            audio.src = url;
            const p = audio.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                started = true;
                window.clearTimeout(startTimer);
                if (sessionRef.current === sessionId) {
                  setLoadingSpeakId(null);
                  setSpeakingId(itemId);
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
        useNoReferrer: boolean
      ): Promise<{ playedAny: boolean; completedAll: boolean }> => {
        if (!urls.length) return { playedAny: false, completedAll: false };
        let playedAny = false;
        for (let i = 0; i < urls.length; i += 1) {
          if (sessionRef.current !== sessionId) {
            return { playedAny, completedAll: false };
          }
          if (useNoReferrer && i + 1 < urls.length) {
            try {
              const doc = frameEl?.contentDocument;
              if (doc && doc.body) {
                let pre = doc.getElementById('malosha-shared-tts-preload') as HTMLAudioElement | null;
                if (!pre) {
                  pre = doc.createElement('audio');
                  pre.id = 'malosha-shared-tts-preload';
                  pre.preload = 'auto';
                  pre.setAttribute('referrerpolicy', 'no-referrer');
                  doc.body.appendChild(pre);
                }
                pre.src = urls[i + 1];
                preloadAudioRef.current = pre;
              }
            } catch {
              // Ignore preload failure
            }
          }
          let ok = await playSingleUrl(urls[i], useNoReferrer, () => {
            playedAny = true;
          });
          if (!ok && sessionRef.current === sessionId) {
            // Brief retry on single transient network hiccup so long articles don't stop midway
            await new Promise((r) => window.setTimeout(r, 250));
            if (sessionRef.current === sessionId) {
              ok = await playSingleUrl(urls[i], useNoReferrer, () => {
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

          let settled = false;
          let startedAny = false;
          let idx = 0;

          const finishPlayback = (ok: boolean) => {
            if (settled) return;
            settled = true;
            clearSpeechKeepAlive();
            if (sessionRef.current === sessionId) {
              setLoadingSpeakId((cur) => (cur === itemId ? null : cur));
              setSpeakingId((cur) => (cur === itemId ? null : cur));
            }
            resolvePlayback(ok);
          };

          try {
            window.speechSynthesis.cancel();
            window.speechSynthesis.resume?.();

            // Chromium engine keep-alive prevents long articles from stalling after ~15s
            speechKeepAliveRef.current = window.setInterval(() => {
              if (sessionRef.current !== sessionId) {
                clearSpeechKeepAlive();
                return;
              }
              try {
                if (window.speechSynthesis.paused) {
                  window.speechSynthesis.resume();
                }
              } catch {
                // ignore resume error
              }
            }, 3500);

            const speakNext = () => {
              if (sessionRef.current !== sessionId || settled) return;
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
                  if (!chunkDone && sessionRef.current === sessionId) {
                    chunkDone = true;
                    speakNext();
                  }
                }, 22000);
                if (sessionRef.current === sessionId) {
                  setLoadingSpeakId(null);
                  setSpeakingId(itemId);
                }
              };
              utterance.onend = () => {
                if (chunkDone) return;
                chunkDone = true;
                clearChunkTimers();
                if (sessionRef.current === sessionId) {
                  speakNext();
                }
              };
              utterance.onerror = () => {
                if (chunkDone) return;
                chunkDone = true;
                clearChunkTimers();
                if (startedAny) {
                  // Continue next chunk if one sentence failed unless session stopped
                  if (sessionRef.current === sessionId) {
                    speakNext();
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
          setLoadingSpeakId(null);
          setSpeakingId(null);
          activeAudioRef.current = null;
        }
      };

      // Cache hit check (stores synthesized blob chunks for instant replay in session)
      const cacheKey = `${itemId}:${detectedLang}:${spokenText.length}`;
      const cachedUrls = blobCacheRef.current.get(cacheKey);
      if (cachedUrls && cachedUrls.length > 0) {
        setLoadingSpeakId(itemId);
        const cachedRes = await playUrlSequence(cachedUrls, false);
        if (cachedRes.playedAny || sessionRef.current !== sessionId) {
          resetStates();
          return;
        }
      }

      setLoadingSpeakId(itemId);

      // On static Firebase Hosting, immediately play clean female sw-TZ / en-GB cloud TTS
      // with zero async delay before audio.play() so mobile gesture activation stays intact.
      if (isStaticHostingForTts()) {
        const publicUrls = buildPublicTtsUrls(spokenText, detectedLang);
        if (publicUrls.length > 0) {
          const publicRes = await playUrlSequence(publicUrls, true);
          if (sessionRef.current !== sessionId) return;
          if (publicRes.playedAny) {
            resetStates();
            return;
          }
        }
        if (sessionRef.current !== sessionId) return;
        const offlineVoice = await waitForDeviceVoice();
        if (sessionRef.current !== sessionId) return;
        if (offlineVoice) {
          const offlineOk = await playChunkedWebSpeech(offlineVoice);
          if (sessionRef.current !== sessionId) return;
          if (offlineOk) {
            resetStates();
            return;
          }
        }
        resetStates();
        onErrorRef.current?.(
          detectedLang === 'en'
            ? 'Unable to play voice readout right now. Please try again.'
            : 'Imeshindikana kusoma kwa sauti kwa sasa. Tafadhali jaribu tena.'
        );
        return;
      }

      // Tier 1: Gemini Neural Female Tanzanian Kiswahili Sanifu (sw-TZ Kore) / Standard English (Kore)
      // Same-origin /api/malosha-ai/tts in dev/Node
      const neuralChunks = splitSpeechSegmentsClient(spokenText, 460).slice(0, 24);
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

      if (neuralChunks.length > 0) {
        try {
          let firstRes = await synthesizeMaloshaSpeech(
            neuralChunks[0],
            resolveChunkLang(neuralChunks[0]),
            user
          );
          if (!firstRes?.audioBase64 && sessionRef.current === sessionId) {
            firstRes = await synthesizeMaloshaSpeech(
              neuralChunks[0],
              resolveChunkLang(neuralChunks[0]),
              user
            );
          }
          if (sessionRef.current !== sessionId) return;

          if (firstRes?.audioBase64) {
            const collectedUrls: string[] = [
              base64ToBlobUrl(firstRes.audioBase64, firstRes.mimeType),
            ];
            let nextPromise =
              neuralChunks.length > 1
                ? synthesizeMaloshaSpeech(neuralChunks[1], resolveChunkLang(neuralChunks[1]), user)
                : null;
            let playedAny = false;

            for (let i = 0; i < neuralChunks.length; i += 1) {
              if (sessionRef.current !== sessionId) return;
              let currentUrl = collectedUrls[i];
              if (!currentUrl && nextPromise) {
                let resolved = await nextPromise;
                if (sessionRef.current !== sessionId) return;
                if (!resolved?.audioBase64) {
                  resolved = await synthesizeMaloshaSpeech(
                    neuralChunks[i],
                    resolveChunkLang(neuralChunks[i]),
                    user
                  );
                  if (sessionRef.current !== sessionId) return;
                }
                if (!resolved?.audioBase64) break;
                currentUrl = base64ToBlobUrl(resolved.audioBase64, resolved.mimeType);
                collectedUrls[i] = currentUrl;
              }
              if (!currentUrl) break;

              if (i + 1 < neuralChunks.length && i > 0) {
                nextPromise = synthesizeMaloshaSpeech(
                  neuralChunks[i + 1],
                  resolveChunkLang(neuralChunks[i + 1]),
                  user
                );
              } else if (i + 1 >= neuralChunks.length) {
                nextPromise = null;
              }

              const ok = await playSingleUrl(currentUrl, false, () => {
                playedAny = true;
              });
              if (!ok || sessionRef.current !== sessionId) break;
            }

            if (collectedUrls.length === neuralChunks.length) {
              blobCacheRef.current.set(cacheKey, collectedUrls);
            }
            if (playedAny) {
              resetStates();
              return;
            }
          }
        } catch {
          // Fall through cleanly to Tier 2A / Tier 3
        }
      }

      if (sessionRef.current !== sessionId) return;

      // Tier 2: Clean sequential no-referrer female cloud MP3 playback (tl=sw-TZ for Kiswahili Sanifu, tl=en-GB female for English)
      // Always runs BEFORE device speechSynthesis so voices never degrade to robotic/male OS voices after hosting.
      const publicUrls = buildPublicTtsUrls(spokenText, detectedLang);
      if (publicUrls.length > 0) {
        const publicRes = await playUrlSequence(publicUrls, true);
        if (sessionRef.current !== sessionId) return;
        if (publicRes.playedAny) {
          resetStates();
          return;
        }
      }

      if (sessionRef.current !== sessionId) return;

      // Tier 3: Offline device speechSynthesis fallback only if both Gemini neural TTS and cloud sw-TZ/en-GB stream failed
      const deviceVoice = await waitForDeviceVoice();
      if (sessionRef.current !== sessionId) return;
      if (deviceVoice && isVerifiedFemaleDeviceVoice(deviceVoice, detectedLang)) {
        const playedWebSpeech = await playChunkedWebSpeech(deviceVoice);
        if (sessionRef.current !== sessionId) return;
        if (playedWebSpeech) {
          resetStates();
          return;
        }
      }
      if (sessionRef.current !== sessionId) return;
      if (deviceVoice) {
        const finalOk = await playChunkedWebSpeech(deviceVoice);
        if (sessionRef.current !== sessionId) return;
        if (finalOk) {
          resetStates();
          return;
        }
      }

      resetStates();
      onErrorRef.current?.(
        detectedLang === 'en'
          ? 'Unable to play voice readout right now. Please try again.'
          : 'Imeshindikana kusoma kwa sauti kwa sasa. Tafadhali jaribu tena.'
      );
    },
    [defaultLang, ensureHiddenFrame, loadingSpeakId, speakingId, stopSpeaking, user]
  );

  return {
    speakingId,
    loadingSpeakId,
    toggleSpeak,
    stopSpeaking,
  };
}

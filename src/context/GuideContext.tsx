import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { LanguageCode, useLanguage } from './LanguageContext';
import {
  GUIDE_PROMPT_BY_LANGUAGE,
  GUIDE_STEP_ORDER,
  GUIDE_TRANSLATIONS,
  GuideStepId,
  HINDI_LANGUAGE_WELCOME_VOICE
} from '../data/guideTranslations';
import {
  DEFAULT_VOICE_PRESET_ID,
  VOICE_PRESET_STORAGE_KEY,
  VoicePreset,
  getVoicePresetById,
  resolveVoiceForPreset
} from '../data/voicePresets';
import {
  chunkSpeechSmoothly,
  videoAudioStudio
} from '../utils/videoAudioEngine';

interface GuideContextType {
  isGuideActive: boolean;
  isGuideMinimized: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  activeStep: GuideStepId;
  setActiveStep: (step: GuideStepId) => void;
  startGuide: (langOverride?: LanguageCode, initialStep?: GuideStepId) => void;
  stopGuide: () => void;
  setGuideMinimized: (minimized: boolean) => void;
  toggleMute: () => void;
  replayCurrentStep: () => void;
  speakHindiWelcome: () => void;
  speakGuidePromptInLanguage: (lang: LanguageCode) => void;
  prefetchGuidePrompt: (lang: LanguageCode) => void;
  stopSpeech: () => void;
}

const GuideContext = createContext<GuideContextType | undefined>(undefined);

// Locked to Rohan (Calm Male) voice as requested
const ROHAN_VOICE_PRESET: VoicePreset = getVoicePresetById(DEFAULT_VOICE_PRESET_ID);

// Relative path works identically on AI Studio, local dev, and GitHub Pages subpaths
const getStaticRohanAudioUrl = (relativePath: string): string => {
  const base = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');
  return `${base}audio/rohan/${relativePath}`;
};

const TTS_COOLDOWN_STORAGE_KEY = 'medimitra_tts_cooldown_until';

const readStoredCooldown = (): number => {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(TTS_COOLDOWN_STORAGE_KEY);
    const val = raw ? Number(raw) : 0;
    return Number.isFinite(val) && val > Date.now() ? val : 0;
  } catch {
    return 0;
  }
};

const saveStoredCooldown = (untilMs: number): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TTS_COOLDOWN_STORAGE_KEY, String(untilMs));
  } catch {
    // ignore
  }
};

const softenTextForSpeech = (text: string, lang: LanguageCode): string => {
  const isIndicDanda = lang === 'hi' || lang === 'bn';
  const cleaned = text
    .replace(/[—–|•,;:/]+/g, ' ')
    .replace(/!+/g, isIndicDanda ? '।' : '.')
    .replace(/\.{2,}/g, '.')
    .replace(/।{2,}/g, '।')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
};

const base64ToBlobUrl = (base64: string, mimeType: string): string => {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType || 'audio/wav' }));
};

export const GuideProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { language } = useLanguage();

  const [isGuideActive, setIsGuideActive] = useState(false);
  const [isGuideMinimized, setIsGuideMinimized] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeStep, setActiveStepState] = useState<GuideStepId>('auth_step1');

  const lastSpokenKeyRef = useRef<string>('');
  const activeUtterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const ttsPendingRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const staticBlobCacheRef = useRef<Map<string, string>>(new Map());
  const staticPendingRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const ttsQuotaCooldownUntilRef = useRef<number>(readStoredCooldown());
  const speechTokenRef = useRef<number>(0);

  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const languageRef = useRef(language);
  languageRef.current = language;
  const activeStepRef = useRef(activeStep);
  activeStepRef.current = activeStep;
  const isGuideActiveRef = useRef(isGuideActive);
  isGuideActiveRef.current = isGuideActive;

  // Clear any old temporary voice-test selection so Rohan is always active
  useEffect(() => {
    try {
      localStorage.removeItem(VOICE_PRESET_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const preloadStaticAudio = useCallback((url: string): Promise<string | null> => {
    const cached = staticBlobCacheRef.current.get(url);
    if (cached) return Promise.resolve(cached);

    const inflight = staticPendingRef.current.get(url);
    if (inflight) return inflight;

    const req = (async () => {
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) return null;
        const blob = await res.blob();
        if (!blob || blob.size === 0) return null;
        const objUrl = URL.createObjectURL(blob);
        staticBlobCacheRef.current.set(url, objUrl);
        return objUrl;
      } catch {
        return null;
      } finally {
        staticPendingRef.current.delete(url);
      }
    })();

    staticPendingRef.current.set(url, req);
    return req;
  }, []);

  // Preload the tiny 6KB Hindi welcome clip immediately on app start for 0ms popup audio
  useEffect(() => {
    void preloadStaticAudio(getStaticRohanAudioUrl('welcome_hi.mp3'));
  }, [preloadStaticAudio]);

  // Revoke cached Blob URLs only on unmount
  useEffect(() => {
    return () => {
      ttsCacheRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      ttsCacheRef.current.clear();
      staticBlobCacheRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      staticBlobCacheRef.current.clear();
    };
  }, []);

  const stopSpeech = useCallback(() => {
    speechTokenRef.current += 1;
    if (ttsAbortRef.current) {
      try {
        ttsAbortRef.current.abort();
      } catch {
        // ignore
      }
      ttsAbortRef.current = null;
    }
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.currentTime = 0;
        audioElRef.current.onplay = null;
        audioElRef.current.onended = null;
        audioElRef.current.onerror = null;
      } catch {
        // ignore
      }
      audioElRef.current = null;
    }
    activeUtterancesRef.current = [];
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
  }, []);

  const fetchRealisticAudioUrl = useCallback(
    async (text: string, lang: LanguageCode, signal?: AbortSignal): Promise<string | null> => {
      const gentleText = softenTextForSpeech(text, lang);
      if (!gentleText) return null;
      const cacheKey = `${lang}:${gentleText}`;

      const cached = ttsCacheRef.current.get(cacheKey);
      if (cached) return cached;

      // Skip calling /api/tts while quota cooldown is active so fallback is instant
      if (ttsQuotaCooldownUntilRef.current > Date.now()) return null;

      const existing = ttsPendingRef.current.get(cacheKey);
      if (existing && !signal) return existing;

      const request = (async () => {
        try {
          const response = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: gentleText, lang }),
            signal
          });
          if (!response.ok) return null;
          const data = (await response.json()) as {
            audioBase64?: string | null;
            mimeType?: string;
            quotaLimited?: boolean;
            retryAt?: string;
          };
          if (data?.quotaLimited) {
            const parsedRetry = data.retryAt ? Date.parse(data.retryAt) : 0;
            const untilMs =
              Number.isFinite(parsedRetry) && parsedRetry > Date.now()
                ? parsedRetry
                : Date.now() + 30 * 60 * 1000;
            ttsQuotaCooldownUntilRef.current = untilMs;
            saveStoredCooldown(untilMs);
            return null;
          }
          if (!data?.audioBase64) return null;
          const url = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
          ttsCacheRef.current.set(cacheKey, url);
          return url;
        } catch {
          return null;
        } finally {
          if (!signal) {
            ttsPendingRef.current.delete(cacheKey);
          }
        }
      })();

      if (!signal) {
        ttsPendingRef.current.set(cacheKey, request);
      }
      return request;
    },
    []
  );

  const playBrowserSpeechFallback = useCallback((gentleText: string, lang: LanguageCode, token: number) => {
    if (speechTokenRef.current !== token) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const synth = window.speechSynthesis;
    const wasActive = synth.speaking || synth.pending;
    try {
      synth.cancel();
    } catch {
      // ignore
    }

    const runSpeak = () => {
      if (speechTokenRef.current !== token) return;
      const voices = synth.getVoices();
      const { voice, bcp47 } = resolveVoiceForPreset(voices, lang, ROHAN_VOICE_PRESET);
      // Speak as one continuous utterance (avoid huge Chrome pauses between queued chunks)
      const flowText = gentleText
        .replace(/[.।]+(?=\s+\S)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const chunks = chunkSpeechSmoothly(flowText, 420);
      if (chunks.length === 0) return;

      const utterances: SpeechSynthesisUtterance[] = [];
      chunks.forEach((chunkText, idx) => {
        const utterance = new SpeechSynthesisUtterance(chunkText);
        utterance.lang = bcp47;
        if (voice) {
          utterance.voice = voice;
        }
        utterance.rate = ROHAN_VOICE_PRESET.rate;
        utterance.pitch = ROHAN_VOICE_PRESET.pitch;
        utterance.volume = 0.9;

        utterance.onstart = () => {
          if (speechTokenRef.current === token) setIsSpeaking(true);
        };

        if (idx === chunks.length - 1) {
          utterance.onend = () => {
            if (speechTokenRef.current === token) setIsSpeaking(false);
          };
          utterance.onerror = () => {
            if (speechTokenRef.current === token) setIsSpeaking(false);
          };
        } else {
          utterance.onerror = () => {
            if (speechTokenRef.current === token) setIsSpeaking(false);
          };
        }

        utterances.push(utterance);
      });

      activeUtterancesRef.current = utterances;
      try {
        if (synth.paused) synth.resume();
        utterances.forEach((u) => synth.speak(u));
      } catch {
        if (speechTokenRef.current === token) setIsSpeaking(false);
      }
    };

    const startWithVoices = () => {
      if (synth.getVoices().length === 0) {
        let called = false;
        const onVoices = () => {
          if (called) return;
          called = true;
          synth.removeEventListener?.('voiceschanged', onVoices);
          runSpeak();
        };
        synth.addEventListener?.('voiceschanged', onVoices);
        window.setTimeout(() => {
          if (!called) {
            called = true;
            synth.removeEventListener?.('voiceschanged', onVoices);
            runSpeak();
          }
        }, 80);
      } else {
        runSpeak();
      }
    };

    if (wasActive) {
      window.setTimeout(startWithVoices, 0);
    } else {
      startWithVoices();
    }
  }, []);

  const speakWithRohan = useCallback(
    (text: string, lang: LanguageCode, options?: { force?: boolean; staticAudioUrl?: string }) => {
      const gentleText = softenTextForSpeech(text, lang);
      if (!gentleText) return;
      if (isMutedRef.current && !options?.force) return;

      stopSpeech();
      const token = speechTokenRef.current;

      const playHtmlAudio = (url: string): Promise<boolean> =>
        new Promise((resolve) => {
          if (speechTokenRef.current !== token) {
            resolve(true);
            return;
          }
          const audio = new Audio(url);
          audio.volume = 0.94;
          audioElRef.current = audio;

          audio.onplay = () => {
            if (speechTokenRef.current === token) setIsSpeaking(true);
          };
          audio.onended = () => {
            if (speechTokenRef.current === token) {
              setIsSpeaking(false);
              audioElRef.current = null;
            }
          };
          audio.onerror = () => {
            if (speechTokenRef.current === token) {
              setIsSpeaking(false);
              audioElRef.current = null;
            }
            resolve(false);
          };

          audio
            .play()
            .then(() => resolve(true))
            .catch(() => {
              if (audioElRef.current === audio) {
                audioElRef.current = null;
              }
              resolve(false);
            });
        });

      // 1. Primary path: play bundled static Rohan human MP3 from RAM cache (0ms, identical on GitHub Pages & AI Studio)
      if (options?.staticAudioUrl) {
        const staticUrl = options.staticAudioUrl;
        const ramUrl = staticBlobCacheRef.current.get(staticUrl);
        if (ramUrl) {
          void playHtmlAudio(ramUrl).then((ok) => {
            if (!ok && speechTokenRef.current === token) {
              playBrowserSpeechFallback(gentleText, lang, token);
            }
          });
          return;
        }
        // Stream immediately while caching in RAM for subsequent instant replays
        void preloadStaticAudio(staticUrl);
        void (async () => {
          const playedStatic = await playHtmlAudio(staticUrl);
          if (playedStatic || speechTokenRef.current !== token) return;

          const cachedUrl = ttsCacheRef.current.get(`${lang}:${gentleText}`);
          if (cachedUrl) {
            const playedCached = await playHtmlAudio(cachedUrl);
            if (playedCached || speechTokenRef.current !== token) return;
          }

          playBrowserSpeechFallback(gentleText, lang, token);
        })();
        return;
      }

      const cacheKey = `${lang}:${gentleText}`;
      const cachedUrl = ttsCacheRef.current.get(cacheKey);
      if (cachedUrl) {
        void playHtmlAudio(cachedUrl).then((ok) => {
          if (!ok && speechTokenRef.current === token) {
            playBrowserSpeechFallback(gentleText, lang, token);
          }
        });
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;

      void (async () => {
        const audioUrl = await fetchRealisticAudioUrl(gentleText, lang, controller.signal);
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
        if (speechTokenRef.current !== token || controller.signal.aborted) return;

        if (audioUrl) {
          const played = await playHtmlAudio(audioUrl);
          if (played || speechTokenRef.current !== token) return;
        }

        playBrowserSpeechFallback(gentleText, lang, token);
      })();
    },
    [stopSpeech, fetchRealisticAudioUrl, playBrowserSpeechFallback, preloadStaticAudio]
  );

  const speakStep = useCallback(
    (step: GuideStepId, lang: LanguageCode, force = false) => {
      const bundle = GUIDE_TRANSLATIONS[lang] || GUIDE_TRANSLATIONS.en;
      const content = bundle.steps[step];
      if (!content) return;
      const key = `${lang}:${step}`;
      if (!force && lastSpokenKeyRef.current === key) return;
      lastSpokenKeyRef.current = key;
      const fileStep = step === 'triage_result' ? 'triage_result_mild' : step;
      speakWithRohan(content.voiceText, lang, {
        force,
        staticAudioUrl: getStaticRohanAudioUrl(`${lang}/${fileStep}.mp3`)
      });
    },
    [speakWithRohan]
  );

  const setActiveStep = useCallback((step: GuideStepId) => {
    setActiveStepState((prev) => (prev === step ? prev : step));
  }, []);

  useEffect(() => {
    if (!isGuideActive) return;
    const key = `${language}:${activeStep}`;
    if (lastSpokenKeyRef.current !== key) {
      speakStep(activeStep, language, false);
    }
    // Preload next 2 static local MP3 steps into RAM (zero API calls, 0ms transitions)
    const orderIdx = GUIDE_STEP_ORDER.indexOf(activeStep);
    if (orderIdx >= 0) {
      const nextIds: string[] = [];
      for (let i = 1; i <= 2; i++) {
        const nextId = GUIDE_STEP_ORDER[orderIdx + i];
        if (!nextId) continue;
        if (nextId === 'triage_result') {
          nextIds.push('triage_result_mild', 'triage_result_moderate', 'triage_result_severe');
        } else {
          nextIds.push(nextId);
        }
      }
      nextIds.forEach((id) => {
        void preloadStaticAudio(getStaticRohanAudioUrl(`${language}/${id}.mp3`));
      });
    }
    if (
      activeStep === 'dispense_done' ||
      activeStep === 'triage_result_mild' ||
      activeStep === 'triage_result_moderate'
    ) {
      void preloadStaticAudio(getStaticRohanAudioUrl(`${language}/triage_result_report_only.mp3`));
    }
  }, [isGuideActive, activeStep, language, speakStep, preloadStaticAudio]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, [stopSpeech]);

  const startGuide = useCallback(
    (langOverride?: LanguageCode, initialStep?: GuideStepId) => {
      const targetLang = langOverride || languageRef.current;
      const targetStep = initialStep || activeStepRef.current;
      videoAudioStudio.unlock();
      videoAudioStudio.playCue('chapter');
      setIsMuted(false);
      isMutedRef.current = false;
      setIsGuideMinimized(false);
      setActiveStepState(targetStep);
      setIsGuideActive(true);
      lastSpokenKeyRef.current = '';
      speakStep(targetStep, targetLang, true);
    },
    [speakStep]
  );

  const stopGuide = useCallback(() => {
    stopSpeech();
    lastSpokenKeyRef.current = '';
    setIsGuideActive(false);
    setIsGuideMinimized(false);
  }, [stopSpeech]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) {
        stopSpeech();
      } else if (isGuideActiveRef.current) {
        speakStep(activeStepRef.current, languageRef.current, true);
      }
      return next;
    });
  }, [stopSpeech, speakStep]);

  const replayCurrentStep = useCallback(() => {
    videoAudioStudio.unlock();
    setIsMuted(false);
    isMutedRef.current = false;
    speakStep(activeStepRef.current, languageRef.current, true);
  }, [speakStep]);

  const speakHindiWelcome = useCallback(() => {
    if (isMutedRef.current) return;
    videoAudioStudio.unlock();
    speakWithRohan(HINDI_LANGUAGE_WELCOME_VOICE, 'hi', {
      force: true,
      staticAudioUrl: getStaticRohanAudioUrl('welcome_hi.mp3')
    });
  }, [speakWithRohan]);

  const speakGuidePromptInLanguage = useCallback(
    (lang: LanguageCode) => {
      if (isMutedRef.current) return;
      videoAudioStudio.unlock();
      const prompt = GUIDE_PROMPT_BY_LANGUAGE[lang] || GUIDE_PROMPT_BY_LANGUAGE.en;
      speakWithRohan(prompt, lang, {
        force: true,
        staticAudioUrl: getStaticRohanAudioUrl(`${lang}/prompt.mp3`)
      });
    },
    [speakWithRohan]
  );

  const prefetchGuidePrompt = useCallback(
    (lang: LanguageCode) => {
      // Preload static local MP3s into RAM (0 API calls, 0 quota) so the 1s prompt & initial steps play instantly
      void preloadStaticAudio(getStaticRohanAudioUrl(`${lang}/prompt.mp3`));
      void preloadStaticAudio(getStaticRohanAudioUrl(`${lang}/auth_step1.mp3`));
      void preloadStaticAudio(getStaticRohanAudioUrl(`${lang}/auth_step2.mp3`));
      void preloadStaticAudio(getStaticRohanAudioUrl(`${lang}/front.mp3`));
    },
    [preloadStaticAudio]
  );

  return (
    <GuideContext.Provider
      value={{
        isGuideActive,
        isGuideMinimized,
        isMuted,
        isSpeaking,
        activeStep,
        setActiveStep,
        startGuide,
        stopGuide,
        setGuideMinimized: setIsGuideMinimized,
        toggleMute,
        replayCurrentStep,
        speakHindiWelcome,
        speakGuidePromptInLanguage,
        prefetchGuidePrompt,
        stopSpeech
      }}
    >
      {children}
    </GuideContext.Provider>
  );
};

export const useGuide = (): GuideContextType => {
  const context = useContext(GuideContext);
  if (!context) {
    throw new Error('useGuide must be used within a GuideProvider');
  }
  return context;
};

import { LanguageCode } from '../context/LanguageContext';

export interface VoicePreset {
  id: string;
  number: number;
  name: string;
  styleLabel: string;
  gender: 'female' | 'male';
  pitch: number;
  rate: number;
  sampleHindi: string;
}

export const VOICE_PRESET_STORAGE_KEY = 'medimitra_voice_preset_id';

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'meera-sweet',
    number: 1,
    name: 'Meera',
    styleLabel: 'Sweet & Soft',
    gender: 'female',
    pitch: 1.18,
    rate: 0.92,
    sampleHindi: 'नमस्ते जी, मैं मीरा हूँ। मेडीमित्र में आपका स्वागत है, कृपया अपनी भाषा चुनिए।'
  },
  {
    id: 'ananya-warm',
    number: 2,
    name: 'Ananya',
    styleLabel: 'Warm & Gentle',
    gender: 'female',
    pitch: 1.08,
    rate: 0.95,
    sampleHindi: 'नमस्ते, मैं अनन्या हूँ। मैं आपको हर कदम पर प्यार से गाइड करूँगी।'
  },
  {
    id: 'kavya-nurse',
    number: 3,
    name: 'Kavya',
    styleLabel: 'Calm Caregiver',
    gender: 'female',
    pitch: 1.02,
    rate: 0.88,
    sampleHindi: 'नमस्ते जी, मैं काव्या हूँ। आराम से अपनी समस्या बताइए, मैं आपके साथ हूँ।'
  },
  {
    id: 'priya-bright',
    number: 4,
    name: 'Priya',
    styleLabel: 'Cheerful & Bright',
    gender: 'female',
    pitch: 1.24,
    rate: 1.02,
    sampleHindi: 'हैलो जी! मैं प्रिया हूँ। चलिए जल्दी से आपका हेल्थ चेक-अप शुरू करते हैं।'
  },
  {
    id: 'diya-slow',
    number: 5,
    name: 'Diya',
    styleLabel: 'Slow & Clear',
    gender: 'female',
    pitch: 1.06,
    rate: 0.80,
    sampleHindi: 'नमस्ते, मैं दीया हूँ। मैं बिल्कुल धीरे और साफ़ आवाज़ में आपको बताऊँगी।'
  },
  {
    id: 'aarohi-soft',
    number: 6,
    name: 'Aarohi',
    styleLabel: 'High & Melodic',
    gender: 'female',
    pitch: 1.32,
    rate: 0.94,
    sampleHindi: 'नमस्ते जी, मैं आरोही हूँ। आपकी सेहत का ध्यान रखना मेरी खुशी है।'
  },
  {
    id: 'nisha-natural',
    number: 7,
    name: 'Nisha',
    styleLabel: 'Natural & Friendly',
    gender: 'female',
    pitch: 1.0,
    rate: 1.0,
    sampleHindi: 'नमस्ते, मैं निशा हूँ। मेडीमित्र में दवा लेने तक मैं आपकी मदद करूँगी।'
  },
  {
    id: 'rohan-calm',
    number: 8,
    name: 'Rohan',
    styleLabel: 'Calm Male',
    gender: 'male',
    pitch: 0.97,
    rate: 1.0,
    sampleHindi: 'नमस्ते जी मैं रोहन हूँ अपनी भाषा चुनें मैं आपको गाइड करूँगा।'
  },
  {
    id: 'kabir-warm',
    number: 9,
    name: 'Kabir',
    styleLabel: 'Warm Male',
    gender: 'male',
    pitch: 0.94,
    rate: 0.98,
    sampleHindi: 'नमस्ते, मैं कबीर हूँ। चिंता मत कीजिए, हम मिलकर सही सलाह देखेंगे।'
  },
  {
    id: 'vikram-deep',
    number: 10,
    name: 'Vikram',
    styleLabel: 'Deep & Clear Male',
    gender: 'male',
    pitch: 0.72,
    rate: 0.88,
    sampleHindi: 'नमस्ते जी, मैं विक्रम हूँ। हर कदम पर मैं साफ़ आवाज़ में आपका मार्गदर्शन करूँगा।'
  }
];

export const DEFAULT_VOICE_PRESET_ID = 'rohan-calm';

const MALE_VOICE_HINTS = [
  'male', 'madhur', 'prabhat', 'rishi', 'hemant', 'daniel', 'alex', 'david',
  'mark', 'thomas', 'george', 'james', 'ravi', 'mohan', 'rahul', 'arjun', 'google uk english male'
];

const FEMALE_VOICE_HINTS = [
  'female', 'swara', 'neerja', 'ananya', 'kavya', 'lekha', 'heera', 'kalpana',
  'aditi', 'samantha', 'aria', 'jenny', 'sonia', 'libby', 'veena', 'karen',
  'ava', 'allison', 'susan', 'zira', 'shruti', 'aashi', 'google uk english female'
];

export function getVoicePresetById(id: string | null | undefined): VoicePreset {
  return VOICE_PRESETS.find((v) => v.id === id) || VOICE_PRESETS[0];
}

const LANGUAGE_BCP_PRIORITY: Record<LanguageCode, string[]> = {
  en: ['en-IN', 'en-US', 'en-GB', 'en'],
  hi: ['hi-IN', 'hi'],
  hinglish: ['hi-IN', 'en-IN', 'en-GB', 'en'],
  mr: ['mr-IN', 'hi-IN', 'mr', 'hi'],
  bn: ['bn-IN', 'bn-BD', 'bn'],
  ta: ['ta-IN', 'ta'],
  te: ['te-IN', 'te'],
  gu: ['gu-IN', 'gu']
};

const INDIAN_ENGLISH_HINTS = [
  'en-in', 'india', 'indian', 'prabhat', 'rishi', 'ravi', 'neerja', 'heera', 'veena', 'lekha', 'aditi', 'kalpana'
];

const isFemaleVoice = (v: SpeechSynthesisVoice): boolean => {
  const lower = `${v.name} ${v.voiceURI}`.toLowerCase();
  if (/\bfemale\b/.test(lower)) return true;
  if (/\bmale\b/.test(lower)) return false;
  return FEMALE_VOICE_HINTS.some((h) => h !== 'female' && lower.includes(h));
};

const isMaleVoice = (v: SpeechSynthesisVoice): boolean => {
  const lower = `${v.name} ${v.voiceURI}`.toLowerCase();
  if (/\bfemale\b/.test(lower)) return false;
  if (/\bmale\b/.test(lower)) return true;
  return MALE_VOICE_HINTS.some((h) => h !== 'male' && lower.includes(h));
};

/**
 * Picks the best matching installed browser voice for the requested language and preset gender.
 * For Rohan (male): strongly prefers male Indian English (en-IN) for English and male Hindi (hi-IN)
 * for Hindi, and never lets a female voice override a male voice when one is available.
 */
export function resolveVoiceForPreset(
  voices: SpeechSynthesisVoice[],
  lang: LanguageCode,
  preset: VoicePreset
): { voice: SpeechSynthesisVoice | null; bcp47: string } {
  const priorities = LANGUAGE_BCP_PRIORITY[lang] || ['hi-IN', 'en-IN'];
  const wantsMale = preset.gender === 'male';
  const wantsFemale = preset.gender === 'female';

  const scoreAndPick = (candidates: SpeechSynthesisVoice[], exactTag: string): SpeechSynthesisVoice => {
    const scored = candidates
      .map((v) => {
        const lowerName = `${v.name} ${v.voiceURI}`.toLowerCase();
        const vLang = v.lang.toLowerCase();
        let score = 0;
        if (vLang === exactTag) score += 80;
        if (exactTag === 'en-in' || lang === 'en') {
          if (vLang === 'en-in' || (vLang.startsWith('en-') && INDIAN_ENGLISH_HINTS.some((h) => lowerName.includes(h)))) {
            score += 180;
          }
        }
        if (
          lowerName.includes('natural') ||
          lowerName.includes('neural') ||
          lowerName.includes('wavenet') ||
          lowerName.includes('studio') ||
          lowerName.includes('enhanced') ||
          lowerName.includes('premium')
        ) {
          score += 135;
        }
        if (lowerName.includes('online')) score += 75;
        if (lowerName.includes('google')) score += 60;
        if (wantsMale && isMaleVoice(v)) score += 260;
        if (wantsMale && isFemaleVoice(v)) score -= 240;
        if (wantsFemale && isFemaleVoice(v)) score += 200;
        if (
          lowerName.includes('espeak') ||
          lowerName.includes('festival') ||
          lowerName.includes('mbrola') ||
          lowerName.includes('compact') ||
          lowerName.includes('eloquence')
        ) {
          score -= 260;
        }
        return { v, score };
      })
      .sort((a, b) => b.score - a.score);

    const bestScore = scored[0].score;
    const topPool = scored.filter((item) => item.score >= bestScore - 30);
    return topPool[(preset.number - 1) % topPool.length]?.v || scored[0].v;
  };

  // Pass 1: Strict exact locale match + matching gender (e.g., Male Indian English en-IN, Male Hindi hi-IN)
  for (const tag of priorities) {
    const lowerTag = tag.toLowerCase();
    const exactMatches = voices.filter((v) => {
      const vLang = v.lang.toLowerCase();
      const lowerName = `${v.name} ${v.voiceURI}`.toLowerCase();
      if (vLang === lowerTag) return true;
      if (
        lowerTag === 'en-in' &&
        vLang.startsWith('en-') &&
        INDIAN_ENGLISH_HINTS.some((h) => lowerName.includes(h))
      ) {
        return true;
      }
      return false;
    });
    if (exactMatches.length === 0) continue;

    if (wantsMale) {
      const exactMale = exactMatches.filter((v) => isMaleVoice(v));
      if (exactMale.length > 0) {
        const chosen = scoreAndPick(exactMale, lowerTag);
        return { voice: chosen, bcp47: chosen.lang };
      }
      const exactNeutral = exactMatches.filter((v) => !isFemaleVoice(v));
      if (exactNeutral.length > 0) {
        const chosen = scoreAndPick(exactNeutral, lowerTag);
        return { voice: chosen, bcp47: chosen.lang };
      }
    } else {
      const chosen = scoreAndPick(exactMatches, lowerTag);
      return { voice: chosen, bcp47: chosen.lang };
    }
  }

  // Pass 2: Language prefix match preferring matching gender (so male voice never falls back to female)
  for (const tag of priorities) {
    const lowerTag = tag.toLowerCase();
    const prefix = lowerTag.split('-')[0];
    const prefixMatches = voices.filter(
      (v) => v.lang.toLowerCase().startsWith(`${prefix}-`) || v.lang.toLowerCase() === prefix
    );
    if (prefixMatches.length === 0) continue;

    if (wantsMale) {
      const maleMatches = prefixMatches.filter((v) => isMaleVoice(v));
      if (maleMatches.length > 0) {
        const chosen = scoreAndPick(maleMatches, lowerTag);
        return { voice: chosen, bcp47: chosen.lang };
      }
    }

    const chosen = scoreAndPick(prefixMatches, lowerTag);
    return { voice: chosen, bcp47: chosen.lang };
  }

  return { voice: null, bcp47: lang === 'en' ? 'en-IN' : priorities[0] };
}

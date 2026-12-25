import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, Check, X, ArrowRight, Volume2 } from 'lucide-react';
import { LanguageCode, useLanguage } from '../context/LanguageContext';
import { useGuide } from '../context/GuideContext';
import { getAppStrings } from '../data/appTranslations';
import { GUIDE_TRANSLATIONS } from '../data/guideTranslations';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface ModalCopy {
  subtitle: string;
  continueLabel: string;
  changeLaterHint: string;
}

const MODAL_COPY: Record<LanguageCode, ModalCopy> = {
  en: {
    subtitle: 'Pick your preferred language for check-ups, reports, and voice guidance.',
    continueLabel: 'Continue',
    changeLaterHint: 'Tap "Guide" for step-by-step voice help till medicine dispensing.'
  },
  hi: {
    subtitle: 'चेक-अप, रिपोर्ट और आवाज़ मार्गदर्शन के लिए अपनी पसंदीदा भाषा चुनें।',
    continueLabel: 'आगे बढ़ें',
    changeLaterHint: 'दवा मिलने तक एक-एक कदम आवाज़ गाइड के लिए "Guide" दबाएँ।'
  },
  hinglish: {
    subtitle: 'Check-up, report aur voice guide ke liye apni pasand ki language chunein.',
    continueLabel: 'Continue',
    changeLaterHint: 'Dawai milne tak step-by-step voice guide ke liye "Guide" dabayein.'
  },
  mr: {
    subtitle: 'तपासणी, अहवाल आणि मार्गदर्शनासाठी तुमची पसंतीची भाषा निवडा.',
    continueLabel: 'पुढे जा',
    changeLaterHint: 'औषध मिळेपर्यंत आवाजासह मार्गदर्शनासाठी "Guide" दाबा.'
  },
  bn: {
    subtitle: 'চেক-আপ, রিপোর্ট এবং নির্দেশনার জন্য আপনার পছন্দের ভাষা বেছে নিন।',
    continueLabel: 'এগিয়ে যান',
    changeLaterHint: 'ওষুধ নেওয়া পর্যন্ত ধাপে ধাপে গাইডের জন্য "Guide" চাপুন।'
  },
  ta: {
    subtitle: 'பரிசோதனை, அறிக்கைகள் மற்றும் வழிகாட்டலுக்கு உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்.',
    continueLabel: 'தொடரவும்',
    changeLaterHint: 'மருந்து பெறும் வரை வழிகாட்டலுக்கு "Guide" அழுத்தவும்.'
  },
  te: {
    subtitle: 'చెక్-అప్, నివేదికలు మరియు మార్గదర్శకత్వం కోసం మీ భాషను ఎంచుకోండి.',
    continueLabel: 'కొనసాగండి',
    changeLaterHint: 'మందు తీసుకునే వరకు గైడ్ కోసం "Guide" నొక్కండి.'
  },
  gu: {
    subtitle: 'તપાસ, રિપોર્ટ અને માર્ગદર્શન માટે તમારી પસંદગીની ભાષા પસંદ કરો.',
    continueLabel: 'આગળ વધો',
    changeLaterHint: 'દવા મળે ત્યાં સુધી ગાઈડ માટે "Guide" દબાવો.'
  }
};

export const LanguageSelectionModal: React.FC = () => {
  const {
    language,
    languages,
    isLanguageModalOpen,
    closeLanguageModal,
    confirmLanguageSelection
  } = useLanguage();

  const {
    startGuide,
    speakHindiWelcome,
    speakGuidePromptInLanguage,
    prefetchGuidePrompt,
    stopSpeech
  } = useGuide();

  const [selectedCode, setSelectedCode] = useState<LanguageCode>(language);
  const welcomeSpokenRef = useRef(false);
  const welcomeTimerRef = useRef<number | null>(null);
  const guidePromptTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (welcomeTimerRef.current !== null) {
      window.clearTimeout(welcomeTimerRef.current);
      welcomeTimerRef.current = null;
    }
    if (guidePromptTimerRef.current !== null) {
      window.clearTimeout(guidePromptTimerRef.current);
      guidePromptTimerRef.current = null;
    }
  };

  useModalScrollLock(isLanguageModalOpen);

  useEffect(() => {
    if (isLanguageModalOpen) {
      setSelectedCode(language);
      if (!welcomeSpokenRef.current) {
        welcomeSpokenRef.current = true;
        clearTimers();
        // Speak ONLY "choose the language" in Hindi immediately with Rohan's voice
        speakHindiWelcome();
        return () => clearTimers();
      }
    } else {
      clearTimers();
      welcomeSpokenRef.current = false;
    }
  }, [isLanguageModalOpen, language, speakHindiWelcome]);

  useEffect(() => {
    if (!isLanguageModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clearTimers();
        stopSpeech();
        closeLanguageModal();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isLanguageModalOpen, closeLanguageModal, stopSpeech]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  if (!portalTarget) return null;

  const ui = getAppStrings(selectedCode);
  const copy = MODAL_COPY[selectedCode] || MODAL_COPY.en;
  const guideBundle = GUIDE_TRANSLATIONS[selectedCode] || GUIDE_TRANSLATIONS.en;

  const handleSelectLanguage = (code: LanguageCode) => {
    clearTimers();
    stopSpeech();
    setSelectedCode(code);
    // Preload static local MP3s into RAM immediately so playback at 1s is instant (0 API calls)
    prefetchGuidePrompt(code);
    // Wait 1 second after language selection, then say to click the Guide button in that specific language
    guidePromptTimerRef.current = window.setTimeout(() => {
      guidePromptTimerRef.current = null;
      speakGuidePromptInLanguage(code);
    }, 1000);
  };

  const handleStartWithGuide = () => {
    clearTimers();
    confirmLanguageSelection(selectedCode);
    startGuide(selectedCode);
  };

  const handleContinueOnly = () => {
    clearTimers();
    stopSpeech();
    confirmLanguageSelection(selectedCode);
  };

  const handleClose = () => {
    clearTimers();
    stopSpeech();
    closeLanguageModal();
  };

  return createPortal(
    <AnimatePresence>
      {isLanguageModalOpen && (
        <motion.div
          key="language-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="language-modal-title"
          className="fixed inset-0 z-[210] flex items-end sm:items-center justify-center p-2.5 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm overscroll-contain"
          onClick={handleClose}
        >
          <motion.div
            key="language-modal-panel"
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200/90 dark:border-slate-700/80 overflow-hidden"
          >
            {/* Header */}
            <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200/70 dark:border-teal-800/70 flex items-center justify-center shrink-0">
                  <Globe className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-teal-600 dark:text-teal-400" />
                </div>
                <h2
                  id="language-modal-title"
                  className="text-base sm:text-xl font-semibold text-slate-900 dark:text-white leading-tight truncate"
                >
                  {ui.selectLanguageHeader}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close language selector"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Language Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-6 py-3.5 sm:py-4">
              <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2 sm:gap-2.5">
                {languages.map((item) => {
                  const isSelected = item.code === selectedCode;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => handleSelectLanguage(item.code)}
                      aria-pressed={isSelected}
                      className={`group w-full min-h-[54px] sm:min-h-[58px] text-left px-2.5 sm:px-4 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-1.5 sm:gap-2.5 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 ${
                        isSelected
                          ? 'bg-teal-50/90 dark:bg-teal-950/60 border-teal-500 dark:border-teal-400 text-teal-950 dark:text-teal-50 shadow-xs'
                          : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                        <span className="text-lg sm:text-xl leading-none shrink-0" aria-hidden="true">
                          {item.flag}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block text-[13px] sm:text-sm font-semibold leading-snug break-words">
                            {item.nativeName}
                          </span>
                          {item.nativeName !== item.label && (
                            <span
                              className={`block text-[11px] sm:text-xs leading-tight truncate ${
                                isSelected
                                  ? 'text-teal-700 dark:text-teal-300'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {item.label}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-teal-600 border-teal-600 dark:bg-teal-500 dark:border-teal-500 text-white'
                            : 'border-slate-300 dark:border-slate-600 group-hover:border-slate-400'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected && <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleStartWithGuide}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[48px] sm:min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
                >
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>{guideBundle.guideButtonLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={handleContinueOnly}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[46px] sm:min-h-[44px] rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 text-sm font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
                >
                  <span>{copy.continueLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug text-center">
                {copy.changeLaterHint}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    portalTarget
  );
};

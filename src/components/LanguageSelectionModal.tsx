import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, Check, X, ArrowRight } from 'lucide-react';
import { LanguageCode, useLanguage } from '../context/LanguageContext';
import { getAppStrings } from '../data/appTranslations';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface ModalCopy {
  subtitle: string;
  continueLabel: string;
  changeLaterHint: string;
}

const MODAL_COPY: Record<LanguageCode, ModalCopy> = {
  en: {
    subtitle: 'Pick your preferred language for check-ups, reports, and voice guidance.',
    continueLabel: 'Continue in English',
    changeLaterHint: 'You can change this anytime from the top bar.'
  },
  hi: {
    subtitle: 'चेक-अप, रिपोर्ट और आवाज़ मार्गदर्शन के लिए अपनी पसंदीदा भाषा चुनें।',
    continueLabel: 'हिंदी में जारी रखें',
    changeLaterHint: 'आप इसे कभी भी ऊपर बार से बदल सकते हैं।'
  },
  hinglish: {
    subtitle: 'Check-up, report aur voice guide ke liye apni pasand ki language chunein.',
    continueLabel: 'Hinglish me Continue Karein',
    changeLaterHint: 'Aap ise kabhi bhi upar bar se badal sakte hain.'
  },
  mr: {
    subtitle: 'तपासणी, अहवाल आणि मार्गदर्शनासाठी तुमची पसंतीची भाषा निवडा.',
    continueLabel: 'मराठीत पुढे जा',
    changeLaterHint: 'तुम्ही हे कधीही वरच्या बारमधून बदलू शकता.'
  },
  bn: {
    subtitle: 'চেক-আপ, রিপোর্ট এবং নির্দেশনার জন্য আপনার পছন্দের ভাষা বেছে নিন।',
    continueLabel: 'বাংলায় চালিয়ে যান',
    changeLaterHint: 'আপনি যেকোনো সময় উপরের বার থেকে এটি পরিবর্তন করতে পারবেন।'
  },
  ta: {
    subtitle: 'பரிசோதனை, அறிக்கைகள் மற்றும் வழிகாட்டலுக்கு உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்.',
    continueLabel: 'தமிழில் தொடரவும்',
    changeLaterHint: 'இதை எப்போது வேண்டுமானாலும் மேலிருந்து மாற்றலாம்.'
  },
  te: {
    subtitle: 'చెక్-అప్, నివేదికలు మరియు మార్గదర్శకత్వం కోసం మీ భాషను ఎంచుకోండి.',
    continueLabel: 'తెలుగులో కొనసాగండి',
    changeLaterHint: 'దీన్ని ఎప్పుడైనా పై బార్ నుండి మార్చుకోవచ్చు.'
  },
  gu: {
    subtitle: 'તપાસ, રિપોર્ટ અને માર્ગદર્શન માટે તમારી પસંદગીની ભાષા પસંદ કરો.',
    continueLabel: 'ગુજરાતીમાં આગળ વધો',
    changeLaterHint: 'તમે આને ગમે ત્યારે ઉપરના બારમાંથી બદલી શકો છો.'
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

  const [selectedCode, setSelectedCode] = useState<LanguageCode>(language);

  useModalScrollLock(isLanguageModalOpen);

  useEffect(() => {
    if (isLanguageModalOpen) {
      setSelectedCode(language);
    }
  }, [isLanguageModalOpen, language]);

  useEffect(() => {
    if (!isLanguageModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeLanguageModal();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isLanguageModalOpen, closeLanguageModal]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  if (!portalTarget) return null;

  const ui = getAppStrings(selectedCode);
  const copy = MODAL_COPY[selectedCode] || MODAL_COPY.en;

  return createPortal(
    <AnimatePresence>
      {isLanguageModalOpen && (
        <motion.div
          key="language-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="language-modal-title"
          aria-describedby="language-modal-desc"
          className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm overscroll-contain"
          onClick={closeLanguageModal}
        >
          <motion.div
            key="language-modal-panel"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200/90 dark:border-slate-700/80 overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-5 flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200/70 dark:border-teal-800/70 flex items-center justify-center shrink-0 mt-0.5">
                  <Globe className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="language-modal-title"
                    className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white leading-tight"
                  >
                    {ui.selectLanguageHeader}
                  </h2>
                  <p
                    id="language-modal-desc"
                    className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                  >
                    {copy.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeLanguageModal}
                aria-label="Close language selector"
                className="p-2 -mr-2 -mt-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Language Grid */}
            <div className="px-6 py-5 max-h-[60dvh] overflow-y-auto">
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
                {languages.map((item) => {
                  const isSelected = item.code === selectedCode;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setSelectedCode(item.code)}
                      aria-pressed={isSelected}
                      className={`group w-full min-h-[60px] text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 ${
                        isSelected
                          ? 'bg-teal-50/90 dark:bg-teal-950/60 border-teal-500 dark:border-teal-400 text-teal-950 dark:text-teal-50 shadow-xs'
                          : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl leading-none shrink-0" aria-hidden="true">
                          {item.flag}
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-semibold leading-snug truncate">
                            {item.nativeName}
                          </span>
                          {item.nativeName !== item.label && (
                            <span
                              className={`block text-xs leading-tight truncate ${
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
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-teal-600 border-teal-600 dark:bg-teal-500 dark:border-teal-500 text-white'
                            : 'border-slate-300 dark:border-slate-600 group-hover:border-slate-400'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Action */}
            <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                {copy.changeLaterHint}
              </p>
              <button
                type="button"
                onClick={() => confirmLanguageSelection(selectedCode)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
              >
                <span>{copy.continueLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    portalTarget
  );
};

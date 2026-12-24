import React from 'react';
import { Globe, ChevronDown } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface LanguageSelectorProps {
  variant?: 'light' | 'dark' | 'transparent';
  className?: string;
  align?: 'left' | 'right';
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'light',
  className = ''
}) => {
  const { language, languages, t, isLanguageModalOpen, openLanguageModal } = useLanguage();
  const currentOption = languages.find((l) => l.code === language) || languages[0];

  const buttonStyles = {
    light:
      'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700 shadow-2xs',
    dark:
      'bg-teal-900/60 hover:bg-teal-900/80 text-teal-100 border border-teal-500/30 shadow-xs backdrop-blur-xs',
    transparent:
      'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-transparent'
  }[variant];

  return (
    <div className={`relative inline-block text-left ${className}`}>
      <button
        type="button"
        onClick={openLanguageModal}
        className={`flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] rounded-xl text-xs font-medium transition-all cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 ${buttonStyles}`}
        aria-expanded={isLanguageModalOpen}
        aria-haspopup="dialog"
        title={t.languageSelect}
      >
        <Globe
          className={`w-3.5 h-3.5 shrink-0 ${
            variant === 'dark' ? 'text-teal-300' : 'text-teal-600 dark:text-teal-400'
          }`}
        />
        <span className="sm:hidden text-[11px] font-semibold uppercase">{currentOption.code}</span>
        <span className="hidden sm:inline text-xs font-semibold">{currentOption.nativeName}</span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform duration-200 ${
            isLanguageModalOpen ? 'rotate-180' : ''
          } ${variant === 'dark' ? 'text-teal-300' : 'text-slate-400 dark:text-slate-400'}`}
        />
      </button>
    </div>
  );
};

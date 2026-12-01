import React from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, X, RefreshCw } from 'lucide-react';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface MapsQuotaLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MapsQuotaLimitModal: React.FC<MapsQuotaLimitModalProps> = ({ isOpen, onClose }) => {
  useModalScrollLock(isOpen);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="maps-quota-modal-title"
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-900/55 dark:bg-slate-950/75 backdrop-blur-sm overscroll-contain"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 8 }}
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-amber-200 dark:border-amber-800/70 overflow-hidden transition-colors"
      >
        <div className="bg-gradient-to-r from-amber-500 to-orange-500 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-[10px] font-semibold tracking-wider uppercase text-amber-100 block">
                Google Maps Free Tier Notice
              </span>
              <h2 id="maps-quota-modal-title" className="text-base font-bold leading-tight text-white">
                Daily Maps Limit Reached
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notice"
            className="p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            Google Maps Platform quota reached for today (free limit of{' '}
            <strong className="font-semibold text-slate-900 dark:text-white">100 requests/day per API</strong>).
          </p>

          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 leading-relaxed">
            <RefreshCw className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              The free quota resets automatically every <strong>24 hours</strong>. You can continue using the app—nearby clinic lookup will automatically fall back to OpenStreetMap data at no cost.
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            If you are the app owner, visit the{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-700 dark:text-amber-300 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs uppercase tracking-wider shadow-sm transition-colors cursor-pointer"
            >
              OK, Continue with Free Backup
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

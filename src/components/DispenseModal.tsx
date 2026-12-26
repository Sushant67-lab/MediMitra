import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  X,
  Pill,
  ShieldCheck,
  AlertTriangle,
  Clock
} from 'lucide-react';
import { OtcMedicine, UserProfile } from '../types/medical';
import {
  getMedicineInventory,
  DEFAULT_SERVO_CONFIG
} from '../services/dispensingService';
import { MedicineInventory, ServoConfig } from '../types/dispensing';
import { useLanguage } from '../context/LanguageContext';
import { getAppStrings } from '../data/appTranslations';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface DispenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  medicine: OtcMedicine;
  patientProfile: UserProfile;
  onProceedToPayment: (quantity: number, servoConfig: ServoConfig) => void;
}

export const DispenseModal: React.FC<DispenseModalProps> = ({
  isOpen,
  onClose,
  medicine,
  patientProfile,
  onProceedToPayment
}) => {
  const { language } = useLanguage();
  const ui = getAppStrings(language);
  useModalScrollLock(isOpen);

  const preferredQuantity = medicine.preferredQuantity || 1;
  const [stockInfo, setStockInfo] = useState<MedicineInventory | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedDosage, setConfirmedDosage] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadInventory();
      setConfirmedDosage(false);
      setErrorMsg(null);
    }
  }, [isOpen, medicine]);

  const loadInventory = async () => {
    try {
      const inv = await getMedicineInventory(medicine.name);
      setStockInfo(inv);
    } catch {
      // Non-fatal fallback
    }
  };

  const getLocalizedUnit = () => {
    const lowerName = medicine.name.toLowerCase();
    const u =
      medicine.unitLabel ||
      (lowerName.includes('sachet')
        ? 'sachet'
        : lowerName.includes('powder') || lowerName.includes('lotion') || lowerName.includes('suspension') || lowerName.includes('spray')
          ? 'bottle'
          : lowerName.includes('ointment') || lowerName.includes('cream')
            ? 'tube'
            : lowerName.includes('strip') || lowerName.includes('lozenge')
              ? 'pack'
              : 'tablet');

    switch (u) {
      case 'sachet': return ui.unitSachet;
      case 'bottle': return ui.unitBottle;
      case 'tube': return ui.unitTube;
      case 'pack': return ui.unitPack;
      default: return ui.unitTablet;
    }
  };

  const handleDispenseSubmit = () => {
    if (!confirmedDosage) {
      setErrorMsg(ui.checkboxRequiredErr);
      return;
    }

    if (stockInfo && stockInfo.availableQuantity < preferredQuantity) {
      setErrorMsg(`${ui.insufficientStockErr} (${stockInfo.availableQuantity})`);
      return;
    }

    onProceedToPayment(preferredQuantity, { ...DEFAULT_SERVO_CONFIG });
    onClose();
  };

  if (!isOpen) return null;

  const isOutOfStock = stockInfo !== null && stockInfo.availableQuantity < preferredQuantity;
  const canSubmit = confirmedDosage && !isOutOfStock;
  const localizedUnit = getLocalizedUnit();
  const patientDisplayName = patientProfile.name?.trim() || ui.patientWord;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-sm overflow-y-auto overscroll-contain">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-8 transition-colors"
      >
        {/* Clean Modal Header */}
        <div className="bg-gradient-to-r from-teal-700 to-teal-800 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-teal-100">
              <Pill className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-semibold tracking-wider uppercase text-teal-200">
                {ui.verifiedOtcBadge}
              </span>
              <h2 className="text-base font-semibold leading-tight">{ui.authorizeDispenseTitle}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Medicine Name & Dosage Summary */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white text-base leading-snug">
                  {medicine.name}
                </h3>
                <p className="text-xs text-teal-700 dark:text-teal-400 font-medium mt-0.5">
                  {medicine.category}
                </p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-lg bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800 font-semibold shrink-0">
                {preferredQuantity} {localizedUnit}
              </span>
            </div>

            {/* Dosage & When to Take */}
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>{ui.dosageGuideLabel}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {medicine.dosageGuide}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/70 text-xs">
              <span className="font-medium text-emerald-900 dark:text-emerald-200">
                {ui.dispenserStockLabel}:{' '}
                {stockInfo ? (
                  <strong className="font-semibold">
                    {stockInfo.availableQuantity} {stockInfo.unit} {ui.availableLabel}
                  </strong>
                ) : (
                  <span>{ui.checkingStock}</span>
                )}
              </span>
              {stockInfo && (
                <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  {ui.slotBadge} #{stockInfo.slotNumber}
                  {stockInfo.marketPriceRange ? ` • MRP ${stockInfo.marketPriceRange}` : ''}
                </span>
              )}
            </div>

            {medicine.childDosageNote && (
              <p className="text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-200 dark:border-amber-500/35">
                <strong>{ui.pediatricNoteLabel}:</strong> {medicine.childDosageNote}
              </p>
            )}

            {medicine.safetyCaution && (
              <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-200 dark:border-amber-500/35">
                <strong>{ui.cautionShort}:</strong> {medicine.safetyCaution}
              </p>
            )}
          </div>

          {isOutOfStock && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{ui.outOfStock}</span>
            </div>
          )}

          {/* Single Clinical Authorization Checkbox */}
          <div className="space-y-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              {ui.requiredAuthTitle}
            </span>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition-colors">
              <input
                type="checkbox"
                checked={confirmedDosage}
                onChange={(e) => setConfirmedDosage(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-teal-600 focus:ring-teal-500 cursor-pointer shrink-0"
              />
              <span className="leading-relaxed">
                {ui.confirmDosageText(medicine.dosageGuide, patientDisplayName, patientProfile.age)}
              </span>
            </label>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="p-5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-end gap-3">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer w-full sm:w-auto"
            >
              {ui.cancelBtn}
            </button>
            <button
              type="button"
              onClick={handleDispenseSubmit}
              disabled={!canSubmit}
              className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer w-full sm:w-auto"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{ui.proceedToQrBtn}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

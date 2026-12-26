import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  X,
  CheckCircle2,
  QrCode,
  Clock,
  ShieldCheck,
  RefreshCw,
  Loader2
} from 'lucide-react';
import { OtcMedicine, UserProfile } from '../types/medical';
import { DispensingCommand, ServoConfig } from '../types/dispensing';
import { useLanguage } from '../context/LanguageContext';
import { getAppStrings } from '../data/appTranslations';
import { getMedicinePrice } from '../services/paymentService';
import { createQrFirestoreDispenseCommand } from '../services/dispensingService';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export { getMedicinePrice };

interface PaymentQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  medicine: OtcMedicine;
  quantity: number;
  patientProfile: UserProfile;
  servoConfig?: ServoConfig;
  onPaymentSuccess: (paymentDetails: {
    transactionId: string;
    amount: number;
    paymentMethod: string;
    timestamp: string;
    command?: DispensingCommand | null;
  }) => void;
}

const generateTransactionId = () =>
  `TXN-MM-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

export const PaymentQrModal: React.FC<PaymentQrModalProps> = ({
  isOpen,
  onClose,
  medicine,
  quantity,
  patientProfile,
  servoConfig,
  onPaymentSuccess
}) => {
  const { language } = useLanguage();
  const ui = getAppStrings(language);
  useModalScrollLock(isOpen);

  const unitPrice =
    typeof medicine.unitPriceInr === 'number'
      ? medicine.unitPriceInr
      : getMedicinePrice(medicine.name);
  const totalAmount = unitPrice * quantity;

  const [transactionId, setTransactionId] = useState<string>(generateTransactionId);
  const [phase, setPhase] = useState<'READY' | 'VERIFYING' | 'EXPIRED'>('READY');
  const [timerSeconds, setTimerSeconds] = useState(300);

  const confirmTimerRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);
  const onPaymentSuccessRef = useRef(onPaymentSuccess);
  onPaymentSuccessRef.current = onPaymentSuccess;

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

  // Reset modal state cleanly whenever opened/closed
  useEffect(() => {
    if (!isOpen) {
      if (confirmTimerRef.current) {
        clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
      triggeredRef.current = false;
      setPhase('READY');
      return;
    }

    triggeredRef.current = false;
    setTransactionId(generateTransactionId());
    setPhase('READY');
    setTimerSeconds(300);

    const countdown = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(countdown);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(countdown);
      if (confirmTimerRef.current) {
        clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
    };
  }, [isOpen, medicine.name, quantity]);

  useEffect(() => {
    if (timerSeconds === 0 && phase === 'READY') {
      setPhase('EXPIRED');
    }
  }, [timerSeconds, phase]);

  if (!isOpen) return null;

  const minutes = Math.floor(timerSeconds / 60);
  const seconds = timerSeconds % 60;
  const formattedTime = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  const localizedUnit = getLocalizedUnit();

  const handleConfirmPaid = () => {
    if (phase !== 'READY' || triggeredRef.current) return;
    triggeredRef.current = true;
    setPhase('VERIFYING');

    const activeTxId = transactionId;
    confirmTimerRef.current = window.setTimeout(async () => {
      confirmTimerRef.current = null;
      // Write directly to Firestore dispensing_commands so the online ESP32 picks it up automatically
      const firestoreCommand = await createQrFirestoreDispenseCommand({
        medicineName: medicine.name,
        quantity,
        userId: patientProfile.id || 'kiosk_user',
        userEmail: patientProfile.email || 'patient@medimitra.local',
        paymentTransactionId: activeTxId,
        paymentAmount: totalAmount,
        customServoConfig: servoConfig
      });

      onPaymentSuccessRef.current({
        transactionId: activeTxId,
        amount: totalAmount,
        paymentMethod: 'UPI_QR',
        timestamp: new Date().toISOString(),
        command: firestoreCommand
      });
    }, 2000);
  };

  const handleRefreshSession = () => {
    setTransactionId(generateTransactionId());
    setTimerSeconds(300);
    setPhase('READY');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-sm overflow-y-auto overscroll-contain">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.94 }}
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-6 transition-colors"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-700 via-teal-800 to-teal-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-teal-100">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-semibold tracking-wider uppercase text-teal-200 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                {ui.secureCheckoutBadge}
              </span>
              <h2 className="text-base font-semibold leading-tight">
                {ui.scanQrTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={phase === 'VERIFYING'}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Order Summary Strip */}
          <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">{ui.prescribedProductLabel}</span>
              <span className="font-bold text-slate-900 dark:text-white text-sm block truncate">{medicine.name}</span>
              <span className="text-[11px] text-teal-700 dark:text-teal-400 block">
                {quantity} {localizedUnit} × ₹{unitPrice}
              </span>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block uppercase font-medium">{ui.totalToPayLabel}</span>
              <span className="text-xl font-bold text-teal-900 dark:text-teal-300">₹{totalAmount}</span>
            </div>
          </div>

          {phase === 'VERIFYING' && (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-teal-600 dark:text-teal-400 animate-spin" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {ui.verifyingPayment}
                </p>
                <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                  {ui.dispatchingEsp32}
                </p>
              </div>
            </div>
          )}

          {phase === 'EXPIRED' && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-center space-y-3">
              <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                {ui.qrExpiresIn} 0:00
              </p>
              <button
                type="button"
                onClick={handleRefreshSession}
                className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Refresh QR Code</span>
              </button>
            </div>
          )}

          {phase === 'READY' && (
            <div className="space-y-4">
              {/* Provided UPI QR Code */}
              <div className="flex flex-col items-center justify-center p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 text-center space-y-3">
                <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                  <img
                    src="./assets/payment_qr.png"
                    alt="UPI Payment QR Code"
                    className="w-52 h-52 sm:w-56 sm:h-56 object-contain rounded-lg"
                  />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed px-2">
                  {ui.scanAnyUpiHint}
                </p>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                <span className="font-mono">Order: {transactionId}</span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{ui.qrExpiresIn}</span>{' '}
                  <strong className="text-slate-700 dark:text-slate-200 font-mono">{formattedTime}</strong>
                </span>
              </div>

              <button
                type="button"
                onClick={handleConfirmPaid}
                className="w-full py-3.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{ui.iHavePaidBtn}</span>
              </button>
            </div>
          )}

          {phase !== 'VERIFYING' && (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 px-3 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium cursor-pointer"
            >
              {ui.cancelTransactionBtn}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

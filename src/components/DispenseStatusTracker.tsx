import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  XCircle,
  RotateCw
} from 'lucide-react';
import { DispensingCommand, DispenseStatus, DispenserDevice } from '../types/dispensing';
import {
  subscribeToDispensingCommand,
  simulatePhysicalServoDispensing,
  subscribeToDeviceStatus,
  isDeviceOnlineNow
} from '../services/dispensingService';
import { useLanguage } from '../context/LanguageContext';
import { getAppStrings } from '../data/appTranslations';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface DispenseStatusTrackerProps {
  command: DispensingCommand;
  onDismiss: () => void;
  onDispenseComplete?: (command: DispensingCommand) => void;
}

export const DispenseStatusTracker: React.FC<DispenseStatusTrackerProps> = ({
  command: initialCommand,
  onDismiss,
  onDispenseComplete
}) => {
  const { language } = useLanguage();
  const ui = getAppStrings(language);
  useModalScrollLock(true);

  const [command, setCommand] = useState<DispensingCommand>(initialCommand);
  const [deviceInfo, setDeviceInfo] = useState<DispenserDevice | null>(null);
  const [, setTick] = useState(0);
  const autoDispenseTriggeredRef = React.useRef(false);
  const deviceOnlineRef = React.useRef(false);
  const commandStatusRef = React.useRef(initialCommand.status);
  commandStatusRef.current = command.status;

  const completedNotifiedRef = React.useRef(false);

  useEffect(() => {
    autoDispenseTriggeredRef.current = false;
    completedNotifiedRef.current = false;
    setCommand(initialCommand);
  }, [initialCommand.commandId]);

  useEffect(() => {
    if (command.status === 'COMPLETED' && !completedNotifiedRef.current) {
      completedNotifiedRef.current = true;
      onDispenseComplete?.(command);
    }
  }, [command, onDispenseComplete]);

  useEffect(() => {
    const unsubscribe = subscribeToDispensingCommand(
      command.commandId,
      (updatedCmd) => {
        setCommand(updatedCmd);
      }
    );

    const unsubDevice = subscribeToDeviceStatus(command.deviceId, (dev) => {
      setDeviceInfo(dev);
      deviceOnlineRef.current = isDeviceOnlineNow(dev);
    });
    const timer = setInterval(() => setTick(t => t + 1), 10000);

    return () => {
      unsubscribe();
      unsubDevice();
      clearInterval(timer);
    };
  }, [command.commandId, command.deviceId]);

  const isDeviceOnline = isDeviceOnlineNow(deviceInfo);
  deviceOnlineRef.current = isDeviceOnline;

  // Automatically complete offline simulation only when no physical ESP32 is online
  useEffect(() => {
    if (autoDispenseTriggeredRef.current || command.status !== 'PENDING') return;

    if (command.commandId.startsWith('LOCAL-CMD-')) {
      autoDispenseTriggeredRef.current = true;
      void simulatePhysicalServoDispensing(
        command.commandId,
        undefined,
        command,
        (updated) => setCommand(updated)
      );
      return;
    }

    const autoTimer = window.setTimeout(() => {
      if (
        !autoDispenseTriggeredRef.current &&
        commandStatusRef.current === 'PENDING' &&
        !deviceOnlineRef.current
      ) {
        autoDispenseTriggeredRef.current = true;
        void simulatePhysicalServoDispensing(
          command.commandId,
          undefined,
          command,
          (updated) => setCommand(updated)
        );
      }
    }, 1500);

    return () => clearTimeout(autoTimer);
  }, [command]);

  const getStatusStepIndex = (status: DispenseStatus): number => {
    switch (status) {
      case 'WAITING_CONFIRMATION': return 0;
      case 'PENDING': return 1;
      case 'PROCESSING': return 2;
      case 'COMPLETED': return 3;
      default: return 1;
    }
  };

  const currentStep = getStatusStepIndex(command.status);
  const isPending = command.status === 'PENDING';
  const isProcessing = command.status === 'PROCESSING';
  const isCompleted = command.status === 'COMPLETED';
  const isFailed = command.status === 'FAILED';
  const isCancelled = command.status === 'CANCELLED';

  const steps = [
    { label: ui.step1Label, desc: ui.step1Desc },
    { label: ui.step2Label, desc: ui.step2Desc },
    { label: ui.step3Label, desc: ui.step3Desc },
    { label: ui.step4Label, desc: ui.step4Desc }
  ];

  const modalContent = (
    <div
      className="fixed inset-0 z-[45] flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-sm overflow-y-auto overscroll-contain animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={command.medicineName}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: -12 }}
        className="w-full max-w-2xl my-auto bg-white dark:bg-slate-900 rounded-3xl border-2 border-teal-500/30 dark:border-teal-500/40 shadow-2xl overflow-hidden p-5 sm:p-6 space-y-5 transition-colors"
      >
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
            isCompleted
              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
              : isFailed
              ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
              : 'bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
          }`}>
            {isCompleted ? (
              <CheckCircle2 className="w-6 h-6" />
            ) : isFailed || isCancelled ? (
              <XCircle className="w-6 h-6" />
            ) : (
              <RotateCw className="w-6 h-6 animate-spin" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                {command.commandId}
              </span>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                isCompleted
                  ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                  : isFailed || isCancelled
                  ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300'
                  : 'bg-teal-100 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300'
              }`}>
                {command.status}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {isCompleted
                ? ui.statusCompletedTitle
                : isProcessing
                ? ui.statusProcessingTitle
                : isPending
                ? ui.statusPendingTitle
                : isFailed
                ? ui.statusFailedTitle
                : isCancelled
                ? ui.statusCancelledTitle
                : ui.statusDefaultTitle}
            </h2>
          </div>
        </div>
      </div>

      {/* Prominent Dispensed Confirmation Banner */}
      {isCompleted && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                {ui.statusCompletedTitle}
              </h3>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                {command.medicineName} ({command.requestedQuantity}) — ready to collect from dispenser tray.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
          >
            {ui.doneReturnBtn}
          </button>
        </div>
      )}

      {/* Progress Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        {steps.map((st, i) => {
          const isPassed = currentStep > i || isCompleted;
          const isCurrent = currentStep === i && !isCompleted;
          return (
            <div
              key={i}
              className={`p-3 rounded-2xl border transition-all ${
                isPassed
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-700/70 text-emerald-950 dark:text-emerald-100'
                  : isCurrent
                  ? 'bg-teal-50/80 dark:bg-teal-950/50 border-teal-400 dark:border-teal-500 text-teal-950 dark:text-white ring-2 ring-teal-500/20 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700 text-slate-400 dark:text-slate-500'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                  isPassed
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                    ? 'bg-teal-600 text-white animate-pulse'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                }`}>
                  {isPassed ? '✓' : i + 1}
                </div>
                <span className="text-xs font-semibold">{st.label}</span>
              </div>
              <p className="text-[10px] leading-tight text-slate-500 dark:text-slate-400 font-normal">
                {st.desc}
              </p>
            </div>
          );
        })}
      </div>

      {/* Essential Medicine Summary */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-slate-700 gap-2">
          <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">{ui.prescribedItemLabel}</span>
          <span className="font-bold text-slate-900 dark:text-white text-right">{command.medicineName}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">{ui.authorizedQtyLabel}</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {command.requestedQuantity}
          </span>
        </div>
      </div>

      {/* Footer Controls */}
      {(isCompleted || isCancelled || isFailed) && (
        <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onDismiss}
            className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer w-full sm:w-auto"
          >
            {ui.doneReturnBtn}
          </button>
        </div>
      )}
      </motion.div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { Header } from './components/Header';
import { FrontPage } from './components/FrontPage';
import { TriageChatbot } from './components/TriageChatbot';
import { TriageResultView } from './components/TriageResultView';
import { DoctorLocator } from './components/DoctorLocator';
import { AuthScreen } from './components/AuthScreen';
import { AuthModal } from './components/AuthModal';
import { Esp32HardwareGuideModal } from './components/Esp32HardwareGuideModal';
import { Esp32PasswordModal } from './components/Esp32PasswordModal';
import { MapsQuotaLimitModal } from './components/MapsQuotaLimitModal';
import { LanguageSelectionModal } from './components/LanguageSelectionModal';
import {
  UserProfile,
  UserLocation,
  SymptomCategory,
  TriageAssessment
} from './types/medical';
import {
  saveUserProfileToFirestore,
  saveAssessmentToFirestore,
  getUserLocationByEmail,
  logOutFromFirebase
} from './services/firebase';
import { resolveAndTrackUserLocationByEmail } from './services/realLocationDoctorService';
import { syncInventoryOnStartup } from './services/dispensingService';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { GuideProvider, useGuide } from './context/GuideContext';
import { ThemeProvider } from './context/ThemeContext';

const INITIAL_PROFILE: UserProfile = {
  id: 'user-default',
  name: '',
  email: '',
  age: 30,
  ageCategory: 'adult',
  sex: 'female',
  isPregnantOrNursing: false
};

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

function MainApp() {
  const { t, openLanguageModal } = useLanguage();
  const { setActiveStep } = useGuide();

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [isQuotaPopupOpen, setIsQuotaPopupOpen] = useState(false);
  const lastQuotaDismissedRef = useRef<number>(0);

  // Authentication State (requires verified email session — guest mode disabled)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const authFlag = localStorage.getItem('curahealth_auth') === 'true';
      if (!authFlag) return false;
      const storedEmail = (localStorage.getItem('curahealth_user_email') || '').trim().toLowerCase();
      if (storedEmail && storedEmail.includes('@') && storedEmail !== 'patient@medimitra.local') {
        return true;
      }
      const saved = localStorage.getItem('curahealth_patient_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        const pEmail = String(parsed?.email || '').trim().toLowerCase();
        return Boolean(pEmail && pEmail.includes('@') && pEmail !== 'patient@medimitra.local');
      }
      return false;
    } catch {
      return false;
    }
  });

  // Patient profile state
  const [currentProfile, setCurrentProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('curahealth_patient_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const storedEmail = localStorage.getItem('curahealth_user_email');
          if (storedEmail) {
            parsed.email = storedEmail;
          }
          return parsed;
        }
      }
      return INITIAL_PROFILE;
    } catch {
      return INITIAL_PROFILE;
    }
  });

  const [trackedLocation, setTrackedLocation] = useState<UserLocation | null>(() => {
    return currentProfile.location || null;
  });

  // Navigation View State
  const [currentView, setCurrentView] = useState<'front' | 'triage_chat' | 'triage_result' | 'doctors'>('front');
  const [activeSymptom, setActiveSymptom] = useState<SymptomCategory>('fever');
  const [userCustomNote, setUserCustomNote] = useState<string | undefined>(undefined);
  const [currentAssessment, setCurrentAssessment] = useState<TriageAssessment | null>(null);
  const [isAssessmentSaved, setIsAssessmentSaved] = useState<boolean>(false);
  const [dispensedAssessmentIds, setDispensedAssessmentIds] = useState<Set<string>>(() => {
    try {
      const raw = sessionStorage.getItem('medimitra_dispensed_assessments_v1');
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set(parsed.filter((v): v is string => typeof v === 'string'))
        : new Set();
    } catch {
      return new Set();
    }
  });
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isHardwareGuideOpen, setIsHardwareGuideOpen] = useState(false);
  const [isEsp32PasswordOpen, setIsEsp32PasswordOpen] = useState(false);
  const [isEsp32Authorized, setIsEsp32Authorized] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('medimitra_esp32_operator') === '1';
    } catch {
      return false;
    }
  });
  const [pendingEsp32Action, setPendingEsp32Action] = useState<(() => void) | null>(null);

  // Always populate/replenish medicine stock in Firestore when the app starts
  useEffect(() => {
    void syncInventoryOnStartup();
  }, []);

  // Sync the active voice guide step whenever the user navigates between authenticated screens
  useEffect(() => {
    if (!isAuthenticated) return;
    if (currentView === 'front') {
      setActiveStep('front');
    } else if (currentView === 'triage_chat') {
      setActiveStep('triage_chat');
    } else if (currentView === 'triage_result') {
      if (currentAssessment?.id && dispensedAssessmentIds.has(currentAssessment.id)) {
        setActiveStep('triage_result_report_only');
      } else {
        const sev = currentAssessment?.severity;
        if (sev === 'emergency' || sev === 'severe') {
          setActiveStep('triage_result_severe');
        } else if (sev === 'moderate') {
          setActiveStep('triage_result_moderate');
        } else {
          setActiveStep('triage_result_mild');
        }
      }
    } else if (currentView === 'doctors') {
      setActiveStep('doctors');
    }
  }, [isAuthenticated, currentView, currentAssessment?.id, currentAssessment?.severity, dispensedAssessmentIds, setActiveStep]);

  // Listen for Google Maps Platform quota/auth failure notifications (Case A)
  useEffect(() => {
    const onQuotaExceeded = () => {
      setQuotaExceeded(true);
      const now = Date.now();
      if (now - lastQuotaDismissedRef.current > 60000) {
        setIsQuotaPopupOpen(true);
      }
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const handleCloseQuotaPopup = useCallback(() => {
    lastQuotaDismissedRef.current = Date.now();
    setIsQuotaPopupOpen(false);
  }, []);

  const handleLocationUpdated = useCallback((loc: UserLocation) => {
    setTrackedLocation(loc);
    setCurrentProfile((prev) => ({
      ...prev,
      location: loc
    }));
  }, []);

  // Automatically load email-linked location from Firestore and track live original GPS location on sign-in
  useEffect(() => {
    const cleanEmail = (currentProfile.email || '').trim().toLowerCase();
    if (!isAuthenticated || !cleanEmail || !cleanEmail.includes('@') || cleanEmail === 'patient@medimitra.local') {
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const storedByEmail = await getUserLocationByEmail(cleanEmail, currentProfile.id);
        if (!cancelled && storedByEmail) {
          handleLocationUpdated(storedByEmail);
        }

        const resolved = await resolveAndTrackUserLocationByEmail(cleanEmail, currentProfile);
        if (!cancelled && resolved) {
          handleLocationUpdated(resolved);
        }
      } catch {
        // Non-fatal background tracking fallback
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, currentProfile.email, currentProfile.id, handleLocationUpdated]);

  const requestEsp32Access = (onGranted: () => void) => {
    if (isEsp32Authorized) {
      onGranted();
      return;
    }
    setPendingEsp32Action(() => onGranted);
    setIsEsp32PasswordOpen(true);
  };

  // Save profile to localStorage
  useEffect(() => {
    try {
      if (currentProfile.name || currentProfile.email) {
        localStorage.setItem('curahealth_patient_profile', JSON.stringify(currentProfile));
      }
    } catch {
      // Non-fatal storage error
    }
  }, [currentProfile]);

  const handleLogin = (profile: UserProfile, options?: { isEsp32Operator?: boolean }) => {
    const authorized = Boolean(options?.isEsp32Operator);
    setCurrentProfile(profile);
    setTrackedLocation(profile.location || null);
    setIsAuthenticated(true);
    setIsEsp32Authorized(authorized);
    try {
      localStorage.setItem('curahealth_auth', 'true');
      localStorage.setItem('curahealth_user_email', profile.email);
      localStorage.setItem('curahealth_patient_profile', JSON.stringify(profile));
      if (authorized) {
        sessionStorage.setItem('medimitra_esp32_operator', '1');
      } else {
        sessionStorage.removeItem('medimitra_esp32_operator');
      }
    } catch {
      // Non-fatal storage error
    }
    saveUserProfileToFirestore(profile);
    setCurrentView('front');
  };

  const handleSignOut = () => {
    logOutFromFirebase();
    setIsAuthenticated(false);
    setIsEsp32Authorized(false);
    setIsHardwareGuideOpen(false);
    setPendingEsp32Action(null);
    setIsEsp32PasswordOpen(false);
    setTrackedLocation(null);
    try {
      localStorage.removeItem('curahealth_auth');
      localStorage.removeItem('curahealth_patient_profile');
      localStorage.removeItem('curahealth_user_email');
      sessionStorage.removeItem('medimitra_esp32_operator');
    } catch {
      // Non-fatal storage error
    }
    setCurrentProfile(INITIAL_PROFILE);
    setCurrentView('front');
    setActiveStep('auth_step1');
    openLanguageModal();
  };

  const handleStartTriage = (symptom: SymptomCategory, customNote?: string) => {
    setActiveSymptom(symptom);
    setUserCustomNote(customNote);
    setIsAssessmentSaved(false);
    setCurrentView('triage_chat');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCompleteAssessment = (assessment: TriageAssessment) => {
    setCurrentAssessment(assessment);
    setIsAssessmentSaved(false);
    setCurrentView('triage_result');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveRecord = (assessment: TriageAssessment) => {
    setIsAssessmentSaved(true);
    if (currentProfile?.id) {
      saveAssessmentToFirestore(currentProfile.id, assessment, currentProfile);
    }
  };

  const quotaBanner = quotaExceeded ? (
    <div className="sticky top-0 z-[120] w-full bg-amber-50 dark:bg-amber-950/95 border-b border-amber-300 dark:border-amber-800 px-4 py-2.5 text-xs md:text-sm text-amber-950 dark:text-amber-100 flex items-center justify-between gap-3 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 dark:text-amber-50 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
      <button
        type="button"
        onClick={() => setQuotaExceeded(false)}
        className="px-2.5 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900 text-amber-950 dark:text-amber-100 font-medium cursor-pointer shrink-0"
      >
        Dismiss
      </button>
    </div>
  ) : null;

  // If user is not signed in, show Sign In / Sign Up screen
  if (!isAuthenticated) {
    return (
      <>
        {quotaBanner}
        <AuthScreen onLogin={handleLogin} />
        <MapsQuotaLimitModal isOpen={isQuotaPopupOpen} onClose={handleCloseQuotaPopup} />
      </>
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50/70 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col font-sans selection:bg-teal-100 selection:text-teal-900 dark:selection:bg-teal-900 dark:selection:text-teal-100 transition-colors duration-200">
      {quotaBanner}

      {/* Simple Header */}
      <Header
        currentProfile={currentProfile}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenDoctors={() => setCurrentView('doctors')}
        onGoHome={() => setCurrentView('front')}
        onSignOut={handleSignOut}
        onOpenHardwareGuide={
          isEsp32Authorized ? () => setIsHardwareGuideOpen(true) : undefined
        }
        onRequestEsp32Unlock={() => requestEsp32Access(() => setIsHardwareGuideOpen(true))}
      />

      {/* Main Views */}
      <main className="flex-1">
        {currentView === 'front' && (
          <FrontPage
            currentProfile={currentProfile}
            onStartTriage={handleStartTriage}
            onOpenDoctors={() => setCurrentView('doctors')}
          />
        )}

        {currentView === 'triage_chat' && (
          <TriageChatbot
            currentProfile={currentProfile}
            symptom={activeSymptom}
            userCustomNote={userCustomNote}
            onBack={() => setCurrentView('front')}
            onCompleteAssessment={handleCompleteAssessment}
            onDirectDoctorReferral={() => setCurrentView('doctors')}
          />
        )}

        {currentView === 'triage_result' && currentAssessment && (
          <TriageResultView
            assessment={currentAssessment}
            currentProfile={currentProfile}
            userLocation={trackedLocation}
            onLocationUpdated={handleLocationUpdated}
            onSaveRecord={handleSaveRecord}
            onOpenDoctors={() => setCurrentView('doctors')}
            onStartNew={() => setCurrentView('front')}
            onMedicineDispensed={(id) => {
              setDispensedAssessmentIds((prev) => {
                if (prev.has(id)) return prev;
                const next = new Set(prev);
                next.add(id);
                return next;
              });
            }}
            canAccessEsp32={isEsp32Authorized}
            onRequestEsp32Access={requestEsp32Access}
            isSaved={isAssessmentSaved}
          />
        )}

        {currentView === 'doctors' && (
          <DoctorLocator
            onBack={() => setCurrentView('front')}
            currentProfile={currentProfile}
            userLocation={trackedLocation}
            onLocationUpdated={handleLocationUpdated}
            isSevere={currentAssessment?.severity === 'severe' || currentAssessment?.severity === 'emergency'}
            preferredSpecialty={
              currentAssessment?.recommendedSpecialties?.[0] ||
              (activeSymptom === 'skin_rash'
                ? 'Dermatologist'
                : activeSymptom === 'cold_sneezing' || activeSymptom === 'cough_throat'
                  ? 'ENT'
                  : currentProfile.ageCategory === 'child'
                    ? 'Pediatrician'
                    : undefined)
            }
          />
        )}
      </main>

      {/* Profile Switcher Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentProfile={currentProfile}
        onSelectProfile={(p) => setCurrentProfile(p)}
      />

      {/* Global ESP32 IoT Dispenser Hardware Guide Modal */}
      <Esp32HardwareGuideModal
        isOpen={isHardwareGuideOpen}
        onClose={() => setIsHardwareGuideOpen(false)}
      />

      {/* ESP32 Password Gate Modal */}
      <Esp32PasswordModal
        isOpen={isEsp32PasswordOpen}
        defaultEmail={currentProfile.email || ''}
        onClose={() => {
          setIsEsp32PasswordOpen(false);
          setPendingEsp32Action(null);
        }}
        onVerified={() => {
          setIsEsp32Authorized(true);
          try {
            sessionStorage.setItem('medimitra_esp32_operator', '1');
          } catch {
            // Non-fatal storage error
          }
          setIsEsp32PasswordOpen(false);
          const action = pendingEsp32Action;
          setPendingEsp32Action(null);
          if (action) action();
        }}
      />

      {/* Google Maps Daily Free Quota Reached Popup */}
      <MapsQuotaLimitModal isOpen={isQuotaPopupOpen} onClose={handleCloseQuotaPopup} />

      {/* Simple Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 py-5 mt-8 text-center text-xs text-slate-400 dark:text-slate-500 transition-colors">
        <div className="max-w-4xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>{t.footerTagline}</span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {t.switchProfileBtn}
            </button>
            <span>•</span>
            <span className="text-slate-500 dark:text-slate-300 font-semibold">{t.emergencyNumber}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const appContent = (
    <ThemeProvider>
      <LanguageProvider>
        <GuideProvider>
          <MainApp />
          <LanguageSelectionModal />
        </GuideProvider>
      </LanguageProvider>
    </ThemeProvider>
  );

  if (!MAPS_API_KEY) {
    return appContent;
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['places', 'marker', 'geometry']}
    >
      {appContent}
    </APIProvider>
  );
}

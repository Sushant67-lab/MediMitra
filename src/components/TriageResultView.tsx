import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  CheckCircle2, 
  ShieldAlert, 
  Pill, 
  Home, 
  MapPin, 
  ArrowLeft, 
  Phone, 
  Stethoscope,
  Mail,
  Send,
  FileText,
  ChevronDown,
  ChevronUp,
  Navigation,
  RefreshCw,
  Cpu,
  Search,
  LocateFixed,
  ExternalLink
} from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { TriageAssessment, UserProfile, UserLocation, Doctor, OtcMedicine } from '../types/medical';
import { evaluateTriage, getLocalizedSymptomName } from '../data/medicalKnowledge';
import { ASSESSMENT_TRANSLATIONS } from '../data/assessmentTranslations';
import { getAppStrings } from '../data/appTranslations';
import { MediMitraLogo } from './MediMitraLogo';
import { checkServerEmailConfigured, sendReportEmailDirectly } from '../utils/reportEmailGenerator';
import {
  fetchGooglePlacesNearbyDoctors,
  geocodeAreaFallback,
  resolveAndTrackUserLocationByEmail
} from '../services/realLocationDoctorService';
import {
  saveUserLocationByEmail,
  saveAssessmentToFirestore
} from '../services/firebase';
import { useLanguage } from '../context/LanguageContext';
import { useGuide } from '../context/GuideContext';
import { DispenseModal } from './DispenseModal';
import { PaymentQrModal, getMedicinePrice } from './PaymentQrModal';
import { DispenseStatusTracker } from './DispenseStatusTracker';
import { Esp32HardwareGuideModal } from './Esp32HardwareGuideModal';
import { DispensingCommand, ServoConfig } from '../types/dispensing';
import { createLocalQrDispenseCommand } from '../services/dispensingService';
import { getCatalogEntryByMedicineName } from '../data/medicineCatalog';

const DISPENSED_STORAGE_KEY = 'medimitra_dispensed_assessments_v1';

function readDispensedAssessmentIds(): Set<string> {
  try {
    const raw = sessionStorage.getItem(DISPENSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveDispensedAssessmentId(id: string): void {
  try {
    const set = readDispensedAssessmentIds();
    set.add(id);
    sessionStorage.setItem(DISPENSED_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Non-fatal storage error
  }
}

interface TriageResultViewProps {
  assessment: TriageAssessment;
  currentProfile: UserProfile;
  userLocation?: UserLocation | null;
  onLocationUpdated?: (loc: UserLocation) => void;
  onSaveRecord: (assessment: TriageAssessment) => void;
  onOpenDoctors: () => void;
  onStartNew: () => void;
  onMedicineDispensed?: (assessmentId: string) => void;
  canAccessEsp32?: boolean;
  onRequestEsp32Access?: (onGranted: () => void) => void;
  isSaved: boolean;
}

export const TriageResultView: React.FC<TriageResultViewProps> = ({
  assessment,
  currentProfile,
  userLocation = null,
  onLocationUpdated,
  onSaveRecord,
  onOpenDoctors,
  onStartNew,
  onMedicineDispensed,
  canAccessEsp32 = false,
  onRequestEsp32Access
}) => {
  const { t, language } = useLanguage();
  const { setActiveStep } = useGuide();
  const ui = getAppStrings(language);
  const placesLib = useMapsLibrary('places');

  const displayAssessment = useMemo(() => {
    if (assessment.triageContext && assessment.triageAnswers) {
      return evaluateTriage(assessment.triageContext, assessment.triageAnswers, language);
    }
    return assessment;
  }, [assessment, language]);

  const getEnglishAssessment = () => {
    if (assessment.triageContext && assessment.triageAnswers) {
      return evaluateTriage(assessment.triageContext, assessment.triageAnswers, 'en');
    }
    return assessment;
  };

  const localizedSymptomName = getLocalizedSymptomName(displayAssessment.primarySymptom, language);
  const isSevere = displayAssessment.severity === 'emergency' || displayAssessment.severity === 'severe';
  const needsDoctorEvaluation = displayAssessment.severity !== 'mild';

  const localizedPatientName = currentProfile.name?.trim() || ui.patientWord;
  const localizedAgeCategory =
    currentProfile.ageCategory === 'child'
      ? ui.ageChild
      : currentProfile.ageCategory === 'senior'
        ? ui.ageSenior
        : ui.ageAdult;
  const localizedSex = currentProfile.sex === 'male' ? ui.sexMale : ui.sexFemale;

  const getLocalizedUnit = (otc: OtcMedicine) => {
    const lowerName = otc.name.toLowerCase();
    const u =
      otc.unitLabel ||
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

  const getLocalizedSeverityLabel = () => {
    switch (displayAssessment.severity) {
      case 'emergency': return t.severityEmergency;
      case 'severe': return t.severitySevere;
      case 'moderate': return t.severityModerate;
      default: return t.severityMild;
    }
  };

  const triggerEsp32 = (action: () => void) => {
    if (onRequestEsp32Access) {
      onRequestEsp32Access(action);
    } else {
      action();
    }
  };

  // Email state
  const loginEmail = useMemo(() => {
    if (currentProfile.email?.trim()) return currentProfile.email.trim();
    try {
      return (localStorage.getItem('curahealth_user_email') || '').trim();
    } catch {
      return '';
    }
  }, [currentProfile.email]);

  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailDispatched, setEmailDispatched] = useState<boolean>(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [serverEmailConfigured, setServerEmailConfigured] = useState(false);
  const [showFullReportPreview, setShowFullReportPreview] = useState(false);

  useEffect(() => {
    checkServerEmailConfigured()
      .then(setServerEmailConfigured)
      .catch(() => setServerEmailConfigured(false));
  }, []);

  // Real email-linked location & doctors state (never seeded with hardcoded SF clinics)
  const [activeLocation, setActiveLocation] = useState<UserLocation | null>(userLocation);
  const [detectedPlaceName, setDetectedPlaceName] = useState<string | null>(() =>
    userLocation
      ? userLocation.formattedAddress || [userLocation.locality, userLocation.city, userLocation.state].filter(Boolean).join(', ')
      : null
  );
  const [realDoctors, setRealDoctors] = useState<Doctor[]>([]);
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [isLoadingClinics, setIsLoadingClinics] = useState(false);

  // Inline Area Search (works on mobile & GitHub Pages even without Google Maps key)
  const [isEditingArea, setIsEditingArea] = useState(false);
  const [areaInput, setAreaInput] = useState('');
  const [isSearchingArea, setIsSearchingArea] = useState(false);
  const [areaSuggestions, setAreaSuggestions] = useState<
    Array<{
      id: string;
      mainText: string;
      secondaryText: string;
      prediction?: google.maps.places.PlacePrediction;
      fallbackLocation?: UserLocation;
    }>
  >([]);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const triedExactGpsRef = useRef<boolean>(false);

  const [reportId] = useState(() => `MM-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`);

  // IoT Dispenser & Payment States
  const [selectedMedicineForDispense, setSelectedMedicineForDispense] = useState<OtcMedicine | null>(null);
  const [isDispenseModalOpen, setIsDispenseModalOpen] = useState(false);
  const [isPaymentQrModalOpen, setIsPaymentQrModalOpen] = useState(false);
  const [isHardwareGuideOpen, setIsHardwareGuideOpen] = useState(false);
  const [activeDispenseCommand, setActiveDispenseCommand] = useState<DispensingCommand | null>(null);
  const [dispenseQuantity, setDispenseQuantity] = useState(1);
  const [configuredServoConfig, setConfiguredServoConfig] = useState<ServoConfig | undefined>(undefined);
  const [dispenseError, setDispenseError] = useState<string | null>(null);
  const [hasDispensedMedicine, setHasDispensedMedicine] = useState<boolean>(() =>
    readDispensedAssessmentIds().has(assessment.id)
  );

  useEffect(() => {
    setHasDispensedMedicine(readDispensedAssessmentIds().has(assessment.id));
  }, [assessment.id]);

  const markDispensed = () => {
    setHasDispensedMedicine(true);
    saveDispensedAssessmentId(assessment.id);
    onMedicineDispensed?.(assessment.id);
  };

  // Advance voice guide automatically with severity-specific or report-only guidance after dispense
  useEffect(() => {
    if (activeDispenseCommand) {
      setActiveStep('dispense_done');
    } else if (isPaymentQrModalOpen) {
      setActiveStep('payment_qr');
    } else if (isDispenseModalOpen) {
      setActiveStep('dispense_modal');
    } else if (hasDispensedMedicine) {
      setActiveStep('triage_result_report_only');
    } else if (isSevere) {
      setActiveStep('triage_result_severe');
    } else if (needsDoctorEvaluation) {
      setActiveStep('triage_result_moderate');
    } else {
      setActiveStep('triage_result_mild');
    }
  }, [
    activeDispenseCommand,
    isPaymentQrModalOpen,
    isDispenseModalOpen,
    hasDispensedMedicine,
    isSevere,
    needsDoctorEvaluation,
    setActiveStep
  ]);

  const handleProceedToPayment = (qty: number, sConf: ServoConfig) => {
    setDispenseError(null);
    setDispenseQuantity(qty);
    setConfiguredServoConfig(sConf);
    setIsPaymentQrModalOpen(true);
  };

  const handlePaymentSuccess = async (paymentDetails: {
    transactionId: string;
    amount: number;
    paymentMethod: string;
    timestamp: string;
    command?: DispensingCommand | null;
  }) => {
    if (!selectedMedicineForDispense) return;
    setDispenseError(null);
    try {
      const command = paymentDetails.command
        ? paymentDetails.command
        : createLocalQrDispenseCommand({
            medicineName: selectedMedicineForDispense.name,
            quantity: dispenseQuantity,
            userId: currentProfile.id,
            userEmail: currentProfile.email,
            paymentTransactionId: paymentDetails.transactionId,
            paymentAmount: paymentDetails.amount,
            customServoConfig: configuredServoConfig
          });
      setActiveDispenseCommand(command);
    } catch (err: any) {
      setDispenseError(err?.message || 'Unable to authorize ESP32 dispense after payment verification.');
    } finally {
      setIsPaymentQrModalOpen(false);
    }
  };

  const loadClinicsForLocation = async (loc: UserLocation) => {
    const placeLabel =
      loc.formattedAddress || [loc.locality, loc.city, loc.state].filter(Boolean).join(', ');
    setDetectedPlaceName(placeLabel || null);
    setIsLoadingClinics(true);
    try {
      const nearby = await fetchGooglePlacesNearbyDoctors(placesLib, loc.latitude, loc.longitude, {
        specialty: displayAssessment.recommendedSpecialties?.[0],
        symptom: displayAssessment.primarySymptom,
        severity: displayAssessment.severity,
        radiusMeters: isSevere ? 5000 : 8000,
        maxDistanceKm: isSevere ? 5 : 8
      });
      setRealDoctors(nearby);
    } catch {
      setRealDoctors([]);
    } finally {
      setIsLoadingClinics(false);
    }
  };

  useEffect(() => {
    if (userLocation) {
      setActiveLocation(userLocation);
      const label =
        userLocation.formattedAddress ||
        [userLocation.locality, userLocation.city, userLocation.state].filter(Boolean).join(', ');
      setDetectedPlaceName(label || null);
    }
  }, [userLocation]);

  useEffect(() => {
    if (!needsDoctorEvaluation) return;
    let cancelled = false;
    (async () => {
      setIsLoadingLocation(true);
      setIsLoadingClinics(true);
      try {
        const needsSharpRefresh =
          !activeLocation ||
          ((isSevere && !triedExactGpsRef.current) &&
            (activeLocation.source === 'ip' ||
              (typeof activeLocation.accuracyMeters === 'number' && activeLocation.accuracyMeters > 800)));

        if (isSevere && !triedExactGpsRef.current) {
          triedExactGpsRef.current = true;
        }

        const loc = needsSharpRefresh
          ? (await resolveAndTrackUserLocationByEmail(currentProfile.email, currentProfile, {
              forceLiveGps: true
            })) || activeLocation
          : activeLocation;

        if (!cancelled && loc) {
          setActiveLocation(loc);
          if (onLocationUpdated && (!userLocation || loc.updatedAt !== userLocation.updatedAt)) {
            onLocationUpdated(loc);
          }
          const placeLabel =
            loc.formattedAddress || [loc.locality, loc.city, loc.state].filter(Boolean).join(', ');
          setDetectedPlaceName(placeLabel || null);
          const nearby = await fetchGooglePlacesNearbyDoctors(placesLib, loc.latitude, loc.longitude, {
            specialty: displayAssessment.recommendedSpecialties?.[0],
            symptom: displayAssessment.primarySymptom,
            severity: displayAssessment.severity,
            radiusMeters: isSevere ? 5000 : 8000,
            maxDistanceKm: isSevere ? 5 : 8
          });
          if (!cancelled) {
            setRealDoctors(nearby);
          }
        }
      } catch {
        if (!cancelled) setDetectedPlaceName(null);
      } finally {
        if (!cancelled) {
          setIsLoadingLocation(false);
          setIsLoadingClinics(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    needsDoctorEvaluation,
    isSevere,
    placesLib,
    currentProfile.email,
    activeLocation?.latitude,
    activeLocation?.longitude,
    displayAssessment.severity
  ]);

  // Inline area autocomplete (Google Places + OSM/Photon fallback for GitHub Pages)
  useEffect(() => {
    const query = areaInput.trim();
    if (!isEditingArea || query.length < 2) {
      setAreaSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearchingArea(true);
      try {
        if (placesLib?.AutocompleteSuggestion) {
          if (!sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
            sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
          }
          const { suggestions } = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: query,
            ...(sessionTokenRef.current ? { sessionToken: sessionTokenRef.current } : {}),
            ...(activeLocation
              ? { origin: { lat: activeLocation.latitude, lng: activeLocation.longitude } }
              : {})
          });

          if (!cancelled && Array.isArray(suggestions) && suggestions.length > 0) {
            const items = suggestions
              .filter((s) => Boolean(s.placePrediction))
              .slice(0, 5)
              .map((s) => ({
                id: s.placePrediction!.placeId,
                mainText: s.placePrediction!.mainText?.text || s.placePrediction!.text?.text || '',
                secondaryText: s.placePrediction!.secondaryText?.text || '',
                prediction: s.placePrediction!
              }));
            if (items.length > 0) {
              setAreaSuggestions(items);
              setIsSearchingArea(false);
              return;
            }
          }
        }
      } catch {
        // Fall through to free OSM/Photon fallback
      }

      try {
        const fallbackList = await geocodeAreaFallback(query);
        if (!cancelled) {
          setAreaSuggestions(
            fallbackList.map((loc, idx) => ({
              id: `osm-area-${idx}-${loc.latitude.toFixed(4)}`,
              mainText: loc.locality || loc.city,
              secondaryText: loc.formattedAddress || [loc.city, loc.state, loc.country].filter(Boolean).join(', '),
              fallbackLocation: loc
            }))
          );
        }
      } catch {
        if (!cancelled) setAreaSuggestions([]);
      } finally {
        if (!cancelled) setIsSearchingArea(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [areaInput, isEditingArea, placesLib, activeLocation]);

  const handleSelectAreaSuggestion = async (item: {
    id: string;
    mainText: string;
    secondaryText: string;
    prediction?: google.maps.places.PlacePrediction;
    fallbackLocation?: UserLocation;
  }) => {
    setIsLoadingLocation(true);
    setIsLoadingClinics(true);
    try {
      let pinnedLocation: UserLocation | null = item.fallbackLocation || null;

      if (!pinnedLocation && item.prediction) {
        const place = item.prediction.toPlace();
        await place.fetchFields({
          fields: ['location', 'displayName', 'formattedAddress', 'addressComponents']
        });
        sessionTokenRef.current = null;
        const loc = place.location;
        if (loc) {
          const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
          const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
          const comps = place.addressComponents || [];
          const findComp = (types: string[]) =>
            comps.find((c) => c.types?.some((tName) => types.includes(tName)))?.longText || '';

          pinnedLocation = {
            latitude: lat,
            longitude: lng,
            accuracyMeters: 25,
            city: findComp(['locality', 'administrative_area_level_2']) || item.mainText || 'Selected City',
            locality:
              findComp(['sublocality_level_1', 'sublocality_level_2', 'sublocality', 'neighborhood']) || item.mainText,
            state: findComp(['administrative_area_level_1']),
            country: findComp(['country']),
            formattedAddress: place.formattedAddress || `${item.mainText}, ${item.secondaryText}`,
            source: 'autocomplete',
            updatedAt: new Date().toISOString()
          };
        }
      }

      if (pinnedLocation) {
        const saved = currentProfile.email
          ? await saveUserLocationByEmail(currentProfile.email, pinnedLocation, currentProfile)
          : pinnedLocation;
        setActiveLocation(saved);
        onLocationUpdated?.(saved);
        setIsEditingArea(false);
        setAreaInput('');
        setAreaSuggestions([]);
        await loadClinicsForLocation(saved);
      }
    } catch {
      // Keep UI responsive
    } finally {
      setIsLoadingLocation(false);
      setIsLoadingClinics(false);
    }
  };

  const detectLocationAndDoctors = async () => {
    setIsLoadingLocation(true);
    setIsLoadingClinics(true);
    try {
      const loc = await resolveAndTrackUserLocationByEmail(currentProfile.email, currentProfile, {
        forceLiveGps: true
      });
      if (loc) {
        setActiveLocation(loc);
        onLocationUpdated?.(loc);
        await loadClinicsForLocation(loc);
      } else {
        setIsEditingArea(true);
      }
    } catch {
      setDetectedPlaceName(null);
      setIsEditingArea(true);
    } finally {
      setIsLoadingLocation(false);
      setIsLoadingClinics(false);
    }
  };

  const handleSendEmail = async () => {
    const targetEmail = loginEmail.trim();
    if (!targetEmail || isSendingEmail) return;

    setIsSendingEmail(true);
    setEmailError(null);
    setEmailDispatched(false);
    onSaveRecord(displayAssessment);

    const engAssessment = getEnglishAssessment();
    const result = await sendReportEmailDirectly(engAssessment, currentProfile, reportId, targetEmail, {
      serverConfigured: serverEmailConfigured,
      loginHint: targetEmail
    });

    setIsSendingEmail(false);
    if (result.sent) {
      setEmailDispatched(true);
      if (currentProfile?.id) {
        void saveAssessmentToFirestore(currentProfile.id, displayAssessment, currentProfile, {
          emailSentTo: targetEmail,
          emailSentAt: new Date().toISOString(),
          reportId
        });
      }
    } else {
      setEmailError(result.error || 'Unable to send report email right now.');
    }
  };

  const homeTips = ASSESSMENT_TRANSLATIONS[language]?.simpleTips || ASSESSMENT_TRANSLATIONS.en.simpleTips;

  const firstOtc = displayAssessment.recommendedOtcs[0];
  const firstOtcQty = firstOtc?.preferredQuantity || 1;
  const firstOtcUnitPrice = firstOtc
    ? typeof firstOtc.unitPriceInr === 'number'
      ? firstOtc.unitPriceInr
      : getMedicinePrice(firstOtc.name)
    : 0;
  const firstOtcTotal = firstOtcUnitPrice * firstOtcQty;

  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="max-w-3xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-6 space-y-5"
    >
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onStartNew}
          className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{ui.backToHome}</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-normal">
          <span>{ui.reportIdLabel}: <span className="font-mono text-slate-700 dark:text-slate-200 font-medium">{reportId}</span></span>
        </div>
      </div>

      {/* Main Medical Report Container */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden space-y-6 p-6 sm:p-8 transition-colors">
        {/* MediMitra Report Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 gap-3">
          <MediMitraLogo size="sm" showTagline />
          <div className="text-left sm:text-right text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-200 block">{ui.checkupCompleteBadge}</span>
            <span>{ui.dateLabel}: {displayAssessment.timestamp || ''}</span>
          </div>
        </div>

        {/* Patient Details Ribbon */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300">
          <div>
            {ui.patientLabel}: <span className="font-semibold text-slate-900 dark:text-white">{localizedPatientName}</span> •{' '}
            <span>{localizedAgeCategory} ({currentProfile.age}{ui.yearsShort})</span> •{' '}
            <span>{localizedSex}</span>
          </div>
          <div className="text-slate-600 dark:text-slate-400">
            {ui.chiefComplaintLabel}: <span className="font-semibold text-teal-800 dark:text-teal-300">{localizedSymptomName}</span>
          </div>
        </div>

        {/* Check-up Status Indicator Banner */}
        <div className={`p-4 sm:p-5 rounded-2xl border flex items-start gap-3.5 ${
          isSevere 
            ? 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/80 text-rose-950 dark:text-rose-100'
            : 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-950 dark:text-emerald-100'
        }`}>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
            isSevere ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
          }`}>
            {isSevere ? <ShieldAlert className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          </div>
          <div>
            <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${
              isSevere ? 'bg-rose-200 dark:bg-rose-900/70 text-rose-900 dark:text-rose-200' : 'bg-emerald-200 dark:bg-emerald-900/70 text-emerald-900 dark:text-emerald-200'
            }`}>
              {isSevere ? ui.severeBadge : ui.mildBadge}
            </span>
            <h1 className="text-lg sm:text-xl font-semibold mt-1 text-slate-900 dark:text-white">
              {isSevere ? ui.severeHeadline : ui.mildHeadline}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-normal mt-1 leading-relaxed">
              {isSevere ? ui.severeSubtext : ui.mildSubtext}
            </p>
          </div>
        </div>

        {/* When condition is severe/emergency, show exact verified location + nearby clinics/hospitals highlighted with a green border */}
        {isSevere && needsDoctorEvaluation && (
          <div className="space-y-3.5 pt-1 p-4 sm:p-5 rounded-2xl border-2 border-emerald-500 dark:border-emerald-400 bg-emerald-50/35 dark:bg-emerald-950/20 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 min-w-0 flex-wrap">
                <Stethoscope className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {ui.recommendedDoctorsVisitTitle}
                </h2>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                  Nearby Only • Closest First
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenDoctors}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer text-left sm:text-right shrink-0"
              >
                {ui.viewAllDoctorsMaps}
              </button>
            </div>

            {/* Patient's Verified Exact Location Card (Green Border) */}
            <div className="p-3.5 rounded-2xl border-2 border-emerald-500 dark:border-emerald-400 bg-white dark:bg-slate-900/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-0.5 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-800 dark:text-emerald-300">
                      Patient Exact Location
                    </span>
                    {activeLocation?.source === 'gps' && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Live GPS{activeLocation.accuracyMeters ? ` (±${activeLocation.accuracyMeters}m)` : ''}
                      </span>
                    )}
                    {activeLocation?.source === 'autocomplete' && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Verified Area Pin
                      </span>
                    )}
                    {activeLocation?.source === 'ip' && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                        Approx. IP — Tap Refresh GPS or Set Area
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-white break-words">
                    {isLoadingLocation
                      ? ui.detectingLocation
                      : detectedPlaceName || 'Allow GPS or set your exact area'}
                  </p>
                  {activeLocation && (
                    <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {activeLocation.latitude.toFixed(5)}, {activeLocation.longitude.toFixed(5)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={detectLocationAndDoctors}
                  disabled={isLoadingLocation}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  title={ui.refreshGpsBtn}
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingLocation ? 'animate-spin' : ''}`} />
                  <span>{isLoadingLocation ? ui.locatingText : ui.refreshGpsShort}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingArea((prev) => !prev)}
                  className="px-2.5 py-1.5 rounded-xl border border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <LocateFixed className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>{isEditingArea ? 'Close' : 'Set Exact Area'}</span>
                </button>
                {activeLocation && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${activeLocation.latitude},${activeLocation.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-[11px] inline-flex items-center gap-1 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>Map</span>
                  </a>
                )}
              </div>
            </div>

            {isEditingArea && (
              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={areaInput}
                    onChange={(e) => setAreaInput(e.target.value)}
                    placeholder="Type your exact street, locality, pincode, or city..."
                    className="w-full pl-9 pr-16 py-2 text-xs rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                  {isSearchingArea && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                      Searching...
                    </span>
                  )}
                </div>
                {areaSuggestions.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-sm">
                    {areaSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectAreaSuggestion(item)}
                        className="w-full text-left px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer flex items-start gap-2"
                      >
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="font-semibold text-xs text-slate-900 dark:text-white block truncate">
                            {item.mainText}
                          </span>
                          {item.secondaryText && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                              {item.secondaryText}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(isLoadingLocation || isLoadingClinics) && realDoctors.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl border-2 border-emerald-400/60 dark:border-emerald-700 bg-white dark:bg-slate-800/60 animate-pulse space-y-2.5"
                  >
                    <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-2/3" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-700 rounded w-1/2" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-700 rounded w-4/5" />
                  </div>
                ))}
              </div>
            ) : realDoctors.length === 0 ? (
              <div className="p-4 rounded-2xl border-2 border-emerald-500/70 dark:border-emerald-600 bg-white dark:bg-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Set your exact area or tap Refresh GPS so we can show nearby clinics and hospitals within your area.
                </span>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsEditingArea(true)}
                    className="px-3.5 py-2 rounded-xl border border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-slate-900 text-emerald-800 dark:text-emerald-200 font-semibold cursor-pointer"
                  >
                    Set Exact Area
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDoctors}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    Open Doctor Locator
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {realDoctors.slice(0, 4).map((doc, idx) => {
                  const dirUrl = `https://www.google.com/maps/dir/?api=1${
                    activeLocation ? `&origin=${activeLocation.latitude},${activeLocation.longitude}` : ''
                  }&destination=${doc.latitude},${doc.longitude}${
                    doc.placeId ? `&destination_place_id=${encodeURIComponent(doc.placeId)}` : ''
                  }`;

                  return (
                    <div
                      key={doc.id}
                      className="p-4 rounded-2xl border-2 border-emerald-500 dark:border-emerald-400 bg-white dark:bg-slate-800/80 shadow-sm ring-1 ring-emerald-500/15 hover:border-emerald-600 dark:hover:border-emerald-300 transition-all flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                {idx === 0 ? 'Closest Nearby' : 'Nearby Clinic'} • {doc.distanceKm} {ui.kmAway}
                              </span>
                            </div>
                            <h3 className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">{doc.name}</h3>
                            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{doc.specialty}</p>
                          </div>
                          {doc.rating > 0 && (
                            <span className="text-[11px] font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 shrink-0">
                              ★ {doc.rating}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-normal mt-1">{doc.hospital}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-start gap-1 font-normal">
                          <MapPin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{doc.address}</span>
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-emerald-100 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 dark:text-slate-400 font-normal leading-snug">{doc.nextAvailable}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={dirUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-medium text-xs flex items-center gap-1 transition-colors"
                          >
                            <Navigation className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>{ui.directionsBtn}</span>
                          </a>
                          {doc.phone && (
                            <a
                              href={`tel:${doc.phone}`}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{ui.callBtn}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Send Report to Email */}
        <div className="p-4 sm:p-5 rounded-2xl bg-teal-50/80 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800/70 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="text-xs font-semibold text-teal-950 dark:text-teal-200 uppercase tracking-wide">
                {t.sendReportEmailTitle}
              </h2>
            </div>
            <span className="text-[11px] text-teal-700 dark:text-teal-400 font-medium">{ui.digitalMedicalRecord}</span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 font-normal">
            {loginEmail ? (
              <>
                {t.sendReportEmailSubtitle}:{' '}
                <strong className="text-teal-900 dark:text-teal-200 font-semibold">{loginEmail}</strong>.
              </>
            ) : (
              t.sendReportEmailSubtitle
            )}
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <div className="flex items-center gap-2.5 flex-1 w-full px-3.5 py-2.5 rounded-xl border border-teal-200/80 dark:border-teal-800 bg-white/90 dark:bg-slate-800/90 text-xs font-medium text-slate-900 dark:text-white select-all">
              <Mail className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate">{loginEmail || 'No login email found'}</span>
            </div>
            <button
              type="button"
              onClick={handleSendEmail}
              disabled={isSendingEmail || !loginEmail}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer shrink-0"
            >
              {isSendingEmail ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{t.sendingBtn}</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.sendReportBtn}</span>
                </>
              )}
            </button>
          </div>

          {emailDispatched && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 rounded-xl bg-emerald-100/90 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100 text-xs flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold block">{ui.reportDispatchedTitle(loginEmail)}</span>
                <span className="text-[11px] text-emerald-800 dark:text-emerald-300 block">
                  {ui.reportDispatchedSub}
                </span>
              </div>
            </motion.div>
          )}

          {emailError && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5"
            >
              <Mail className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{emailError}</span>
            </motion.div>
          )}
        </div>

        {/* Dispense Authorization Error Banner */}
        {dispenseError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{dispenseError}</span>
          </div>
        )}

        {/* IF MILD/MODERATE: Recommend Real OTC Product */}
        {!isSevere && displayAssessment.recommendedOtcs.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                <Pill className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{ui.recommendedMedsAndDispenser}</h2>
              </div>

              {canAccessEsp32 && (
                <button
                  type="button"
                  onClick={() => triggerEsp32(() => setIsHardwareGuideOpen(true))}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{ui.esp32SchematicBtn}</span>
                </button>
              )}
            </div>

            <div className="space-y-3">
              {displayAssessment.recommendedOtcs.map((otc, idx) => {
                const unitPrice =
                  typeof otc.unitPriceInr === 'number'
                    ? otc.unitPriceInr
                    : getMedicinePrice(otc.name);
                const preferredQty = otc.preferredQuantity || 1;
                const totalPrice = unitPrice * preferredQty;
                const unitLabel = getLocalizedUnit(otc);
                const isHomeCareOnly = Boolean(otc.isHomeCareOnly);

                return (
                  <div 
                    key={idx}
                    className="p-5 rounded-2xl bg-teal-50/40 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/70 hover:border-teal-400 dark:hover:border-teal-600 transition-all space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-base text-slate-900 dark:text-white">{otc.name}</span>
                          <span className="text-[10px] font-semibold bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 px-2 py-0.5 rounded-md border border-transparent dark:border-teal-800">
                            {isHomeCareOnly ? 'Drug-Free Home Care' : ui.verifiedOtcBadge}
                          </span>
                          {otc.optionNumber && (
                            <span className="text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md">
                              Primary Choice #{otc.optionNumber}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{ui.categoryLabel}: {otc.category}</p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {isHomeCareOnly ? '₹0 Home Care' : `${preferredQty} ${unitLabel} • ₹${totalPrice}`}
                        </span>
                        {!isHomeCareOnly && (
                          <button
                            type="button"
                            disabled={hasDispensedMedicine}
                            aria-disabled={hasDispensedMedicine}
                            onClick={() => {
                              if (hasDispensedMedicine) return;
                              setSelectedMedicineForDispense(otc);
                              setDispenseQuantity(preferredQty);
                              setIsDispenseModalOpen(true);
                            }}
                            className={`sm:hidden px-3.5 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors ${
                              hasDispensedMedicine
                                ? 'bg-slate-200 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 cursor-not-allowed opacity-85 border border-emerald-200 dark:border-emerald-800/70'
                                : 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer'
                            }`}
                          >
                            {hasDispensedMedicine ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Pill className="w-3.5 h-3.5" />
                            )}
                            <span>{hasDispensedMedicine ? ui.dispensedShortBtn : ui.dispenseShortBtn}</span>
                          </button>
                        )}
                        {!isHomeCareOnly && (
                          <span className="hidden sm:inline-block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {ui.dispenserSlot} #{getCatalogEntryByMedicineName(otc.name)?.slotNumber ?? idx + 1}
                          </span>
                        )}
                      </div>
                    </div>

                    {(otc.clinicalReason || otc.agePreference || otc.marketPriceRange) && (
                      <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-teal-100 dark:border-teal-900/60 space-y-1.5 text-xs">
                        {otc.clinicalReason && (
                          <p className="text-teal-900 dark:text-teal-200 leading-relaxed">
                            <strong className="text-teal-950 dark:text-teal-100">Why picked: </strong>
                            {otc.clinicalReason}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                          {otc.agePreference && (
                            <span>
                              <strong className="text-slate-800 dark:text-slate-200">Age fit: </strong>
                              {otc.agePreference}
                            </span>
                          )}
                          {otc.marketPriceRange && (
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">
                              India MRP: {otc.marketPriceRange}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-slate-700 dark:text-slate-300 font-normal leading-relaxed">
                      <strong className="text-slate-900 dark:text-white">{ui.dosageGuideLabel}: </strong>{otc.dosageGuide}
                    </p>

                    {otc.childDosageNote && (
                      <p className="text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/70 font-normal">
                        <strong className="text-amber-950 dark:text-amber-100">{ui.pediatricNoteLabel}: </strong>{otc.childDosageNote}
                      </p>
                    )}

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                      <strong className="text-slate-700 dark:text-slate-200">{ui.safetyCautionLabel}: </strong>{otc.safetyCaution}
                    </p>

                    <div className="pt-3 border-t border-teal-200/60 dark:border-teal-800/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                      {isHomeCareOnly ? (
                        <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                          <Home className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>₹0 Home Care — No Medicine Dispense Needed</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 text-xs text-teal-800 dark:text-teal-300 font-medium">
                            <Cpu className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span>{ui.connectedEsp32Text}</span>
                          </div>

                          <button
                            type="button"
                            disabled={hasDispensedMedicine}
                            aria-disabled={hasDispensedMedicine}
                            onClick={() => {
                              if (hasDispensedMedicine) return;
                              setSelectedMedicineForDispense(otc);
                              setDispenseQuantity(preferredQty);
                              setIsDispenseModalOpen(true);
                            }}
                            className={`w-full sm:w-auto px-6 py-3.5 sm:py-2.5 rounded-2xl sm:rounded-xl font-bold text-sm sm:text-xs flex items-center justify-center gap-2.5 transition-all ${
                              hasDispensedMedicine
                                ? 'bg-slate-200 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/80 cursor-not-allowed opacity-90 shadow-none'
                                : 'bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white shadow-md hover:shadow-lg cursor-pointer ring-2 ring-teal-500/30'
                            }`}
                          >
                            {hasDispensedMedicine ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{ui.medicineDispensedBtn}</span>
                              </>
                            ) : (
                              <>
                                <Pill className="w-4 h-4 shrink-0" />
                                <span>{ui.dispenseMedicineBtn} ({preferredQty} {unitLabel} • ₹{totalPrice})</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Simple Home Care Measures */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                <Home className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="font-semibold">{ui.simpleHomeTipsTitle}:</span>
              </div>
              <ul className="list-disc list-inside space-y-1 pl-1 font-normal text-slate-600 dark:text-slate-300">
                {displayAssessment.homeRemedies.length > 0
                  ? displayAssessment.homeRemedies.slice(0, 3).map((rem, rIdx) => (
                      <li key={rIdx}>
                        <strong className="text-slate-800 dark:text-slate-100">{rem.title}:</strong> {rem.instructions}
                      </li>
                    ))
                  : homeTips.map((tip, tIdx) => <li key={tIdx}>{tip}</li>)}
              </ul>
            </div>
          </div>
        )}

        {/* Moderate cases: Verified Clinics and Hospital Doctors below OTC tips */}
        {!isSevere && needsDoctorEvaluation && (
          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2 text-slate-800 dark:text-slate-100 min-w-0">
                <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" />
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {ui.recommendedDoctorsVisitTitle}
                  </h2>
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-normal mt-0.5">
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span className="break-words">
                        {ui.nearLabel}:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {isLoadingLocation ? ui.detectingLocation : detectedPlaceName || 'Allow GPS or set exact area'}
                        </strong>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={detectLocationAndDoctors}
                      disabled={isLoadingLocation}
                      className="text-[11px] text-teal-600 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 font-medium inline-flex items-center gap-0.5 cursor-pointer"
                      title={ui.refreshGpsBtn}
                    >
                      <RefreshCw className={`w-3 h-3 ${isLoadingLocation ? 'animate-spin' : ''}`} />
                      <span>{isLoadingLocation ? ui.locatingText : ui.refreshGpsShort}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingArea((prev) => !prev)}
                      className="text-[11px] text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 font-medium inline-flex items-center gap-0.5 cursor-pointer underline-offset-2 hover:underline"
                    >
                      <LocateFixed className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                      <span>{isEditingArea ? 'Close' : 'Set Area'}</span>
                    </button>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenDoctors}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer text-left sm:text-right shrink-0"
              >
                {ui.viewAllDoctorsMaps}
              </button>
            </div>

            {isEditingArea && (
              <div className="p-3 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800/70 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={areaInput}
                    onChange={(e) => setAreaInput(e.target.value)}
                    placeholder="Type your street, locality, pincode, or city..."
                    className="w-full pl-9 pr-16 py-2 text-xs rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                  />
                  {isSearchingArea && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                      Searching...
                    </span>
                  )}
                </div>
                {areaSuggestions.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-sm">
                    {areaSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectAreaSuggestion(item)}
                        className="w-full text-left px-3 py-2 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-colors cursor-pointer flex items-start gap-2"
                      >
                        <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="font-semibold text-xs text-slate-900 dark:text-white block truncate">
                            {item.mainText}
                          </span>
                          {item.secondaryText && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                              {item.secondaryText}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(isLoadingLocation || isLoadingClinics) && realDoctors.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 animate-pulse space-y-2.5"
                  >
                    <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-2/3" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-700 rounded w-1/2" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-700 rounded w-4/5" />
                  </div>
                ))}
              </div>
            ) : realDoctors.length === 0 ? (
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Set your exact location or allow GPS so we can show verified clinics and hospital doctors near you.
                </span>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsEditingArea(true)}
                    className="px-3.5 py-2 rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-200 font-semibold cursor-pointer"
                  >
                    Set Area
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDoctors}
                    className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                  >
                    Open Doctor Locator
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {realDoctors.slice(0, 4).map((doc) => {
                  const dirUrl = `https://www.google.com/maps/dir/?api=1${
                    activeLocation ? `&origin=${activeLocation.latitude},${activeLocation.longitude}` : ''
                  }&destination=${doc.latitude},${doc.longitude}${
                    doc.placeId ? `&destination_place_id=${encodeURIComponent(doc.placeId)}` : ''
                  }`;

                  return (
                    <div
                      key={doc.id}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 hover:border-teal-400 dark:hover:border-teal-600 transition-all flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">{doc.name}</h3>
                            <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{doc.specialty}</p>
                          </div>
                          {doc.rating > 0 && (
                            <span className="text-[11px] font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 shrink-0">
                              ★ {doc.rating}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-normal mt-1">{doc.hospital}</p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-start gap-1 font-normal">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                          <span>{doc.distanceKm} {ui.kmAway} • {doc.address}</span>
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 dark:text-slate-400 font-normal leading-snug">{doc.nextAvailable}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={dirUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-xl border border-teal-200 dark:border-teal-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-medium text-xs flex items-center gap-1 transition-colors"
                          >
                            <Navigation className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                            <span>{ui.directionsBtn}</span>
                          </a>
                          {doc.phone && (
                            <a
                              href={`tel:${doc.phone}`}
                              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{ui.callBtn}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Expandable Full Report Preview */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={() => setShowFullReportPreview(!showFullReportPreview)}
            className="w-full py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>{showFullReportPreview ? ui.hidePreviewBtn : ui.viewFullPreviewBtn}</span>
            </span>
            {showFullReportPreview ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          <AnimatePresence>
            {showFullReportPreview && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden mt-3"
              >
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 font-mono text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed">
                  <div className="text-center pb-2 border-b border-slate-200 dark:border-slate-800 font-sans">
                    <span className="font-semibold text-slate-900 dark:text-white block text-sm">{ui.previewReportHeader}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">{ui.previewCaseRef} #{reportId}</span>
                  </div>
                  <div><strong>{ui.patientLabel}:</strong> {localizedPatientName} ({localizedAgeCategory}, {currentProfile.age}{ui.yearsShort}, {localizedSex})</div>
                  <div><strong>{ui.previewEmailDispatched}:</strong> {loginEmail || '-'}</div>
                  <div><strong>{ui.chiefComplaintLabel}:</strong> {localizedSymptomName}</div>
                  <div><strong>{ui.previewTriageLevel}:</strong> {getLocalizedSeverityLabel()}</div>
                  <div><strong>{ui.previewSummary}:</strong> {displayAssessment.clinicalSummary}</div>
                  <div><strong>{ui.previewRemedies}:</strong> {displayAssessment.recommendedOtcs.map(o => o.name).join(', ') || ui.previewPhysicianNeeded}</div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-sans">
                    {ui.previewDisclaimer}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Actions */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
          {needsDoctorEvaluation && (
            <button
              onClick={onOpenDoctors}
              className={`px-4 py-2.5 rounded-xl border font-semibold text-xs transition-colors cursor-pointer ${
                isSevere
                  ? 'border-rose-600 dark:border-rose-500 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                  : 'border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50'
              }`}
            >
              {t.nearestDoctors}
            </button>
          )}
          <button
            onClick={onStartNew}
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
          >
            {t.startNewCheckupBtn}
          </button>
        </div>
      </div>

      {/* Floating Sticky Dispense Action Bar for Mobile Devices */}
      {!isSevere && firstOtc && !activeDispenseCommand && !hasDispensedMedicine && !firstOtc.isHomeCareOnly && (
        <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-teal-200 dark:border-teal-800 px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
          <div className="truncate">
            <span className="text-[10px] text-teal-700 dark:text-teal-400 font-bold uppercase tracking-wider block">{ui.recommendedShort}</span>
            <span className="text-xs font-bold text-slate-900 dark:text-white truncate block">
              {firstOtc.name}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedMedicineForDispense(firstOtc);
              setDispenseQuantity(firstOtcQty);
              setIsDispenseModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white font-bold text-xs flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
          >
            <Pill className="w-3.5 h-3.5" />
            <span>{ui.dispenseShortBtn} (₹{firstOtcTotal})</span>
          </button>
        </div>
      )}

      {/* Dispense Authorization Modal */}
      {selectedMedicineForDispense && (
        <DispenseModal
          isOpen={isDispenseModalOpen}
          onClose={() => setIsDispenseModalOpen(false)}
          medicine={selectedMedicineForDispense}
          patientProfile={currentProfile}
          onProceedToPayment={handleProceedToPayment}
        />
      )}

      {/* Payment Checkout Modal */}
      {selectedMedicineForDispense && (
        <PaymentQrModal
          isOpen={isPaymentQrModalOpen}
          onClose={() => setIsPaymentQrModalOpen(false)}
          medicine={selectedMedicineForDispense}
          quantity={dispenseQuantity}
          patientProfile={currentProfile}
          servoConfig={configuredServoConfig}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {/* Live Dispensing Status Tracker Modal */}
      {activeDispenseCommand && (
        <DispenseStatusTracker
          command={activeDispenseCommand}
          onDispenseComplete={() => markDispensed()}
          onDismiss={() => {
            if (activeDispenseCommand.status === 'COMPLETED') {
              markDispensed();
            }
            setIsDispenseModalOpen(false);
            setIsPaymentQrModalOpen(false);
            setActiveDispenseCommand(null);
          }}
        />
      )}

      {/* ESP32 Hardware Wiring & Firmware Sketch Modal */}
      <Esp32HardwareGuideModal
        isOpen={isHardwareGuideOpen}
        onClose={() => setIsHardwareGuideOpen(false)}
      />
    </motion.div>
  );
};

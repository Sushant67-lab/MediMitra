import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useAdvancedMarkerRef,
  useMapsLibrary,
  useMap
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Phone,
  Clock,
  Star,
  ShieldAlert,
  Search,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Navigation,
  Building2,
  ExternalLink,
  RefreshCw,
  Map as MapIcon,
  LocateFixed,
  Mail
} from 'lucide-react';
import { Doctor, UserLocation, UserProfile } from '../types/medical';
import {
  fetchGooglePlacesNearbyDoctors,
  geocodeAreaFallback,
  resolveAndTrackUserLocationByEmail
} from '../services/realLocationDoctorService';
import { saveUserLocationByEmail } from '../services/firebase';
import { useLanguage } from '../context/LanguageContext';
import { getAppStrings } from '../data/appTranslations';

interface DoctorLocatorProps {
  onBack: () => void;
  preferredSpecialty?: string;
  currentProfile: UserProfile;
  userLocation: UserLocation | null;
  onLocationUpdated: (location: UserLocation) => void;
  isSevere?: boolean;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function MapCameraSync({
  center,
  zoom
}: {
  center: { lat: number; lng: number } | null;
  zoom: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !center) return;
    map.panTo(center);
    if (zoom) {
      map.setZoom(zoom);
    }
  }, [map, center?.lat, center?.lng, zoom]);

  return null;
}

function ClinicMarker({
  doctor,
  isSelected,
  isInfoOpen,
  onSelect,
  onCloseInfo,
  directionsUrl,
  kmLabel,
  directionsLabel
}: {
  doctor: Doctor;
  isSelected: boolean;
  isInfoOpen: boolean;
  onSelect: () => void;
  onCloseInfo: () => void;
  directionsUrl: string;
  kmLabel: string;
  directionsLabel: string;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: doctor.latitude, lng: doctor.longitude }}
        onClick={onSelect}
        title={`${doctor.name} (${doctor.distanceKm} ${kmLabel})`}
        zIndex={isSelected ? 50 : 10}
      >
        <Pin
          background={doctor.emergency24x7 ? '#e11d48' : isSelected ? '#0f766e' : '#0d9488'}
          borderColor="#ffffff"
          glyphColor="#ffffff"
          scale={isSelected ? 1.25 : 1}
        />
      </AdvancedMarker>

      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={onCloseInfo} maxWidth={260}>
          <div className="p-1 text-slate-900 space-y-1.5 text-xs">
            <div className="font-semibold text-sm leading-snug">{doctor.name}</div>
            <div className="text-teal-700 font-medium text-[11px]">{doctor.specialty}</div>
            <div className="text-slate-600 text-[11px] leading-snug">{doctor.address}</div>
            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-600">
              <span className="font-semibold">
                {doctor.distanceKm} {kmLabel}
              </span>
              {doctor.rating > 0 && (
                <span className="text-amber-700 font-semibold">★ {doctor.rating}</span>
              )}
            </div>
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 mt-1 px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold text-[11px] hover:bg-teal-700"
            >
              <span>{directionsLabel}</span>
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface AddressSuggestionItem {
  id: string;
  mainText: string;
  secondaryText: string;
  prediction?: google.maps.places.PlacePrediction;
  fallbackLocation?: UserLocation;
}

export const DoctorLocator: React.FC<DoctorLocatorProps> = ({
  onBack,
  preferredSpecialty,
  currentProfile,
  userLocation,
  onLocationUpdated,
  isSevere = false
}) => {
  const { t, language } = useLanguage();
  const ui = getAppStrings(language);
  const placesLib = useMapsLibrary('places');

  const [selectedSpecialty, setSelectedSpecialty] = useState<string>(preferredSpecialty || 'All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [doctorsList, setDoctorsList] = useState<Doctor[]>([]);
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [openInfoDoctorId, setOpenInfoDoctorId] = useState<string | null>(null);
  const [bookedDoctorId, setBookedDoctorId] = useState<string | null>(null);
  const [bookedToken, setBookedToken] = useState<number | null>(null);
  const [mapQueryType, setMapQueryType] = useState<'doctor' | 'all_clinics' | 'emergency'>('all_clinics');
  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(false);

  // Email-tracked Location State
  const [activeLocation, setActiveLocation] = useState<UserLocation | null>(userLocation);
  const [isLoadingLocation, setIsLoadingLocation] = useState<boolean>(!userLocation);
  const [isLoadingClinics, setIsLoadingClinics] = useState<boolean>(true);
  const [locationErrorMsg, setLocationErrorMsg] = useState<string | null>(null);

  // Manual pinpoint / Autocomplete Location Editor
  const [isEditingLocation, setIsEditingLocation] = useState<boolean>(false);
  const [locationInput, setLocationInput] = useState<string>('');
  const [locationSuggestions, setLocationSuggestions] = useState<AddressSuggestionItem[]>([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState<boolean>(false);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const triedSevereGpsRef = useRef<boolean>(false);

  useEffect(() => {
    const onQuota = () => setIsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const specialties = [
    { id: 'All', label: ui.specAll },
    { id: 'General Physician', label: ui.specGp },
    { id: 'Pediatrician', label: ui.specPed },
    { id: 'Dermatologist', label: ui.specDerm },
    { id: 'ENT', label: ui.specEnt },
    { id: 'Emergency Medicine', label: ui.specEr }
  ];

  // Sync incoming tracked location from App
  useEffect(() => {
    if (userLocation) {
      setActiveLocation(userLocation);
      setIsLoadingLocation(false);
    }
  }, [userLocation]);

  // Ensure email-linked location is tracked when opening DoctorLocator
  const handleDetectLocation = useCallback(
    async (forceLiveGps = false) => {
      setIsLoadingLocation(true);
      setLocationErrorMsg(null);
      try {
        const resolved = await resolveAndTrackUserLocationByEmail(currentProfile.email, currentProfile, {
          forceLiveGps
        });
        if (resolved) {
          setActiveLocation(resolved);
          onLocationUpdated(resolved);
        } else {
          setLocationErrorMsg(
            'Could not detect your GPS automatically. Allow browser location permission or set your area below.'
          );
          setIsEditingLocation(true);
        }
      } catch {
        setLocationErrorMsg(
          'Location permission is disabled. Allow location access or enter your area below to save to your email.'
        );
        setIsEditingLocation(true);
      } finally {
        setIsLoadingLocation(false);
      }
    },
    [currentProfile, onLocationUpdated]
  );

  useEffect(() => {
    if (!userLocation) {
      void handleDetectLocation(false);
    } else if (
      isSevere &&
      !triedSevereGpsRef.current &&
      (userLocation.source === 'ip' || (typeof userLocation.accuracyMeters === 'number' && userLocation.accuracyMeters > 800))
    ) {
      triedSevereGpsRef.current = true;
      void handleDetectLocation(true);
    }
  }, [userLocation, isSevere, handleDetectLocation]);

  // Load real verified nearby clinics, hospitals, and doctors whenever location, placesLib, or specialty changes
  useEffect(() => {
    if (!activeLocation) {
      setIsLoadingClinics(false);
      return;
    }

    let cancelled = false;
    setIsLoadingClinics(true);

    (async () => {
      const effectiveSpecialty =
        mapQueryType === 'emergency'
          ? 'Emergency Medicine'
          : selectedSpecialty === 'All'
            ? undefined
            : selectedSpecialty;

      const tightNearby = isSevere || mapQueryType === 'emergency';

      const results = await fetchGooglePlacesNearbyDoctors(
        placesLib,
        activeLocation.latitude,
        activeLocation.longitude,
        {
          specialty: effectiveSpecialty,
          severity: tightNearby ? 'severe' : undefined,
          radiusMeters: tightNearby ? 5000 : 8000,
          maxDistanceKm: tightNearby ? 5 : 8
        }
      );

      if (!cancelled) {
        setDoctorsList(results);
        setSelectedDoctor((prev) => {
          if (prev && results.some((r) => r.id === prev.id)) return prev;
          return results[0] || null;
        });
        setIsLoadingClinics(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeLocation?.latitude, activeLocation?.longitude, placesLib, selectedSpecialty, mapQueryType, isSevere]);

  // Address Autocomplete for setting exact location tied to user's email (Google Places + OSM/Photon fallback for GitHub Pages)
  useEffect(() => {
    const query = locationInput.trim();
    if (!isEditingLocation || query.length < 2) {
      setLocationSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearchingAddress(true);
      try {
        if (placesLib?.AutocompleteSuggestion && !isQuotaExceeded) {
          if (!sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
            sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
          }
          const { suggestions } = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: query,
            ...(sessionTokenRef.current ? { sessionToken: sessionTokenRef.current } : {}),
            ...(activeLocation
              ? { origin: { lat: activeLocation.latitude, lng: activeLocation.longitude } }
              : {}),
            internalUsageAttributionIds: ATTRIBUTION_IDS
          });

          if (!cancelled && Array.isArray(suggestions) && suggestions.length > 0) {
            const items: AddressSuggestionItem[] = [];
            for (const s of suggestions) {
              if (s.placePrediction) {
                items.push({
                  id: s.placePrediction.placeId,
                  mainText: s.placePrediction.mainText?.text || s.placePrediction.text?.text || '',
                  secondaryText: s.placePrediction.secondaryText?.text || '',
                  prediction: s.placePrediction
                });
              }
            }
            if (items.length > 0) {
              setLocationSuggestions(items.slice(0, 5));
              setIsSearchingAddress(false);
              return;
            }
          }
        }
      } catch (err: any) {
        const raw = String(err?.message || err || '');
        const lower = raw.toLowerCase();
        if (
          err?.status === 429 ||
          lower.includes('over_query_limit') ||
          lower.includes('resource_exhausted') ||
          lower.includes('quota') ||
          lower.includes('overquotamaperror') ||
          /\b429\b/.test(lower)
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: raw } }));
        }
      }

      // Free Nominatim + Photon fallback (GitHub Pages / offline key / quota fallback)
      try {
        const fallbackList = await geocodeAreaFallback(query);
        if (!cancelled) {
          setLocationSuggestions(
            fallbackList.map((loc, idx) => ({
              id: `osm-loc-${idx}-${loc.latitude.toFixed(4)}`,
              mainText: loc.locality || loc.city,
              secondaryText: loc.formattedAddress || [loc.city, loc.state, loc.country].filter(Boolean).join(', '),
              fallbackLocation: loc
            }))
          );
        }
      } catch {
        if (!cancelled) setLocationSuggestions([]);
      } finally {
        if (!cancelled) setIsSearchingAddress(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [locationInput, isEditingLocation, placesLib, activeLocation, isQuotaExceeded]);

  const handleSelectSuggestedLocation = async (item: AddressSuggestionItem) => {
    setIsLoadingLocation(true);
    setLocationErrorMsg(null);
    try {
      let pinnedLocation: UserLocation | null = item.fallbackLocation || null;

      if (!pinnedLocation && item.prediction) {
        const place = item.prediction.toPlace();
        await place.fetchFields({
          fields: ['location', 'displayName', 'formattedAddress', 'addressComponents']
        });
        sessionTokenRef.current = null;

        const loc = place.location;
        if (!loc) {
          throw new Error('Selected place has no coordinates.');
        }

        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);

        const comps = place.addressComponents || [];
        const findComp = (types: string[]) =>
          comps.find((c) => c.types?.some((tName) => types.includes(tName)))?.longText || '';

        const locality =
          findComp(['sublocality_level_1', 'sublocality_level_2', 'sublocality', 'neighborhood']) || item.mainText;
        const city = findComp(['locality', 'administrative_area_level_2']) || item.mainText || 'Selected City';
        const state = findComp(['administrative_area_level_1']);
        const country = findComp(['country']);

        pinnedLocation = {
          latitude: lat,
          longitude: lng,
          accuracyMeters: 25,
          city,
          locality,
          state,
          country,
          formattedAddress: place.formattedAddress || `${item.mainText}, ${item.secondaryText}`,
          source: 'autocomplete',
          updatedAt: new Date().toISOString()
        };
      }

      if (!pinnedLocation) {
        throw new Error('Unable to resolve coordinates.');
      }

      const saved = currentProfile.email
        ? await saveUserLocationByEmail(currentProfile.email, pinnedLocation, currentProfile)
        : pinnedLocation;

      setActiveLocation(saved);
      onLocationUpdated(saved);
      setIsEditingLocation(false);
      setLocationInput('');
      setLocationSuggestions([]);
    } catch (err: any) {
      const raw = String(err?.message || err || '');
      const lower = raw.toLowerCase();
      if (
        err?.status === 429 ||
        lower.includes('over_query_limit') ||
        lower.includes('resource_exhausted') ||
        lower.includes('quota') ||
        /\b429\b/.test(lower)
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: raw } }));
      }
      setLocationErrorMsg('Unable to apply that address. Please pick another suggestion or use GPS.');
    } finally {
      setIsLoadingLocation(false);
    }
  };

  const filteredDoctors = doctorsList.filter((doc) => {
    const matchesSpecialty =
      selectedSpecialty === 'All' ||
      (selectedSpecialty === 'Emergency Medicine'
        ? Boolean(doc.emergency24x7)
        : doc.specialty.toLowerCase().includes(selectedSpecialty.toLowerCase()) ||
          doc.name.toLowerCase().includes(selectedSpecialty.toLowerCase()));

    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      doc.name.toLowerCase().includes(q) ||
      doc.hospital.toLowerCase().includes(q) ||
      doc.specialty.toLowerCase().includes(q) ||
      doc.address.toLowerCase().includes(q);

    return matchesSpecialty && matchesSearch;
  });

  const handleBookToken = (doc: Doctor) => {
    setSelectedDoctor(doc);
    setBookedDoctorId(doc.id);
    setBookedToken(Math.floor(100 + Math.random() * 900));
  };

  const getDirectGoogleDirectionsUrl = (doc: Doctor) => {
    if (doc.googleMapsUri && mapQueryType !== 'emergency') {
      const originParam = activeLocation ? `&origin=${activeLocation.latitude},${activeLocation.longitude}` : '';
      const placeParam = doc.placeId ? `&destination_place_id=${encodeURIComponent(doc.placeId)}` : '';
      return `https://www.google.com/maps/dir/?api=1${originParam}&destination=${doc.latitude},${doc.longitude}${placeParam}`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${doc.latitude},${doc.longitude}${
      doc.placeId ? `&destination_place_id=${encodeURIComponent(doc.placeId)}` : ''
    }`;
  };

  const getFullGoogleMapsSearchUrl = () => {
    if (activeLocation) {
      return `https://www.google.com/maps/search/clinics+and+hospitals+near+me/@${activeLocation.latitude},${activeLocation.longitude},14z`;
    }
    return `https://www.google.com/maps/search/clinics+and+hospitals+near+me`;
  };

  const displayPlace =
    activeLocation?.formattedAddress ||
    [activeLocation?.locality, activeLocation?.city, activeLocation?.state].filter(Boolean).join(', ');

  const displayLocation = isLoadingLocation
    ? ui.detectingLocation
    : displayPlace || 'Location not yet set — click Refresh GPS or Set Area';

  const sourceBadge =
    activeLocation?.source === 'gps'
      ? activeLocation.accuracyMeters
        ? `Live GPS (±${activeLocation.accuracyMeters}m)`
        : 'Live GPS'
      : activeLocation?.source === 'autocomplete'
        ? 'Verified Pin'
        : activeLocation?.source === 'ip'
          ? 'Approx. IP — Refine below'
          : activeLocation?.source === 'saved'
            ? 'Saved to Email'
            : null;

  const mapCenter =
    mapQueryType === 'doctor' && selectedDoctor
      ? { lat: selectedDoctor.latitude, lng: selectedDoctor.longitude }
      : activeLocation
        ? { lat: activeLocation.latitude, lng: activeLocation.longitude }
        : selectedDoctor
          ? { lat: selectedDoctor.latitude, lng: selectedDoctor.longitude }
          : null;

  const mapZoom = mapQueryType === 'doctor' && selectedDoctor ? 15 : 13;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            title={ui.backToHome}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                {t.locatorHeading}
              </h1>
              <span className="text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-2.5 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {t.currentLocationLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-normal">
              {t.locatorSubtitle}
            </p>
          </div>
        </div>

        {/* Emergency SOS Banner */}
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs">
          <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 animate-pulse shrink-0" />
          <div>
            <span className="font-semibold block leading-tight">{t.emergencyTitle}</span>
            <span className="text-[11px] text-rose-700 dark:text-rose-300">{t.emergencySubtitle}</span>
          </div>
        </div>
      </div>

      {/* Email-Linked Live Location Ribbon (Green Border Highlight) */}
      <div
        className={`p-4 rounded-2xl space-y-3 text-xs ${
          isSevere
            ? 'border-2 border-emerald-500 dark:border-emerald-400 bg-emerald-50/75 dark:bg-emerald-950/35 shadow-sm ring-1 ring-emerald-500/20'
            : 'border-2 border-emerald-500/80 dark:border-emerald-500/70 bg-emerald-50/50 dark:bg-emerald-950/30'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase font-semibold text-teal-800 dark:text-teal-300 tracking-wider">
                  {t.currentLocationLabel}
                </span>
                {currentProfile.email && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-teal-200 dark:border-teal-800 flex items-center gap-1">
                    <Mail className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400" />
                    <span className="truncate max-w-[180px]">{currentProfile.email}</span>
                  </span>
                )}
                {sourceBadge && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    {sourceBadge}
                  </span>
                )}
              </div>
              <span className="font-medium text-slate-900 dark:text-white text-xs block">
                {displayLocation}
              </span>
              {activeLocation && (
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 block">
                  {activeLocation.latitude.toFixed(5)}, {activeLocation.longitude.toFixed(5)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => handleDetectLocation(true)}
              disabled={isLoadingLocation}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-teal-300 dark:border-teal-700 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-teal-800 dark:text-teal-200 font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-teal-600 dark:text-teal-400 ${isLoadingLocation ? 'animate-spin' : ''}`} />
              <span>{isLoadingLocation ? ui.locatingText : ui.refreshGpsBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEditingLocation((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              <LocateFixed className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>{isEditingLocation ? 'Close' : 'Set Exact Area'}</span>
            </button>

            <a
              href={getFullGoogleMapsSearchUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-2xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{ui.googleMapsSearchBtn}</span>
            </a>
          </div>
        </div>

        {/* Autocomplete Address Pinpoint Box */}
        {isEditingLocation && (
          <div className="pt-2 border-t border-teal-200/80 dark:border-teal-800/70 space-y-2">
            <label className="text-[11px] font-semibold text-teal-900 dark:text-teal-200 block">
              Search your exact street, neighborhood, or city (saved to {currentProfile.email || 'your account'}):
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="Type your area, landmark, pincode, or city..."
                className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
              {isSearchingAddress && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                  Searching...
                </span>
              )}
            </div>

            {locationSuggestions.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-md">
                {locationSuggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSuggestedLocation(item)}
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
      </div>

      {locationErrorMsg && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-between gap-2">
          <span>{locationErrorMsg}</span>
          <button
            onClick={() => handleDetectLocation(true)}
            className="font-semibold text-teal-700 dark:text-teal-400 underline cursor-pointer shrink-0"
          >
            {ui.retryGpsBtn}
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchClinicsPlaceholder}
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 dark:focus:border-teal-500 bg-slate-50/50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {specialties.map((spec) => (
            <button
              key={spec.id}
              onClick={() => {
                setSelectedSpecialty(spec.id);
                if (spec.id === 'Emergency Medicine') {
                  setMapQueryType('emergency');
                } else if (mapQueryType === 'emergency') {
                  setMapQueryType('all_clinics');
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedSpecialty === spec.id
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {spec.label}
            </button>
          ))}
        </div>
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-3.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>{ui.verifiedClinicsCount} ({filteredDoctors.length})</span>
            <span className="text-teal-700 dark:text-teal-400 font-medium">{ui.sortedByDistance}</span>
          </div>

          {isLoadingClinics ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse space-y-2.5"
                >
                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
                  <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/2" />
                  <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-5/6" />
                </div>
              ))}
            </div>
          ) : filteredDoctors.length === 0 ? (
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-white">
                {activeLocation
                  ? 'No clinics matched this filter near your current location.'
                  : 'Waiting for your location to load nearby clinics and hospital doctors.'}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Try switching to "All" specialties, clicking "Refresh GPS", or pinpointing your exact area above.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDoctors.map((doc) => {
                const isSelected = selectedDoctor?.id === doc.id;
                const isBooked = bookedDoctorId === doc.id;

                return (
                  <motion.div
                    key={doc.id}
                    whileHover={{ y: -1 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => {
                      setSelectedDoctor(doc);
                      setOpenInfoDoctorId(doc.id);
                      setMapQueryType('doctor');
                    }}
                    className={`p-4 rounded-2xl transition-all cursor-pointer bg-white dark:bg-slate-900 ${
                      isSevere
                        ? isSelected
                          ? 'border-2 border-emerald-600 dark:border-emerald-300 shadow-md ring-2 ring-emerald-500/25 bg-emerald-50/30 dark:bg-emerald-950/40'
                          : 'border-2 border-emerald-500 dark:border-emerald-400 hover:border-emerald-600 dark:hover:border-emerald-300 shadow-sm'
                        : isSelected
                          ? 'border-2 border-emerald-500 shadow-md ring-1 ring-emerald-500/20 bg-emerald-50/20 dark:bg-emerald-950/35'
                          : doc.distanceKm <= 5
                            ? 'border-2 border-emerald-500/70 dark:border-emerald-500/60 hover:border-emerald-600 shadow-xs'
                            : 'border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 shadow-xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center font-semibold text-sm shrink-0 shadow-xs ${
                            doc.emergency24x7
                              ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                              : 'bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300'
                          }`}
                        >
                          {doc.emergency24x7 ? <Building2 className="w-5 h-5" /> : doc.name.charAt(0) || 'C'}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">{doc.name}</h3>
                            {doc.emergency24x7 && (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-rose-600 text-white">
                                {ui.er24x7Tab}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-teal-700 dark:text-teal-400 mt-0.5">
                            {doc.specialty}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1 font-normal">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{doc.address}</span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {doc.rating > 0 && (
                          <div className="flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                            <span>{doc.rating}</span>
                            {doc.reviewsCount > 0 && (
                              <span className="text-[10px] text-slate-400 font-normal">({doc.reviewsCount})</span>
                            )}
                          </div>
                        )}
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mt-1">
                          {doc.distanceKm} {ui.kmAway}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-normal">
                        <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>{doc.nextAvailable}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={getDirectGoogleDirectionsUrl(doc)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="px-2.5 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-medium flex items-center gap-1 text-xs transition-colors"
                        >
                          <Navigation className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                          <span>{ui.directionsBtn}</span>
                        </a>

                        {doc.phone && (
                          <a
                            href={`tel:${doc.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1 text-xs transition-colors"
                          >
                            <Phone className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                            <span>{ui.callBtn}</span>
                          </a>
                        )}

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBookToken(doc);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                            isBooked
                              ? 'bg-emerald-600 text-white'
                              : 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs'
                          }`}
                        >
                          {isBooked ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{ui.reservedBtn}</span>
                            </>
                          ) : (
                            <>
                              <Calendar className="w-3.5 h-3.5" />
                              <span>{ui.bookTokenBtn}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Interactive Map (Google Maps or OpenStreetMap embed on GitHub Pages / quota fallback) */}
        <div className="lg:col-span-6 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <MapIcon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>{MAPS_API_KEY && !isQuotaExceeded ? ui.googleMapsLiveTitle : 'Live Clinic & Hospital Map'}</span>
            </span>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setMapQueryType('doctor')}
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  mapQueryType === 'doctor'
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {ui.selectedClinicTab}
              </button>
              <button
                onClick={() => setMapQueryType('all_clinics')}
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  mapQueryType === 'all_clinics'
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {ui.allNearbyTab}
              </button>
              <button
                onClick={() => setMapQueryType('emergency')}
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  mapQueryType === 'emergency'
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60'
                }`}
              >
                {ui.er24x7Tab}
              </button>
            </div>
          </div>

          <div className="bg-slate-100 dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm relative h-72 sm:h-96">
            {MAPS_API_KEY && !isQuotaExceeded && mapCenter ? (
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={mapCenter}
                defaultZoom={mapZoom}
                gestureHandling="greedy"
                internalUsageAttributionIds={ATTRIBUTION_IDS}
                style={{ width: '100%', height: '100%' }}
              >
                <MapCameraSync center={mapCenter} zoom={mapZoom} />

                {/* Tracked User Position Marker */}
                {activeLocation && (
                  <AdvancedMarker
                    position={{ lat: activeLocation.latitude, lng: activeLocation.longitude }}
                    title={`Your Tracked Location (${displayPlace || 'Current Position'})`}
                    zIndex={100}
                  >
                    <div className="relative flex items-center justify-center">
                      <span className="absolute w-7 h-7 rounded-full bg-blue-500/30 animate-ping" />
                      <span className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md block" />
                    </div>
                  </AdvancedMarker>
                )}

                {/* Verified Clinic / Hospital Markers */}
                {filteredDoctors.map((doc) => (
                  <ClinicMarker
                    key={doc.id}
                    doctor={doc}
                    isSelected={selectedDoctor?.id === doc.id}
                    isInfoOpen={openInfoDoctorId === doc.id}
                    onSelect={() => {
                      setSelectedDoctor(doc);
                      setOpenInfoDoctorId(doc.id);
                    }}
                    onCloseInfo={() => setOpenInfoDoctorId(null)}
                    directionsUrl={getDirectGoogleDirectionsUrl(doc)}
                    kmLabel={ui.kmAway}
                    directionsLabel={ui.directionsBtn}
                  />
                ))}
              </GoogleMap>
            ) : mapCenter ? (
              <iframe
                title="Nearby Clinics Map"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                  mapCenter.lng - (mapQueryType === 'doctor' ? 0.008 : 0.022)
                },${mapCenter.lat - (mapQueryType === 'doctor' ? 0.008 : 0.022)},${
                  mapCenter.lng + (mapQueryType === 'doctor' ? 0.008 : 0.022)
                },${mapCenter.lat + (mapQueryType === 'doctor' ? 0.008 : 0.022)}&layer=mapnik&marker=${
                  mapCenter.lat
                },${mapCenter.lng}`}
                className="w-full h-full border-0"
                loading="lazy"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <MapPin className="w-6 h-6 text-teal-600 dark:text-teal-400" />
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  {isLoadingLocation
                    ? ui.detectingLocation
                    : 'Allow GPS or set your exact area above to display the live hospital & clinic map.'}
                </p>
              </div>
            )}

            {selectedDoctor && (
              <div className="absolute bottom-3 left-3 right-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-md flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400 uppercase tracking-wider block">
                    {ui.googleMapsTarget}
                  </span>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {selectedDoctor.name}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {selectedDoctor.address}
                  </p>
                </div>

                <a
                  href={getDirectGoogleDirectionsUrl(selectedDoctor)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1 shadow-xs transition-colors shrink-0"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{ui.navigateBtn}</span>
                  <ExternalLink className="w-3 h-3 ml-0.5" />
                </a>
              </div>
            )}
          </div>

          {selectedDoctor && (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white">{selectedDoctor.name}</h4>
                  <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{selectedDoctor.specialty}</p>
                </div>
                {selectedDoctor.phone && (
                  <a
                    href={`tel:${selectedDoctor.phone}`}
                    className="px-3 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold text-xs hover:bg-teal-100 dark:hover:bg-teal-900/60 flex items-center gap-1 shrink-0"
                  >
                    <Phone className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                    <span>{selectedDoctor.phone}</span>
                  </a>
                )}
              </div>

              <p className="text-slate-600 dark:text-slate-300 font-normal">
                <strong>{ui.addressLabel}:</strong> {selectedDoctor.address} ({selectedDoctor.distanceKm} {ui.kmFromLocation})
              </p>

              {bookedDoctorId === selectedDoctor.id && bookedToken && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-medium text-[11px]">
                    #MM-{bookedToken} • {ui.tokenConfirmedMsg}
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};

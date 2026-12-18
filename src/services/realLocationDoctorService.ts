import { Doctor, SymptomCategory, UserLocation, UserProfile } from '../types/medical';
import { getUserLocationByEmail, saveUserLocationByEmail } from './firebase';

export type { UserLocation };

const MAPS_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function checkQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  const msg = raw.toLowerCase();
  const status = typeof err === 'object' && err !== null ? (err as { status?: number; code?: unknown }).status : undefined;
  if (
    status === 429 ||
    msg.includes('over_query_limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quotaexceedederror') ||
    msg.includes('overquotamaperror') ||
    msg.includes('quota exceeded') ||
    msg.includes('daily limit') ||
    /\b429\b/.test(msg)
  ) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: raw } }));
    }
    return true;
  }
  return false;
}

// Calculate Haversine distance in km
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * High-accuracy HTML5 Geolocation tracker with brief accuracy refinement
 * and automatic Wi-Fi/cellular fallback if high-accuracy GPS times out indoors on mobile.
 */
export function getCurrentBrowserCoordinates(): Promise<{
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'));
      return;
    }

    const handleSuccess = (initialPos: GeolocationPosition) => {
      const initialCoords = {
        latitude: initialPos.coords.latitude,
        longitude: initialPos.coords.longitude,
        accuracyMeters: Math.round(initialPos.coords.accuracy || 0)
      };

      // If already sharp (<= 80m), return immediately
      if (!initialCoords.accuracyMeters || initialCoords.accuracyMeters <= 80) {
        resolve(initialCoords);
        return;
      }

      // Otherwise refine briefly via watchPosition for up to 3.5 seconds to get a sharper fix
      let best = initialCoords;
      let settled = false;
      let watchId: number | null = null;

      const finish = () => {
        if (settled) return;
        settled = true;
        if (watchId !== null) {
          navigator.geolocation.clearWatch(watchId);
        }
        resolve(best);
      };

      const timer = window.setTimeout(finish, 3500);

      try {
        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            const acc = Math.round(pos.coords.accuracy || 9999);
            if (!best.accuracyMeters || acc < best.accuracyMeters) {
              best = {
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracyMeters: acc
              };
            }
            if (acc <= 50) {
              window.clearTimeout(timer);
              finish();
            }
          },
          () => {
            window.clearTimeout(timer);
            finish();
          },
          {
            enableHighAccuracy: true,
            timeout: 2500,
            maximumAge: 0
          }
        );
      } catch {
        window.clearTimeout(timer);
        finish();
      }
    };

    navigator.geolocation.getCurrentPosition(
      handleSuccess,
      (error) => {
        // Permission denied (code 1): fail immediately
        if (error && error.code === 1) {
          reject(error);
          return;
        }
        // Mobile indoors GPS timeout / unavailable: retry quickly with Wi-Fi/cellular accuracy
        navigator.geolocation.getCurrentPosition(
          (coarsePos) => {
            resolve({
              latitude: coarsePos.coords.latitude,
              longitude: coarsePos.coords.longitude,
              accuracyMeters: Math.round(coarsePos.coords.accuracy || 0)
            });
          },
          (fallbackErr) => {
            reject(fallbackErr || error);
          },
          {
            enableHighAccuracy: false,
            timeout: 7000,
            maximumAge: 60000
          }
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  });
}

/**
 * Reverse geocode coordinates via server-side Google Geocoding proxy (/api/location/reverse),
 * falling back to Nominatim if proxy is unavailable (e.g., static GitHub Pages build).
 */
export async function reverseGeocodeCoordinates(
  lat: number,
  lon: number
): Promise<{
  city: string;
  locality: string;
  state: string;
  country: string;
  formattedAddress: string;
}> {
  try {
    const proxyRes = await fetch(
      `/api/location/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`,
      { signal: AbortSignal.timeout(3500) }
    );

    if (proxyRes.status === 429 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: 'Geocoding 429' } }));
    }

    if (proxyRes.ok) {
      const contentType = proxyRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await proxyRes.json();
        if (data?.quotaExceeded && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: 'Geocoding quota' } }));
        }
        if (data?.city) {
          return {
            city: String(data.city),
            locality: String(data.locality || data.city),
            state: String(data.state || ''),
            country: String(data.country || ''),
            formattedAddress: String(
              data.formattedAddress || [data.locality, data.city, data.state].filter(Boolean).join(', ')
            )
          };
        }
      }
    }
  } catch {
    // Fall through to Nominatim HTTPS fallback
  }

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&zoom=18&addressdetails=1`,
      {
        headers: { 'Accept-Language': 'en' },
        signal: AbortSignal.timeout(4500)
      }
    );

    if (response.ok) {
      const data = await response.json();
      const address = data.address || {};
      const city =
        address.city || address.town || address.village || address.county || address.state_district || 'Current Area';
      const locality =
        address.road ||
        address.neighbourhood ||
        address.suburb ||
        address.residential ||
        address.quarter ||
        city;
      const state = address.state || '';
      const country = address.country || '';
      const formattedAddress = String(data.display_name || [locality, city, state, country].filter(Boolean).join(', '));

      return { city, locality, state, country, formattedAddress };
    }
  } catch {
    // Coordinate label fallback below
  }

  return {
    city: 'Current Location',
    locality: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
    state: '',
    country: '',
    formattedAddress: `${lat.toFixed(5)}, ${lon.toFixed(5)}`
  };
}

/**
 * IP geolocation fallback (ONLY used if live GPS is blocked AND no saved email location exists).
 * Includes multiple CORS-safe endpoints so static GitHub Pages builds resolve reliably.
 */
export async function getIpFallbackCoordinates(): Promise<UserLocation | null> {
  try {
    const res = await fetch('/api/location/ip', { signal: AbortSignal.timeout(3000) });
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const data = await res.json();
      if (Number.isFinite(Number(data?.latitude)) && Number.isFinite(Number(data?.longitude))) {
        return {
          latitude: Number(data.latitude),
          longitude: Number(data.longitude),
          city: String(data.city || 'Detected City'),
          locality: String(data.locality || data.city || ''),
          state: String(data.state || ''),
          country: String(data.country || ''),
          formattedAddress: String(data.formattedAddress || ''),
          source: 'ip',
          updatedAt: new Date().toISOString()
        };
      }
    }
  } catch {
    // Static build (GitHub Pages) fallback below
  }

  const providers: Array<() => Promise<UserLocation | null>> = [
    async () => {
      const directRes = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(4000) });
      if (!directRes.ok) return null;
      const data = await directRes.json();
      if (data?.success !== false && Number.isFinite(Number(data?.latitude)) && Number.isFinite(Number(data?.longitude))) {
        return {
          latitude: Number(data.latitude),
          longitude: Number(data.longitude),
          city: String(data.city || 'Detected City'),
          locality: String(data.city || ''),
          state: String(data.region || ''),
          country: String(data.country || ''),
          formattedAddress: [data.city, data.region, data.country].filter(Boolean).join(', '),
          source: 'ip',
          updatedAt: new Date().toISOString()
        };
      }
      return null;
    },
    async () => {
      const directRes = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(4000) });
      if (!directRes.ok) return null;
      const data = await directRes.json();
      if (Number.isFinite(Number(data?.latitude)) && Number.isFinite(Number(data?.longitude))) {
        return {
          latitude: Number(data.latitude),
          longitude: Number(data.longitude),
          city: String(data.city || 'Detected City'),
          locality: String(data.city || ''),
          state: String(data.region || ''),
          country: String(data.country_name || data.country || ''),
          formattedAddress: [data.city, data.region, data.country_name].filter(Boolean).join(', '),
          source: 'ip',
          updatedAt: new Date().toISOString()
        };
      }
      return null;
    },
    async () => {
      const directRes = await fetch('https://freeipapi.com/api/json', { signal: AbortSignal.timeout(4000) });
      if (!directRes.ok) return null;
      const data = await directRes.json();
      if (Number.isFinite(Number(data?.latitude)) && Number.isFinite(Number(data?.longitude))) {
        return {
          latitude: Number(data.latitude),
          longitude: Number(data.longitude),
          city: String(data.cityName || 'Detected City'),
          locality: String(data.cityName || ''),
          state: String(data.regionName || ''),
          country: String(data.countryName || ''),
          formattedAddress: [data.cityName, data.regionName, data.countryName].filter(Boolean).join(', '),
          source: 'ip',
          updatedAt: new Date().toISOString()
        };
      }
      return null;
    }
  ];

  for (const provider of providers) {
    try {
      const loc = await provider();
      if (loc) return loc;
    } catch {
      // Try next IP provider
    }
  }

  return null;
}

/**
 * Free CORS-enabled area/address search fallback (Nominatim + Photon)
 * so "Set Exact Area" works on GitHub Pages even without VITE_GOOGLE_MAPS_API_KEY.
 */
export async function geocodeAreaFallback(query: string): Promise<UserLocation[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  const results: UserLocation[] = [];
  const seen = new Set<string>();

  try {
    const nominatimRes = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(clean)}`,
      {
        headers: { 'Accept-Language': 'en' },
        signal: AbortSignal.timeout(5000)
      }
    );
    if (nominatimRes.ok) {
      const list = await nominatimRes.json();
      if (Array.isArray(list)) {
        for (const item of list) {
          const lat = Number(item?.lat);
          const lon = Number(item?.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const addr = item.address || {};
          const city =
            addr.city || addr.town || addr.village || addr.county || addr.state_district || item.name || 'Selected Area';
          const locality = addr.suburb || addr.neighbourhood || addr.road || item.name || city;
          const state = addr.state || '';
          const country = addr.country || '';
          const formattedAddress = String(item.display_name || [locality, city, state, country].filter(Boolean).join(', '));
          const key = `${lat.toFixed(3)}_${lon.toFixed(3)}`;
          if (!seen.has(key)) {
            seen.add(key);
            results.push({
              latitude: lat,
              longitude: lon,
              accuracyMeters: 50,
              city,
              locality,
              state,
              country,
              formattedAddress,
              source: 'autocomplete',
              updatedAt: new Date().toISOString()
            });
          }
        }
      }
    }
  } catch {
    // Fall through to Photon
  }

  if (results.length < 3) {
    try {
      const photonRes = await fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=5&lang=en`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (photonRes.ok) {
        const data = await photonRes.json();
        const features = Array.isArray(data?.features) ? data.features : [];
        for (const f of features) {
          const coords = f?.geometry?.coordinates;
          if (!Array.isArray(coords) || coords.length < 2) continue;
          const lon = Number(coords[0]);
          const lat = Number(coords[1]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const p = f.properties || {};
          const locality = p.district || p.locality || p.street || p.name || p.city || 'Selected Area';
          const city = p.city || p.county || p.state || p.name || 'Selected City';
          const state = p.state || '';
          const country = p.country || '';
          const formattedAddress = [p.name, p.district, p.city, state, country].filter(Boolean).join(', ');
          const key = `${lat.toFixed(3)}_${lon.toFixed(3)}`;
          if (!seen.has(key)) {
            seen.add(key);
            results.push({
              latitude: lat,
              longitude: lon,
              accuracyMeters: 50,
              city,
              locality,
              state,
              country,
              formattedAddress: formattedAddress || `${city}, ${country}`,
              source: 'autocomplete',
              updatedAt: new Date().toISOString()
            });
          }
        }
      }
    } catch {
      // Non-fatal
    }
  }

  return results.slice(0, 5);
}

/**
 * Resolve & track the user's true original location tied to their email ID in Firestore.
 * Priority:
 * 1. If forceLiveGps=true, always capture fresh GPS, reverse geocode, and save under user's email ID.
 * 2. Otherwise, check saved email-linked location in Firestore + try live GPS:
 *    - If live GPS succeeds and is high-accuracy (<= 800m) OR user hasn't pinned a manual autocomplete address,
 *      save & return live GPS coordinates under the user's email ID.
 *    - If live GPS is coarse (> 800m) and user already saved a precise 'autocomplete' address for their email, keep that pin.
 * 3. If GPS is blocked/unavailable, use saved Firestore email location ('saved').
 * 4. Only if neither GPS nor saved email location exists, fall back to coarse IP location ('ip') & save to email.
 */
export async function resolveAndTrackUserLocationByEmail(
  email: string,
  profile?: Partial<UserProfile>,
  options?: { forceLiveGps?: boolean }
): Promise<UserLocation | null> {
  const cleanEmail = (email || profile?.email || '').trim().toLowerCase();
  const savedLoc = cleanEmail ? await getUserLocationByEmail(cleanEmail, profile?.id) : null;

  try {
    const gps = await getCurrentBrowserCoordinates();
    const isCoarseGps = typeof gps.accuracyMeters === 'number' && gps.accuracyMeters > 800;

    if (!options?.forceLiveGps && savedLoc?.source === 'autocomplete' && isCoarseGps) {
      return savedLoc;
    }

    const geo = await reverseGeocodeCoordinates(gps.latitude, gps.longitude);
    const liveLoc: UserLocation = {
      latitude: gps.latitude,
      longitude: gps.longitude,
      accuracyMeters: gps.accuracyMeters,
      city: geo.city,
      locality: geo.locality,
      state: geo.state,
      country: geo.country,
      formattedAddress: geo.formattedAddress,
      source: 'gps',
      updatedAt: new Date().toISOString()
    };

    if (cleanEmail && cleanEmail.includes('@')) {
      return await saveUserLocationByEmail(cleanEmail, liveLoc, profile);
    }
    return liveLoc;
  } catch {
    if (savedLoc) {
      return { ...savedLoc, source: savedLoc.source || 'saved' };
    }

    const ipLoc = await getIpFallbackCoordinates();
    if (ipLoc) {
      if (cleanEmail && cleanEmail.includes('@')) {
        try {
          return await saveUserLocationByEmail(cleanEmail, ipLoc, profile);
        } catch {
          return ipLoc;
        }
      }
      return ipLoc;
    }

    return null;
  }
}

function inferSpecialtyFromPlace(name: string, primaryType: string, types: string[], requestedSpecialty?: string): string {
  const lower = `${name} ${primaryType}`.toLowerCase();
  if (lower.includes('pediatric') || lower.includes('paediatric') || lower.includes('child')) {
    return 'Pediatrician & Child Care';
  }
  if (lower.includes('skin') || lower.includes('derma') || primaryType === 'skin_care_clinic') {
    return 'Dermatologist & Skin Clinic';
  }
  if (lower.includes('ent') || lower.includes('ear') || lower.includes('nose') || lower.includes('throat')) {
    return 'ENT Specialist';
  }
  if (lower.includes('eye') || lower.includes('ophthal')) {
    return 'Ophthalmologist';
  }
  if (lower.includes('ortho')) {
    return 'Orthopedic Specialist';
  }
  if (lower.includes('cardio') || lower.includes('heart')) {
    return 'Cardiology & Critical Care';
  }
  if (lower.includes('emergency') || lower.includes('trauma') || primaryType === 'general_hospital' || types.includes('hospital')) {
    return requestedSpecialty && requestedSpecialty !== 'All'
      ? `${requestedSpecialty} & Hospital Care`
      : 'Multi-Specialty Hospital & 24x7 Care';
  }
  if (requestedSpecialty && requestedSpecialty !== 'All') {
    return requestedSpecialty;
  }
  return 'General Physician & Medical Clinic';
}

function buildSpecialtyTextQuery(options?: {
  specialty?: string;
  symptom?: SymptomCategory;
  severity?: string;
}): string | null {
  const { specialty, symptom, severity } = options || {};
  if (severity === 'emergency' || specialty === 'Emergency Medicine') {
    return '24x7 emergency hospital trauma center doctor';
  }
  if (specialty && specialty !== 'All') {
    return `${specialty} clinic hospital doctor`;
  }
  if (symptom === 'skin_rash') return 'Dermatologist skin care clinic doctor';
  if (symptom === 'cold_sneezing' || symptom === 'cough_throat') return 'ENT specialist physician clinic hospital';
  if (symptom === 'stomach_upset') return 'gastroenterologist general physician clinic hospital';
  if (symptom === 'fever' || symptom === 'headache' || symptom === 'body_ache') return 'general physician clinic hospital';
  if (symptom === 'small_cuts') return 'emergency clinic hospital trauma care';
  return null;
}

function mapGooglePlaceToDoctor(
  place: google.maps.places.Place,
  originLat: number,
  originLon: number,
  requestedSpecialty?: string
): Doctor | null {
  const loc = place.location;
  if (!loc) return null;
  if (place.businessStatus === 'CLOSED_PERMANENTLY') return null;

  const pLat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
  const pLon = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
  if (!Number.isFinite(pLat) || !Number.isFinite(pLon)) return null;

  const name = place.displayName || 'Medical Clinic & Hospital';
  const primaryType = place.primaryType || '';
  const types = Array.isArray(place.types) ? place.types : [];
  const isHospital =
    primaryType === 'hospital' ||
    primaryType === 'general_hospital' ||
    types.includes('hospital') ||
    types.includes('general_hospital') ||
    name.toLowerCase().includes('hospital');

  const weekdayDesc = place.regularOpeningHours?.weekdayDescriptions || [];
  const todayText = weekdayDesc.find((d) => d.toLowerCase().includes('open 24 hours'));
  const emergency24x7 =
    Boolean(todayText) ||
    isHospital ||
    name.toLowerCase().includes('emergency') ||
    name.toLowerCase().includes('trauma');

  const address = place.shortFormattedAddress || place.formattedAddress || 'Verified Medical Location';
  const phone = place.nationalPhoneNumber || place.internationalPhoneNumber || '';
  const distanceKm = calculateDistanceKm(originLat, originLon, pLat, pLon);
  const specialty = inferSpecialtyFromPlace(name, primaryType, types, requestedSpecialty);

  let nextAvailable = 'Check clinic timings';
  if (todayText) {
    nextAvailable = 'Open 24/7 (Emergency & OPD)';
  } else if (weekdayDesc.length > 0) {
    const dayIdx = (new Date().getDay() + 6) % 7; // Google weekdayDescriptions starts Monday (0)
    const todayLine = weekdayDesc[dayIdx] || weekdayDesc[0];
    if (todayLine) {
      const colonIdx = todayLine.indexOf(':');
      nextAvailable = colonIdx !== -1 ? `Today ${todayLine.slice(colonIdx + 1).trim()}` : todayLine;
    }
  } else if (isHospital) {
    nextAvailable = 'Hospital OPD & Emergency';
  }

  return {
    id: `gp-${place.id}`,
    placeId: place.id,
    name,
    specialty,
    hospital: isHospital ? name : place.primaryTypeDisplayName ? `${name} (${place.primaryTypeDisplayName})` : name,
    address,
    distanceKm,
    rating: typeof place.rating === 'number' ? Math.round(place.rating * 10) / 10 : 0,
    reviewsCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : 0,
    nextAvailable,
    phone,
    fee: isHospital ? 'Hospital Consultation' : 'Clinic Consultation',
    emergency24x7,
    latitude: pLat,
    longitude: pLon,
    googleMapsUri: place.googleMapsURI || undefined,
    source: 'google_places'
  };
}

/**
 * Fetch real verified nearby clinics, hospitals, and doctors using the modern Google Places JS SDK
 * (`Place.searchNearby` + `Place.searchByText`), anchored strictly to the user's tracked coordinates.
 * Falls back cleanly to multi-mirror OpenStreetMap Overpass + Photon + Nominatim when Places SDK is
 * unavailable (e.g. GitHub Pages static build) or returns empty.
 */
export async function fetchGooglePlacesNearbyDoctors(
  placesLib: google.maps.PlacesLibrary | null,
  lat: number,
  lon: number,
  options?: {
    specialty?: string;
    symptom?: SymptomCategory;
    severity?: string;
    radiusMeters?: number;
    maxDistanceKm?: number;
  }
): Promise<Doctor[]> {
  const isSevereCase = options?.severity === 'severe' || options?.severity === 'emergency';
  const primaryMaxKm = options?.maxDistanceKm || (isSevereCase ? 5 : 8);
  const expandedMaxKm = Math.max(primaryMaxKm, isSevereCase ? 8 : 10);
  const searchRadiusMeters = Math.min(options?.radiusMeters || primaryMaxKm * 1000, expandedMaxKm * 1000);

  const filterAndSortNearby = (list: Doctor[]): Doctor[] => {
    const sorted = [...list].sort((a, b) => a.distanceKm - b.distanceKm);
    const strictPrimary = sorted.filter((d) => d.distanceKm <= primaryMaxKm);
    if (strictPrimary.length >= 2) {
      return strictPrimary;
    }
    const strictExpanded = sorted.filter((d) => d.distanceKm <= expandedMaxKm);
    if (strictExpanded.length > 0) {
      return strictExpanded;
    }
    // Last-resort rural safeguard: still reject anything > 15 km away
    return sorted.filter((d) => d.distanceKm <= 15);
  };

  if (placesLib?.Place) {
    const placeFields = [
      'id',
      'displayName',
      'formattedAddress',
      'shortFormattedAddress',
      'location',
      'rating',
      'userRatingCount',
      'primaryType',
      'primaryTypeDisplayName',
      'types',
      'nationalPhoneNumber',
      'internationalPhoneNumber',
      'regularOpeningHours',
      'googleMapsURI',
      'businessStatus'
    ];

    const collected: Doctor[] = [];
    const seenIds: Record<string, boolean> = {};

    const addPlaces = (places: google.maps.places.Place[] | undefined, maxAllowedKm: number) => {
      if (!Array.isArray(places)) return;
      for (const p of places) {
        const mapped = mapGooglePlaceToDoctor(p, lat, lon, options?.specialty);
        if (mapped && mapped.distanceKm <= maxAllowedKm && !seenIds[mapped.id]) {
          seenIds[mapped.id] = true;
          collected.push(mapped);
        }
      }
    };

    try {
      const nearbyPromise = placesLib.Place.searchNearby({
        fields: placeFields,
        locationRestriction: {
          center: { lat, lng: lon },
          radius: searchRadiusMeters
        },
        includedTypes: ['hospital', 'general_hospital', 'medical_clinic', 'doctor', 'medical_center'],
        rankPreference: placesLib.SearchNearbyRankPreference?.DISTANCE || 'DISTANCE',
        maxResultCount: 15,
        internalUsageAttributionIds: MAPS_ATTRIBUTION_IDS
      });

      const specialtyQuery = buildSpecialtyTextQuery(options);
      const textPromise = specialtyQuery
        ? placesLib.Place.searchByText({
            textQuery: specialtyQuery,
            fields: placeFields,
            locationBias: {
              center: { lat, lng: lon },
              radius: searchRadiusMeters
            },
            maxResultCount: 10,
            internalUsageAttributionIds: MAPS_ATTRIBUTION_IDS
          }).catch((err) => {
            checkQuotaError(err);
            return { places: [] as google.maps.places.Place[] };
          })
        : Promise.resolve({ places: [] as google.maps.places.Place[] });

      const [nearbyRes, textRes] = await Promise.all([nearbyPromise, textPromise]);

      // Strictly discard any long-distance Places results beyond expandedMaxKm
      addPlaces(nearbyRes?.places, expandedMaxKm);
      addPlaces(textRes?.places, expandedMaxKm);

      const nearbyFiltered = filterAndSortNearby(collected);
      if (nearbyFiltered.length > 0) {
        return nearbyFiltered;
      }

      // If strict 5km returned zero, widen locationRestriction once to 8km before OSM fallback
      if (searchRadiusMeters < 8000) {
        const widerRes = await placesLib.Place.searchNearby({
          fields: placeFields,
          locationRestriction: {
            center: { lat, lng: lon },
            radius: 8000
          },
          includedTypes: ['hospital', 'general_hospital', 'medical_clinic', 'doctor', 'medical_center'],
          rankPreference: placesLib.SearchNearbyRankPreference?.DISTANCE || 'DISTANCE',
          maxResultCount: 15,
          internalUsageAttributionIds: MAPS_ATTRIBUTION_IDS
        });
        addPlaces(widerRes?.places, 10);
        const widerFiltered = filterAndSortNearby(collected);
        if (widerFiltered.length > 0) {
          return widerFiltered;
        }
      }
    } catch (err) {
      checkQuotaError(err);
    }
  }

  const osmDoctors = await fetchRealNearbyClinicsOsm(lat, lon, searchRadiusMeters, options);
  return filterAndSortNearby(osmDoctors);
}

function classifyOsmSpecialty(name: string, amenityOrKey: string, isHospital: boolean, requestedSpecialty?: string): string {
  const lower = `${name} ${amenityOrKey}`.toLowerCase();
  if (lower.includes('pediatric') || lower.includes('paediatric') || lower.includes('child')) {
    return 'Pediatrician';
  }
  if (lower.includes('skin') || lower.includes('derma')) {
    return 'Dermatologist';
  }
  if (lower.includes('ent') || lower.includes('ear') || lower.includes('nose') || lower.includes('throat')) {
    return 'ENT Specialist';
  }
  if (lower.includes('dental') || lower.includes('tooth')) {
    return 'Dental Clinic';
  }
  if (lower.includes('eye') || lower.includes('ophthal')) {
    return 'Ophthalmologist';
  }
  if (lower.includes('ortho')) {
    return 'Orthopedic Specialist';
  }
  if (isHospital) {
    return requestedSpecialty && requestedSpecialty !== 'All'
      ? `${requestedSpecialty} & Hospital Care`
      : 'Multi-Specialty & Emergency Care';
  }
  if (requestedSpecialty && requestedSpecialty !== 'All') {
    return requestedSpecialty;
  }
  return 'General Physician & Family Medicine';
}

function pushUniqueDoctor(list: Doctor[], doc: Doctor) {
  const norm = doc.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const duplicate = list.some((existing) => {
    const existingNorm = existing.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const sameName = norm && existingNorm && (existingNorm === norm || existingNorm.includes(norm) || norm.includes(existingNorm));
    const closeBy = calculateDistanceKm(existing.latitude, existing.longitude, doc.latitude, doc.longitude) < 0.12;
    return sameName && closeBy;
  });
  if (!duplicate) {
    list.push(doc);
  }
}

async function queryPhotonNearbyMedical(
  lat: number,
  lon: number,
  maxDistanceKm: number,
  requestedSpecialty?: string
): Promise<Doctor[]> {
  const queries = ['hospital', 'clinic', 'doctor'];
  const collected: Doctor[] = [];

  await Promise.all(
    queries.map(async (q) => {
      try {
        const res = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&limit=10&lang=en`,
          { signal: AbortSignal.timeout(5500) }
        );
        if (!res.ok) return;
        const data = await res.json();
        const features = Array.isArray(data?.features) ? data.features : [];
        for (let idx = 0; idx < features.length; idx++) {
          const f = features[idx];
          const coords = f?.geometry?.coordinates;
          if (!Array.isArray(coords) || coords.length < 2) continue;
          const elLon = Number(coords[0]);
          const elLat = Number(coords[1]);
          if (!Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;

          const props = f.properties || {};
          const osmVal = String(props.osm_value || props.type || '').toLowerCase();
          const osmKey = String(props.osm_key || '').toLowerCase();
          const name = String(props.name || '').trim();
          if (!name) continue;

          // Keep actual healthcare/medical POIs rather than unrelated street names
          const lowerName = name.toLowerCase();
          const looksMedical =
            osmKey === 'amenity' ||
            osmKey === 'healthcare' ||
            osmVal === 'hospital' ||
            osmVal === 'clinic' ||
            osmVal === 'doctors' ||
            lowerName.includes('hospital') ||
            lowerName.includes('clinic') ||
            lowerName.includes('medical') ||
            lowerName.includes('dr ') ||
            lowerName.includes('dr.') ||
            lowerName.includes('health') ||
            lowerName.includes('nursing');

          if (!looksMedical) continue;

          const dist = calculateDistanceKm(lat, lon, elLat, elLon);
          if (dist > maxDistanceKm) continue;

          const isHospital = osmVal === 'hospital' || lowerName.includes('hospital');
          const emergency24x7 = isHospital || lowerName.includes('emergency') || lowerName.includes('trauma');
          const fullAddress =
            [props.housenumber, props.street, props.district || props.locality, props.city || props.county]
              .filter(Boolean)
              .join(', ') || 'Verified Local Facility';

          pushUniqueDoctor(collected, {
            id: `real-photon-${props.osm_id || `${q}-${idx}`}`,
            name,
            specialty: classifyOsmSpecialty(name, osmVal, isHospital, requestedSpecialty),
            hospital: isHospital ? name : `${name} (Clinic)`,
            address: fullAddress,
            distanceKm: dist,
            rating: 0,
            reviewsCount: 0,
            nextAvailable: emergency24x7 ? 'Open 24/7 (Emergency & OPD)' : 'Check clinic hours',
            phone: '',
            fee: isHospital ? 'Hospital Consultation' : 'Clinic Consultation',
            emergency24x7,
            latitude: elLat,
            longitude: elLon,
            source: 'osm'
          });
        }
      } catch {
        // Non-fatal mirror miss
      }
    })
  );

  return collected;
}

async function queryNominatimNearbyMedical(
  lat: number,
  lon: number,
  maxDistanceKm: number,
  requestedSpecialty?: string
): Promise<Doctor[]> {
  const delta = Math.max(0.06, Math.min(0.18, maxDistanceKm / 111));
  const viewbox = `${(lon - delta).toFixed(4)},${(lat + delta).toFixed(4)},${(lon + delta).toFixed(4)},${(lat - delta).toFixed(4)}`;
  const collected: Doctor[] = [];

  for (const term of ['hospital', 'clinic']) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&bounded=1&viewbox=${viewbox}&limit=10&q=${encodeURIComponent(term)}`,
        {
          headers: { 'Accept-Language': 'en' },
          signal: AbortSignal.timeout(5500)
        }
      );
      if (!res.ok) continue;
      const list = await res.json();
      if (!Array.isArray(list)) continue;

      for (let idx = 0; idx < list.length; idx++) {
        const item = list[idx];
        const elLat = Number(item?.lat);
        const elLon = Number(item?.lon);
        const name = String(item?.name || '').trim();
        if (!name || !Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;

        const dist = calculateDistanceKm(lat, lon, elLat, elLon);
        if (dist > maxDistanceKm) continue;

        const addr = item.address || {};
        const isHospital = item.type === 'hospital' || name.toLowerCase().includes('hospital');
        const emergency24x7 = isHospital || name.toLowerCase().includes('emergency');
        const fullAddress =
          [addr.road, addr.suburb || addr.neighbourhood, addr.city || addr.town || addr.state_district]
            .filter(Boolean)
            .join(', ') ||
          String(item.display_name || 'Verified Local Facility').split(',').slice(0, 3).join(',');

        pushUniqueDoctor(collected, {
          id: `real-nom-${item.place_id || `${term}-${idx}`}`,
          name,
          specialty: classifyOsmSpecialty(name, String(item.type || ''), isHospital, requestedSpecialty),
          hospital: isHospital ? name : `${name} (Clinic)`,
          address: fullAddress,
          distanceKm: dist,
          rating: 0,
          reviewsCount: 0,
          nextAvailable: emergency24x7 ? 'Open 24/7 (Emergency & OPD)' : 'Check clinic hours',
          phone: '',
          fee: isHospital ? 'Hospital Consultation' : 'Clinic Consultation',
          emergency24x7,
          latitude: elLat,
          longitude: elLon,
          source: 'osm'
        });
      }
    } catch {
      // Continue
    }
  }

  return collected;
}

/**
 * Backup: Fetch real clinics and hospitals using multi-mirror OpenStreetMap Overpass API
 * plus Photon & Nominatim geospatial fallbacks around user's exact coordinates.
 * Works reliably on mobile networks and static GitHub Pages deployments with zero API keys.
 */
export async function fetchRealNearbyClinicsOsm(
  lat: number,
  lon: number,
  radiusMeters: number = 10000,
  options?: {
    specialty?: string;
    symptom?: SymptomCategory;
    severity?: string;
  }
): Promise<Doctor[]> {
  const overpassQuery = `
    [out:json][timeout:8];
    (
      node["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lon});
      way["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lon});
      node["healthcare"~"hospital|clinic|doctor|centre"](around:${radiusMeters},${lat},${lon});
      way["healthcare"~"hospital|clinic|doctor|centre"](around:${radiusMeters},${lat},${lon});
    );
    out center 25;
  `.trim();

  const overpassMirrors = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
  ];

  const realDoctors: Doctor[] = [];

  for (const endpoint of overpassMirrors) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        body: overpassQuery,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        signal: AbortSignal.timeout(7000)
      });

      if (!response.ok) continue;
      const data = await response.json();
      if (!Array.isArray(data.elements) || data.elements.length === 0) continue;

      for (let index = 0; index < data.elements.length; index++) {
        const el = data.elements[index];
        const name = el?.tags?.name || el?.tags?.['name:en'];
        if (!name) continue;

        const elLat = Number(el.lat || el.center?.lat);
        const elLon = Number(el.lon || el.center?.lon);
        if (!Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;

        const amenity = el.tags?.amenity || el.tags?.healthcare || 'clinic';
        const isHospital = amenity === 'hospital' || String(name).toLowerCase().includes('hospital');
        const emergency24x7 = el.tags?.emergency === 'yes' || isHospital;

        const specialty = classifyOsmSpecialty(
          name,
          `${el.tags?.healthcare || ''} ${el.tags?.['healthcare:speciality'] || ''}`,
          isHospital,
          options?.specialty
        );

        const street = el.tags?.['addr:street'] || '';
        const housenumber = el.tags?.['addr:housenumber'] || '';
        const suburb = el.tags?.['addr:suburb'] || el.tags?.['addr:city'] || '';
        const fullAddress =
          el.tags?.['addr:full'] ||
          [housenumber, street, suburb].filter(Boolean).join(', ') ||
          'Verified Local Facility';
        const phone = el.tags?.phone || el.tags?.['contact:phone'] || el.tags?.['phone:mobile'] || '';
        const dist = calculateDistanceKm(lat, lon, elLat, elLon);

        pushUniqueDoctor(realDoctors, {
          id: `real-osm-${el.id || index}`,
          name,
          specialty,
          hospital: isHospital ? name : `${name} (Clinic)`,
          address: fullAddress,
          distanceKm: dist,
          rating: 0,
          reviewsCount: 0,
          nextAvailable: el.tags?.opening_hours || (emergency24x7 ? 'Open 24/7 (Emergency & OPD)' : 'Check clinic hours'),
          phone,
          fee: isHospital ? 'Hospital Consultation' : 'Clinic Consultation',
          emergency24x7,
          latitude: elLat,
          longitude: elLon,
          source: 'osm'
        });
      }

      if (realDoctors.length > 0) {
        break;
      }
    } catch {
      // Try next Overpass mirror
    }
  }

  const isSevereCase = options?.severity === 'severe' || options?.severity === 'emergency';
  const maxKm = isSevereCase ? 8 : Math.max(6, Math.round(radiusMeters / 1000));

  // If Overpass returned fewer than 4 clinics (or all mirrors timed out), supplement with Photon & Nominatim
  if (realDoctors.length < 4) {
    const [photonList, nominatimList] = await Promise.all([
      queryPhotonNearbyMedical(lat, lon, maxKm, options?.specialty),
      realDoctors.length < 2
        ? queryNominatimNearbyMedical(lat, lon, maxKm, options?.specialty)
        : Promise.resolve([] as Doctor[])
    ]);

    for (const d of [...photonList, ...nominatimList]) {
      pushUniqueDoctor(realDoctors, d);
    }
  }

  // Strictly keep nearby facilities sorted closest-first so long-distance doctors never appear
  const withinRange = realDoctors.filter((d) => d.distanceKm <= maxKm);
  const finalPool = withinRange.length > 0 ? withinRange : realDoctors.filter((d) => d.distanceKm <= 12);

  return finalPool.sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Legacy helper name preserved for compatibility — delegates strictly to OSM live lookup (never fake clinics).
 */
export async function fetchRealNearbyClinics(lat: number, lon: number, radiusMeters: number = 8000): Promise<Doctor[]> {
  return fetchRealNearbyClinicsOsm(lat, lon, radiusMeters);
}

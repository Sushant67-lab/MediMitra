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
 * to capture the user's true original GPS coordinates (never stale cached positions).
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

    navigator.geolocation.getCurrentPosition(
      (initialPos) => {
        const initialCoords = {
          latitude: initialPos.coords.latitude,
          longitude: initialPos.coords.longitude,
          accuracyMeters: Math.round(initialPos.coords.accuracy || 0)
        };

        // If already reasonably sharp (<= 120m), return immediately
        if (!initialCoords.accuracyMeters || initialCoords.accuracyMeters <= 120) {
          resolve(initialCoords);
          return;
        }

        // Otherwise refine briefly via watchPosition for up to 3 seconds to get a sharper fix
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

        const timer = window.setTimeout(finish, 3000);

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
              if (acc <= 80) {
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
              timeout: 3000,
              maximumAge: 0
            }
          );
        } catch {
          window.clearTimeout(timer);
          finish();
        }
      },
      (error) => {
        reject(error);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0
      }
    );
  });
}

/**
 * Reverse geocode coordinates via server-side Google Geocoding proxy (/api/location/reverse),
 * falling back to Nominatim if proxy is unavailable (e.g., static build).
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
      { signal: AbortSignal.timeout(4500) }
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
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&zoom=14&addressdetails=1`,
      {
        headers: { 'Accept-Language': 'en' },
        signal: AbortSignal.timeout(4000)
      }
    );

    if (response.ok) {
      const data = await response.json();
      const address = data.address || {};
      const city =
        address.city || address.town || address.village || address.county || address.state_district || 'Current Area';
      const locality = address.suburb || address.neighbourhood || address.road || address.residential || city;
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
 * Server-proxied IP geolocation fallback (ONLY used if live GPS is blocked AND no saved email location exists)
 */
export async function getIpFallbackCoordinates(): Promise<UserLocation | null> {
  try {
    const res = await fetch('/api/location/ip', { signal: AbortSignal.timeout(4000) });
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
    // Direct public fallback for static builds without Express server
  }

  try {
    const directRes = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(3500) });
    if (directRes.ok) {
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
    }
  } catch {
    // Non-fatal fallback
  }

  return null;
}

/**
 * Resolve & track the user's true original location tied to their email ID in Firestore.
 * Priority:
 * 1. If forceLiveGps=true, always capture fresh GPS, reverse geocode, and save under user's email ID.
 * 2. Otherwise, check saved email-linked location in Firestore + try live GPS:
 *    - If live GPS succeeds and is high-accuracy (<= 500m) OR user hasn't pinned a manual autocomplete address,
 *      save & return live GPS coordinates under the user's email ID.
 *    - If live GPS is coarse (> 500m) and user already saved a precise 'autocomplete' address for their email, keep that pin.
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
 * Falls back to OpenStreetMap Overpass only if Google Places library is unavailable or empty.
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
  }
): Promise<Doctor[]> {
  const radiusMeters = options?.radiusMeters || 10000;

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

    const addPlaces = (places: google.maps.places.Place[] | undefined) => {
      if (!Array.isArray(places)) return;
      for (const p of places) {
        const mapped = mapGooglePlaceToDoctor(p, lat, lon, options?.specialty);
        if (mapped && !seenIds[mapped.id]) {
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
          radius: radiusMeters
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
              radius: radiusMeters
            },
            maxResultCount: 10,
            internalUsageAttributionIds: MAPS_ATTRIBUTION_IDS
          }).catch((err) => {
            checkQuotaError(err);
            return { places: [] as google.maps.places.Place[] };
          })
        : Promise.resolve({ places: [] as google.maps.places.Place[] });

      const [nearbyRes, textRes] = await Promise.all([nearbyPromise, textPromise]);

      // Put specialty text matches first if present, then deduplicated nearby hospitals/doctors
      addPlaces(textRes?.places);
      addPlaces(nearbyRes?.places);

      if (collected.length > 0) {
        return collected.sort((a, b) => a.distanceKm - b.distanceKm);
      }
    } catch (err) {
      checkQuotaError(err);
    }
  }

  return fetchRealNearbyClinicsOsm(lat, lon, radiusMeters);
}

/**
 * Backup: Fetch real clinics and hospitals from OpenStreetMap Overpass API around user's exact coordinates
 */
export async function fetchRealNearbyClinicsOsm(
  lat: number,
  lon: number,
  radiusMeters: number = 8000
): Promise<Doctor[]> {
  const overpassQuery = `
    [out:json][timeout:6];
    (
      node["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lon});
      way["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lon});
    );
    out center 18;
  `.trim();

  try {
    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: overpassQuery,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      signal: AbortSignal.timeout(5500)
    });

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data.elements) && data.elements.length > 0) {
        const realDoctors: Doctor[] = data.elements
          .filter((el: any) => Boolean(el?.tags?.name || el?.tags?.['name:en']))
          .map((el: any, index: number) => {
            const elLat = Number(el.lat || el.center?.lat);
            const elLon = Number(el.lon || el.center?.lon);
            const name = el.tags?.name || el.tags?.['name:en'] || 'Medical Clinic';
            const amenity = el.tags?.amenity || 'clinic';
            const isHospital = amenity === 'hospital';
            const emergency24x7 = el.tags?.emergency === 'yes' || isHospital;

            let specialty = 'General Physician & Family Medicine';
            if (
              el.tags?.healthcare?.includes('pediatric') ||
              name.toLowerCase().includes('child') ||
              name.toLowerCase().includes('pediatric')
            ) {
              specialty = 'Pediatrician';
            } else if (name.toLowerCase().includes('skin') || name.toLowerCase().includes('derma')) {
              specialty = 'Dermatologist';
            } else if (
              name.toLowerCase().includes('ent') ||
              name.toLowerCase().includes('ear') ||
              name.toLowerCase().includes('throat')
            ) {
              specialty = 'ENT Specialist';
            } else if (isHospital) {
              specialty = 'Multi-Specialty & Emergency Care';
            }

            const street = el.tags?.['addr:street'] || '';
            const housenumber = el.tags?.['addr:housenumber'] || '';
            const suburb = el.tags?.['addr:suburb'] || el.tags?.['addr:city'] || '';
            const fullAddress = [housenumber, street, suburb].filter(Boolean).join(', ') || 'Verified Local Facility';
            const phone = el.tags?.phone || el.tags?.['contact:phone'] || '';
            const dist = calculateDistanceKm(lat, lon, elLat, elLon);

            return {
              id: `real-osm-${el.id || index}`,
              name,
              specialty,
              hospital: isHospital ? name : `${name} (Clinic)`,
              address: fullAddress,
              distanceKm: dist,
              rating: 0,
              reviewsCount: 0,
              nextAvailable: emergency24x7 ? 'Open 24/7 (Emergency & OPD)' : 'Check clinic hours',
              phone,
              fee: isHospital ? 'Hospital Consultation' : 'Clinic Consultation',
              emergency24x7,
              latitude: elLat,
              longitude: elLon,
              source: 'osm' as const
            };
          })
          .filter((d: Doctor) => Number.isFinite(d.latitude) && Number.isFinite(d.longitude))
          .sort((a: Doctor, b: Doctor) => a.distanceKm - b.distanceKm);

        return realDoctors;
      }
    }
  } catch {
    // Return empty list rather than hallucinated fake clinics
  }

  return [];
}

/**
 * Legacy helper name preserved for compatibility — delegates strictly to OSM live lookup (never fake clinics).
 */
export async function fetchRealNearbyClinics(lat: number, lon: number, radiusMeters: number = 8000): Promise<Doctor[]> {
  return fetchRealNearbyClinicsOsm(lat, lon, radiusMeters);
}

import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged,
  signOut as firebaseSignOut
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDoc,
  getDocFromServer, 
  setDoc,
  runTransaction
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { UserProfile, UserLocation, TriageAssessment } from '../types/medical';

// Initialize Firebase App
export const app = initializeApp(firebaseConfig);

// Initialize Firestore with database ID - Critical: The app requires the configured database ID
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Initialize Auth
export const auth = getAuth(app);

export const SCOPES = [
  'https://www.googleapis.com/auth/gmail.send'
] as const;

// Google Auth Provider with Gmail send scope
export const googleAuthProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => googleAuthProvider.addScope(scope));
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory OAuth access token cache (never persisted to localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;
let isGmailSigningIn = false;

onAuthStateChanged(auth, (user) => {
  if (!user && !isGmailSigningIn) {
    cachedGmailAccessToken = null;
  }
});

export function getCachedGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearCachedGmailAccessToken(): void {
  cachedGmailAccessToken = null;
}

let gsiLoadPromise: Promise<boolean> | null = null;

export function ensureGoogleIdentityLoaded(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if ((window as any).google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(true);
  }
  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }
  gsiLoadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]') as HTMLScriptElement | null;
    if (existing) {
      let checks = 0;
      const timer = window.setInterval(() => {
        checks += 1;
        if ((window as any).google?.accounts?.oauth2?.initTokenClient) {
          window.clearInterval(timer);
          resolve(true);
        } else if (checks >= 25) {
          window.clearInterval(timer);
          resolve(false);
        }
      }, 200);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).google?.accounts?.oauth2?.initTokenClient));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return gsiLoadPromise;
}

export async function requestGmailSendToken(
  forcePrompt: boolean = false,
  loginHint?: string
): Promise<string> {
  if (!forcePrompt && cachedGmailAccessToken) {
    return cachedGmailAccessToken;
  }
  const cleanHint = (loginHint || '').trim();
  const oauth2 = typeof window !== 'undefined' ? (window as any).google?.accounts?.oauth2 : null;

  if (oauth2?.initTokenClient && firebaseConfig.oAuthClientId) {
    isGmailSigningIn = true;
    try {
      const token = await new Promise<string>((resolve, reject) => {
        const tokenClient = oauth2.initTokenClient({
          client_id: firebaseConfig.oAuthClientId,
          scope: SCOPES.join(' '),
          ...(cleanHint ? { hint: cleanHint } : {}),
          callback: (resp: { access_token?: string; error?: string; error_description?: string }) => {
            if (resp?.access_token) {
              cachedGmailAccessToken = resp.access_token;
              resolve(resp.access_token);
            } else {
              reject(
                new Error(
                  resp?.error_description ||
                    resp?.error ||
                    'Could not obtain Gmail send authorization from Google.'
                )
              );
            }
          },
          error_callback: (err: { type?: string; message?: string }) => {
            reject(new Error(err?.message || 'Google sign-in popup was closed or blocked.'));
          }
        });
        tokenClient.requestAccessToken({ prompt: forcePrompt ? 'consent' : '' });
      });
      return token;
    } finally {
      isGmailSigningIn = false;
    }
  }

  isGmailSigningIn = true;
  try {
    const provider = new GoogleAuthProvider();
    SCOPES.forEach((scope) => provider.addScope(scope));
    if (cleanHint && !forcePrompt) {
      provider.setCustomParameters({ login_hint: cleanHint });
    } else {
      provider.setCustomParameters({ prompt: 'select_account' });
    }
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Gmail send authorization from Google.');
    }
    cachedGmailAccessToken = credential.accessToken;
    return cachedGmailAccessToken;
  } catch (err: any) {
    if (err?.code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `Domain "${host}" is not allowlisted in Firebase Auth Authorized Domains for project ${firebaseConfig.projectId}. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, or configure GMAIL_USER and GMAIL_APP_PASSWORD in Secrets.`
      );
    }
    throw err;
  } finally {
    isGmailSigningIn = false;
  }
}

// Connection validation on boot using getDocFromServer
export async function testConnection(): Promise<boolean> {
  try {
    const docRef = doc(db, 'test', 'connection');
    const snap = await getDocFromServer(docRef);
    return snap.exists();
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function fallbackSha256Hex(ascii: string): string {
  const rightRotate = (value: number, amount: number) => (value >>> amount) | (value << (32 - amount));
  const maxWord = Math.pow(2, 32);
  let result = '';
  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;
  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = true;
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] = i < 16
          ? w[i]
          : (w[i - 16] +
              (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
              w[i - 7] +
              (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
            0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

async function sha256Hex(payload: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }
  return fallbackSha256Hex(payload);
}

const ESP32_OPERATOR_DIGEST = '607ca988a6695435758e02588a0e5629c3fb15978a44a4095429de6f134efb3b';

export async function verifyEsp32OperatorCredentials(email: string, password: string): Promise<boolean> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !password) return false;
  const candidate = await sha256Hex(`${cleanEmail}:${password}`);
  if (candidate.length !== ESP32_OPERATOR_DIGEST.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ ESP32_OPERATOR_DIGEST.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPassword(password: string, salt: string, email: string): Promise<string> {
  return sha256Hex(`${salt}:${email}:${password}`);
}

export function normalizeEmailKey(email: string): string {
  return (email || '').trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '_').slice(0, 120) || 'patient';
}

function legacyEmailUserId(email: string): string {
  const cleanEmail = (email || '').trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '_').slice(0, 50);
  return `user_${cleanEmail}`;
}

/**
 * Format a consistent user document ID (preserves sequential user_000001 IDs when already assigned)
 */
export function sanitizeUserId(email: string, rawUid?: string): string {
  if (rawUid && rawUid.length > 0 && rawUid !== 'user-default' && /^[a-zA-Z0-9_-]+$/.test(rawUid)) {
    return rawUid;
  }
  return legacyEmailUserId(email);
}

async function registerUserEmailIndex(cleanEmail: string, userId: string): Promise<void> {
  if (!cleanEmail || !cleanEmail.includes('@') || cleanEmail === 'patient@medimitra.local') return;
  const emailKey = normalizeEmailKey(cleanEmail);
  const indexRef = doc(db, 'user_email_index', emailKey);
  const now = new Date().toISOString();
  try {
    const existing = await getDoc(indexRef);
    if (existing.exists()) {
      const existingUserId = String(existing.data()?.userId || '');
      if (existingUserId === userId) {
        await setDoc(indexRef, { emailKey, userId, updatedAt: now }, { merge: true });
      }
      return;
    }
    await setDoc(indexRef, {
      emailKey,
      userId,
      createdAt: now,
      updatedAt: now
    });
  } catch {
    // Non-fatal index sync fallback
  }
}

async function resolveExistingUserIdByEmail(cleanEmail: string, preferServer: boolean = false): Promise<string | null> {
  const normalized = (cleanEmail || '').trim().toLowerCase();
  if (!normalized || !normalized.includes('@') || normalized === 'patient@medimitra.local') {
    return null;
  }

  const emailKey = normalizeEmailKey(normalized);
  try {
    const indexRef = doc(db, 'user_email_index', emailKey);
    const indexSnap = preferServer
      ? await getDocFromServer(indexRef).catch(() => getDoc(indexRef))
      : await getDoc(indexRef);
    if (indexSnap.exists()) {
      const indexedUserId = String(indexSnap.data()?.userId || '').trim();
      if (indexedUserId && /^[a-zA-Z0-9_-]{1,128}$/.test(indexedUserId)) {
        return indexedUserId;
      }
    }
  } catch {
    // Fall through to legacy lookup
  }

  const legacyId = legacyEmailUserId(normalized);
  try {
    const legacyRef = doc(db, 'users', legacyId);
    const legacySnap = preferServer
      ? await getDocFromServer(legacyRef).catch(() => getDoc(legacyRef))
      : await getDoc(legacyRef);
    if (legacySnap.exists()) {
      void registerUserEmailIndex(normalized, legacyId);
      return legacyId;
    }
  } catch {
    // Not found or offline
  }

  return null;
}

async function allocateNextSequentialUserId(cleanEmail: string): Promise<{ userId: string; sequenceNumber: number }> {
  const counterRef = doc(db, 'counters', 'users_sequence');
  const now = new Date().toISOString();

  try {
    const sequenceNumber = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      const current = snap.exists() ? Number(snap.data()?.lastNumber || 0) : 0;
      const next = Number.isFinite(current) && current >= 0 ? Math.floor(current) + 1 : 1;
      tx.set(counterRef, {
        lastNumber: next,
        updatedAt: now
      });
      return next;
    });

    const userId = `user_${String(sequenceNumber).padStart(6, '0')}`;
    await registerUserEmailIndex(cleanEmail, userId);
    return { userId, sequenceNumber };
  } catch {
    const fallbackNum = Date.now();
    const rand = Math.random().toString(36).slice(2, 6);
    const userId = `user_${fallbackNum}_${rand}`;
    await registerUserEmailIndex(cleanEmail, userId);
    return { userId, sequenceNumber: fallbackNum };
  }
}

export function sanitizeUserLocation(loc: UserLocation | null | undefined): UserLocation | null {
  if (!loc || !Number.isFinite(Number(loc.latitude)) || !Number.isFinite(Number(loc.longitude))) {
    return null;
  }
  const lat = Number(loc.latitude);
  const lng = Number(loc.longitude);
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }

  const clean: UserLocation = {
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    city: String(loc.city || 'Current Area').trim().slice(0, 120) || 'Current Area',
    source: loc.source && ['gps', 'autocomplete', 'ip', 'saved'].includes(loc.source) ? loc.source : 'gps',
    updatedAt: String(loc.updatedAt || new Date().toISOString()).slice(0, 64)
  };

  if (typeof loc.accuracyMeters === 'number' && Number.isFinite(loc.accuracyMeters) && loc.accuracyMeters >= 0) {
    clean.accuracyMeters = Math.min(500000, Math.round(loc.accuracyMeters));
  }
  if (loc.locality) clean.locality = String(loc.locality).trim().slice(0, 160);
  if (loc.state) clean.state = String(loc.state).trim().slice(0, 120);
  if (loc.country) clean.country = String(loc.country).trim().slice(0, 120);
  if (loc.formattedAddress) clean.formattedAddress = String(loc.formattedAddress).trim().slice(0, 300);

  return clean;
}

function getLocalLocationKey(email: string): string {
  return `medimitra_location_${email.trim().toLowerCase()}`;
}

/**
 * Save user's tracked original location keyed by their email ID in Firestore (/users/{userId})
 */
export async function saveUserLocationByEmail(
  email: string,
  location: UserLocation,
  profile?: Partial<UserProfile>
): Promise<UserLocation> {
  const cleanEmail = (email || profile?.email || 'patient@medimitra.local').trim().toLowerCase().slice(0, 150);
  const sanitized = sanitizeUserLocation(location);
  if (!sanitized) {
    throw new Error('Invalid location coordinates.');
  }

  try {
    localStorage.setItem(getLocalLocationKey(cleanEmail), JSON.stringify(sanitized));
  } catch {
    // Non-fatal localStorage fallback
  }

  const cleanName = (profile?.name?.trim() || 'Patient').slice(0, 100);
  const now = new Date().toISOString();

  let targetDocId =
    profile?.id && profile.id !== 'user-default' && /^[a-zA-Z0-9_-]{1,128}$/.test(profile.id)
      ? profile.id
      : await resolveExistingUserIdByEmail(cleanEmail);

  let sequenceNumber: number | undefined;
  if (!targetDocId) {
    const allocated = await allocateNextSequentialUserId(cleanEmail);
    targetDocId = allocated.userId;
    sequenceNumber = allocated.sequenceNumber;
  }

  try {
    await setDoc(
      doc(db, 'users', targetDocId),
      {
        id: targetDocId,
        ...(sequenceNumber ? { sequenceNumber } : {}),
        name: cleanName,
        email: cleanEmail,
        location: sanitized,
        updatedAt: now
      },
      { merge: true }
    );
  } catch {
    // Non-fatal location sync fallback
  }

  return sanitized;
}

/**
 * Retrieve user's saved location by their email ID from Firestore (with local email-keyed fallback)
 */
export async function getUserLocationByEmail(
  email: string,
  profileId?: string
): Promise<UserLocation | null> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@') || cleanEmail === 'patient@medimitra.local') {
    return null;
  }

  const candidates: UserLocation[] = [];
  const docIds: string[] = [];

  if (profileId && profileId !== 'user-default' && /^[a-zA-Z0-9_-]{1,128}$/.test(profileId)) {
    docIds.push(profileId);
  }

  const resolvedId = await resolveExistingUserIdByEmail(cleanEmail);
  if (resolvedId && !docIds.includes(resolvedId)) {
    docIds.push(resolvedId);
  }

  const legacyId = legacyEmailUserId(cleanEmail);
  if (!docIds.includes(legacyId)) {
    docIds.push(legacyId);
  }

  await Promise.allSettled(
    docIds.map(async (docId) => {
      try {
        const snap = await getDoc(doc(db, 'users', docId));
        if (snap.exists()) {
          const data = snap.data() as Record<string, any>;
          const loc = sanitizeUserLocation(data?.location as UserLocation | undefined);
          if (loc) candidates.push(loc);
        }
      } catch {
        // Non-fatal read fallback
      }
    })
  );

  try {
    const rawLocal = localStorage.getItem(getLocalLocationKey(cleanEmail));
    if (rawLocal) {
      const parsed = sanitizeUserLocation(JSON.parse(rawLocal) as UserLocation);
      if (parsed) candidates.push(parsed);
    }
  } catch {
    // Non-fatal localStorage read
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => Date.parse(b.updatedAt || '0') - Date.parse(a.updatedAt || '0'));
  return candidates[0];
}

/**
 * Save / Update patient profile directly into Firestore database /users/{userId}
 */
export async function saveUserProfileToFirestore(profile: UserProfile): Promise<{ success: boolean; id: string }> {
  const cleanEmail = (profile.email?.trim().toLowerCase() || 'patient@medimitra.local').slice(0, 150);
  let userId =
    profile.id && profile.id !== 'user-default' && /^[a-zA-Z0-9_-]{1,128}$/.test(profile.id)
      ? profile.id
      : await resolveExistingUserIdByEmail(cleanEmail);

  let sequenceNumber: number | undefined;
  if (!userId) {
    const allocated = await allocateNextSequentialUserId(cleanEmail);
    userId = allocated.userId;
    sequenceNumber = allocated.sequenceNumber;
  }

  try {
    const userDocRef = doc(db, 'users', userId);
    const cleanName = (profile.name?.trim() || 'Patient').slice(0, 100);
    const cleanLocation = sanitizeUserLocation(profile.location);
    const profilePayload: Record<string, any> = {
      id: userId,
      ...(sequenceNumber ? { sequenceNumber } : {}),
      name: cleanName,
      email: cleanEmail,
      age: Number(profile.age) || 30,
      ageCategory: profile.ageCategory || 'adult',
      sex: profile.sex || 'female',
      isPregnantOrNursing: Boolean(profile.isPregnantOrNursing),
      updatedAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      ...(cleanLocation ? { location: cleanLocation } : {})
    };

    await setDoc(userDocRef, profilePayload, { merge: true });
    return { success: true, id: userId };
  } catch {
    // Graceful fallback when Firestore permissions/offline prevent sync
    return { success: false, id: userId };
  }
}

/**
 * Verify and authenticate user strictly against Firestore database (/users/{userId}):
 * - Sign In: Queries Firestore directly; ONLY users whose email already exists in the database can sign in.
 * - Sign Up: Checks Firestore directly to prevent duplicate registration, then stores the verified account + salted password hash.
 */
export async function authenticateWithEmail(
  email: string, 
  password: string, 
  profileDetails: {
    name: string;
    ageCategory: 'child' | 'teen' | 'adult' | 'senior';
    sex: 'female' | 'male' | 'other';
    isPregnantOrNursing?: boolean;
  },
  mode: 'signin' | 'signup'
): Promise<UserProfile> {
  const cleanEmail = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const existingUserId = await resolveExistingUserIdByEmail(cleanEmail, true);
  const ageMap: Record<string, number> = {
    child: 7,
    teen: 15,
    adult: 30,
    senior: 65
  };

  let existingSnap = null;
  if (existingUserId) {
    const existingRef = doc(db, 'users', existingUserId);
    try {
      existingSnap = await getDocFromServer(existingRef);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        handleFirestoreError(err, OperationType.GET, `users/${existingUserId}`);
      }
      throw new Error('Unable to reach the database to verify your email. Please check your internet connection and try again.');
    }
  }

  const isOperator = await verifyEsp32OperatorCredentials(cleanEmail, password);

  if (mode === 'signin') {
    if (!existingUserId || !existingSnap || !existingSnap.exists()) {
      if (isOperator) {
        const { userId, sequenceNumber } = await allocateNextSequentialUserId(cleanEmail);
        const salt = generateSaltHex();
        const passwordHash = await hashPassword(password, salt, cleanEmail);
        const now = new Date().toISOString();
        const opProfile: UserProfile = {
          id: userId,
          name: (profileDetails.name?.trim() || 'Sushant').slice(0, 100),
          email: cleanEmail,
          age: ageMap[profileDetails.ageCategory] || 30,
          ageCategory: profileDetails.ageCategory || 'adult',
          sex: profileDetails.sex || 'male',
          isPregnantOrNursing: Boolean(profileDetails.isPregnantOrNursing)
        };
        try {
          await setDoc(doc(db, 'users', userId), {
            ...opProfile,
            sequenceNumber,
            accountCreated: true,
            authProvider: 'email',
            passwordHash,
            passwordSalt: salt,
            createdAt: now,
            updatedAt: now,
            lastLoginAt: now
          });
        } catch {
          // Graceful offline fallback
        }
        return opProfile;
      }
      throw new Error('No registered account found for this email in the database. Please create an account (Sign Up) first.');
    }

    const userId = existingUserId;
    const userDocPath = `users/${userId}`;
    const userDocRef = doc(db, 'users', userId);
    const dbUser = existingSnap.data() as Record<string, any>;
    const dbEmail = String(dbUser.email || '').trim().toLowerCase();
    if (!dbEmail || dbEmail !== cleanEmail) {
      throw new Error('Email verification failed: no matching account found in the database.');
    }

    if (dbUser.authProvider === 'google' && !dbUser.passwordHash && !isOperator) {
      throw new Error('This email is registered with Google Sign-In. Please click "Enter Check-up with Google" to sign in.');
    }

    if (dbUser.passwordHash && dbUser.passwordSalt && !isOperator) {
      const candidateHash = await hashPassword(password, String(dbUser.passwordSalt), cleanEmail);
      if (candidateHash !== dbUser.passwordHash) {
        throw new Error('Incorrect password. Please verify your password and try again.');
      }
    }

    const now = new Date().toISOString();
    const patch: Record<string, any> = {
      accountCreated: true,
      lastLoginAt: now,
      updatedAt: now
    };
    if (!dbUser.passwordHash || !dbUser.passwordSalt || isOperator) {
      const salt = generateSaltHex();
      patch.passwordSalt = salt;
      patch.passwordHash = await hashPassword(password, salt, cleanEmail);
      patch.authProvider = 'email';
    }

    try {
      await setDoc(userDocRef, patch, { merge: true });
    } catch (err) {
      if (!isOperator) {
        handleFirestoreError(err, OperationType.UPDATE, userDocPath);
      }
    }

    const resolvedCategory = (dbUser.ageCategory as UserProfile['ageCategory']) || profileDetails.ageCategory || 'adult';
    const resolvedSex = (dbUser.sex as UserProfile['sex']) || profileDetails.sex || 'female';

    const resolvedLocation = sanitizeUserLocation(dbUser.location as UserLocation | undefined) || undefined;

    return {
      id: userId,
      name: String(dbUser.name || profileDetails.name || 'Patient').trim().slice(0, 100),
      email: cleanEmail,
      age: Number(dbUser.age) || ageMap[resolvedCategory] || 30,
      ageCategory: resolvedCategory,
      sex: resolvedSex,
      isPregnantOrNursing: Boolean(dbUser.isPregnantOrNursing),
      ...(resolvedLocation ? { location: resolvedLocation } : {})
    };
  }

  // mode === 'signup'
  if (existingSnap && existingSnap.exists()) {
    const existingData = existingSnap.data() as Record<string, any>;
    if (String(existingData?.email || '').trim().toLowerCase() === cleanEmail) {
      throw new Error('An account with this email already exists in the database. Please sign in instead.');
    }
  }

  const cleanName = (profileDetails.name?.trim() || '').slice(0, 100);
  if (!cleanName) {
    throw new Error('Please enter the patient name before creating an account.');
  }

  // Allocate sequential one-by-one user ID (user_000001, user_000002, ...) instead of alphabetical order
  const { userId, sequenceNumber } = await allocateNextSequentialUserId(cleanEmail);
  const userDocPath = `users/${userId}`;
  const userDocRef = doc(db, 'users', userId);

  const salt = generateSaltHex();
  const passwordHash = await hashPassword(password, salt, cleanEmail);
  const now = new Date().toISOString();

  const userProfile: UserProfile = {
    id: userId,
    name: cleanName,
    email: cleanEmail,
    age: ageMap[profileDetails.ageCategory] || 30,
    ageCategory: profileDetails.ageCategory,
    sex: profileDetails.sex,
    isPregnantOrNursing: Boolean(profileDetails.isPregnantOrNursing)
  };

  try {
    await setDoc(userDocRef, {
      ...userProfile,
      sequenceNumber,
      accountCreated: true,
      authProvider: 'email',
      passwordHash,
      passwordSalt: salt,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, userDocPath);
  }

  return userProfile;
}

/**
 * Sign In with Google Popup and verify/sync profile in Firebase database
 * New Google users are also added sequentially one by one (user_000001, user_000002, ...).
 */
export async function authenticateWithGoogle(
  profileDetails: {
    ageCategory: 'child' | 'teen' | 'adult' | 'senior';
    sex: 'female' | 'male' | 'other';
    name?: string;
  }
): Promise<UserProfile> {
  isGmailSigningIn = true;
  let result;
  try {
    result = await signInWithPopup(auth, googleAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedGmailAccessToken = credential.accessToken;
    }
  } catch (err: any) {
    if (err?.code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `Add "${host}" to Firebase Console → Authentication → Settings → Authorized domains (project: ${firebaseConfig.projectId}) to enable Google sign-in here.`
      );
    }
    throw err;
  } finally {
    isGmailSigningIn = false;
  }
  const user = result.user;
  const cleanEmail = (user.email || '').trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Google account did not provide a verified email address.');
  }

  let userId = await resolveExistingUserIdByEmail(cleanEmail, true);
  let existingData: Record<string, any> | null = null;
  let sequenceNumber: number | undefined;

  // Secondary check for legacy Google UID documents
  if (!userId && user.uid && /^[a-zA-Z0-9_-]{1,128}$/.test(user.uid)) {
    try {
      const uidSnap = await getDoc(doc(db, 'users', user.uid));
      if (uidSnap.exists()) {
        userId = user.uid;
        existingData = uidSnap.data() as Record<string, any>;
        void registerUserEmailIndex(cleanEmail, userId);
      }
    } catch {
      // Fall through to sequential allocation
    }
  }

  if (userId && !existingData) {
    try {
      const snap = await getDoc(doc(db, 'users', userId));
      if (snap.exists()) {
        existingData = snap.data() as Record<string, any>;
      }
    } catch {
      // Graceful fallback
    }
  }

  if (!userId) {
    const allocated = await allocateNextSequentialUserId(cleanEmail);
    userId = allocated.userId;
    sequenceNumber = allocated.sequenceNumber;
  }

  const userDocRef = doc(db, 'users', userId);

  const ageMap: Record<string, number> = {
    child: 7,
    teen: 15,
    adult: 30,
    senior: 65
  };

  const resolvedCategory = (existingData?.ageCategory as UserProfile['ageCategory']) || profileDetails.ageCategory || 'adult';
  const resolvedSex = (existingData?.sex as UserProfile['sex']) || profileDetails.sex || 'female';

  const resolvedLocation = sanitizeUserLocation(existingData?.location as UserLocation | undefined) || undefined;

  const profile: UserProfile = {
    id: userId,
    name: String(existingData?.name || profileDetails.name?.trim() || user.displayName || 'Google User'),
    email: cleanEmail,
    age: Number(existingData?.age) || ageMap[resolvedCategory] || 30,
    ageCategory: resolvedCategory,
    sex: resolvedSex,
    isPregnantOrNursing: Boolean(existingData?.isPregnantOrNursing),
    ...(resolvedLocation ? { location: resolvedLocation } : {})
  };

  const now = new Date().toISOString();
  try {
    await setDoc(userDocRef, {
      ...profile,
      ...(sequenceNumber ? { sequenceNumber } : {}),
      authUid: user.uid,
      accountCreated: true,
      authProvider: 'google',
      updatedAt: now,
      lastLoginAt: now,
      ...(existingData ? {} : { createdAt: now })
    }, { merge: true });
  } catch {
    await saveUserProfileToFirestore(profile);
  }

  return profile;
}

/**
 * Save clinical assessment record to patient's records subcollection
 * /users/{userId}/records/{recordId}
 */
export async function saveAssessmentToFirestore(
  userId: string, 
  assessment: TriageAssessment, 
  patientProfile: UserProfile,
  emailMeta?: {
    emailSentTo?: string;
    emailSentAt?: string;
    reportId?: string;
  }
): Promise<void> {
  const cleanUserId = sanitizeUserId(patientProfile.email, userId);
  try {
    const recordDocRef = doc(db, 'users', cleanUserId, 'records', assessment.id);
    await setDoc(recordDocRef, {
      id: assessment.id,
      userId: cleanUserId,
      patientName: patientProfile.name,
      patientEmail: patientProfile.email,
      primarySymptom: assessment.primarySymptom,
      severity: assessment.severity,
      clinicalSummary: assessment.clinicalSummary || '',
      recommendedOtcs: assessment.recommendedOtcs.map(o => o.name),
      ...(emailMeta?.reportId ? { reportId: emailMeta.reportId } : {}),
      ...(emailMeta?.emailSentTo ? { emailSentTo: emailMeta.emailSentTo } : {}),
      ...(emailMeta?.emailSentAt ? { emailSentAt: emailMeta.emailSentAt } : {}),
      createdAt: assessment.timestamp || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch {
    // Non-fatal offline sync fallback
  }
}

/**
 * Sign out helper
 */
export async function logOutFromFirebase(): Promise<void> {
  cachedGmailAccessToken = null;
  try {
    await firebaseSignOut(auth);
  } catch {
    // Non-fatal sign out fallback
  }
}

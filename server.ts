import 'dotenv/config';
import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  query,
  where,
  limit,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  setDoc,
  runTransaction
} from 'firebase/firestore';
import fs from 'fs';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import {
  MEDICINE_STOCK_CATALOG,
  MEDICINE_CATALOG_IDS,
  createDefaultStockItems,
  slugifyMedicineName
} from './src/data/medicineCatalog';
import { GoogleGenAI } from '@google/genai';

// Dedicated v1beta client for Gemini 3.8 TTS (realistic human-like voice guidance)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

const TTS_LOCALE_MAP: Record<string, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  hinglish: 'hi-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  gu: 'gu-IN'
};

const TTS_STYLE_MAP: Record<string, string> = {
  en: 'Warm, gentle, genuinely human Indian English male healthcare guide speaking smoothly in one continuous steady flow at a natural conversational pace. Do not insert pauses between clauses or sentences. No dragging, no silence gaps, and no harshness.',
  hi: 'Warm, gentle, genuinely human Hindi male healthcare guide speaking smoothly in one continuous steady flow at a natural conversational pace in Indian Hindi. Do not insert pauses between clauses or sentences. No dragging, no silence gaps, and no roughness.',
  hinglish: 'Warm, gentle, genuinely human Indian male healthcare guide speaking smoothly in one continuous steady flow at a natural conversational pace in Hinglish. Do not insert pauses between clauses or sentences. No dragging or silence gaps.',
  mr: 'Warm, gentle, genuinely human Marathi male healthcare guide speaking smoothly in one continuous steady flow at a natural conversational pace. Do not insert pauses between clauses or sentences.',
  bn: 'Warm, gentle, genuinely human Bengali male healthcare guide speaking smoothly in one continuous steady flow at a natural conversational pace. Do not insert pauses between clauses or sentences.',
  ta: 'Warm, gentle, genuinely human Tamil male healthcare guide speaking smoothly in one continuous steady flow at a natural conversational pace. Do not insert pauses between clauses or sentences.',
  te: 'Warm, gentle, genuinely human Telugu male healthcare guide speaking smoothly in one continuous steady flow at a natural conversational pace. Do not insert pauses between clauses or sentences.',
  gu: 'Warm, gentle, genuinely human Gujarati male healthcare guide speaking smoothly in one continuous steady flow at a natural conversational pace. Do not insert pauses between clauses or sentences.'
};

/**
 * Safely trims dead silence at the very beginning and end of a 16-bit PCM WAV file
 * while keeping a 50ms cushion on each side so words never clip.
 */
function trimWavSilence(base64Wav: string): string {
  try {
    const buf = Buffer.from(base64Wav, 'base64');
    if (buf.length < 44) return base64Wav;
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
      return base64Wav;
    }

    const audioFormat = buf.readUInt16LE(20);
    const numChannels = buf.readUInt16LE(22);
    const sampleRate = buf.readUInt32LE(24);
    const bitsPerSample = buf.readUInt16LE(34);
    if (audioFormat !== 1 || bitsPerSample !== 16 || numChannels < 1) {
      return base64Wav;
    }

    // Locate the 'data' chunk
    let offset = 12;
    let dataOffset = -1;
    let dataSize = 0;
    while (offset + 8 <= buf.length) {
      const chunkId = buf.toString('ascii', offset, offset + 4);
      const chunkSize = buf.readUInt32LE(offset + 4);
      if (chunkId === 'data') {
        dataOffset = offset + 8;
        dataSize = Math.min(chunkSize, buf.length - dataOffset);
        break;
      }
      offset += 8 + chunkSize;
    }
    if (dataOffset === -1 || dataSize < 4) return base64Wav;

    const frameBytes = numChannels * 2;
    const totalFrames = Math.floor(dataSize / frameBytes);
    const threshold = 220; // ~0.7% full scale — catches dead silence only

    let firstFrame = 0;
    while (firstFrame < totalFrames) {
      const pos = dataOffset + firstFrame * frameBytes;
      let loudest = 0;
      for (let ch = 0; ch < numChannels; ch++) {
        loudest = Math.max(loudest, Math.abs(buf.readInt16LE(pos + ch * 2)));
      }
      if (loudest > threshold) break;
      firstFrame++;
    }

    let lastFrame = totalFrames - 1;
    while (lastFrame > firstFrame) {
      const pos = dataOffset + lastFrame * frameBytes;
      let loudest = 0;
      for (let ch = 0; ch < numChannels; ch++) {
        loudest = Math.max(loudest, Math.abs(buf.readInt16LE(pos + ch * 2)));
      }
      if (loudest > threshold) break;
      lastFrame--;
    }

    const padFrames = Math.round(sampleRate * 0.02); // 20ms tight cushion
    const startFrame = Math.max(0, firstFrame - padFrames);
    const endFrame = Math.min(totalFrames - 1, lastFrame + padFrames);
    if (startFrame === 0 && endFrame >= totalFrames - 1) return base64Wav;

    const newDataSize = (endFrame - startFrame + 1) * frameBytes;
    const header = Buffer.from(buf.subarray(0, dataOffset));
    const trimmedData = buf.subarray(
      dataOffset + startFrame * frameBytes,
      dataOffset + (endFrame + 1) * frameBytes
    );
    const out = Buffer.concat([header, trimmedData]);
    out.writeUInt32LE(out.length - 8, 4);
    out.writeUInt32LE(newDataSize, dataOffset - 4);
    return out.toString('base64');
  } catch {
    return base64Wav;
  }
}

const MAX_TTS_CACHE_ENTRIES = 120;
const TTS_DATA_DIR = path.resolve('.data');
const TTS_CACHE_DIR = path.join(TTS_DATA_DIR, 'tts-cache');
const TTS_COOLDOWN_FILE = path.join(TTS_DATA_DIR, 'tts-cooldown.json');
const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string }>();
const ttsInFlight = new Map<string, Promise<{ audioBase64: string; mimeType: string }>>();

let ttsCooldownUntilMs = 0;
try {
  if (fs.existsSync(TTS_COOLDOWN_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(TTS_COOLDOWN_FILE, 'utf8'));
    if (typeof parsed?.cooldownUntilMs === 'number' && parsed.cooldownUntilMs > Date.now()) {
      ttsCooldownUntilMs = parsed.cooldownUntilMs;
    }
  }
} catch {
  // ignore
}

function getTtsDiskPath(cacheKey: string): string {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  return path.join(TTS_CACHE_DIR, `${hash}.json`);
}

function readTtsFromDisk(cacheKey: string): { audioBase64: string; mimeType: string } | null {
  try {
    const filePath = getTtsDiskPath(cacheKey);
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (typeof parsed?.audioBase64 === 'string' && parsed.audioBase64.length > 0) {
      return {
        audioBase64: parsed.audioBase64,
        mimeType: typeof parsed.mimeType === 'string' ? parsed.mimeType : 'audio/wav'
      };
    }
  } catch {
    // ignore corrupt cache entry
  }
  return null;
}

function writeTtsToDisk(cacheKey: string, entry: { audioBase64: string; mimeType: string }): void {
  try {
    if (!fs.existsSync(TTS_CACHE_DIR)) {
      fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(getTtsDiskPath(cacheKey), JSON.stringify(entry), 'utf8');
  } catch {
    // non-fatal
  }
}

function isTtsQuotaError(err: any): boolean {
  const status = Number(err?.status || err?.statusCode) || 0;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted')
  );
}

function parseRetryDelayMs(errMessage: string): number {
  const match = errMessage.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (match && (match[1] || match[2] || match[3])) {
    const hours = Number(match[1] || 0);
    const mins = Number(match[2] || 0);
    const secs = Number(match[3] || 0);
    const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
    if (totalMs > 0) {
      return Math.min(totalMs, 24 * 60 * 60 * 1000);
    }
  }
  return 60 * 60 * 1000; // Default 1 hour cooldown
}

function setTtsCooldown(durationMs: number): void {
  ttsCooldownUntilMs = Date.now() + durationMs;
  try {
    if (!fs.existsSync(TTS_DATA_DIR)) {
      fs.mkdirSync(TTS_DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(
      TTS_COOLDOWN_FILE,
      JSON.stringify({ cooldownUntilMs: ttsCooldownUntilMs }),
      'utf8'
    );
  } catch {
    // non-fatal
  }
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({
  limit: '2mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));

// Load Firebase Config
let firebaseConfig: any = {};
try {
  const configPath = path.resolve('firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  }
} catch (err) {
  console.warn('Could not load firebase-applet-config.json:', err);
}

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

const EXPECTED_DEVICE_TOKEN = (process.env.DEVICE_SECRET_TOKEN || '').trim() || 'mm_esp32_sec_key_2025';
const DATA_DIR = path.resolve('.data');
const LEDGER_FILE = path.join(DATA_DIR, 'kiosk-ledger.json');

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

interface ServerCheckoutRecord {
  transactionId: string;
  medicineId: string;
  medicineName: string;
  quantity: number;
  unitPriceInr: number;
  expectedAmountInr: number;
  expectedAmountPaise: number;
  userId: string;
  userEmail: string;
  deviceId: string;
  servoConfig: {
    gpioPin: number;
    initialAngle: number;
    dispenseAngle: number;
    returnAngle: number;
    holdTimeMs: number;
  };
  razorpayOrderId: string;
  razorpayQrId?: string;
  razorpayQrImageUrl?: string;
  status: 'CREATED' | 'VERIFIED' | 'EXPIRED';
  verifiedPaymentId?: string;
  claimedCommandId?: string;
  createdAt: string;
  expiresAt: string;
  verifiedAt?: string;
}

interface ServerDispenseCommand {
  commandId: string;
  medicineId: string;
  medicineName: string;
  requestedQuantity: number;
  cycles: number;
  deviceId: string;
  userId: string;
  userEmail: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  executionResult: string;
  errorReason?: string;
  servoConfig: {
    gpioPin: number;
    initialAngle: number;
    dispenseAngle: number;
    returnAngle: number;
    holdTimeMs: number;
  };
  paymentTransactionId: string;
  paymentAmount: number;
  paymentStatus: 'VERIFIED';
  createdAt: string;
  claimedAt?: string;
  completedAt?: string;
  updatedAt: string;
}

interface ServerDeviceStatus {
  deviceId: string;
  deviceName: string;
  status: 'ONLINE' | 'OFFLINE';
  lastHeartbeat: string;
  ipAddress?: string;
  wifiSsid?: string;
  wifiRssi?: number;
  servoPin: number;
  servoInitialAngle: number;
  servoDispenseAngle: number;
  servoHoldTimeMs: number;
}

interface KioskLedger {
  checkouts: Record<string, ServerCheckoutRecord>;
  consumedPaymentIds: Record<string, string>;
  commands: Record<string, ServerDispenseCommand>;
  devices: Record<string, ServerDeviceStatus>;
}

function loadLedger(): KioskLedger {
  try {
    if (fs.existsSync(LEDGER_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8'));
      return {
        checkouts: parsed?.checkouts || {},
        consumedPaymentIds: parsed?.consumedPaymentIds || {},
        commands: parsed?.commands || {},
        devices: parsed?.devices || {}
      };
    }
  } catch {
    // Fall back to fresh ledger
  }
  return { checkouts: {}, consumedPaymentIds: {}, commands: {}, devices: {} };
}

const ledger: KioskLedger = loadLedger();

function persistLedger() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${LEDGER_FILE}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(ledger, null, 2), 'utf8');
    fs.renameSync(tmpPath, LEDGER_FILE);
  } catch {
    // Non-fatal persistence fallback
  }
}

function safeStringCompare(a: string, b: string): boolean {
  try {
    const aBuf = Buffer.from(a, 'utf8');
    const bBuf = Buffer.from(b, 'utf8');
    if (aBuf.length === 0 || aBuf.length !== bBuf.length) return false;
    return crypto.timingSafeEqual(aBuf, bBuf);
  } catch {
    return false;
  }
}

function safeHexCompare(aHex: string, bHex: string): boolean {
  try {
    const aBuf = Buffer.from(aHex, 'hex');
    const bBuf = Buffer.from(bHex, 'hex');
    if (aBuf.length === 0 || aBuf.length !== bBuf.length) return false;
    return crypto.timingSafeEqual(aBuf, bBuf);
  } catch {
    return false;
  }
}

// Middleware for ESP32 device authentication
function authenticateDevice(req: Request, res: Response, next: Function) {
  const rawToken = String(req.headers['x-device-token'] || req.query.token || req.body?.token || '').trim();
  if (!rawToken || !safeStringCompare(rawToken, EXPECTED_DEVICE_TOKEN)) {
    return res.status(401).json({
      error: 'Unauthorized: Invalid or missing device authentication token',
      code: 'AUTH_FAILED'
    });
  }
  next();
}

let serverInventoryCache: { items: any[]; fetchedAt: number } | null = null;
const INVENTORY_CACHE_TTL_MS = 5 * 60 * 1000;

function isFirestoreQuotaError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('quota limit exceeded') ||
    msg.includes('resource_exhausted') ||
    msg.includes('resource-exhausted') ||
    msg.includes('free daily read units') ||
    msg.includes('free daily write units')
  );
}

async function ensureServerInventoryOnStartup(): Promise<void> {
  const nowIso = new Date().toISOString();
  const existingById = new Map<string, any>();
  let quotaHit = false;

  try {
    const invSnap = await getDocs(query(collection(db, 'inventory'), limit(100)));
    invSnap.docs.forEach((d) => {
      existingById.set(d.id, d.data());
    });
    if (invSnap.docs.length > 0) {
      serverInventoryCache = {
        items: invSnap.docs
          .filter((d) => MEDICINE_CATALOG_IDS.has(d.id))
          .map((d) => d.data())
          .sort((a: any, b: any) => Number(a?.slotNumber || 99) - Number(b?.slotNumber || 99)),
        fetchedAt: Date.now()
      };
    }
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      quotaHit = true;
      serverInventoryCache = { items: createDefaultStockItems(nowIso), fetchedAt: Date.now() };
      console.warn('[MediMitra Inventory] Firestore quota reached; serving default catalog cache.');
      return;
    }
    console.warn('[MediMitra Inventory] Initial read skipped:', err instanceof Error ? err.message : err);
  }

  let updatedCount = 0;
  for (const entry of MEDICINE_STOCK_CATALOG) {
    if (quotaHit) break;
    const existing = existingById.get(entry.medicineId);
    const currentAvail =
      typeof existing?.availableQuantity === 'number' && Number.isFinite(existing.availableQuantity)
        ? existing.availableQuantity
        : 0;

    // Skip unnecessary writes when metadata and healthy stock already match
    const metadataMatches =
      Boolean(existing) &&
      currentAvail > 0 &&
      existing.name === entry.name &&
      existing.genericName === entry.genericName &&
      existing.unit === entry.unit &&
      existing.slotNumber === entry.slotNumber &&
      existing.unitPriceInr === entry.unitPriceInr &&
      existing.marketPriceRange === entry.marketPriceRange &&
      JSON.stringify(existing.problemCategories || []) === JSON.stringify(entry.problemCategories);
    if (metadataMatches) {
      continue;
    }

    const targetQuantity = existing && currentAvail > 0 ? currentAvail : entry.availableQuantity;
    const preservedReserved =
      typeof existing?.reservedQuantity === 'number' && Number.isFinite(existing.reservedQuantity) && existing.reservedQuantity >= 0
        ? existing.reservedQuantity
        : 0;
    const preservedDispensed =
      typeof existing?.dispensedQuantity === 'number' && Number.isFinite(existing.dispensedQuantity) && existing.dispensedQuantity >= 0
        ? existing.dispensedQuantity
        : 0;

    try {
      const updated = {
        medicineId: entry.medicineId,
        name: entry.name,
        genericName: entry.genericName,
        availableQuantity: targetQuantity,
        reservedQuantity: preservedReserved,
        dispensedQuantity: preservedDispensed,
        unit: entry.unit,
        slotNumber: entry.slotNumber,
        unitPriceInr: entry.unitPriceInr,
        marketPriceRange: entry.marketPriceRange,
        problemCategories: entry.problemCategories,
        updatedAt: nowIso
      };
      await setDoc(doc(db, 'inventory', entry.medicineId), updated, { merge: true });
      existingById.set(entry.medicineId, updated);
      updatedCount++;
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        quotaHit = true;
        console.warn('[MediMitra Inventory] Firestore quota reached during sync; stopping further writes.');
        break;
      }
      console.warn(`[MediMitra Inventory] Could not sync ${entry.medicineId}:`, err instanceof Error ? err.message : err);
    }
  }

  const activeItems = MEDICINE_STOCK_CATALOG.map((entry) => {
    const data = existingById.get(entry.medicineId);
    return (
      data || {
        medicineId: entry.medicineId,
        name: entry.name,
        genericName: entry.genericName,
        availableQuantity: entry.availableQuantity,
        reservedQuantity: 0,
        dispensedQuantity: 0,
        unit: entry.unit,
        slotNumber: entry.slotNumber,
        unitPriceInr: entry.unitPriceInr,
        marketPriceRange: entry.marketPriceRange,
        problemCategories: entry.problemCategories,
        updatedAt: nowIso
      }
    );
  }).sort((a: any, b: any) => Number(a?.slotNumber || 99) - Number(b?.slotNumber || 99));

  serverInventoryCache = {
    items: activeItems,
    fetchedAt: Date.now()
  };

  if (updatedCount > 0) {
    console.log(`[MediMitra Inventory] Synced ${updatedCount}/${MEDICINE_STOCK_CATALOG.length} medicine stock items on startup.`);
  }
}

async function decrementServerInventoryBestEffort(medicineId: string, medicineName: string, quantity: number): Promise<void> {
  const nowIso = new Date().toISOString();
  const catalogEntry = MEDICINE_STOCK_CATALOG.find((item) => item.medicineId === medicineId);
  const invRef = doc(db, 'inventory', medicineId);
  try {
    const snap = await getDoc(invRef);
    if (snap.exists()) {
      const cur = snap.data() as any;
      const curAvail =
        typeof cur?.availableQuantity === 'number' && cur.availableQuantity > 0
          ? cur.availableQuantity
          : catalogEntry?.availableQuantity ?? 120;
      const nextAvail = Math.max(0, curAvail - quantity);
      const nextDispensed = (typeof cur?.dispensedQuantity === 'number' ? cur.dispensedQuantity : 0) + quantity;
      await updateDoc(invRef, {
        availableQuantity: nextAvail,
        dispensedQuantity: nextDispensed,
        updatedAt: nowIso
      });
    } else {
      const baseAvail = catalogEntry?.availableQuantity ?? 120;
      await setDoc(
        invRef,
        {
          medicineId,
          name: catalogEntry?.name || medicineName.slice(0, 100),
          genericName: catalogEntry?.genericName || medicineName.slice(0, 100),
          availableQuantity: Math.max(0, baseAvail - quantity),
          reservedQuantity: 0,
          dispensedQuantity: quantity,
          unit: catalogEntry?.unit || 'tablets',
          slotNumber: catalogEntry?.slotNumber || 1,
          unitPriceInr: catalogEntry?.unitPriceInr,
          marketPriceRange: catalogEntry?.marketPriceRange,
          problemCategories: catalogEntry?.problemCategories,
          updatedAt: nowIso
        },
        { merge: true }
      );
    }
    // Invalidate cache so next GET /api/inventory reflects fresh stock
    serverInventoryCache = null;
  } catch {
    // Non-fatal inventory decrement
  }
}

const SERVER_MEDICINE_PRICES: Record<string, number> = {
  caffeine: 35,
  levocetirizine: 45,
  'liquid antacid': 145,
  simethicone: 145,
  naproxen: 45,
  sumatriptan: 55,
  dicyclomine: 25,
  drotaverine: 55,
  hyoscine: 35,
  pantoprazole: 65,
  hydrocortisone: 65,
  fexofenadine: 165,
  chlorpheniramine: 22,
  mupirocin: 105,
  framycetin: 55,
  chlorhexidine: 55,
  paraffin: 50,
  petroleum: 50,
  'steam inhalation': 0,
  dolo: 12,
  crocin: 12,
  calpol: 45,
  brufen: 18,
  electral: 22,
  cetzine: 18,
  otrivin: 60,
  candid: 55,
  caladryl: 99,
  betadine: 89,
  'band-aid': 30,
  bandaid: 30,
  eno: 10,
  strepsils: 35,
  clotrimazole: 55,
  calamine: 99,
  powder: 30,
  paracetamol: 12,
  cetirizine: 18,
  loratadine: 15,
  ors: 22,
  ibuprofen: 18,
  antacid: 10,
  lozenge: 35,
  povidone: 89,
  saline: 60,
  default: 15
};

function getServerMedicinePrice(medicineName: string): number {
  const lower = String(medicineName || '').toLowerCase();
  for (const key of Object.keys(SERVER_MEDICINE_PRICES)) {
    if (key !== 'default' && lower.includes(key)) {
      return SERVER_MEDICINE_PRICES[key];
    }
  }
  return SERVER_MEDICINE_PRICES.default;
}

function getRazorpayCredentials(): { keyId: string; keySecret: string; configured: boolean } {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  return {
    keyId,
    keySecret,
    configured: Boolean(keyId && keySecret)
  };
}

function issueVerifiedCommandForCheckout(
  record: ServerCheckoutRecord,
  razorpayPaymentId: string
): ServerDispenseCommand {
  if (record.status === 'VERIFIED' && record.claimedCommandId && ledger.commands[record.claimedCommandId]) {
    return ledger.commands[record.claimedCommandId];
  }

  const alreadyClaimedTx = ledger.consumedPaymentIds[razorpayPaymentId];
  if (alreadyClaimedTx && alreadyClaimedTx !== record.transactionId) {
    throw new Error('This payment has already been claimed by another dispense order.');
  }

  const now = new Date().toISOString();
  const commandId = `SRV-CMD-${Date.now()}-${crypto.randomInt(1000, 9999)}`;

  const command: ServerDispenseCommand = {
    commandId,
    medicineId: record.medicineId,
    medicineName: record.medicineName,
    requestedQuantity: record.quantity,
    cycles: record.quantity,
    deviceId: record.deviceId,
    userId: record.userId,
    userEmail: record.userEmail,
    status: 'PENDING',
    executionResult: `Payment verified automatically via gateway (${razorpayPaymentId}). Dispenser unlocked.`,
    servoConfig: record.servoConfig,
    paymentTransactionId: record.transactionId,
    paymentAmount: record.expectedAmountInr,
    paymentStatus: 'VERIFIED',
    createdAt: now,
    updatedAt: now
  };

  record.status = 'VERIFIED';
  record.verifiedPaymentId = razorpayPaymentId;
  record.claimedCommandId = commandId;
  record.verifiedAt = now;

  ledger.consumedPaymentIds[razorpayPaymentId] = record.transactionId;
  ledger.commands[commandId] = command;
  persistLedger();

  void decrementServerInventoryBestEffort(record.medicineId, record.medicineName, record.quantity);

  return command;
}

// -------------------------------------------------------------
// AUTOMATED PAYMENT VERIFICATION ENDPOINTS (ZERO-HUMAN KIOSK)
// -------------------------------------------------------------

app.get('/api/payments/config', (_req: Request, res: Response) => {
  const { keyId, configured } = getRazorpayCredentials();
  return res.json({
    razorpayEnabled: configured,
    razorpayKeyId: configured ? keyId : null
  });
});

app.post('/api/payments/create-checkout', async (req: Request, res: Response) => {
  const { keyId, keySecret, configured } = getRazorpayCredentials();
  if (!configured) {
    return res.status(503).json({
      configured: false,
      error:
        'Automatic payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets so the kiosk can verify bank payments automatically.'
    });
  }

  try {
    const body = req.body || {};
    const medicineName = String(body.medicineName || '').trim().slice(0, 120);
    if (!medicineName) {
      return res.status(400).json({ error: 'Medicine name is required.' });
    }

    const quantity = Math.max(1, Math.min(10, Math.floor(Number(body.quantity) || 1)));
    const unitPriceInr = getServerMedicinePrice(medicineName);
    const expectedAmountInr = unitPriceInr * quantity;
    const expectedAmountPaise = expectedAmountInr * 100;
    const deviceId = SAFE_ID_REGEX.test(String(body.deviceId || ''))
      ? String(body.deviceId)
      : 'ESP32_MEDIMITRA_01';

    const rawServo = body.servoConfig || {};
    const servoConfig = {
      gpioPin: Math.max(1, Math.min(39, Math.floor(Number(rawServo.gpioPin) || 18))),
      initialAngle: Math.max(0, Math.min(180, Math.floor(Number(rawServo.initialAngle ?? 0)))),
      dispenseAngle: Math.max(10, Math.min(180, Math.floor(Number(rawServo.dispenseAngle) || 45))),
      returnAngle: Math.max(0, Math.min(180, Math.floor(Number(rawServo.returnAngle ?? 0)))),
      holdTimeMs: Math.max(100, Math.min(3000, Math.floor(Number(rawServo.holdTimeMs) || 300)))
    };

    const transactionId = `TXN-MM-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999)}`;
    const nowMs = Date.now();
    const expiresAtMs = nowMs + 5 * 60 * 1000;
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    // 1. Create canonical Razorpay Order
    const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: expectedAmountPaise,
        currency: 'INR',
        receipt: transactionId.slice(0, 40),
        notes: {
          transactionId,
          medicineName: medicineName.slice(0, 100),
          quantity: String(quantity)
        }
      })
    });

    const orderData: any = await orderRes.json();
    if (!orderRes.ok || !orderData?.id) {
      return res.status(502).json({
        error: orderData?.error?.description || 'Failed to create Razorpay payment order.'
      });
    }

    // 2. Best-effort Dynamic Single-Use UPI QR (if enabled on merchant Razorpay account)
    let razorpayQrId: string | undefined;
    let razorpayQrImageUrl: string | undefined;
    try {
      const qrRes = await fetch('https://api.razorpay.com/v1/payments/qr_codes', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          type: 'upi_qr',
          name: 'MediMitra Smart Dispenser',
          usage: 'single_use',
          fixed_amount: true,
          payment_amount: expectedAmountPaise,
          description: `${medicineName.slice(0, 40)} x${quantity} (${transactionId})`,
          close_by: Math.floor(expiresAtMs / 1000),
          notes: {
            transactionId,
            orderId: orderData.id
          }
        })
      });

      const qrData: any = await qrRes.json();
      if (qrRes.ok && qrData?.id && qrData?.image_url) {
        razorpayQrId = String(qrData.id);
        razorpayQrImageUrl = String(qrData.image_url);
      }
    } catch {
      // Dynamic QR API optional; Standard Razorpay UPI Checkout still provides live QR & UPI intents
    }

    const record: ServerCheckoutRecord = {
      transactionId,
      medicineId: slugifyMedicineName(medicineName),
      medicineName,
      quantity,
      unitPriceInr,
      expectedAmountInr,
      expectedAmountPaise,
      userId: String(body.userId || 'kiosk_user').slice(0, 128),
      userEmail: String(body.userEmail || 'patient@medimitra.local').trim().toLowerCase().slice(0, 150),
      deviceId,
      servoConfig,
      razorpayOrderId: String(orderData.id),
      ...(razorpayQrId ? { razorpayQrId } : {}),
      ...(razorpayQrImageUrl ? { razorpayQrImageUrl } : {}),
      status: 'CREATED',
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString()
    };

    ledger.checkouts[transactionId] = record;
    persistLedger();

    return res.json({
      configured: true,
      transactionId,
      orderId: record.razorpayOrderId,
      keyId,
      amountPaise: expectedAmountPaise,
      expectedAmountInr,
      unitPriceInr,
      qrId: razorpayQrId || null,
      qrImageUrl: razorpayQrImageUrl || null,
      expiresAt: record.expiresAt
    });
  } catch (error: any) {
    console.error('Create checkout error:', error);
    return res.status(500).json({ error: error?.message || 'Unable to initialize payment checkout.' });
  }
});

app.get('/api/payments/status/:transactionId', async (req: Request, res: Response) => {
  const transactionId = String(req.params.transactionId || '').trim();
  if (!SAFE_ID_REGEX.test(transactionId)) {
    return res.status(400).json({ error: 'Invalid transaction ID.' });
  }

  const record = ledger.checkouts[transactionId];
  if (!record) {
    return res.status(404).json({ error: 'Payment checkout session not found.' });
  }

  if (record.status === 'VERIFIED' && record.claimedCommandId) {
    return res.json({
      status: 'VERIFIED',
      transactionId: record.transactionId,
      amountInr: record.expectedAmountInr,
      verifiedPaymentId: record.verifiedPaymentId,
      command: ledger.commands[record.claimedCommandId] || null
    });
  }

  if (Date.now() > Date.parse(record.expiresAt)) {
    record.status = 'EXPIRED';
    persistLedger();
    return res.json({ status: 'EXPIRED', transactionId: record.transactionId });
  }

  const { keyId, keySecret, configured } = getRazorpayCredentials();
  if (!configured) {
    return res.status(503).json({ status: 'ERROR', error: 'Payment gateway not configured.' });
  }

  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const checkCapturedPayment = (items: any[]): any | null => {
    if (!Array.isArray(items)) return null;
    for (const p of items) {
      if (
        p &&
        p.status === 'captured' &&
        p.currency === 'INR' &&
        Number(p.amount) === record.expectedAmountPaise &&
        p.id &&
        (!ledger.consumedPaymentIds[String(p.id)] ||
          ledger.consumedPaymentIds[String(p.id)] === record.transactionId)
      ) {
        return p;
      }
    }
    return null;
  };

  try {
    let matchedPayment: any = null;

    if (record.razorpayQrId) {
      const qrPayRes = await fetch(
        `https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(record.razorpayQrId)}/payments`,
        { headers: { Authorization: `Basic ${basicAuth}` } }
      );
      if (qrPayRes.ok) {
        const qrPayJson: any = await qrPayRes.json();
        matchedPayment = checkCapturedPayment(qrPayJson?.items);
      }
    }

    if (!matchedPayment && record.razorpayOrderId) {
      const orderPayRes = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(record.razorpayOrderId)}/payments`,
        { headers: { Authorization: `Basic ${basicAuth}` } }
      );
      if (orderPayRes.ok) {
        const orderPayJson: any = await orderPayRes.json();
        matchedPayment = checkCapturedPayment(orderPayJson?.items);
      }
    }

    if (matchedPayment) {
      const command = issueVerifiedCommandForCheckout(record, String(matchedPayment.id));
      return res.json({
        status: 'VERIFIED',
        transactionId: record.transactionId,
        amountInr: record.expectedAmountInr,
        verifiedPaymentId: String(matchedPayment.id),
        command
      });
    }

    return res.json({
      status: 'PENDING',
      transactionId: record.transactionId,
      expiresAt: record.expiresAt
    });
  } catch (error: any) {
    return res.json({
      status: 'PENDING',
      transactionId: record.transactionId,
      expiresAt: record.expiresAt,
      checkNotice: error?.message || 'Waiting for gateway sync'
    });
  }
});

app.post('/api/payments/verify-razorpay', async (req: Request, res: Response) => {
  const { keyId, keySecret, configured } = getRazorpayCredentials();
  if (!configured) {
    return res.status(503).json({
      verified: false,
      error: 'Razorpay gateway keys are not configured on this server.'
    });
  }

  try {
    const {
      transactionId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    } = req.body || {};

    const cleanTxId = String(transactionId || '').trim();
    if (!SAFE_ID_REGEX.test(cleanTxId) || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        verified: false,
        error: 'Missing required payment verification fields.'
      });
    }

    const record = ledger.checkouts[cleanTxId];
    if (!record) {
      return res.status(404).json({
        verified: false,
        error: 'Checkout session expired or not found on server.'
      });
    }

    if (record.razorpayOrderId !== String(razorpay_order_id)) {
      return res.status(403).json({
        verified: false,
        error: 'Order ID does not match active checkout session.'
      });
    }

    const expectedSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (!safeHexCompare(expectedSig, String(razorpay_signature))) {
      return res.status(403).json({
        verified: false,
        error: 'Cryptographic payment signature verification failed.'
      });
    }

    // Verify directly with Razorpay Payments API that real funds are captured for exact amount & order
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const payRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(String(razorpay_payment_id))}`,
      { headers: { Authorization: `Basic ${basicAuth}` } }
    );

    const payData: any = await payRes.json();
    if (!payRes.ok) {
      return res.status(502).json({
        verified: false,
        error: payData?.error?.description || 'Could not confirm payment status with Razorpay.'
      });
    }

    if (
      payData.status !== 'captured' ||
      payData.currency !== 'INR' ||
      payData.order_id !== record.razorpayOrderId ||
      Number(payData.amount) !== record.expectedAmountPaise
    ) {
      return res.status(403).json({
        verified: false,
        error: 'Payment was not captured or paid amount did not match medicine total.'
      });
    }

    const command = issueVerifiedCommandForCheckout(record, String(razorpay_payment_id));
    return res.json({
      verified: true,
      transactionId: record.transactionId,
      amountInr: record.expectedAmountInr,
      razorpayPaymentId: String(razorpay_payment_id),
      command
    });
  } catch (error: any) {
    console.error('Razorpay verify error:', error);
    return res.status(500).json({
      verified: false,
      error: error?.message || 'Automatic payment verification failed.'
    });
  }
});

app.post('/api/payments/razorpay-webhook', (req: any, res: Response) => {
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) {
    return res.status(503).json({ received: false, error: 'Webhook secret not configured.' });
  }
  const signature = String(req.headers['x-razorpay-signature'] || '');
  const rawBody: Buffer = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  if (!safeHexCompare(expectedSig, signature)) {
    return res.status(403).json({ received: false, error: 'Invalid webhook signature.' });
  }

  try {
    const event = req.body || {};
    const payEntity = event?.payload?.payment?.entity;
    const qrEntity = event?.payload?.qr_code?.entity;

    if (payEntity?.status === 'captured' && payEntity?.currency === 'INR' && payEntity?.id) {
      const targetOrderId = String(payEntity.order_id || '');
      const targetQrId = String(qrEntity?.id || '');
      const matchingRecord = Object.values(ledger.checkouts).find(
        (r) =>
          (targetOrderId && r.razorpayOrderId === targetOrderId) ||
          (targetQrId && r.razorpayQrId === targetQrId)
      );

      if (matchingRecord && Number(payEntity.amount) === matchingRecord.expectedAmountPaise) {
        issueVerifiedCommandForCheckout(matchingRecord, String(payEntity.id));
      }
    }
  } catch (err) {
    console.warn('Webhook processing note:', err);
  }

  return res.json({ received: true });
});

app.post('/api/payments/confirm-qr', (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const medicineName = String(body.medicineName || '').trim().slice(0, 120);
    if (!medicineName) {
      return res.status(400).json({ error: 'Medicine name is required.' });
    }

    const quantity = Math.max(1, Math.min(10, Math.floor(Number(body.quantity) || 1)));
    const unitPriceInr = getServerMedicinePrice(medicineName);
    const expectedAmountInr = unitPriceInr * quantity;
    const deviceId = SAFE_ID_REGEX.test(String(body.deviceId || ''))
      ? String(body.deviceId)
      : 'ESP32_MEDIMITRA_01';

    const rawTxId = String(body.transactionId || '').trim();
    const transactionId = SAFE_ID_REGEX.test(rawTxId)
      ? rawTxId
      : `TXN-MM-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999)}`;

    const rawServo = body.servoConfig || {};
    const servoConfig = {
      gpioPin: Math.max(1, Math.min(39, Math.floor(Number(rawServo.gpioPin) || 18))),
      initialAngle: Math.max(0, Math.min(180, Math.floor(Number(rawServo.initialAngle ?? 0)))),
      dispenseAngle: Math.max(10, Math.min(180, Math.floor(Number(rawServo.dispenseAngle) || 45))),
      returnAngle: Math.max(0, Math.min(180, Math.floor(Number(rawServo.returnAngle ?? 0)))),
      holdTimeMs: Math.max(100, Math.min(3000, Math.floor(Number(rawServo.holdTimeMs) || 300)))
    };

    const now = new Date().toISOString();
    const commandId = `SRV-CMD-${Date.now()}-${crypto.randomInt(1000, 9999)}`;

    const command: ServerDispenseCommand = {
      commandId,
      medicineId: slugifyMedicineName(medicineName),
      medicineName,
      requestedQuantity: quantity,
      cycles: quantity,
      deviceId,
      userId: String(body.userId || 'kiosk_user').slice(0, 128),
      userEmail: String(body.userEmail || 'patient@medimitra.local').trim().toLowerCase().slice(0, 150),
      status: 'PENDING',
      executionResult: 'UPI QR payment confirmed. Command queued for ESP32 dispenser.',
      servoConfig,
      paymentTransactionId: transactionId,
      paymentAmount: expectedAmountInr,
      paymentStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now
    };

    ledger.commands[commandId] = command;
    persistLedger();

    void decrementServerInventoryBestEffort(command.medicineId, command.medicineName, command.requestedQuantity);

    return res.json({
      confirmed: true,
      transactionId,
      amountInr: expectedAmountInr,
      command
    });
  } catch (error: any) {
    console.error('Confirm QR payment error:', error);
    return res.status(500).json({ error: error?.message || 'Unable to queue dispense command.' });
  }
});

// -------------------------------------------------------------
// SERVER-MANAGED VERIFIED DISPENSE STATUS ENDPOINTS
// -------------------------------------------------------------

app.get('/api/dispense/status/:commandId', (req: Request, res: Response) => {
  const commandId = String(req.params.commandId || '').trim();
  if (!SAFE_ID_REGEX.test(commandId)) {
    return res.status(400).json({ error: 'Invalid command ID.' });
  }
  const cmd = ledger.commands[commandId];
  if (!cmd) {
    return res.status(404).json({ found: false });
  }
  return res.json({ found: true, command: cmd });
});

app.post('/api/dispense/cancel/:commandId', (req: Request, res: Response) => {
  const commandId = String(req.params.commandId || '').trim();
  if (!SAFE_ID_REGEX.test(commandId)) {
    return res.status(400).json({ error: 'Invalid command ID.' });
  }
  const cmd = ledger.commands[commandId];
  if (!cmd) {
    return res.status(404).json({ error: 'Command not found.' });
  }
  if (cmd.status === 'PROCESSING' || cmd.status === 'COMPLETED') {
    return res.status(409).json({ error: `Cannot cancel: command is already ${cmd.status}.` });
  }
  cmd.status = 'CANCELLED';
  cmd.executionResult = 'Cancelled prior to hardware dispensing.';
  cmd.updatedAt = new Date().toISOString();
  persistLedger();
  return res.json({ success: true, command: cmd });
});

app.post('/api/dispense/simulate/:commandId', (req: Request, res: Response) => {
  const commandId = String(req.params.commandId || '').trim();
  if (!SAFE_ID_REGEX.test(commandId)) {
    return res.status(400).json({ error: 'Invalid command ID.' });
  }
  const cmd = ledger.commands[commandId];
  if (!cmd) {
    return res.status(404).json({ error: 'Command not found.' });
  }
  const nextStatus = req.body?.status;
  if (nextStatus === 'PROCESSING' || nextStatus === 'COMPLETED') {
    const now = new Date().toISOString();
    cmd.status = nextStatus;
    if (nextStatus === 'PROCESSING' && !cmd.claimedAt) cmd.claimedAt = now;
    if (nextStatus === 'COMPLETED') cmd.completedAt = now;
    if (typeof req.body?.executionResult === 'string') {
      cmd.executionResult = req.body.executionResult.slice(0, 500);
    }
    cmd.updatedAt = now;
    persistLedger();
  }
  return res.json({ success: true, command: cmd });
});

// -------------------------------------------------------------
// ESP32 REST API ENDPOINTS (POLLING VERIFIED SERVER QUEUE + FIRESTORE)
// -------------------------------------------------------------

app.get('/api/device/status/:deviceId', (req: Request, res: Response) => {
  const deviceId = String(req.params.deviceId || 'ESP32_MEDIMITRA_01').trim();
  if (!SAFE_ID_REGEX.test(deviceId)) {
    return res.status(400).json({ error: 'Invalid device ID.' });
  }
  const dev = ledger.devices[deviceId] || null;
  return res.json({ device: dev });
});

app.post('/api/device/heartbeat', authenticateDevice, async (req: Request, res: Response) => {
  try {
    const rawDevId = String(req.body?.deviceId || 'ESP32_MEDIMITRA_01').trim();
    const deviceId = SAFE_ID_REGEX.test(rawDevId) ? rawDevId : 'ESP32_MEDIMITRA_01';
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const nowDate = new Date();
    const nowMs = nowDate.getTime();
    const now = nowDate.toISOString();

    const prevDev = ledger.devices[deviceId];
    const prevHbMs = prevDev?.lastHeartbeat ? Date.parse(prevDev.lastHeartbeat) : 0;
    const cameOnlineNow = !prevDev || prevDev.status !== 'ONLINE' || !Number.isFinite(prevHbMs) || nowMs - prevHbMs > 35000;

    const devStatus: ServerDeviceStatus = {
      deviceId,
      deviceName: 'MediMitra Smart Dispenser Unit 1',
      status: 'ONLINE',
      lastHeartbeat: now,
      ipAddress: String(req.body?.ipAddress || clientIp).slice(0, 64),
      wifiSsid: req.body?.wifiSsid ? String(req.body.wifiSsid).slice(0, 64) : undefined,
      wifiRssi: typeof req.body?.wifiRssi === 'number' ? req.body.wifiRssi : undefined,
      servoPin: 18,
      servoInitialAngle: 0,
      servoDispenseAngle: 45,
      servoHoldTimeMs: 300
    };

    ledger.devices[deviceId] = devStatus;
    persistLedger();

    // Best-effort sync to Firestore /devices/{deviceId} so Firebase-connected tabs also see Online
    try {
      await setDoc(doc(db, 'devices', deviceId), {
        deviceId,
        deviceName: devStatus.deviceName,
        status: 'ONLINE',
        lastHeartbeat: now,
        ipAddress: devStatus.ipAddress,
        ...(devStatus.wifiSsid ? { wifiSsid: devStatus.wifiSsid } : {}),
        servoPin: 18,
        servoInitialAngle: 0,
        servoDispenseAngle: 45,
        servoHoldTimeMs: 300
      }, { merge: true });

      if (cameOnlineNow) {
        const logId = `online_${deviceId}_${nowMs}`;
        const formattedDate = nowDate.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          timeZone: 'Asia/Kolkata'
        }).slice(0, 32);
        const formattedTime = nowDate.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata'
        }).slice(0, 32);
        const rssiVal =
          typeof devStatus.wifiRssi === 'number' && devStatus.wifiRssi >= -150 && devStatus.wifiRssi <= 0
            ? Math.round(devStatus.wifiRssi)
            : undefined;

        await setDoc(doc(db, 'esp32_online_logs', logId), {
          logId,
          deviceId,
          deviceName: devStatus.deviceName,
          status: 'ONLINE',
          onlineAt: now,
          date: formattedDate,
          time: formattedTime,
          dateTime: `${formattedDate}, ${formattedTime}`.slice(0, 64),
          ...(devStatus.ipAddress ? { ipAddress: devStatus.ipAddress } : {}),
          ...(devStatus.wifiSsid ? { wifiSsid: devStatus.wifiSsid } : {}),
          ...(rssiVal !== undefined ? { wifiRssi: rssiVal } : {}),
          source: 'server_heartbeat'
        });
      }
    } catch {
      // Non-fatal if Firebase sync unavailable
    }

    return res.json({
      status: 'OK',
      deviceId,
      serverTime: now
    });
  } catch (error: any) {
    console.error('Device heartbeat error:', error);
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/device/poll', authenticateDevice, async (req: Request, res: Response) => {
  try {
    const rawDevId = String(req.query.deviceId || 'ESP32_MEDIMITRA_01').trim();
    const deviceId = SAFE_ID_REGEX.test(rawDevId) ? rawDevId : 'ESP32_MEDIMITRA_01';

    // 1. Priority: Claim verified server-queued command (from automated Razorpay verification)
    const pendingServerCmd = Object.values(ledger.commands)
      .filter((c) => c.status === 'PENDING' && c.deviceId === deviceId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];

    if (pendingServerCmd) {
      const now = new Date().toISOString();
      pendingServerCmd.status = 'PROCESSING';
      pendingServerCmd.claimedAt = now;
      pendingServerCmd.updatedAt = now;
      pendingServerCmd.executionResult = 'Claimed by ESP32. Servo movement initiated.';
      persistLedger();

      return res.json({
        status: 'COMMAND_AVAILABLE',
        hasCommand: true,
        command: {
          commandId: pendingServerCmd.commandId,
          medicineId: pendingServerCmd.medicineId,
          medicineName: pendingServerCmd.medicineName,
          requestedQuantity: pendingServerCmd.requestedQuantity || 1,
          cycles: pendingServerCmd.cycles || pendingServerCmd.requestedQuantity || 1,
          servo: pendingServerCmd.servoConfig
        }
      });
    }

    // 2. Fallback: Check Firestore dispensing_commands (e.g., Hardware Servo Test commands)
    const commandsRef = collection(db, 'dispensing_commands');
    const q = query(commandsRef, where('status', '==', 'PENDING'), limit(20));
    const snapshot = await getDocs(q);
    const matchingDoc = snapshot.docs.find((d) => d.data()?.deviceId === deviceId);

    if (!matchingDoc) {
      return res.json({
        status: 'IDLE',
        hasCommand: false,
        command: null
      });
    }

    const commandDocRef = doc(db, 'dispensing_commands', matchingDoc.id);
    let claimedCommand: any = null;

    await runTransaction(db, async (txn) => {
      const freshSnap = await txn.get(commandDocRef);
      if (!freshSnap.exists()) return;
      const data = freshSnap.data();
      if (data.status !== 'PENDING') return;

      const now = new Date().toISOString();
      txn.update(commandDocRef, {
        status: 'PROCESSING',
        claimedAt: now,
        updatedAt: now,
        executionResult: 'Claimed by ESP32. Servo movement initiated.'
      });

      claimedCommand = {
        ...data,
        status: 'PROCESSING',
        claimedAt: now
      };
    });

    if (!claimedCommand) {
      return res.json({
        status: 'IDLE',
        hasCommand: false,
        command: null
      });
    }

    return res.json({
      status: 'COMMAND_AVAILABLE',
      hasCommand: true,
      command: {
        commandId: claimedCommand.commandId,
        medicineId: claimedCommand.medicineId,
        medicineName: claimedCommand.medicineName,
        requestedQuantity: claimedCommand.requestedQuantity || 1,
        cycles: claimedCommand.cycles || claimedCommand.requestedQuantity || 1,
        servo: {
          gpioPin: claimedCommand.servoConfig?.gpioPin || 18,
          initialAngle: claimedCommand.servoConfig?.initialAngle ?? 0,
          dispenseAngle: claimedCommand.servoConfig?.dispenseAngle ?? 45,
          returnAngle: claimedCommand.servoConfig?.returnAngle ?? 0,
          holdTimeMs: claimedCommand.servoConfig?.holdTimeMs ?? 300
        }
      }
    });
  } catch (error: any) {
    console.error('Device poll error:', error);
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/device/ack', authenticateDevice, async (req: Request, res: Response) => {
  try {
    const {
      commandId,
      status,
      executionResult,
      errorMessage,
      cyclesExecuted = 1
    } = req.body || {};

    const cleanCmdId = String(commandId || '').trim();
    if (!SAFE_ID_REGEX.test(cleanCmdId) || !status) {
      return res.status(400).json({ error: 'Missing required parameters (commandId, status)' });
    }

    const now = new Date().toISOString();
    const finalStatus = status === 'COMPLETED' ? 'COMPLETED' : 'FAILED';
    const resultMsg =
      (executionResult && String(executionResult).slice(0, 500)) ||
      (finalStatus === 'COMPLETED'
        ? `Physical servo executed ${cyclesExecuted} dispensing cycle(s) (0° -> 45° -> 0°). Product dispensed.`
        : `Dispensing failed: ${errorMessage || 'Hardware or sensor timeout.'}`);

    // 1. Acknowledge server-managed command if present
    const serverCmd = ledger.commands[cleanCmdId];
    if (serverCmd) {
      serverCmd.status = finalStatus;
      serverCmd.completedAt = now;
      serverCmd.updatedAt = now;
      serverCmd.executionResult = resultMsg;
      if (errorMessage) serverCmd.errorReason = String(errorMessage).slice(0, 240);
      persistLedger();

      return res.json({
        success: true,
        commandId: cleanCmdId,
        status: finalStatus,
        message: 'Command acknowledged and recorded on server.'
      });
    }

    // 2. Fallback: Acknowledge Firestore command
    const commandDocRef = doc(db, 'dispensing_commands', cleanCmdId);
    const snap = await getDoc(commandDocRef);

    if (!snap.exists()) {
      return res.status(404).json({ error: 'Command not found' });
    }

    await updateDoc(commandDocRef, {
      status: finalStatus,
      completedAt: now,
      updatedAt: now,
      executionResult: resultMsg,
      ...(errorMessage ? { errorReason: String(errorMessage).slice(0, 240) } : {})
    });

    return res.json({
      success: true,
      commandId: cleanCmdId,
      status: finalStatus,
      message: 'Command acknowledged and recorded in Firebase.'
    });
  } catch (error: any) {
    console.error('Device ack error:', error);
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/inventory', async (_req: Request, res: Response) => {
  if (serverInventoryCache && Date.now() - serverInventoryCache.fetchedAt < INVENTORY_CACHE_TTL_MS) {
    return res.json({ items: serverInventoryCache.items });
  }
  try {
    const snap = await getDocs(query(collection(db, 'inventory'), limit(100)));
    const byId = new Map<string, any>();
    snap.docs.forEach((d) => {
      if (MEDICINE_CATALOG_IDS.has(d.id)) {
        byId.set(d.id, d.data());
      }
    });
    const nowIso = new Date().toISOString();
    const resolved = MEDICINE_STOCK_CATALOG.map((entry) => {
      const data = byId.get(entry.medicineId);
      if (data) {
        return {
          ...data,
          name: entry.name,
          genericName: entry.genericName,
          unit: entry.unit,
          slotNumber: entry.slotNumber,
          unitPriceInr: entry.unitPriceInr,
          marketPriceRange: entry.marketPriceRange,
          problemCategories: entry.problemCategories
        };
      }
      return {
        medicineId: entry.medicineId,
        name: entry.name,
        genericName: entry.genericName,
        availableQuantity: entry.availableQuantity,
        reservedQuantity: 0,
        dispensedQuantity: 0,
        unit: entry.unit,
        slotNumber: entry.slotNumber,
        unitPriceInr: entry.unitPriceInr,
        marketPriceRange: entry.marketPriceRange,
        problemCategories: entry.problemCategories,
        updatedAt: nowIso
      };
    }).sort((a: any, b: any) => Number(a?.slotNumber || 99) - Number(b?.slotNumber || 99));
    serverInventoryCache = { items: resolved, fetchedAt: Date.now() };
    return res.json({ items: resolved });
  } catch (error: any) {
    const fallbackItems = serverInventoryCache?.items || createDefaultStockItems();
    serverInventoryCache = { items: fallbackItems, fetchedAt: Date.now() };
    if (!isFirestoreQuotaError(error)) {
      console.warn('[MediMitra Inventory] Read fallback:', error?.message || error);
    }
    return res.json({ items: fallbackItems, cached: true });
  }
});

app.get('/api/device/config', (_req: Request, res: Response) => {
  return res.json({
    appName: 'MediMitra Smart Dispenser System',
    supportedHardware: 'ESP32 NodeMCU / DevKit V1 + SG90 Servo',
    defaultPin: 18,
    defaultInitialAngle: 0,
    defaultDispenseAngle: 45,
    defaultHoldTimeMs: 300,
    apiEndpoints: {
      poll: '/api/device/poll?deviceId=ESP32_MEDIMITRA_01',
      ack: '/api/device/ack',
      heartbeat: '/api/device/heartbeat'
    }
  });
});

// -------------------------------------------------------------
// LOCATION GEOCODING & IP FALLBACK PROXIES (NO CORS / KEY SAFE)
// -------------------------------------------------------------

app.get('/api/location/reverse', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return res.status(400).json({ error: 'Valid lat and lon parameters are required.' });
  }

  const mapsKey = (process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim();
  let quotaExceeded = false;

  if (mapsKey) {
    try {
      const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${lat},${lon}`)}&language=en&key=${encodeURIComponent(mapsKey)}`;
      const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(4500) });
      if (geoRes.status === 429) {
        quotaExceeded = true;
      } else if (geoRes.ok) {
        const geoJson: any = await geoRes.json();
        if (geoJson?.status === 'OVER_QUERY_LIMIT' || geoJson?.status === 'RESOURCE_EXHAUSTED') {
          quotaExceeded = true;
        } else if (geoJson?.status === 'OK' && Array.isArray(geoJson.results) && geoJson.results.length > 0) {
          const primary = geoJson.results[0];
          const components: any[] = Array.isArray(primary.address_components) ? primary.address_components : [];
          const findComp = (types: string[]) =>
            components.find((c) => Array.isArray(c.types) && types.some((t) => c.types.includes(t)))?.long_name || '';

          const locality = findComp(['sublocality_level_1', 'sublocality_level_2', 'sublocality', 'neighborhood']);
          const city = findComp(['locality', 'administrative_area_level_2', 'administrative_area_level_3']) || locality || 'Current Area';
          const state = findComp(['administrative_area_level_1']);
          const country = findComp(['country']);
          const formattedAddress = String(primary.formatted_address || '').slice(0, 280);

          return res.json({
            city: city.slice(0, 120),
            locality: (locality || city).slice(0, 160),
            state: state.slice(0, 120),
            country: country.slice(0, 120),
            formattedAddress,
            provider: 'google'
          });
        }
      }
    } catch {
      // Fall through to Nominatim backup
    }
  }

  try {
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&zoom=14&addressdetails=1`,
      {
        headers: {
          'Accept-Language': 'en',
          'User-Agent': 'MediMitraClinicalApp/1.0'
        },
        signal: AbortSignal.timeout(4500)
      }
    );

    if (nomRes.ok) {
      const data: any = await nomRes.json();
      const address = data?.address || {};
      const city = address.city || address.town || address.village || address.county || address.state_district || 'Current Area';
      const locality = address.suburb || address.neighbourhood || address.road || address.residential || city;
      const state = address.state || '';
      const country = address.country || '';
      const formattedAddress = String(data?.display_name || [locality, city, state, country].filter(Boolean).join(', ')).slice(0, 280);

      return res.json({
        city: String(city).slice(0, 120),
        locality: String(locality).slice(0, 160),
        state: String(state).slice(0, 120),
        country: String(country).slice(0, 120),
        formattedAddress,
        provider: 'osm',
        ...(quotaExceeded ? { quotaExceeded: true } : {})
      });
    }
  } catch {
    // Graceful fallback below
  }

  return res.status(quotaExceeded ? 429 : 200).json({
    city: 'Current Location',
    locality: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
    state: '',
    country: '',
    formattedAddress: `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
    ...(quotaExceeded ? { quotaExceeded: true } : {})
  });
});

app.get('/api/location/ip', async (req: Request, res: Response) => {
  try {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const rawIp = forwarded || String(req.socket.remoteAddress || '').replace(/^::ffff:/, '').trim();
    const isPrivateOrLocal =
      !rawIp ||
      rawIp === '::1' ||
      rawIp.startsWith('127.') ||
      rawIp.startsWith('10.') ||
      rawIp.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(rawIp);

    const ipQuery = !isPrivateOrLocal && /^[0-9a-fA-F:.]{3,45}$/.test(rawIp) ? encodeURIComponent(rawIp) : '';

    try {
      const ipWhoRes = await fetch(`https://ipwho.is/${ipQuery}`, { signal: AbortSignal.timeout(3500) });
      if (ipWhoRes.ok) {
        const ipData: any = await ipWhoRes.json();
        if (ipData?.success !== false && Number.isFinite(Number(ipData?.latitude)) && Number.isFinite(Number(ipData?.longitude))) {
          return res.json({
            latitude: Number(ipData.latitude),
            longitude: Number(ipData.longitude),
            city: String(ipData.city || 'Detected City').slice(0, 120),
            locality: String(ipData.city || '').slice(0, 160),
            state: String(ipData.region || '').slice(0, 120),
            country: String(ipData.country || '').slice(0, 120),
            formattedAddress: [ipData.city, ipData.region, ipData.country].filter(Boolean).join(', ').slice(0, 280),
            source: 'ip'
          });
        }
      }
    } catch {
      // Try ipapi.co fallback
    }

    const ipApiUrl = ipQuery ? `https://ipapi.co/${ipQuery}/json/` : 'https://ipapi.co/json/';
    const ipApiRes = await fetch(ipApiUrl, { signal: AbortSignal.timeout(3500) });
    if (ipApiRes.ok) {
      const ipData: any = await ipApiRes.json();
      if (Number.isFinite(Number(ipData?.latitude)) && Number.isFinite(Number(ipData?.longitude))) {
        return res.json({
          latitude: Number(ipData.latitude),
          longitude: Number(ipData.longitude),
          city: String(ipData.city || 'Detected City').slice(0, 120),
          locality: String(ipData.city || '').slice(0, 160),
          state: String(ipData.region || '').slice(0, 120),
          country: String(ipData.country_name || '').slice(0, 120),
          formattedAddress: [ipData.city, ipData.region, ipData.country_name].filter(Boolean).join(', ').slice(0, 280),
          source: 'ip'
        });
      }
    }

    return res.status(404).json({ error: 'Unable to determine approximate IP location.' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'IP location lookup failed.' });
  }
});

// -------------------------------------------------------------
// DIRECT MEDICAL REPORT EMAIL DISPATCH (ZERO EXTRA PROCEDURE)
// -------------------------------------------------------------

const emailRateMap = new Map<string, { count: number; resetAt: number }>();

function checkEmailRateLimit(ipKey: string): boolean {
  const now = Date.now();
  const entry = emailRateMap.get(ipKey);
  if (!entry || now > entry.resetAt) {
    emailRateMap.set(ipKey, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 12) {
    return false;
  }
  entry.count += 1;
  return true;
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getResolvedEmailSecrets() {
  let fileEnv: Record<string, string> = {};
  for (const envName of ['.env', '.env.local']) {
    try {
      const envPath = path.resolve(envName);
      if (fs.existsSync(envPath)) {
        const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
        fileEnv = { ...fileEnv, ...parsed };
      }
    } catch {
      // Non-fatal env file read error
    }
  }
  const readVar = (name: string) => (process.env[name] || fileEnv[name] || '').trim();

  const resendApiKey = readVar('RESEND_API_KEY') || readVar('RESEND_KEY');
  const emailFrom = readVar('EMAIL_FROM');
  const smtpFrom = readVar('SMTP_FROM');
  const smtpHost = readVar('SMTP_HOST');
  const smtpPort = Number(readVar('SMTP_PORT') || 587);
  const smtpUser = readVar('SMTP_USER');
  const smtpPass = readVar('SMTP_PASS');
  const gmailUser = readVar('GMAIL_USER') || readVar('EMAIL_USER');
  const gmailAppPassword = (
    readVar('GMAIL_APP_PASSWORD') ||
    readVar('GMAIL_PASSWORD') ||
    readVar('EMAIL_APP_PASSWORD')
  ).replace(/\s+/g, '');

  return {
    resendApiKey,
    emailFrom,
    smtpFrom,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    gmailUser,
    gmailAppPassword
  };
}

function getEmailProviderConfig(): {
  configured: boolean;
  provider: 'resend' | 'smtp' | 'gmail' | null;
} {
  const s = getResolvedEmailSecrets();
  if (s.resendApiKey) {
    return { configured: true, provider: 'resend' };
  }
  if (s.smtpHost && s.smtpUser && s.smtpPass) {
    return { configured: true, provider: 'smtp' };
  }
  if (s.gmailUser && s.gmailAppPassword) {
    return { configured: true, provider: 'gmail' };
  }
  return { configured: false, provider: null };
}

function buildReportEmailHtml(params: {
  reportId: string;
  recipientEmail: string;
  patientName: string;
  age: number | string;
  ageCategory: string;
  sex: string;
  symptomName: string;
  severity: string;
  clinicalSummary: string;
  recommendedOtcs: any[];
  recommendedDoctors: any[];
  homeRemedies: any[];
}): string {
  const isSevere = params.severity === 'emergency' || params.severity === 'severe';
  const badgeBg = isSevere ? '#fef2f2' : '#ecfdf5';
  const badgeBorder = isSevere ? '#fecaca' : '#a7f3d0';
  const badgeText = isSevere ? '#991b1b' : '#065f46';
  const severityHeading = isSevere
    ? 'SEVERE - IN-PERSON DOCTOR EVALUATION REQUIRED'
    : 'MILD / BASIC HEALTH PROBLEM - SAFE FOR HOME CARE';

  const otcsHtml = !isSevere && Array.isArray(params.recommendedOtcs) && params.recommendedOtcs.length > 0
    ? params.recommendedOtcs.slice(0, 6).map((otc) => `
        <div style="border:1px solid #ccfbf1;background:#f0fdfa;border-radius:10px;padding:12px;margin-bottom:10px;">
          <div style="font-weight:700;color:#0f172a;font-size:14px;">${escapeHtml(otc?.name)}</div>
          <div style="color:#0f766e;font-size:12px;margin-top:2px;">${escapeHtml(otc?.category)}</div>
          <div style="color:#334155;font-size:13px;margin-top:6px;"><strong>Dosage:</strong> ${escapeHtml(otc?.dosageGuide)}</div>
          ${otc?.childDosageNote ? `<div style="color:#b45309;font-size:12px;margin-top:4px;"><strong>Pediatric Note:</strong> ${escapeHtml(otc.childDosageNote)}</div>` : ''}
          <div style="color:#64748b;font-size:12px;margin-top:4px;"><strong>Caution:</strong> ${escapeHtml(otc?.safetyCaution)}</div>
        </div>
      `).join('')
    : '<p style="color:#475569;font-size:13px;margin:0;">No home OTC medications recommended due to severity. Please visit a doctor promptly.</p>';

  const remediesHtml = Array.isArray(params.homeRemedies) && params.homeRemedies.length > 0
    ? params.homeRemedies.slice(0, 3).map((r) => `
        <li style="margin-bottom:4px;"><strong>${escapeHtml(r?.title)}:</strong> ${escapeHtml(r?.instructions)}</li>
      `).join('')
    : '<li>Drink plenty of warm fluids, water, and oral electrolyte solutions.</li><li>Get adequate rest and monitor symptoms over the next 24-48 hours.</li>';

  const doctorsHtml = Array.isArray(params.recommendedDoctors) && params.recommendedDoctors.length > 0
    ? params.recommendedDoctors.slice(0, 3).map((d) => `
        <div style="border:1px solid #e2e8f0;background:#ffffff;border-radius:10px;padding:10px 12px;margin-bottom:8px;">
          <div style="font-weight:700;color:#0f172a;font-size:13px;">${escapeHtml(d?.name)} <span style="font-weight:500;color:#0f766e;">(${escapeHtml(d?.specialty)})</span></div>
          <div style="color:#475569;font-size:12px;margin-top:2px;">${escapeHtml(d?.hospital)} • ${escapeHtml(d?.distanceKm)} km away</div>
          <div style="color:#64748b;font-size:12px;margin-top:2px;">${escapeHtml(d?.address)}${d?.phone ? ` • Phone: ${escapeHtml(d.phone)}` : ''}</div>
        </div>
      `).join('')
    : '<p style="color:#475569;font-size:13px;margin:0;">Consult your nearest general physician or urgent care clinic if symptoms persist.</p>';

  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:640px;margin:20px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <div style="background:#0d9488;color:#ffffff;padding:20px 24px;">
        <div style="font-size:20px;font-weight:700;">MediMitra Digital Medical Report</div>
        <div style="font-size:12px;opacity:0.9;margin-top:4px;">Report ID: ${escapeHtml(params.reportId)} • ${escapeHtml(new Date().toLocaleString())}</div>
      </div>
      <div style="padding:20px 24px;">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:13px;margin-bottom:16px;">
          <div><strong>Patient:</strong> ${escapeHtml(params.patientName)} (${escapeHtml(params.ageCategory.toUpperCase())}, ${escapeHtml(params.age)} yrs, ${escapeHtml(params.sex)})</div>
          <div style="margin-top:4px;"><strong>Chief Complaint:</strong> ${escapeHtml(params.symptomName)}</div>
        </div>

        <div style="background:${badgeBg};border:1px solid ${badgeBorder};color:${badgeText};border-radius:10px;padding:14px;margin-bottom:18px;">
          <div style="font-weight:700;font-size:13px;">${severityHeading}</div>
          <div style="font-size:13px;margin-top:6px;line-height:1.5;">${escapeHtml(params.clinicalSummary)}</div>
        </div>

        <h3 style="font-size:14px;margin:0 0 10px 0;color:#0f172a;">Recommended OTC Medicine / Care</h3>
        ${otcsHtml}

        <h3 style="font-size:14px;margin:18px 0 8px 0;color:#0f172a;">Supportive Home Care</h3>
        <ul style="padding-left:18px;margin:0;color:#334155;font-size:13px;line-height:1.5;">
          ${remediesHtml}
        </ul>

        <h3 style="font-size:14px;margin:18px 0 8px 0;color:#0f172a;">Recommended Nearby Doctors & Clinics</h3>
        ${doctorsHtml}

        <div style="border-top:1px solid #e2e8f0;margin-top:20px;padding-top:12px;font-size:11px;color:#64748b;line-height:1.5;">
          Medical Disclaimer: This summary was generated by MediMitra for informational health guidance. For emergencies, call 112 / 911 or visit the nearest hospital immediately.
        </div>
      </div>
    </div>
  </body>
</html>`;
}

app.get('/api/reports/email-config', (_req: Request, res: Response) => {
  const cfg = getEmailProviderConfig();
  return res.json(cfg);
});

app.post('/api/reports/send-email', async (req: Request, res: Response) => {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const clientIp = forwarded || String(req.socket.remoteAddress || 'unknown');
  if (!checkEmailRateLimit(clientIp)) {
    return res.status(429).json({
      sent: false,
      configured: true,
      error: 'Too many email requests in a short time. Please wait a minute and try again.'
    });
  }

  const body = req.body || {};
  const recipientEmail = String(body.recipientEmail || '').trim().slice(0, 150);
  if (
    !recipientEmail ||
    /[\r\n]/.test(recipientEmail) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)
  ) {
    return res.status(400).json({
      sent: false,
      configured: true,
      error: 'Please enter a valid recipient email address.'
    });
  }

  const providerCfg = getEmailProviderConfig();
  if (!providerCfg.configured || !providerCfg.provider) {
    return res.status(503).json({
      sent: false,
      configured: false,
      error:
        'Direct automatic email delivery is not configured on the server yet. Add GMAIL_USER and GMAIL_APP_PASSWORD (or RESEND_API_KEY) in Secrets so reports send immediately on one click.'
    });
  }

  const rawReportId = String(body.reportId || `MM-${Date.now()}`).trim();
  const reportId = /^[a-zA-Z0-9_-]{1,64}$/.test(rawReportId) ? rawReportId : `MM-${Date.now()}`;
  const patient = body.patient || {};
  const report = body.report || {};
  const patientName = String(patient.name || 'Patient').trim().slice(0, 100);
  const symptomName = String(report.symptomName || 'Health Checkup').trim().slice(0, 100);
  const defaultSubject = `MediMitra Health Report: ${patientName} - ${symptomName} [${reportId}]`;
  const subject = String(body.subject || defaultSubject).replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
  const textBody = String(body.textBody || '').slice(0, 20000);

  let pdfBase64: string | null = null;
  if (typeof body.pdfBase64 === 'string' && body.pdfBase64.length > 0) {
    const cleaned = body.pdfBase64.replace(/\s+/g, '');
    if (cleaned.length <= 2_800_000 && /^[A-Za-z0-9+/=]+$/.test(cleaned)) {
      pdfBase64 = cleaned;
    }
  }

  const htmlBody = buildReportEmailHtml({
    reportId,
    recipientEmail,
    patientName,
    age: patient.age ?? '',
    ageCategory: String(patient.ageCategory || 'adult'),
    sex: String(patient.sex || ''),
    symptomName,
    severity: String(report.severity || 'mild'),
    clinicalSummary: String(report.clinicalSummary || ''),
    recommendedOtcs: Array.isArray(report.recommendedOtcs) ? report.recommendedOtcs : [],
    recommendedDoctors: Array.isArray(report.recommendedDoctors) ? report.recommendedDoctors : [],
    homeRemedies: Array.isArray(report.homeRemedies) ? report.homeRemedies : []
  });

  const attachmentName = `MediMitra_Report_${reportId}.pdf`;

  const secrets = getResolvedEmailSecrets();

  try {
    if (providerCfg.provider === 'resend') {
      const apiKey = secrets.resendApiKey;
      const fromAddress = secrets.emailFrom || 'MediMitra Health <onboarding@resend.dev>';
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [recipientEmail],
          subject,
          text: textBody,
          html: htmlBody,
          ...(pdfBase64
            ? {
                attachments: [
                  {
                    filename: attachmentName,
                    content: pdfBase64
                  }
                ]
              }
            : {})
        }),
        signal: AbortSignal.timeout(12000)
      });

      const resendData: any = await resendRes.json().catch(() => ({}));
      if (!resendRes.ok) {
        return res.status(502).json({
          sent: false,
          configured: true,
          error: resendData?.message || 'Email provider rejected the delivery request.'
        });
      }

      return res.json({
        sent: true,
        configured: true,
        provider: 'resend',
        messageId: String(resendData?.id || '')
      });
    }

    let transporter: ReturnType<typeof nodemailer.createTransport>;
    let fromAddress: string;

    if (providerCfg.provider === 'smtp') {
      const host = secrets.smtpHost;
      const port = secrets.smtpPort;
      const user = secrets.smtpUser;
      const pass = secrets.smtpPass;
      fromAddress = secrets.smtpFrom || secrets.emailFrom || `MediMitra Health <${user}>`;
      transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass }
      });
    } else {
      const user = secrets.gmailUser;
      const pass = secrets.gmailAppPassword;
      fromAddress = secrets.emailFrom || `MediMitra Health <${user}>`;
      transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass }
      });
    }

    const info = await transporter.sendMail({
      from: fromAddress,
      to: recipientEmail,
      subject,
      text: textBody,
      html: htmlBody,
      ...(pdfBase64
        ? {
            attachments: [
              {
                filename: attachmentName,
                content: Buffer.from(pdfBase64, 'base64'),
                contentType: 'application/pdf'
              }
            ]
          }
        : {})
    });

    return res.json({
      sent: true,
      configured: true,
      provider: providerCfg.provider,
      messageId: String(info?.messageId || '')
    });
  } catch (err: any) {
    console.error('[MediMitra Email] Direct dispatch error:', err?.message || err);
    return res.status(502).json({
      sent: false,
      configured: true,
      error: 'Could not deliver the email right now. Please verify the mail credentials and recipient address.'
    });
  }
});

// -------------------------------------------------------------
// REALISTIC HUMAN VOICE GUIDANCE (GEMINI 3.8 FLASH LITE TTS)
// -------------------------------------------------------------
app.post('/api/tts', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.'
      });
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const rawLang = typeof req.body?.lang === 'string' ? req.body.lang.trim().toLowerCase() : 'hi';
    if (!rawText) {
      return res.status(400).json({ error: 'Text is required for speech generation.' });
    }

    const text = rawText.slice(0, 650);
    const lang = rawLang in TTS_LOCALE_MAP ? rawLang : 'hi';
    const bcp47 = TTS_LOCALE_MAP[lang];
    const style = TTS_STYLE_MAP[lang] || TTS_STYLE_MAP.hi;
    const cacheKey = `${lang}:${text}`;

    const cached = ttsAudioCache.get(cacheKey);
    if (cached) {
      // Refresh LRU position
      ttsAudioCache.delete(cacheKey);
      ttsAudioCache.set(cacheKey, cached);
      return res.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        cached: true
      });
    }

    const diskCached = readTtsFromDisk(cacheKey);
    if (diskCached) {
      if (ttsAudioCache.size >= MAX_TTS_CACHE_ENTRIES) {
        const oldestKey = ttsAudioCache.keys().next().value;
        if (oldestKey) ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, diskCached);
      return res.json({
        audioBase64: diskCached.audioBase64,
        mimeType: diskCached.mimeType,
        cached: true
      });
    }

    // Circuit breaker: skip calling Gemini TTS while daily/rate quota cooldown is active
    if (ttsCooldownUntilMs > Date.now()) {
      return res.json({
        audioBase64: null,
        fallback: 'browser',
        quotaLimited: true,
        retryAt: new Date(ttsCooldownUntilMs).toISOString()
      });
    }

    let pending = ttsInFlight.get(cacheKey);
    if (!pending) {
      pending = (async () => {
        const interaction = await audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style
                }
              ]
            }
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: bcp47,
                voice: 'Charon'
              }
            ]
          },
          store: false
        });

        const audio = interaction.output_audio;
        if (!audio?.data) {
          throw new Error('TTS model did not return audio data.');
        }

        const rawMime = audio.mime_type || 'audio/wav';
        const trimmedBase64 = rawMime.includes('wav') ? trimWavSilence(audio.data) : audio.data;
        const entry = {
          audioBase64: trimmedBase64,
          mimeType: rawMime
        };
        if (ttsAudioCache.size >= MAX_TTS_CACHE_ENTRIES) {
          const oldestKey = ttsAudioCache.keys().next().value;
          if (oldestKey) ttsAudioCache.delete(oldestKey);
        }
        ttsAudioCache.set(cacheKey, entry);
        writeTtsToDisk(cacheKey, entry);
        return entry;
      })();
      ttsInFlight.set(cacheKey, pending);
    }

    const result = await pending;
    ttsInFlight.delete(cacheKey);

    return res.json({
      audioBase64: result.audioBase64,
      mimeType: result.mimeType,
      cached: false
    });
  } catch (err: any) {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 650) : '';
    const rawLang = typeof req.body?.lang === 'string' ? req.body.lang.trim().toLowerCase() : 'hi';
    const lang = rawLang in TTS_LOCALE_MAP ? rawLang : 'hi';
    ttsInFlight.delete(`${lang}:${rawText}`);

    if (isTtsQuotaError(err)) {
      const msg = String(err?.message || err || '');
      const delayMs = parseRetryDelayMs(msg);
      const alreadyCooling = ttsCooldownUntilMs > Date.now();
      setTtsCooldown(delayMs);
      if (!alreadyCooling) {
        console.warn(
          `[MediMitra TTS] Free-tier rate limit reached; using device voice fallback until ${new Date(
            ttsCooldownUntilMs
          ).toISOString()}.`
        );
      }
      return res.json({
        audioBase64: null,
        fallback: 'browser',
        quotaLimited: true,
        retryAt: new Date(ttsCooldownUntilMs).toISOString()
      });
    }

    const status = Number(err?.status || err?.statusCode) || 502;
    console.error('[MediMitra TTS] Speech synthesis error:', err?.message || err);
    return res.status(status >= 400 && status < 600 ? status : 502).json({
      error: err?.message || 'Could not generate realistic speech audio.'
    });
  }
});

// -------------------------------------------------------------
// VITE / STATIC CLIENT MOUNTING
// -------------------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist'))) {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  } else {
    // Serve a zero-WebSocket /@vite/client shim so Vite 8 never attempts failing WSS connections
    // against port 24678 inside the proxied preview iframe while keeping CSS injection intact.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  await ensureServerInventoryOnStartup();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MediMitra Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

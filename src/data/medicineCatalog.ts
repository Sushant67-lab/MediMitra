import { MedicineInventory } from '../types/dispensing';

export interface MedicineCatalogEntry {
  medicineId: string;
  name: string;
  availableQuantity: number;
  unit: string;
  slotNumber: number;
}

export const MEDICINE_STOCK_CATALOG: MedicineCatalogEntry[] = [
  {
    medicineId: 'paracetamol',
    name: 'Dolo 650mg / Crocin Advance 500mg / Calpol',
    availableQuantity: 200,
    unit: 'tablets',
    slotNumber: 1
  },
  {
    medicineId: 'cetirizine',
    name: 'Cetzine 10mg Tablet (GSK)',
    availableQuantity: 150,
    unit: 'tablets',
    slotNumber: 2
  },
  {
    medicineId: 'ors',
    name: 'Electral WHO ORS Powder Sachet 21.8g (FDC)',
    availableQuantity: 150,
    unit: 'sachets',
    slotNumber: 3
  },
  {
    medicineId: 'ibuprofen',
    name: 'Brufen 400mg Tablet (Abbott)',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 4
  },
  {
    medicineId: 'antacid',
    name: 'ENO Fruit Salt Antacid Powder Sachet 5g (GSK)',
    availableQuantity: 180,
    unit: 'sachets',
    slotNumber: 5
  },
  {
    medicineId: 'candid',
    name: 'Candid Dusting Powder 100g (Glenmark)',
    availableQuantity: 100,
    unit: 'bottles',
    slotNumber: 6
  },
  {
    medicineId: 'caladryl',
    name: 'Caladryl Skin Allergy Lotion (Piramal)',
    availableQuantity: 100,
    unit: 'bottles',
    slotNumber: 7
  },
  {
    medicineId: 'otrivin',
    name: 'Otrivin Breathe Clean Saline Nasal Spray (GSK)',
    availableQuantity: 120,
    unit: 'bottles',
    slotNumber: 8
  },
  {
    medicineId: 'betadine',
    name: 'Betadine 5% Povidone-Iodine Ointment 15g',
    availableQuantity: 120,
    unit: 'tubes',
    slotNumber: 9
  },
  {
    medicineId: 'bandaid',
    name: 'Band-Aid Washproof Antiseptic Strips (J&J)',
    availableQuantity: 200,
    unit: 'packs',
    slotNumber: 10
  },
  {
    medicineId: 'strepsils',
    name: 'Strepsils Honey & Lemon Throat Lozenges (Reckitt)',
    availableQuantity: 150,
    unit: 'packs',
    slotNumber: 11
  }
];

export function createDefaultStockItems(nowIso: string = new Date().toISOString()): MedicineInventory[] {
  return MEDICINE_STOCK_CATALOG.map((item) => ({
    medicineId: item.medicineId,
    name: item.name,
    availableQuantity: item.availableQuantity,
    reservedQuantity: 0,
    dispensedQuantity: 0,
    unit: item.unit,
    slotNumber: item.slotNumber,
    updatedAt: nowIso
  }));
}

export function slugifyMedicineName(name: string): string {
  const lower = String(name || '').toLowerCase();
  if (lower.includes('dolo') || lower.includes('paracetamol') || lower.includes('crocin') || lower.includes('calpol')) return 'paracetamol';
  if (lower.includes('cetzine') || lower.includes('cetirizine')) return 'cetirizine';
  if (lower.includes('electral') || lower.includes('ors') || lower.includes('rehydration')) return 'ors';
  if (lower.includes('brufen') || lower.includes('ibuprofen')) return 'ibuprofen';
  if (lower.includes('eno') || lower.includes('antacid') || lower.includes('gelusil') || lower.includes('digene')) return 'antacid';
  if (lower.includes('candid') || lower.includes('clotrimazole')) return 'candid';
  if (lower.includes('caladryl') || lower.includes('calamine')) return 'caladryl';
  if (lower.includes('otrivin') || lower.includes('saline')) return 'otrivin';
  if (lower.includes('betadine') || lower.includes('povidone')) return 'betadine';
  if (lower.includes('band-aid') || lower.includes('bandaid') || lower.includes('band aid')) return 'bandaid';
  if (lower.includes('strepsils') || lower.includes('lozenge')) return 'strepsils';
  return lower.replace(/[^a-z0-9]/g, '_').slice(0, 32) || 'general_otc';
}

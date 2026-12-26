import { MedicineInventory } from '../types/dispensing';

export interface MedicineCatalogEntry {
  medicineId: string;
  name: string;
  genericName: string;
  availableQuantity: number;
  unit: string;
  slotNumber: number;
  unitPriceInr: number;
  marketPriceRange: string;
  problemCategories: string[];
}

export const MEDICINE_STOCK_CATALOG: MedicineCatalogEntry[] = [
  {
    medicineId: 'paracetamol',
    name: 'Paracetamol 500mg / Dolo 650mg / Crocin / Calpol',
    genericName: 'Paracetamol',
    availableQuantity: 200,
    unit: 'tablets',
    slotNumber: 1,
    unitPriceInr: 12,
    marketPriceRange: '₹10 - ₹33 (10-15 tablets)',
    problemCategories: ['Headache', 'Common Cold', 'Fever', 'Body Ache']
  },
  {
    medicineId: 'cetirizine',
    name: 'Cetirizine 10mg (Generic / Cetzine)',
    genericName: 'Cetirizine',
    availableQuantity: 150,
    unit: 'tablets',
    slotNumber: 2,
    unitPriceInr: 18,
    marketPriceRange: '₹15 - ₹20 (10 tablets)',
    problemCategories: ['Skin Rashes', 'Common Cold']
  },
  {
    medicineId: 'ors',
    name: 'Electral WHO ORS Powder Sachet 21.8g (FDC)',
    genericName: 'Oral Rehydration Salts (WHO ORS)',
    availableQuantity: 150,
    unit: 'sachets',
    slotNumber: 3,
    unitPriceInr: 22,
    marketPriceRange: '₹18 - ₹25 (per sachet)',
    problemCategories: ['Fever', 'Body Ache', 'Hydration']
  },
  {
    medicineId: 'ibuprofen',
    name: 'Ibuprofen 400mg (Generic / Brufen)',
    genericName: 'Ibuprofen',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 4,
    unitPriceInr: 18,
    marketPriceRange: '₹10 - ₹26 (10-20 tablets)',
    problemCategories: ['Headache']
  },
  {
    medicineId: 'antacid',
    name: 'ENO Fruit Salt Antacid Powder Sachet 5g (GSK)',
    genericName: 'Sodium Bicarbonate / Citric Acid Antacid',
    availableQuantity: 180,
    unit: 'sachets',
    slotNumber: 5,
    unitPriceInr: 10,
    marketPriceRange: '₹8 - ₹12 (per sachet)',
    problemCategories: ['Acidity']
  },
  {
    medicineId: 'candid',
    name: 'Candid Dusting Powder 100g (Glenmark)',
    genericName: 'Clotrimazole 1% Dusting Powder',
    availableQuantity: 100,
    unit: 'bottles',
    slotNumber: 6,
    unitPriceInr: 55,
    marketPriceRange: '₹50 - ₹155 (bottle)',
    problemCategories: ['Fungal Rash']
  },
  {
    medicineId: 'caladryl',
    name: 'Calamine Lotion 100mL (Generic / Caladryl)',
    genericName: 'Calamine Lotion',
    availableQuantity: 100,
    unit: 'bottles',
    slotNumber: 7,
    unitPriceInr: 99,
    marketPriceRange: '₹94 - ₹200 (100 mL bottle)',
    problemCategories: ['Skin Rashes']
  },
  {
    medicineId: 'otrivin',
    name: 'Saline Nasal Spray 15mL (Generic / Otrivin)',
    genericName: 'Saline Nasal Spray / Drops',
    availableQuantity: 120,
    unit: 'bottles',
    slotNumber: 8,
    unitPriceInr: 60,
    marketPriceRange: '₹53 - ₹97 (10-20 mL bottle)',
    problemCategories: ['Common Cold', 'Cough & Throat']
  },
  {
    medicineId: 'betadine',
    name: 'Povidone-Iodine 5% Ointment 15g (Betadine)',
    genericName: 'Povidone-Iodine 5% Ointment/Solution',
    availableQuantity: 120,
    unit: 'tubes',
    slotNumber: 9,
    unitPriceInr: 89,
    marketPriceRange: '₹80 - ₹132 (15-25 gm tube)',
    problemCategories: ['Small Cuts']
  },
  {
    medicineId: 'bandaid',
    name: 'Band-Aid Washproof Antiseptic Strips (J&J)',
    genericName: 'Adhesive Antiseptic Dressing Strips',
    availableQuantity: 200,
    unit: 'packs',
    slotNumber: 10,
    unitPriceInr: 30,
    marketPriceRange: '₹25 - ₹45 (pack)',
    problemCategories: ['First Aid']
  },
  {
    medicineId: 'strepsils',
    name: 'Strepsils Honey & Lemon Throat Lozenges (Reckitt)',
    genericName: 'Amylmetacresol + Dichlorobenzyl Alcohol Lozenges',
    availableQuantity: 150,
    unit: 'packs',
    slotNumber: 11,
    unitPriceInr: 35,
    marketPriceRange: '₹30 - ₹55 (pack)',
    problemCategories: ['Cough & Throat']
  },
  {
    medicineId: 'naproxen',
    name: 'Naproxen 250mg (Generic)',
    genericName: 'Naproxen',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 12,
    unitPriceInr: 45,
    marketPriceRange: '₹31 - ₹146 (10-15 tablets)',
    problemCategories: ['Headache']
  },
  {
    medicineId: 'sumatriptan',
    name: 'Sumatriptan 50mg (Generic)',
    genericName: 'Sumatriptan',
    availableQuantity: 80,
    unit: 'tablets',
    slotNumber: 13,
    unitPriceInr: 55,
    marketPriceRange: '₹47 - ₹60 (per single tablet)',
    problemCategories: ['Headache']
  },
  {
    medicineId: 'paracetamol_caffeine',
    name: 'Paracetamol + Caffeine (500mg/65mg)',
    genericName: 'Paracetamol + Caffeine',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 14,
    unitPriceInr: 35,
    marketPriceRange: '₹30 - ₹59 (10 tablets)',
    problemCategories: ['Headache']
  },
  {
    medicineId: 'dicyclomine',
    name: 'Dicyclomine 20mg (Generic)',
    genericName: 'Dicyclomine',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 15,
    unitPriceInr: 25,
    marketPriceRange: '₹16 - ₹49 (10 tablets)',
    problemCategories: ['Stomach Ache']
  },
  {
    medicineId: 'drotaverine',
    name: 'Drotaverine 40mg (Generic)',
    genericName: 'Drotaverine',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 16,
    unitPriceInr: 55,
    marketPriceRange: '₹45 - ₹149 (10-15 tablets)',
    problemCategories: ['Stomach Ache']
  },
  {
    medicineId: 'hyoscine',
    name: 'Hyoscine Butylbromide 10mg (Generic)',
    genericName: 'Hyoscine Butylbromide',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 17,
    unitPriceInr: 35,
    marketPriceRange: '₹28 - ₹45 (10 tablets)',
    problemCategories: ['Stomach Ache']
  },
  {
    medicineId: 'pantoprazole',
    name: 'Pantoprazole 40mg (Generic)',
    genericName: 'Pantoprazole',
    availableQuantity: 150,
    unit: 'tablets',
    slotNumber: 18,
    unitPriceInr: 65,
    marketPriceRange: '₹60 - ₹104 (10-15 tablets)',
    problemCategories: ['Stomach Ache']
  },
  {
    medicineId: 'liquid_antacid',
    name: 'Liquid Antacid 200mL (Al/Mg + Simethicone)',
    genericName: 'Liquid Antacid (Al/Mg Hydroxide + Simethicone)',
    availableQuantity: 80,
    unit: 'bottles',
    slotNumber: 19,
    unitPriceInr: 145,
    marketPriceRange: '₹135 - ₹191 (200 mL bottle)',
    problemCategories: ['Stomach Ache']
  },
  {
    medicineId: 'hydrocortisone',
    name: 'Hydrocortisone 1% Cream 15g (Generic)',
    genericName: 'Hydrocortisone 1% Cream',
    availableQuantity: 80,
    unit: 'tubes',
    slotNumber: 20,
    unitPriceInr: 65,
    marketPriceRange: '₹37 - ₹175 (15 gm tube)',
    problemCategories: ['Skin Rashes']
  },
  {
    medicineId: 'levocetirizine',
    name: 'Levocetirizine 5mg (Generic)',
    genericName: 'Levocetirizine',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 21,
    unitPriceInr: 45,
    marketPriceRange: '₹38 - ₹84 (10 tablets)',
    problemCategories: ['Skin Rashes']
  },
  {
    medicineId: 'fexofenadine',
    name: 'Fexofenadine 120mg (Generic)',
    genericName: 'Fexofenadine',
    availableQuantity: 100,
    unit: 'tablets',
    slotNumber: 22,
    unitPriceInr: 165,
    marketPriceRange: '₹150 - ₹240 (10 tablets)',
    problemCategories: ['Skin Rashes']
  },
  {
    medicineId: 'chlorpheniramine',
    name: 'Chlorpheniramine Maleate 4mg (Generic)',
    genericName: 'Chlorpheniramine Maleate',
    availableQuantity: 120,
    unit: 'tablets',
    slotNumber: 23,
    unitPriceInr: 22,
    marketPriceRange: '₹17 - ₹95 (10-30 tablets)',
    problemCategories: ['Common Cold']
  },
  {
    medicineId: 'mupirocin',
    name: 'Mupirocin 2% Ointment 5g',
    genericName: 'Mupirocin 2% Ointment',
    availableQuantity: 80,
    unit: 'tubes',
    slotNumber: 24,
    unitPriceInr: 105,
    marketPriceRange: '₹98 - ₹109 (5 gm tube)',
    problemCategories: ['Small Cuts']
  },
  {
    medicineId: 'framycetin',
    name: 'Framycetin 1% Skin Cream 20g',
    genericName: 'Framycetin 1% Skin Cream',
    availableQuantity: 100,
    unit: 'tubes',
    slotNumber: 25,
    unitPriceInr: 55,
    marketPriceRange: '₹45 - ₹65 (20-30 gm tube)',
    problemCategories: ['Small Cuts']
  },
  {
    medicineId: 'chlorhexidine',
    name: 'Chlorhexidine Antiseptic Wash 100mL',
    genericName: 'Chlorhexidine Antiseptic Solution',
    availableQuantity: 100,
    unit: 'bottles',
    slotNumber: 26,
    unitPriceInr: 55,
    marketPriceRange: '₹40 - ₹90 (100 mL bottle)',
    problemCategories: ['Small Cuts']
  },
  {
    medicineId: 'petroleum_jelly',
    name: 'White Soft Paraffin / Petroleum Jelly 25g',
    genericName: 'White Soft Paraffin / Petroleum Jelly',
    availableQuantity: 120,
    unit: 'tubes',
    slotNumber: 27,
    unitPriceInr: 50,
    marketPriceRange: '₹40 - ₹95 (25-50 gm tub/tube)',
    problemCategories: ['Small Cuts']
  }
];

export const MEDICINE_CATALOG_IDS = new Set(MEDICINE_STOCK_CATALOG.map((item) => item.medicineId));

export function createDefaultStockItems(nowIso: string = new Date().toISOString()): MedicineInventory[] {
  return MEDICINE_STOCK_CATALOG.map((item) => ({
    medicineId: item.medicineId,
    name: item.name,
    genericName: item.genericName,
    availableQuantity: item.availableQuantity,
    reservedQuantity: 0,
    dispensedQuantity: 0,
    unit: item.unit,
    slotNumber: item.slotNumber,
    unitPriceInr: item.unitPriceInr,
    marketPriceRange: item.marketPriceRange,
    problemCategories: item.problemCategories,
    updatedAt: nowIso
  }));
}

export function getCatalogEntryByMedicineName(name: string): MedicineCatalogEntry | undefined {
  const medId = slugifyMedicineName(name);
  return MEDICINE_STOCK_CATALOG.find((item) => item.medicineId === medId);
}

export function slugifyMedicineName(name: string): string {
  const lower = String(name || '').toLowerCase();
  // Match specific compounds before base compounds to prevent collisions
  if (lower.includes('caffeine')) return 'paracetamol_caffeine';
  if (lower.includes('levocetirizine')) return 'levocetirizine';
  if (lower.includes('liquid antacid') || lower.includes('simethicone')) return 'liquid_antacid';
  if (lower.includes('chlorpheniramine')) return 'chlorpheniramine';
  if (lower.includes('fexofenadine')) return 'fexofenadine';
  if (lower.includes('naproxen')) return 'naproxen';
  if (lower.includes('sumatriptan')) return 'sumatriptan';
  if (lower.includes('dicyclomine')) return 'dicyclomine';
  if (lower.includes('drotaverine')) return 'drotaverine';
  if (lower.includes('hyoscine')) return 'hyoscine';
  if (lower.includes('pantoprazole')) return 'pantoprazole';
  if (lower.includes('hydrocortisone')) return 'hydrocortisone';
  if (lower.includes('mupirocin')) return 'mupirocin';
  if (lower.includes('framycetin')) return 'framycetin';
  if (lower.includes('chlorhexidine')) return 'chlorhexidine';
  if (lower.includes('paraffin') || lower.includes('petroleum')) return 'petroleum_jelly';
  if (lower.includes('steam inhalation')) return 'steam_inhalation';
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

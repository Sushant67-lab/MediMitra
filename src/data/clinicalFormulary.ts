import { OtcMedicine, QuestionContext, SeverityLevel } from '../types/medical';
import { LanguageCode } from '../context/LanguageContext';

export type FormularyCategory =
  | 'headache'
  | 'stomach_upset'
  | 'skin_rash'
  | 'cold_sneezing'
  | 'small_cuts';

export interface FormularyEntry {
  id: string;
  problemCategory: FormularyCategory;
  option: 1 | 2 | 3 | 4 | 5;
  genericMedicine: string;
  displayName: string;
  category: string;
  agePreference: string;
  symptomTreated: string;
  whyDoctorPicksIt: string;
  marketPriceRange: string;
  unitPriceInr: number;
  unitLabel: 'tablet' | 'sachet' | 'bottle' | 'tube' | 'pack';
  preferredQuantity: number;
  dosageGuide: string;
  childDosageNote?: string;
  safetyCaution: string;
  isTopicalOrLocal?: boolean;
  isHomeCareOnly?: boolean;
  isNsaid?: boolean;
  isParacetamol?: boolean;
  isAntihistamine?: boolean;
  isAntispasmodic?: boolean;
}

/**
 * Complete 25-medicine clinical formulary supplied for MediMitra.
 * Mutual-exclusion rule: The 5 options under each Problem Category are
 * mutually exclusive clinical alternatives. Pick ONLY ONE primary medicine
 * per patient assessment based on symptom sub-type, age preference, allergies,
 * prior medications taken today, and organ safety.
 */
export const CLINICAL_FORMULARY: Record<FormularyCategory, FormularyEntry[]> = {
  headache: [
    {
      id: 'paracetamol',
      problemCategory: 'headache',
      option: 1,
      genericMedicine: 'Paracetamol',
      displayName: 'Paracetamol 500mg (Generic)',
      category: 'First-Line Analgesic & Antipyretic',
      agePreference: 'All ages (Weight-based liquid <12 yrs; tablets >=12 yrs & adults)',
      symptomTreated: 'Mild everyday headache or headache with mild fever',
      whyDoctorPicksIt: 'Safest first-line choice across all age groups; spares the stomach lining.',
      marketPriceRange: '₹10 - ₹33 (10-15 tablets)',
      unitPriceInr: 12,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults (>=12 yrs): 1 tablet (500mg) with water after light food every 6-8 hours if needed. Max 4g/24 hrs.',
      childDosageNote: 'Under 12 yrs: Use weight-based Paracetamol liquid/suspension (10-15 mg/kg/dose) per pediatrician advice.',
      safetyCaution: 'Do not combine with other paracetamol/cold products. Avoid if allergic to Paracetamol or in severe liver disease.',
      isParacetamol: true
    },
    {
      id: 'ibuprofen',
      problemCategory: 'headache',
      option: 2,
      genericMedicine: 'Ibuprofen',
      displayName: 'Ibuprofen 400mg (Generic)',
      category: 'NSAID Anti-Inflammatory Pain Reliever',
      agePreference: '>=6 months & Adults (Weight-based syrup >=6 mos; tablets >=12 yrs & adults)',
      symptomTreated: 'Tension headache (tight band-like pain around forehead/neck)',
      whyDoctorPicksIt: 'Reduces muscle and nerve inflammation; spares the liver.',
      marketPriceRange: '₹10 - ₹26 (10-20 tablets)',
      unitPriceInr: 18,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults (>=12 yrs): 1 tablet (200-400mg) strictly after a meal with a full glass of water every 6-8 hours as needed.',
      childDosageNote: 'Children >=6 months: Use weight-based Ibuprofen syrup only. Strictly avoid in dehydration or <6 months.',
      safetyCaution: 'Avoid in pregnancy (especially 3rd trimester), stomach ulcer/acidity, kidney disease, high BP, heart disease, asthma, or NSAID allergy. Never combine with Naproxen.',
      isNsaid: true
    },
    {
      id: 'naproxen',
      problemCategory: 'headache',
      option: 3,
      genericMedicine: 'Naproxen',
      displayName: 'Naproxen 250mg (Generic)',
      category: 'Long-Acting NSAID Analgesic',
      agePreference: 'Adults (>=18 yrs; occasionally >=12 yrs under specialist care)',
      symptomTreated: 'Severe tension headache or moderate migraine',
      whyDoctorPicksIt: 'Lasts longer so patient needs fewer pills; spares the liver.',
      marketPriceRange: '₹31 - ₹146 (10-15 tablets)',
      unitPriceInr: 45,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults (>=18 yrs): 1 tablet (250mg) after food with plenty of water. Effects last 8-12 hours.',
      safetyCaution: 'Avoid in children <18 without specialist care, pregnancy, stomach ulcer, kidney disease, high BP, heart history, or NSAID allergy. Never combine with Ibuprofen.',
      isNsaid: true
    },
    {
      id: 'sumatriptan',
      problemCategory: 'headache',
      option: 4,
      genericMedicine: 'Sumatriptan',
      displayName: 'Sumatriptan 50mg (Generic)',
      category: 'Targeted Migraine Triptan',
      agePreference: 'Adults (18-65 yrs; not approved <18 yrs; cautious in >65 yrs)',
      symptomTreated: 'True migraine (throbbing one-sided pain, light/sound sensitivity)',
      whyDoctorPicksIt: 'Specifically calms swollen cranial blood vessels during a migraine attack.',
      marketPriceRange: '₹47 - ₹60 (per single tablet)',
      unitPriceInr: 55,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults (18-65 yrs): 1 single tablet (50mg) at the onset of a typical migraine attack with water.',
      safetyCaution: 'Not approved under 18 yrs; avoid in uncontrolled high BP, heart/stroke history, pregnancy, or first-ever sudden thunderclap headache. Consult a doctor for recurring migraines.',
    },
    {
      id: 'paracetamol_caffeine',
      problemCategory: 'headache',
      option: 5,
      genericMedicine: 'Paracetamol + Caffeine',
      displayName: 'Paracetamol + Caffeine (500mg/65mg)',
      category: 'Enhanced Analgesic Combination',
      agePreference: 'Adults (>=18 yrs; avoided in children due to caffeine)',
      symptomTreated: 'Early vascular / fatigue headache',
      whyDoctorPicksIt: 'Caffeine boosts the pain-relieving absorption of paracetamol for faster relief.',
      marketPriceRange: '₹30 - ₹59 (10 tablets)',
      unitPriceInr: 35,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults (>=18 yrs): 1 tablet after food with water. Avoid extra coffee/energy drinks near the dose.',
      safetyCaution: 'Avoid in children <18 yrs, pregnancy/nursing, high BP/heart palpitations, insomnia, or Paracetamol allergy. Do not combine with other Paracetamol doses.',
      isParacetamol: true
    }
  ],

  stomach_upset: [
    {
      id: 'dicyclomine',
      problemCategory: 'stomach_upset',
      option: 1,
      genericMedicine: 'Dicyclomine',
      displayName: 'Dicyclomine 20mg (Generic)',
      category: 'Smooth Muscle Antispasmodic',
      agePreference: 'Adults & Children >=2 yrs (Strictly avoided <6 months)',
      symptomTreated: 'Twisting gut cramps / IBS spasms (colicky lower belly pain)',
      whyDoctorPicksIt: 'Relaxes intestinal smooth muscle spasms directly without liver/kidney painkiller load.',
      marketPriceRange: '₹16 - ₹49 (10 tablets)',
      unitPriceInr: 25,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults: 1 tablet before or with food when cramping occurs. May cause mild dry mouth.',
      childDosageNote: 'Children >=2 yrs: Weight-based dosing only. Strictly contraindicated under 6 months of age.',
      safetyCaution: 'Do not combine with Drotaverine or Hyoscine. Avoid with high fever, bloody stool, severe vomiting, glaucoma, or urinary retention.',
      isAntispasmodic: true
    },
    {
      id: 'drotaverine',
      problemCategory: 'stomach_upset',
      option: 2,
      genericMedicine: 'Drotaverine',
      displayName: 'Drotaverine 40mg (Generic)',
      category: 'Potent Antispasmodic Relaxant',
      agePreference: 'Adults & Children >=2 yrs (Syrup for kids; tablets for adults)',
      symptomTreated: 'Strong abdominal / biliary / urinary colic spasms',
      whyDoctorPicksIt: 'Potent smooth muscle relaxant; works quickly on severe cramping without masking fever.',
      marketPriceRange: '₹45 - ₹149 (10-15 tablets)',
      unitPriceInr: 55,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults: 1 tablet (40-80mg) with water for strong cramping spasms, up to 3 times daily if needed.',
      childDosageNote: 'Children >=2 yrs: Use pediatric syrup formulation under doctor guidance.',
      safetyCaution: 'Never combine with Dicyclomine or Hyoscine. Seek urgent care if pain is sharp/localized, persistent, or accompanied by fever or vomiting.',
      isAntispasmodic: true
    },
    {
      id: 'hyoscine',
      problemCategory: 'stomach_upset',
      option: 3,
      genericMedicine: 'Hyoscine Butylbromide',
      displayName: 'Hyoscine Butylbromide 10mg (Generic)',
      category: 'Targeted Gut-Wall Antispasmodic',
      agePreference: 'Adults & Children >=6 yrs',
      symptomTreated: 'Sudden sharp stomach / intestinal spasms',
      whyDoctorPicksIt: 'Targets gut wall receptors locally with very low absorption into the bloodstream.',
      marketPriceRange: '₹28 - ₹45 (10 tablets)',
      unitPriceInr: 35,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults & >=6 yrs: 1 tablet (10mg) swallowed whole with water at the start of sharp cramps.',
      safetyCaution: 'Never combine with Dicyclomine or Drotaverine. Avoid in children <6 yrs, heart arrhythmias, prostate/urinary blockage, or red-flag abdomen pain.',
      isAntispasmodic: true
    },
    {
      id: 'pantoprazole',
      problemCategory: 'stomach_upset',
      option: 4,
      genericMedicine: 'Pantoprazole',
      displayName: 'Pantoprazole 40mg (Generic)',
      category: 'Proton Pump Inhibitor (Acid Blocker)',
      agePreference: 'Adults (>=18 yrs; pediatric dosing only under specialist care)',
      symptomTreated: 'Upper stomach burning / acid reflux / gastritis',
      whyDoctorPicksIt: 'Blocks stomach acid pumps when pain is caused by acid irritation.',
      marketPriceRange: '₹60 - ₹104 (10-15 tablets)',
      unitPriceInr: 65,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults (>=18 yrs): Swallow 1 tablet whole 30 minutes before a meal (typically breakfast) with water.',
      safetyCaution: 'Do not crush or chew. Pediatric dosing requires a specialist. Consult a doctor if burning lasts >2 weeks or involves dark stools/weight loss.'
    },
    {
      id: 'liquid_antacid',
      problemCategory: 'stomach_upset',
      option: 5,
      genericMedicine: 'Liquid Antacid (Al/Mg Hydroxide + Simethicone)',
      displayName: 'Liquid Antacid 200mL (Al/Mg + Simethicone)',
      category: 'Fast-Acting Antacid & Anti-Gas Liquid',
      agePreference: 'Adults & Children >=12 yrs (Under 12 yrs per pediatrician)',
      symptomTreated: 'Immediate acidity, sour burps & gas bloating',
      whyDoctorPicksIt: 'Neutralizes existing stomach acid and breaks up trapped gas bubbles.',
      marketPriceRange: '₹135 - ₹191 (200 mL bottle)',
      unitPriceInr: 145,
      unitLabel: 'bottle',
      preferredQuantity: 1,
      dosageGuide: 'Adults & >=12 yrs: Shake well; take 10-15 mL after meals or at bedtime for fast acidity/gas relief.',
      childDosageNote: 'Under 12 yrs: Only on pediatrician guidance.',
      safetyCaution: 'Avoid excessive use in kidney disease. Space at least 2 hours apart from other oral medicines.'
    }
  ],

  skin_rash: [
    {
      id: 'calamine',
      problemCategory: 'skin_rash',
      option: 1,
      genericMedicine: 'Calamine Lotion',
      displayName: 'Calamine Lotion 100mL (Generic)',
      category: 'Topical Soothing Skin Protectant',
      agePreference: 'All ages (Safe for infants, children & adults)',
      symptomTreated: 'Heat rash, mild insect bites & superficial itching',
      whyDoctorPicksIt: 'Soothes and cools unbroken irritated skin externally with zero liver/kidney load.',
      marketPriceRange: '₹94 - ₹200 (100 mL bottle)',
      unitPriceInr: 99,
      unitLabel: 'bottle',
      preferredQuantity: 1,
      dosageGuide: 'Shake well. Apply a thin layer gently onto clean, unbroken itchy skin 2-3 times daily using cotton.',
      childDosageNote: 'Safe for infants, children, and pregnancy on intact skin.',
      safetyCaution: 'External use only. Avoid eyes, mouth, open wounds, or weeping blisters.',
      isTopicalOrLocal: true
    },
    {
      id: 'hydrocortisone',
      problemCategory: 'skin_rash',
      option: 2,
      genericMedicine: 'Hydrocortisone 1% Cream',
      displayName: 'Hydrocortisone 1% Cream 15g (Generic)',
      category: 'Mild Topical Anti-Inflammatory Cream',
      agePreference: 'Children >=2 yrs & Adults (Short-term 3-5 days)',
      symptomTreated: 'Red, inflamed contact dermatitis or eczema flare',
      whyDoctorPicksIt: 'Calms localized skin redness and swelling directly without oral steroids.',
      marketPriceRange: '₹37 - ₹175 (15 gm tube)',
      unitPriceInr: 65,
      unitLabel: 'tube',
      preferredQuantity: 1,
      dosageGuide: 'Apply a very thin film to the affected red area 1-2 times daily for 3-5 days only. Wash hands after.',
      childDosageNote: 'Use only in children >=2 yrs for short duration (3-5 days). Avoid on face/diaper area unless advised.',
      safetyCaution: 'External use only. Do NOT apply to fungal ringworm, open blisters, pus-filled sores, or viral rashes.',
      isTopicalOrLocal: true
    },
    {
      id: 'cetirizine',
      problemCategory: 'skin_rash',
      option: 3,
      genericMedicine: 'Cetirizine',
      displayName: 'Cetirizine 10mg (Generic)',
      category: 'Oral Antihistamine (Bedtime Relief)',
      agePreference: '>=6 months & Adults (Weight-based syrup >=6 mos; tablets >=6 yrs)',
      symptomTreated: 'Widespread allergic hives (urticaria) & intense itching',
      whyDoctorPicksIt: 'Blocks histamine receptors fast; usually given at bedtime due to mild drowsiness.',
      marketPriceRange: '₹15 - ₹20 (10 tablets)',
      unitPriceInr: 18,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults & >=6 yrs: 1 tablet (10mg; 5mg for ages 6-11) once daily, preferably at bedtime.',
      childDosageNote: '6 mos to 5 yrs: Use weight-based syrup formulation only.',
      safetyCaution: 'May cause mild drowsiness; avoid driving or combining with Levocetirizine, Fexofenadine, or Chlorpheniramine.',
      isAntihistamine: true
    },
    {
      id: 'levocetirizine',
      problemCategory: 'skin_rash',
      option: 4,
      genericMedicine: 'Levocetirizine',
      displayName: 'Levocetirizine 5mg (Generic)',
      category: 'Low-Sedation Oral Antihistamine',
      agePreference: '>=6 months & Adults (Syrup >=6 mos; tablets >=6 yrs & adults)',
      symptomTreated: 'Allergic skin rashes & chronic hives',
      whyDoctorPicksIt: 'Purified active isomer of cetirizine; effective allergy relief with less sedation.',
      marketPriceRange: '₹38 - ₹84 (10 tablets)',
      unitPriceInr: 45,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults & >=6 yrs: 1 tablet (5mg) once daily in the evening with water.',
      childDosageNote: '6 mos to 5 yrs: Use pediatric syrup only under doctor guidance.',
      safetyCaution: 'Never combine with Cetirizine, Fexofenadine, or Chlorpheniramine. Use caution in kidney impairment.',
      isAntihistamine: true
    },
    {
      id: 'fexofenadine',
      problemCategory: 'skin_rash',
      option: 5,
      genericMedicine: 'Fexofenadine',
      displayName: 'Fexofenadine 120mg (Generic)',
      category: 'Non-Drowsy Daytime Antihistamine',
      agePreference: '>=6 yrs & Adults (Suspension >=2 yrs; tablets >=12 yrs & adults)',
      symptomTreated: 'Daytime allergic rashes & itching',
      whyDoctorPicksIt: 'Non-drowsy antihistamine ideal for working adults and school-going students.',
      marketPriceRange: '₹150 - ₹240 (10 tablets)',
      unitPriceInr: 165,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults & >=12 yrs: 1 tablet (120mg) once daily with plain water (avoid fruit juice around dose).',
      childDosageNote: 'Ages 2-11 yrs: Use pediatric suspension formulation only.',
      safetyCaution: 'Never combine with Cetirizine, Levocetirizine, or Chlorpheniramine. Check kidney dosing if needed.',
      isAntihistamine: true
    }
  ],

  cold_sneezing: [
    {
      id: 'saline_spray',
      problemCategory: 'cold_sneezing',
      option: 1,
      genericMedicine: 'Saline Nasal Spray / Drops',
      displayName: 'Saline Nasal Spray 15mL (Generic)',
      category: 'Local Drug-Free Nasal Decongestant',
      agePreference: 'All ages (Safe from newborn infants to elderly)',
      symptomTreated: 'Stuffy, dry or mucus-blocked nose',
      whyDoctorPicksIt: 'Loosens thick mucus and clears allergens naturally with zero drug side effects.',
      marketPriceRange: '₹53 - ₹97 (10-20 mL bottle)',
      unitPriceInr: 60,
      unitLabel: 'bottle',
      preferredQuantity: 1,
      dosageGuide: '1-2 gentle sprays/drops per nostril up to 3-4 times daily or before sleep.',
      childDosageNote: 'Safe from newborn infants through elderly. Use gentle drops for infants.',
      safetyCaution: 'Do not share the nozzle between family members. Wipe nozzle clean after each use.',
      isTopicalOrLocal: true
    },
    {
      id: 'steam_inhalation',
      problemCategory: 'cold_sneezing',
      option: 2,
      genericMedicine: 'Steam Inhalation',
      displayName: 'Steam Inhalation (Home Care)',
      category: 'Drug-Free Sinus Congestion Care',
      agePreference: '>=6 yrs & Adults (Strictly supervised to prevent scald burns)',
      symptomTreated: 'Sinus heaviness & thick nasal congestion',
      whyDoctorPicksIt: 'Moisturizes irritated nasal passages and drains sinus mucus without medication.',
      marketPriceRange: '₹0 (Home care; ₹150-₹400 for steamer)',
      unitPriceInr: 0,
      unitLabel: 'pack',
      preferredQuantity: 1,
      dosageGuide: 'Inhale warm steam gently for 5-10 minutes, 2 times a day keeping eyes closed and face safely back.',
      childDosageNote: 'Not for children under 6 yrs; strictly supervise older children to prevent hot-water scald burns.',
      safetyCaution: 'Keep hot water bowl stable and away from edges. Do not add strong essential oils for asthma patients.',
      isTopicalOrLocal: true,
      isHomeCareOnly: true
    },
    {
      id: 'cold_cetirizine',
      problemCategory: 'cold_sneezing',
      option: 3,
      genericMedicine: 'Cetirizine',
      displayName: 'Cetirizine 10mg (Generic)',
      category: 'Oral Antihistamine (Allergic Cold)',
      agePreference: '>=6 months & Adults (Syrup >=6 mos; tablets >=6 yrs & adults)',
      symptomTreated: 'Allergic sneezing & watery runny nose',
      whyDoctorPicksIt: 'Dries up histamine-driven nasal drip and sneezing without multi-drug cold pills.',
      marketPriceRange: '₹15 - ₹20 (10 tablets)',
      unitPriceInr: 18,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults & >=6 yrs: 1 tablet once daily, preferably in the evening/bedtime.',
      childDosageNote: '6 mos to 5 yrs: Use weight-based syrup only.',
      safetyCaution: 'May cause mild drowsiness. Never combine with Chlorpheniramine or another oral antihistamine.',
      isAntihistamine: true
    },
    {
      id: 'chlorpheniramine',
      problemCategory: 'cold_sneezing',
      option: 4,
      genericMedicine: 'Chlorpheniramine Maleate',
      displayName: 'Chlorpheniramine Maleate 4mg (Generic)',
      category: 'Nighttime First-Gen Antihistamine',
      agePreference: 'Adults & Children >=6 yrs (CDSCO restricted <4 yrs in combinations)',
      symptomTreated: 'Acute runny nose & sneezing with nighttime sleep disruption',
      whyDoctorPicksIt: 'Classic first-generation antihistamine that stops watery nasal discharge quickly.',
      marketPriceRange: '₹17 - ₹95 (10-30 tablets)',
      unitPriceInr: 22,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults & >=12 yrs: 1 tablet (4mg) at bedtime (causes drowsiness). Ages 6-11: half dose per doctor advice.',
      safetyCaution: 'CDSCO restricted in children <4 yrs. Causes drowsiness; avoid driving, prostate enlargement, glaucoma, or stacking with Cetirizine.',
      isAntihistamine: true
    },
    {
      id: 'cold_paracetamol',
      problemCategory: 'cold_sneezing',
      option: 5,
      genericMedicine: 'Paracetamol',
      displayName: 'Paracetamol 500mg (Generic)',
      category: 'Single-Ingredient Fever & Ache Relief',
      agePreference: 'All ages (Weight-based liquid <12 yrs; tablets >=12 yrs & adults)',
      symptomTreated: 'Cold accompanied by mild fever, throat ache, or body ache',
      whyDoctorPicksIt: 'Treats accompanying fever/aches alone so patient avoids hidden paracetamol overdoses.',
      marketPriceRange: '₹10 - ₹33 (10-15 tablets)',
      unitPriceInr: 12,
      unitLabel: 'tablet',
      preferredQuantity: 1,
      dosageGuide: 'Adults (>=12 yrs): 1 tablet (500mg) after food every 6-8 hrs if fever or aches persist.',
      childDosageNote: 'Under 12 yrs: Use weight-based Paracetamol liquid/syrup only.',
      safetyCaution: 'Avoid multi-symptom cold syrups containing extra Paracetamol to prevent overdose.',
      isParacetamol: true
    }
  ],

  small_cuts: [
    {
      id: 'povidone_iodine',
      problemCategory: 'small_cuts',
      option: 1,
      genericMedicine: 'Povidone-Iodine 5% Ointment/Solution',
      displayName: 'Povidone-Iodine 5% Ointment 15g',
      category: 'Broad-Spectrum Topical Antiseptic',
      agePreference: 'All ages (External topical use only)',
      symptomTreated: 'Fresh minor cuts, scrapes & superficial abrasions',
      whyDoctorPicksIt: 'Broad-spectrum antiseptic that kills bacteria/fungi on skin without systemic absorption.',
      marketPriceRange: '₹80 - ₹132 (15-25 gm tube)',
      unitPriceInr: 89,
      unitLabel: 'tube',
      preferredQuantity: 1,
      dosageGuide: 'Rinse wound with clean water, pat dry, apply a thin layer of ointment 1-2 times daily and cover cleanly.',
      safetyCaution: 'External use only. Avoid in iodine allergy, thyroid disorders with large areas, or deep puncture wounds.',
      isTopicalOrLocal: true
    },
    {
      id: 'mupirocin',
      problemCategory: 'small_cuts',
      option: 2,
      genericMedicine: 'Mupirocin 2% Ointment',
      displayName: 'Mupirocin 2% Ointment 5g',
      category: 'Targeted Topical Skin Antibiotic',
      agePreference: '>=2 months & Adults (External topical use only)',
      symptomTreated: 'Small cuts showing early redness, crusting, or minor bacterial infection',
      whyDoctorPicksIt: 'Targeted skin antibiotic that prevents/treats localized staph/strep skin infection.',
      marketPriceRange: '₹98 - ₹109 (5 gm tube)',
      unitPriceInr: 105,
      unitLabel: 'tube',
      preferredQuantity: 1,
      dosageGuide: 'Clean gently, apply a tiny thin film to the affected cut 2-3 times daily for up to 5 days.',
      childDosageNote: 'Safe for >=2 months & adults on small localized skin areas.',
      safetyCaution: 'External use only. Seek a doctor if redness spreads, swelling/fever starts, or wound deepens.',
      isTopicalOrLocal: true
    },
    {
      id: 'framycetin',
      problemCategory: 'small_cuts',
      option: 3,
      genericMedicine: 'Framycetin 1% Skin Cream',
      displayName: 'Framycetin 1% Skin Cream 20g',
      category: 'First-Aid Topical Antibiotic Cream',
      agePreference: 'All ages (External topical use on small areas)',
      symptomTreated: 'Superficial cuts, grazes & minor infected wounds',
      whyDoctorPicksIt: 'Classic Indian first-aid topical antibiotic cream that stays on the wound surface.',
      marketPriceRange: '₹45 - ₹65 (20-30 gm tube)',
      unitPriceInr: 55,
      unitLabel: 'tube',
      preferredQuantity: 1,
      dosageGuide: 'Clean cut gently, dry, and apply a thin layer of cream 1-2 times daily on the small wound surface.',
      safetyCaution: 'External use only on small areas. Avoid in neomycin/aminoglycoside allergy; check tetanus status for dirty cuts.',
      isTopicalOrLocal: true
    },
    {
      id: 'chlorhexidine',
      problemCategory: 'small_cuts',
      option: 4,
      genericMedicine: 'Chlorhexidine Antiseptic Solution',
      displayName: 'Chlorhexidine Antiseptic Wash 100mL',
      category: 'Gentle Antiseptic Wound Wash',
      agePreference: 'All ages (Diluted wash for external skin)',
      symptomTreated: 'Initial cleaning of dirt/debris from minor cuts',
      whyDoctorPicksIt: 'Gentle, non-stinging antiseptic wash to clean wounds before dressing.',
      marketPriceRange: '₹40 - ₹90 (100 mL bottle)',
      unitPriceInr: 55,
      unitLabel: 'bottle',
      preferredQuantity: 1,
      dosageGuide: 'Dilute with clean drinking water as directed on label; rinse dirt/debris gently from the cut and pat dry.',
      safetyCaution: 'External skin wash only. Keep away from eyes, ears, and mouth. Follow tetanus guidance for outdoor/rusty cuts.',
      isTopicalOrLocal: true
    },
    {
      id: 'petroleum_jelly',
      problemCategory: 'small_cuts',
      option: 5,
      genericMedicine: 'White Soft Paraffin / Petroleum Jelly',
      displayName: 'White Soft Paraffin / Petroleum Jelly 25g',
      category: 'Moist Healing Topical Barrier',
      agePreference: 'All ages (External topical barrier)',
      symptomTreated: 'Clean, non-infected healing cuts & dry scabs',
      whyDoctorPicksIt: 'Keeps clean wounds moist to speed up skin repair and prevent painful scab cracking.',
      marketPriceRange: '₹40 - ₹95 (25-50 gm tub/tube)',
      unitPriceInr: 50,
      unitLabel: 'tube',
      preferredQuantity: 1,
      dosageGuide: 'Apply a thin clean layer over already-washed, non-infected healing cuts or dry scabs once or twice daily.',
      safetyCaution: 'Use only on clean, non-infected cuts. Do not use on dirty/rusty wounds or spreading redness/pus.',
      isTopicalOrLocal: true
    }
  ]
};

export interface ClinicalSelectionResult {
  entry: FormularyEntry | null;
  safetyNote?: string;
}

/**
 * Pure clinical decision engine implementing the exact rules from the patient dataset:
 * - Mutual exclusion: returns AT MOST ONE primary medicine per problem category.
 * - Never combines two NSAIDs, two antispasmodics, or two oral antihistamines.
 * - Prioritizes topical/local options first for skin rashes, common cold, and small cuts.
 * - Analyzes age, pregnancy/nursing, allergies, chronic conditions, prior meds taken today,
 *   duration, severity, symptom sub-type, and free-text patient answers.
 */
export function selectPrimaryMedicineFromFormulary(params: {
  category: FormularyCategory;
  ctx: QuestionContext;
  answers: Record<string, string>;
  severity: SeverityLevel;
}): ClinicalSelectionResult {
  const { category, ctx, answers, severity } = params;
  const idxMap = ctx.answerIndices || {};
  const list = CLINICAL_FORMULARY[category];
  const age = Number(ctx.age) || 30;
  const isChild = ctx.ageCategory === 'child' || age < 12;
  const isAdult18Plus = age >= 18 && ctx.ageCategory !== 'child' && ctx.ageCategory !== 'teen';
  const isSenior = ctx.ageCategory === 'senior' || age >= 60;
  const isSeniorOver65 = age > 65;

  const allText = Object.values(answers).join(' ').toLowerCase();

  // Pregnancy / nursing / cycle safety
  const q2PregIdx = idxMap['q2_pregnancy_check'];
  const q2CycleIdx = idxMap['q2_female_cycle_check'];
  const isPregnantOrNursing =
    Boolean(ctx.isPregnantOrNursing) ||
    q2PregIdx === 1 ||
    q2PregIdx === 2 ||
    q2PregIdx === 3 ||
    q2CycleIdx === 2 ||
    q2CycleIdx === 3;
  const hasPeriodCramps = q2CycleIdx === 1;

  // Chronic / Organ safety flags from Step 2 demographic questions
  const q2GenIdx = idxMap['q2_general_profile'];
  const q2MaleIdx = idxMap['q2_male_profile'];
  const q2SeniorIdx = idxMap['q2_senior_conditions'];
  const q2SeniorMaleIdx = idxMap['q2_senior_male_health'];
  const q2SeniorFemaleIdx = idxMap['q2_senior_female_health'];

  const hasUlcerOrAcidity =
    q2GenIdx === 2 ||
    q2MaleIdx === 2 ||
    q2SeniorMaleIdx === 4 ||
    q2SeniorFemaleIdx === 4 ||
    allText.includes('ulcer') ||
    allText.includes('gastritis');
  const hasHighBpOrHeart =
    q2GenIdx === 3 ||
    q2MaleIdx === 3 ||
    q2SeniorIdx === 1 ||
    q2SeniorIdx === 3 ||
    q2SeniorMaleIdx === 1 ||
    q2SeniorFemaleIdx === 1 ||
    allText.includes('heart') ||
    allText.includes('cardiac') ||
    allText.includes('hypertension');
  const hasKidneyIssue =
    q2SeniorIdx === 4 ||
    q2SeniorMaleIdx === 4 ||
    q2SeniorFemaleIdx === 4 ||
    allText.includes('kidney') ||
    allText.includes('renal');
  const hasAsthma =
    q2GenIdx === 1 ||
    q2MaleIdx === 4 ||
    allText.includes('asthma');
  const hasProstateIssue = q2SeniorMaleIdx === 3 || allText.includes('prostate');

  // Allergies (q7_drug_allergies)
  const q7Idx = idxMap['q7_drug_allergies'];
  const q7Text = (answers['q7_drug_allergies'] || '').toLowerCase();
  const allergicToNsaids = q7Idx === 2 || q7Text.includes('ibuprofen') || q7Text.includes('aspirin') || q7Text.includes('nsaid');
  const allergicToParacetamol = q7Idx === 3 || q7Text.includes('paracetamol') || q7Text.includes('acetaminophen');

  // Meds taken today (q8_meds_taken_today) — prevent drug stacking / duplication
  const q8Idx = idxMap['q8_meds_taken_today'];
  const q8Text = (answers['q8_meds_taken_today'] || '').toLowerCase();
  const tookParacetamolToday = q8Idx === 1 || q8Text.includes('paracetamol') || q8Text.includes('tylenol') || q8Text.includes('crocin') || q8Text.includes('dolo');
  const tookNsaidToday = q8Idx === 2 || q8Text.includes('ibuprofen') || q8Text.includes('advil') || q8Text.includes('combiflam') || q8Text.includes('naproxen');
  const tookAntihistamineToday = q8Idx === 3 || q8Text.includes('antihistamine') || q8Text.includes('cetirizine') || q8Text.includes('allegra') || q8Text.includes('levocetirizine');
  const tookAntacidToday = q8Idx === 4 || q8Text.includes('antacid');

  const q1Idx = idxMap['q1_symptom_trigger'];
  const q3Idx = idxMap['q3_onset_duration'];
  const q4Idx = idxMap['q4_severity_intensity'];
  const q9DailyIdx = idxMap['q9_daily_activities'];
  const q10Idx = idxMap['q10_progression'];

  // Never auto-dispense for emergency
  if (severity === 'emergency') {
    return { entry: null, safetyNote: 'Emergency indicators detected — physician evaluation required before any medicine.' };
  }

  // Helper to fetch option 1..5
  const opt = (n: 1 | 2 | 3 | 4 | 5) => list.find((e) => e.option === n) || list[0];

  // Safe organ guard for NSAIDs (Ibuprofen / Naproxen)
  const canTakeNsaid =
    !allergicToNsaids &&
    !isPregnantOrNursing &&
    !hasUlcerOrAcidity &&
    !hasKidneyIssue &&
    !hasHighBpOrHeart &&
    !hasAsthma &&
    !tookNsaidToday;

  const canTakeParacetamol = !allergicToParacetamol && !tookParacetamolToday;

  // ---------------------------------------------------------------------------
  // 1. HEADACHE (5 mutually exclusive alternatives)
  // ---------------------------------------------------------------------------
  if (category === 'headache') {
    const typeIdx = idxMap['q5_headache_type'];
    const isTension = typeIdx === 0 || allText.includes('tight band') || allText.includes('tension') || allText.includes('neck');
    const isMigraine = typeIdx === 1 || allText.includes('migraine') || allText.includes('throbbing') || allText.includes('one side') || allText.includes('light');
    const isFatigueOrVascular =
      q1Idx === 2 ||
      allText.includes('poor sleep') ||
      allText.includes('fatigue') ||
      allText.includes('tired') ||
      allText.includes('skipped meal') ||
      typeIdx === 2;
    const hasFeverHint = allText.includes('fever') || allText.includes('bukhar');

    // True migraine in adult 18-65 with no cardiac/BP/pregnancy risks
    if (isMigraine && isAdult18Plus && !isSeniorOver65 && !hasHighBpOrHeart && !isPregnantOrNursing) {
      return {
        entry: opt(4), // Sumatriptan
        safetyNote: 'Selected Sumatriptan specifically for migraine symptoms. Confirm with a doctor before repeated triptan use.'
      };
    }

    // Moderate migraine or severe tension headache in safe adult >=18 -> Naproxen (longer-acting)
    if (isAdult18Plus && canTakeNsaid && ((isMigraine && severity !== 'severe') || (isTension && (q4Idx === 2 || severity === 'moderate')))) {
      return {
        entry: opt(3), // Naproxen
        safetyNote: tookNsaidToday
          ? 'Already took an NSAID today — do not stack NSAIDs.'
          : 'Selected single long-acting NSAID (Naproxen) to avoid taking multiple pills; spares the liver.'
      };
    }

    // Tension headache (mild/moderate) with NSAID safety -> Ibuprofen
    if (isTension && !hasFeverHint && canTakeNsaid && age >= 1) {
      return {
        entry: opt(2), // Ibuprofen
        safetyNote: 'Selected single anti-inflammatory NSAID (Ibuprofen) for tension pain; spares the liver.'
      };
    }

    // Early vascular / fatigue headache in safe adult >=18 -> Paracetamol + Caffeine
    if (isFatigueOrVascular && isAdult18Plus && !hasFeverHint && canTakeParacetamol && !isPregnantOrNursing && !hasHighBpOrHeart) {
      return {
        entry: opt(5), // Paracetamol + Caffeine
        safetyNote: 'Selected Paracetamol + Caffeine for faster relief of fatigue/vascular headache in adults.'
      };
    }

    // If Paracetamol is unsafe/already taken, fall back to safe NSAID (single) if eligible
    if (!canTakeParacetamol) {
      if (canTakeNsaid && !isChild) {
        return {
          entry: opt(2), // Ibuprofen
          safetyNote: allergicToParacetamol
            ? 'Paracetamol avoided due to allergy; selected Ibuprofen as single safe alternative.'
            : 'Paracetamol was already taken today; selected Ibuprofen to prevent Paracetamol liver overload.'
        };
      }
      return {
        entry: null,
        safetyNote: allergicToParacetamol
          ? 'Both Paracetamol and NSAIDs are restricted for this profile — please consult a doctor.'
          : 'You already took Paracetamol today and NSAIDs are not advised for your safety profile — please wait and consult a doctor if pain continues.'
      };
    }

    // Safest default first-line across all ages (spares stomach, safe in pregnancy/seniors/kids/mild fever)
    return {
      entry: opt(1), // Paracetamol
      safetyNote: isChild
        ? 'Weight-based liquid Paracetamol recommended for children under 12.'
        : isPregnantOrNursing
          ? 'Paracetamol chosen as the safest stomach- and pregnancy-friendly first-line option.'
          : undefined
    };
  }

  // ---------------------------------------------------------------------------
  // 2. STOMACH ACHE (5 mutually exclusive alternatives)
  // ---------------------------------------------------------------------------
  if (category === 'stomach_upset') {
    const stomachIdx = idxMap['q5_stomach_pattern'];
    const isAcidityOrBurning =
      stomachIdx === 0 ||
      allText.includes('burning') ||
      allText.includes('acidity') ||
      allText.includes('acid') ||
      allText.includes('sour') ||
      allText.includes('reflux');
    const isCrampsOrSpasm =
      stomachIdx === 3 ||
      hasPeriodCramps ||
      allText.includes('cramp') ||
      allText.includes('spasm') ||
      allText.includes('colick') ||
      allText.includes('twisting') ||
      allText.includes('gas') ||
      allText.includes('bloat');
    const isSuddenSharpSpasm =
      allText.includes('sharp') ||
      allText.includes('sudden wave') ||
      idxMap['q5_symptom_nuance'] === 3;
    const isDiarrheaOrVomiting = stomachIdx === 1 || stomachIdx === 2;

    // Upper stomach burning / persistent gastritis / ulcer history in adult >=18 -> Pantoprazole
    if (isAcidityOrBurning && isAdult18Plus && (hasUlcerOrAcidity || (typeof q3Idx === 'number' && q3Idx >= 1) || (typeof q4Idx === 'number' && q4Idx >= 1))) {
      return {
        entry: opt(4), // Pantoprazole
        safetyNote: 'Selected Pantoprazole to reduce acid pump activity for persistent upper stomach burning/gastritis.'
      };
    }

    // Immediate acidity / sour burps / gas bloating (acute) -> Liquid Antacid (Al/Mg + Simethicone)
    if (
      (isAcidityOrBurning || allText.includes('sour') || (allText.includes('bloat') && !allText.includes('twisting'))) &&
      !isChild &&
      !hasKidneyIssue &&
      !tookAntacidToday
    ) {
      return {
        entry: opt(5), // Liquid Antacid
        safetyNote: 'Selected fast-acting Liquid Antacid (Al/Mg + Simethicone) for immediate acidity and gas relief.'
      };
    }

    // Sudden sharp intestinal spasm in >=6 yrs (or seniors/organ-sensitive patients needing low absorption) -> Hyoscine Butylbromide
    if (age >= 6 && isCrampsOrSpasm && (isSuddenSharpSpasm || isSenior || hasKidneyIssue) && !hasProstateIssue && !hasHighBpOrHeart) {
      return {
        entry: opt(3), // Hyoscine Butylbromide
        safetyNote: 'Selected Hyoscine Butylbromide for localized gut-wall spasm relief with very low bloodstream absorption.'
      };
    }

    // Strong abdominal/biliary/urinary colic spasms -> Drotaverine
    if (age >= 2 && isCrampsOrSpasm && (severity === 'moderate' || (typeof q4Idx === 'number' && q4Idx >= 2))) {
      return {
        entry: opt(2), // Drotaverine
        safetyNote: 'Selected single potent smooth-muscle relaxant (Drotaverine) for stronger colic spasms without masking fever.'
      };
    }

    // Twisting gut cramps / IBS spasms -> Dicyclomine (>=2 yrs)
    if (age >= 2 && isCrampsOrSpasm && !isDiarrheaOrVomiting) {
      return {
        entry: opt(1), // Dicyclomine
        safetyNote: 'Selected single antispasmodic (Dicyclomine) for twisting gut cramps without liver/kidney painkiller load.'
      };
    }

    // Fallback for mild acidity / gas bloating in >=12 yrs or mild non-specific upset
    if (!isChild && !hasKidneyIssue) {
      return {
        entry: opt(5), // Liquid Antacid
        safetyNote: isDiarrheaOrVomiting
          ? 'Keep hydrated with ORS/clear fluids alongside gentle stomach care. Consult a doctor if vomiting/diarrhea continues.'
          : undefined
      };
    }

    return {
      entry: isAdult18Plus ? opt(4) : opt(1),
      safetyNote: 'Pediatric stomach discomfort requires weight-based dosing and careful hydration.'
    };
  }

  // ---------------------------------------------------------------------------
  // 3. SKIN RASHES (5 mutually exclusive alternatives — prioritize TOPICAL first!)
  // ---------------------------------------------------------------------------
  if (category === 'skin_rash') {
    const rashIdx = idxMap['q5_rash_appearance'];
    const isHivesOrWidespreadAllergy =
      rashIdx === 0 || allText.includes('hives') || allText.includes('welt') || allText.includes('widespread');
    const isSweatOrHeatOrMild =
      rashIdx === 1 || allText.includes('heat') || allText.includes('sweat') || allText.includes('insect') || q4Idx === 0;
    const isInflamedOrScalyOrEczema =
      rashIdx === 2 || allText.includes('eczema') || allText.includes('dermatitis') || allText.includes('scaly') || allText.includes('inflamed');
    const needsDaytimeNonDrowsy =
      q2MaleIdx === 1 ||
      allText.includes('work') ||
      allText.includes('school') ||
      allText.includes('drive') ||
      allText.includes('driving') ||
      q9DailyIdx === 2;
    const isNightItch =
      q9DailyIdx === 1 || allText.includes('night') || allText.includes('sleep');
    const isChronicOrRecurring =
      (typeof q3Idx === 'number' && q3Idx >= 2) || allText.includes('recurring') || allText.includes('chronic');

    // Never stack two oral antihistamines — if already took one today, use topical Calamine!
    if (tookAntihistamineToday) {
      return {
        entry: opt(1), // Calamine Lotion
        safetyNote: 'You already took an oral antihistamine today — prioritized topical Calamine Lotion to spare your liver/kidneys and avoid duplicate antihistamines.'
      };
    }

    // Prioritize topical/local first for localized inflamed rash (>=2 yrs) -> Hydrocortisone 1% Cream
    if (isInflamedOrScalyOrEczema && age >= 2 && !isHivesOrWidespreadAllergy && !allText.includes('ringworm')) {
      return {
        entry: opt(2), // Hydrocortisone 1% Cream
        safetyNote: 'Prioritized short-term topical Hydrocortisone 1% Cream (3-5 days) directly on inflamed skin without oral steroids.'
      };
    }

    // Widespread allergic hives & intense itching -> pick ONLY ONE oral antihistamine
    if (isHivesOrWidespreadAllergy && !isSweatOrHeatOrMild && !isPregnantOrNursing) {
      if (needsDaytimeNonDrowsy && age >= 6) {
        return {
          entry: opt(5), // Fexofenadine (non-drowsy daytime)
          safetyNote: 'Selected single non-drowsy oral antihistamine (Fexofenadine) for daytime allergic hives.'
        };
      }
      if (isChronicOrRecurring && !isNightItch) {
        return {
          entry: opt(4), // Levocetirizine (less sedation for recurring hives)
          safetyNote: 'Selected single low-sedation oral antihistamine (Levocetirizine) for recurring allergic rash.'
        };
      }
      return {
        entry: opt(3), // Cetirizine (fast bedtime relief)
        safetyNote: 'Selected single fast-acting antihistamine (Cetirizine); best taken at bedtime due to mild drowsiness.'
      };
    }

    // Default topical-first safest choice across all ages (spares liver & kidneys)
    return {
      entry: opt(1), // Calamine Lotion
      safetyNote: 'Prioritized external topical Calamine Lotion first to soothe irritated skin with zero liver/kidney load.'
    };
  }

  // ---------------------------------------------------------------------------
  // 4. COMMON COLD (5 mutually exclusive alternatives — prioritize LOCAL/DRUG-FREE first!)
  // ---------------------------------------------------------------------------
  if (category === 'cold_sneezing') {
    const coldIdx = idxMap['q5_cold_discharge'];
    const isClearWateryAllergic =
      coldIdx === 0 || coldIdx === 3 || allText.includes('watery') || allText.includes('sneez') || allText.includes('allergic');
    const isThickSinusCongestion =
      coldIdx === 1 || allText.includes('thick') || allText.includes('sinus') || allText.includes('yellow') || allText.includes('green');
    const isDryStuffy = coldIdx === 2 || allText.includes('dry stuffy') || allText.includes('blocked');
    const hasFeverOrBodyAche =
      allText.includes('fever') || allText.includes('throat ache') || allText.includes('body ache') || allText.includes('bukhar');
    const hasSleepDisruption = q9DailyIdx === 1 || allText.includes('sleep') || allText.includes('night');

    // Cold with mild fever / throat ache / body ache -> single-ingredient Paracetamol (avoids hidden combo overdose)
    if (hasFeverOrBodyAche && canTakeParacetamol) {
      return {
        entry: opt(5), // Paracetamol
        safetyNote: 'Selected single-ingredient Paracetamol for accompanying fever/aches to avoid hidden multi-drug cold overdoses.'
      };
    }

    // Local/drug-free FIRST for dry stuffy/blocked nose, infants, pregnancy, or antihistamine already taken
    if (isDryStuffy || isChild && age < 1 || isPregnantOrNursing || tookAntihistamineToday) {
      return {
        entry: opt(1), // Saline Nasal Spray / Drops
        safetyNote: tookAntihistamineToday
          ? 'Already took an oral antihistamine today — prioritized drug-free Saline Nasal Spray to prevent duplicate dosing.'
          : 'Prioritized drug-free local Saline Nasal Spray/Drops to clear mucus safely with zero side effects.'
      };
    }

    // Sinus heaviness & thick mucus congestion (>=6 yrs) -> Steam Inhalation (₹0 home care!)
    if (isThickSinusCongestion && age >= 6 && !hasAsthma) {
      return {
        entry: opt(2), // Steam Inhalation
        safetyNote: 'Prioritized drug-free Steam Inhalation (₹0 home care) to drain sinus mucus without medication. Supervise closely to prevent burns.'
      };
    }

    // Allergic sneezing & watery runny nose -> pick ONLY ONE oral antihistamine
    if (isClearWateryAllergic && !tookAntihistamineToday) {
      if (hasSleepDisruption && age >= 6 && !hasProstateIssue && !isSenior) {
        return {
          entry: opt(4), // Chlorpheniramine Maleate (nighttime)
          safetyNote: 'Selected single nighttime antihistamine (Chlorpheniramine) to stop watery drip disrupting sleep.'
        };
      }
      return {
        entry: opt(3), // Cetirizine
        safetyNote: 'Selected single antihistamine (Cetirizine) for allergic sneezing and runny nose without multi-drug cold pills.'
      };
    }

    // Safest drug-free default
    return {
      entry: opt(1), // Saline Nasal Spray / Drops
      safetyNote: 'Prioritized local drug-free Saline Nasal Spray first to spare the liver and kidneys.'
    };
  }

  // ---------------------------------------------------------------------------
  // 5. SMALL CUTS (5 mutually exclusive topical options)
  // ---------------------------------------------------------------------------
  const cutIdx = idxMap['q5_cut_characteristics'];
  const isDirtyOrRustyOrOutdoor =
    cutIdx === 2 || q1Idx === 3 || allText.includes('rusty') || allText.includes('soil') || allText.includes('dirt') || allText.includes('debris') || allText.includes('animal');
  const hasEarlyInfectionSigns =
    allText.includes('redness') || allText.includes('crust') || allText.includes('pus') || allText.includes('infect') || (typeof q3Idx === 'number' && q3Idx >= 2);
  const isMinorGrazeOrOozing = cutIdx === 1 || allText.includes('oozing') || allText.includes('graze');
  const isCleanHealingOrScab =
    (cutIdx === 0 || cutIdx === 1) && (q10Idx === 0 || allText.includes('scab') || allText.includes('healing') || allText.includes('dry'));

  // 1) Initial cleaning of dirt/debris on fresh outdoor/rusty cuts -> Chlorhexidine Antiseptic Solution
  if (isDirtyOrRustyOrOutdoor && !hasEarlyInfectionSigns && (q3Idx === 0 || typeof q3Idx !== 'number')) {
    return {
      entry: opt(4), // Chlorhexidine Antiseptic Solution
      safetyNote: 'Selected gentle, non-stinging Chlorhexidine wash to clear dirt/debris before dressing. Check Tetanus booster status.'
    };
  }

  // 2) Early redness, crusting, or minor bacterial infection (>=2 months) -> Mupirocin 2% Ointment
  if (hasEarlyInfectionSigns || (isDirtyOrRustyOrOutdoor && typeof q3Idx === 'number' && q3Idx >= 1)) {
    return {
      entry: opt(2), // Mupirocin 2% Ointment
      safetyNote: 'Selected targeted topical antibiotic (Mupirocin 2%) for early redness/infection prevention on the cut.'
    };
  }

  // 3) Clean, non-infected healing cut / dry scab -> White Soft Paraffin / Petroleum Jelly
  if (isCleanHealingOrScab) {
    return {
      entry: opt(5), // White Soft Paraffin / Petroleum Jelly
      safetyNote: 'Selected clean topical barrier (White Soft Paraffin) to keep healing skin moist and prevent scab cracking.'
    };
  }

  // 4) Superficial graze / minor oozing -> Framycetin 1% Skin Cream
  if (isMinorGrazeOrOozing) {
    return {
      entry: opt(3), // Framycetin 1% Skin Cream
      safetyNote: 'Selected topical Framycetin 1% Skin Cream that stays on superficial grazes and oozing cuts.'
    };
  }

  // 5) Fresh minor cut / scrape -> Povidone-Iodine 5% Ointment/Solution
  return {
    entry: opt(1), // Povidone-Iodine 5% Ointment/Solution
    safetyNote: 'Selected broad-spectrum topical Povidone-Iodine 5% for fresh minor cuts with zero systemic absorption.'
  };
}

export function formularyEntryToOtcMedicine(
  entry: FormularyEntry,
  safetyNote?: string,
  _lang: LanguageCode = 'en'
): OtcMedicine {
  return {
    name: entry.displayName,
    genericName: entry.genericMedicine,
    category: entry.category,
    dosageGuide: entry.dosageGuide,
    childDosageNote: entry.childDosageNote,
    safetyCaution: safetyNote ? `${safetyNote} ${entry.safetyCaution}` : entry.safetyCaution,
    typicalUse: entry.symptomTreated,
    clinicalReason: entry.whyDoctorPicksIt,
    agePreference: entry.agePreference,
    marketPriceRange: entry.marketPriceRange,
    unitPriceInr: entry.unitPriceInr,
    optionNumber: entry.option,
    isHomeCareOnly: Boolean(entry.isHomeCareOnly),
    preferredQuantity: entry.preferredQuantity,
    unitLabel: entry.unitLabel
  };
}

import type {
  DatasetSpec,
  DRStageDefinition,
  DRStageIndex,
  EvaluationRecord,
  GradCamHotspot,
  LesionCode,
  LesionDefinition,
  LesionSegmentationItem,
  ShapFeatureAttribution,
} from '../types/screening';

import normalSampleImg from '../assets/images/fundus_sample_normal_1794764263118.jpg';
import moderateSampleImg from '../assets/images/fundus_sample_moderate_1794764263606.jpg';
import severeSampleImg from '../assets/images/fundus_sample_severe_1794764263466.jpg';
import poorQualitySampleImg from '../assets/images/fundus_sample_poor_quality_1794764264908.jpg';

export const DR_STAGES: DRStageDefinition[] = [
  {
    stage: 0,
    shortName: 'No DR',
    clinicalName: 'Class 0 — No Apparent Diabetic Retinopathy',
    description: 'No visible microaneurysms, retinal hemorrhages, or exudative lesions observed.',
    referralUrgency: 'routine',
    colorHex: '#059669',
  },
  {
    stage: 1,
    shortName: 'Mild NPDR',
    clinicalName: 'Class 1 — Mild Non-Proliferative DR',
    description: 'Presence of isolated microaneurysms only, without extensive intraretinal hemorrhage.',
    referralUrgency: 'monitor',
    colorHex: '#0284C7',
  },
  {
    stage: 2,
    shortName: 'Moderate NPDR',
    clinicalName: 'Class 2 — Moderate Non-Proliferative DR',
    description: 'Microaneurysms accompanied by dot-blot hemorrhages and/or hard exudates, below severe thresholds.',
    referralUrgency: 'prompt',
    colorHex: '#D97706',
  },
  {
    stage: 3,
    shortName: 'Severe NPDR',
    clinicalName: 'Class 3 — Severe Non-Proliferative DR',
    description: 'Extensive intraretinal hemorrhages, cotton-wool spots, or venous beading across retinal quadrants.',
    referralUrgency: 'urgent',
    colorHex: '#EA580C',
  },
  {
    stage: 4,
    shortName: 'Proliferative DR',
    clinicalName: 'Class 4 — Proliferative Diabetic Retinopathy',
    description: 'Neovascularization or vitreous/preretinal hemorrhage carrying high risk of severe vision loss.',
    referralUrgency: 'urgent',
    colorHex: '#DC2626',
  },
];

export const LESION_DEFINITIONS: Record<LesionCode, LesionDefinition> = {
  MA: {
    code: 'MA',
    name: 'Microaneurysms',
    description: 'Small, circular red-dot capillary outpouchings indicating early microvascular damage.',
    colorHex: '#EF4444',
    rgbaOverlay: 'rgba(239, 68, 68, 0.72)',
  },
  HE: {
    code: 'HE',
    name: 'Hemorrhages',
    description: 'Dot, blot, or flame-shaped intraretinal bleeding from ruptured capillaries.',
    colorHex: '#9F1239',
    rgbaOverlay: 'rgba(159, 18, 57, 0.68)',
  },
  EX: {
    code: 'EX',
    name: 'Hard Exudates',
    description: 'Bright yellow-white lipid and protein deposits with sharp borders, often near the macula.',
    colorHex: '#F59E0B',
    rgbaOverlay: 'rgba(245, 158, 11, 0.75)',
  },
  CWS: {
    code: 'CWS',
    name: 'Cotton-Wool Spots',
    description: 'Soft, pale-white fluffy nerve fiber layer infarcts indicating localized retinal ischemia.',
    colorHex: '#06B6D4',
    rgbaOverlay: 'rgba(6, 182, 212, 0.72)',
  },
};

export interface DemoSampleCase {
  id: string;
  label: string;
  subtitle: string;
  imageUrl: string;
  filename: string;
  expectedQualityHint: string;
  demoStage: DRStageIndex | null;
  demoProbabilities: number[];
  demoConfidence: number | null;
  demoEntropy: number | null;
  demoLesions: Record<LesionCode, LesionSegmentationItem>;
  demoGradCam: GradCamHotspot[];
  demoShap: ShapFeatureAttribution[];
}

export const DEMO_SAMPLE_CASES: DemoSampleCase[] = [
  {
    id: 'sample-normal',
    label: 'Healthy Fundus (No DR)',
    subtitle: 'Clear retinal vessels, intact macula, zero lesions',
    imageUrl: normalSampleImg,
    filename: 'aptos_demo_normal_0.jpg',
    expectedQualityHint: 'Good Quality',
    demoStage: 0,
    demoProbabilities: [0.91, 0.06, 0.02, 0.01, 0.0],
    demoConfidence: 0.91,
    demoEntropy: 0.38,
    demoLesions: {
      MA: { code: 'MA', detected: false, count: 0, areaPercent: 0.0, meanConfidence: 0.0, blobs: [] },
      HE: { code: 'HE', detected: false, count: 0, areaPercent: 0.0, meanConfidence: 0.0, blobs: [] },
      EX: { code: 'EX', detected: false, count: 0, areaPercent: 0.0, meanConfidence: 0.0, blobs: [] },
      CWS: { code: 'CWS', detected: false, count: 0, areaPercent: 0.0, meanConfidence: 0.0, blobs: [] },
    },
    demoGradCam: [
      { x: 0.5, y: 0.51, sigma: 0.16, intensity: 0.42, anatomicalLabel: 'Macular Fovea Baseline' },
      { x: 0.78, y: 0.52, sigma: 0.14, intensity: 0.36, anatomicalLabel: 'Optic Disc Margin' },
    ],
    demoShap: [
      { feature: 'Macular Uniformity', region: 'Central Macula', contribution: -0.44 },
      { feature: 'Vascular Arcade Integrity', region: 'Superior/Inferior Arcades', contribution: -0.31 },
      { feature: 'Red-Dot Lesion Absence', region: 'Perifoveal Zone', contribution: -0.28 },
      { feature: 'Lipid Exudate Absence', region: 'Posterior Pole', contribution: -0.22 },
      { feature: 'Optic Disc Margin Clarity', region: 'Nasal Disc', contribution: -0.14 },
    ],
  },
  {
    id: 'sample-moderate',
    label: 'Moderate NPDR Sample',
    subtitle: 'Perimacular hard exudates, microaneurysms & dot-blot hemorrhages',
    imageUrl: moderateSampleImg,
    filename: 'idrid_demo_moderate_2.jpg',
    expectedQualityHint: 'Good Quality',
    demoStage: 2,
    demoProbabilities: [0.02, 0.11, 0.76, 0.09, 0.02],
    demoConfidence: 0.76,
    demoEntropy: 0.81,
    demoLesions: {
      MA: {
        code: 'MA',
        detected: true,
        count: 9,
        areaPercent: 0.34,
        meanConfidence: 0.84,
        blobs: [
          { x: 0.39, y: 0.37, rx: 0.014, ry: 0.014, confidence: 0.87 },
          { x: 0.52, y: 0.35, rx: 0.012, ry: 0.012, confidence: 0.85 },
          { x: 0.34, y: 0.48, rx: 0.013, ry: 0.013, confidence: 0.82 },
          { x: 0.27, y: 0.55, rx: 0.015, ry: 0.015, confidence: 0.84 },
          { x: 0.43, y: 0.68, rx: 0.013, ry: 0.013, confidence: 0.81 },
          { x: 0.61, y: 0.64, rx: 0.012, ry: 0.012, confidence: 0.83 },
          { x: 0.65, y: 0.33, rx: 0.014, ry: 0.014, confidence: 0.86 },
          { x: 0.22, y: 0.45, rx: 0.013, ry: 0.013, confidence: 0.80 },
          { x: 0.47, y: 0.73, rx: 0.014, ry: 0.014, confidence: 0.85 },
        ],
      },
      HE: {
        code: 'HE',
        detected: true,
        count: 5,
        areaPercent: 0.92,
        meanConfidence: 0.88,
        blobs: [
          { x: 0.29, y: 0.43, rx: 0.025, ry: 0.021, confidence: 0.91 },
          { x: 0.24, y: 0.62, rx: 0.036, ry: 0.022, confidence: 0.89 },
          { x: 0.50, y: 0.74, rx: 0.026, ry: 0.023, confidence: 0.87 },
          { x: 0.67, y: 0.39, rx: 0.028, ry: 0.020, confidence: 0.88 },
          { x: 0.65, y: 0.78, rx: 0.024, ry: 0.028, confidence: 0.85 },
        ],
      },
      EX: {
        code: 'EX',
        detected: true,
        count: 7,
        areaPercent: 1.68,
        meanConfidence: 0.92,
        blobs: [
          { x: 0.43, y: 0.39, rx: 0.030, ry: 0.020, confidence: 0.95 },
          { x: 0.49, y: 0.39, rx: 0.032, ry: 0.018, confidence: 0.93 },
          { x: 0.56, y: 0.43, rx: 0.026, ry: 0.026, confidence: 0.94 },
          { x: 0.57, y: 0.54, rx: 0.024, ry: 0.032, confidence: 0.92 },
          { x: 0.54, y: 0.62, rx: 0.028, ry: 0.022, confidence: 0.91 },
          { x: 0.47, y: 0.65, rx: 0.035, ry: 0.020, confidence: 0.93 },
          { x: 0.36, y: 0.54, rx: 0.022, ry: 0.034, confidence: 0.89 },
        ],
      },
      CWS: { code: 'CWS', detected: false, count: 0, areaPercent: 0.0, meanConfidence: 0.0, blobs: [] },
    },
    demoGradCam: [
      { x: 0.48, y: 0.40, sigma: 0.14, intensity: 0.94, anatomicalLabel: 'Superior Perimacular Exudate Ring' },
      { x: 0.54, y: 0.60, sigma: 0.13, intensity: 0.82, anatomicalLabel: 'Inferotemporal Exudate Cluster' },
      { x: 0.27, y: 0.52, sigma: 0.15, intensity: 0.68, anatomicalLabel: 'Temporal Hemorrhage & Microaneurysms' },
    ],
    demoShap: [
      { feature: 'Perimacular Hard Exudate Ring', region: 'Central Macula', contribution: 0.58 },
      { feature: 'Dot-Blot Hemorrhage Clusters', region: 'Temporal Retina', contribution: 0.36 },
      { feature: 'Microaneurysm Density', region: 'Superior/Inferior Arcades', contribution: 0.24 },
      { feature: 'Cotton-Wool Spot Absence', region: 'Nerve Fiber Layer', contribution: -0.11 },
      { feature: 'Disc Margin Vessel Calibre', region: 'Optic Disc', contribution: 0.07 },
    ],
  },
  {
    id: 'sample-severe',
    label: 'Severe NPDR Sample',
    subtitle: 'Four-quadrant blot hemorrhages, exudate clusters & cotton-wool spots',
    imageUrl: severeSampleImg,
    filename: 'fgadr_demo_severe_3.jpg',
    expectedQualityHint: 'Good Quality',
    demoStage: 3,
    demoProbabilities: [0.0, 0.02, 0.14, 0.72, 0.12],
    demoConfidence: 0.72,
    demoEntropy: 0.86,
    demoLesions: {
      MA: {
        code: 'MA',
        detected: true,
        count: 6,
        areaPercent: 0.26,
        meanConfidence: 0.81,
        blobs: [
          { x: 0.14, y: 0.49, rx: 0.014, ry: 0.014, confidence: 0.83 },
          { x: 0.48, y: 0.48, rx: 0.013, ry: 0.013, confidence: 0.80 },
          { x: 0.61, y: 0.54, rx: 0.014, ry: 0.014, confidence: 0.82 },
          { x: 0.19, y: 0.35, rx: 0.013, ry: 0.013, confidence: 0.79 },
          { x: 0.77, y: 0.65, rx: 0.014, ry: 0.014, confidence: 0.81 },
          { x: 0.53, y: 0.79, rx: 0.013, ry: 0.013, confidence: 0.80 },
        ],
      },
      HE: {
        code: 'HE',
        detected: true,
        count: 8,
        areaPercent: 2.84,
        meanConfidence: 0.91,
        blobs: [
          { x: 0.22, y: 0.36, rx: 0.032, ry: 0.040, confidence: 0.93 },
          { x: 0.43, y: 0.23, rx: 0.036, ry: 0.032, confidence: 0.92 },
          { x: 0.12, y: 0.58, rx: 0.040, ry: 0.032, confidence: 0.91 },
          { x: 0.51, y: 0.64, rx: 0.044, ry: 0.028, confidence: 0.94 },
          { x: 0.41, y: 0.82, rx: 0.034, ry: 0.042, confidence: 0.90 },
          { x: 0.72, y: 0.76, rx: 0.032, ry: 0.030, confidence: 0.89 },
          { x: 0.74, y: 0.20, rx: 0.036, ry: 0.026, confidence: 0.88 },
          { x: 0.19, y: 0.70, rx: 0.028, ry: 0.028, confidence: 0.87 },
        ],
      },
      EX: {
        code: 'EX',
        detected: true,
        count: 6,
        areaPercent: 1.94,
        meanConfidence: 0.90,
        blobs: [
          { x: 0.71, y: 0.38, rx: 0.030, ry: 0.028, confidence: 0.93 },
          { x: 0.79, y: 0.42, rx: 0.032, ry: 0.024, confidence: 0.92 },
          { x: 0.85, y: 0.51, rx: 0.026, ry: 0.036, confidence: 0.90 },
          { x: 0.75, y: 0.64, rx: 0.034, ry: 0.026, confidence: 0.91 },
          { x: 0.70, y: 0.68, rx: 0.028, ry: 0.024, confidence: 0.89 },
          { x: 0.39, y: 0.69, rx: 0.026, ry: 0.024, confidence: 0.86 },
        ],
      },
      CWS: {
        code: 'CWS',
        detected: true,
        count: 2,
        areaPercent: 1.15,
        meanConfidence: 0.89,
        blobs: [
          { x: 0.74, y: 0.24, rx: 0.044, ry: 0.036, confidence: 0.90 },
          { x: 0.69, y: 0.31, rx: 0.046, ry: 0.042, confidence: 0.88 },
        ],
      },
    },
    demoGradCam: [
      { x: 0.71, y: 0.29, sigma: 0.16, intensity: 0.95, anatomicalLabel: 'Superior Vascular Arcade Cotton-Wool Infarcts' },
      { x: 0.77, y: 0.51, sigma: 0.17, intensity: 0.88, anatomicalLabel: 'Temporal Hard Exudate Deposits' },
      { x: 0.48, y: 0.66, sigma: 0.16, intensity: 0.81, anatomicalLabel: 'Inferior Quadrant Blot Hemorrhages' },
      { x: 0.20, y: 0.48, sigma: 0.15, intensity: 0.73, anatomicalLabel: 'Nasal Quadrant Hemorrhagic Foci' },
    ],
    demoShap: [
      { feature: 'Multi-Quadrant Blot Hemorrhages', region: 'All Four Quadrants', contribution: 0.64 },
      { feature: 'Cotton-Wool Spot Ischemia', region: 'Superotemporal Arcade', contribution: 0.47 },
      { feature: 'Confluent Hard Exudate Plaques', region: 'Temporal Macula', contribution: 0.35 },
      { feature: 'Microaneurysm Spread', region: 'Nasal & Temporal', contribution: 0.19 },
      { feature: 'Neovascular Frond Absence', region: 'Optic Disc', contribution: -0.18 },
    ],
  },
  {
    id: 'sample-poor',
    label: 'Poor-Quality Fundus (Rejected)',
    subtitle: 'Severe blur, uneven illumination shadow & lens haze',
    imageUrl: poorQualitySampleImg,
    filename: 'eyepacs_demo_ungradable.jpg',
    expectedQualityHint: 'Poor Quality',
    demoStage: null,
    demoProbabilities: [0.0, 0.0, 0.0, 0.0, 0.0],
    demoConfidence: null,
    demoEntropy: null,
    demoLesions: {
      MA: { code: 'MA', detected: false, count: 0, areaPercent: 0, meanConfidence: 0, blobs: [] },
      HE: { code: 'HE', detected: false, count: 0, areaPercent: 0, meanConfidence: 0, blobs: [] },
      EX: { code: 'EX', detected: false, count: 0, areaPercent: 0, meanConfidence: 0, blobs: [] },
      CWS: { code: 'CWS', detected: false, count: 0, areaPercent: 0, meanConfidence: 0, blobs: [] },
    },
    demoGradCam: [],
    demoShap: [],
  },
];

export const DATASET_SPECS: DatasetSpec[] = [
  {
    id: 'aptos-2019',
    name: 'APTOS 2019 Blindness Detection',
    role: 'Primary DR Grading',
    totalImages: '3,662 training + 1,928 test fundus images',
    labelGranularity: 'Image-level 5-stage DR severity grade (0–4)',
    lesionAnnotations: ['None (image-level DR grade only)'],
    formatAndNotes: 'Variable camera resolutions (PNG), diverse clinical lighting across Aravind Eye Hospital clinics; heavy class imbalance toward Class 0 and Class 2.',
    separationRule: 'Used exclusively for 5-stage classification training/validation; never fabricated as pixel-level lesion ground truth.',
  },
  {
    id: 'fgadr',
    name: 'FGADR (Fine-Grained Annotated DR)',
    role: 'Lesion-Aware Training & Validation',
    totalImages: '1,842 pixel-annotated fundus images',
    labelGranularity: '5-stage DR grade + pixel-level segmentation masks',
    lesionAnnotations: ['MA (Microaneurysms)', 'HE (Hemorrhages)', 'EX (Hard Exudates)', 'CWS (Cotton-Wool Spots)', 'IRMA / NV'],
    formatAndNotes: 'High-resolution standardized 1280×1280 images with ophthalmologist-verified lesion masks.',
    separationRule: 'Lesion segmentation masks train/evaluate the U-Net decoder independently from APTOS classification weights.',
  },
  {
    id: 'idrid',
    name: 'IDRiD (Indian Diabetic Retinopathy Image Dataset)',
    role: 'Lesion-Aware Training & Validation',
    totalImages: '81 pixel-segmented + 516 DR grading images',
    labelGranularity: 'Pixel-level lesion masks + DR & DME grades',
    lesionAnnotations: ['MA (Microaneurysms)', 'HE (Hemorrhages)', 'EX (Hard Exudates)', 'SE (Soft Exudates / CWS)', 'Optic Disc'],
    formatAndNotes: '4288×2848 Kowa VX-10α camera captures (JPG/TIF); benchmark standard for Dice & IoU lesion evaluation.',
    separationRule: 'Grading split (516 images) kept separate from segmentation split (81 images) during cross-dataset testing.',
  },
  {
    id: 'maples-dr',
    name: 'MAPLES-DR',
    role: 'Lesion-Aware Training & Validation',
    totalImages: '198 MESSIDOR-derived fundus images',
    labelGranularity: 'Pixel-level multi-lesion & anatomical biomarker masks',
    lesionAnnotations: ['MA (Microaneurysms)', 'HE (Hemorrhages)', 'EX (Hard Exudates)', 'CWS (Cotton-Wool Spots)', 'Vessels & Optic Cup/Disc'],
    formatAndNotes: 'Enriches MESSIDOR images with detailed biomarker masks for explainability alignment and lesion overlap validation.',
    separationRule: 'Used for lesion localization validation and Grad-CAM spatial alignment benchmarking.',
  },
  {
    id: 'eyepacs',
    name: 'EyePACS / Kaggle DR',
    role: 'External Testing',
    totalImages: '35,126 train + 53,576 test fundus images',
    labelGranularity: 'Image-level 5-stage DR severity grade (0–4)',
    lesionAnnotations: ['None (image-level DR grade only)'],
    formatAndNotes: 'Multi-site primary-care cameras with real-world artifacts (blur, underexposure, lens dust, clipped FOV); tests domain shift and quality-gate robustness.',
    separationRule: 'Held-out external generalization & image-quality rejection benchmark; zero overlap with training folds.',
  },
];

// Illustrative verification test vectors strictly to verify metric formulas (QWK, AUC, Sensitivity, Specificity, ECE)
// Clearly labeled in UI as mathematical formula verification inputs, NOT claimed model results.
export const VERIFICATION_EVAL_RECORDS: EvaluationRecord[] = [
  { id: 'vec-01', yTrue: 0, yPred: 0, probs: [0.92, 0.05, 0.02, 0.01, 0.00] },
  { id: 'vec-02', yTrue: 0, yPred: 0, probs: [0.88, 0.08, 0.03, 0.01, 0.00] },
  { id: 'vec-03', yTrue: 0, yPred: 1, probs: [0.42, 0.49, 0.07, 0.02, 0.00] },
  { id: 'vec-04', yTrue: 0, yPred: 0, probs: [0.94, 0.04, 0.02, 0.00, 0.00] },
  { id: 'vec-05', yTrue: 1, yPred: 1, probs: [0.14, 0.72, 0.11, 0.02, 0.01] },
  { id: 'vec-06', yTrue: 1, yPred: 1, probs: [0.18, 0.65, 0.14, 0.02, 0.01] },
  { id: 'vec-07', yTrue: 1, yPred: 2, probs: [0.06, 0.38, 0.47, 0.08, 0.01] },
  { id: 'vec-08', yTrue: 2, yPred: 2, probs: [0.03, 0.12, 0.74, 0.09, 0.02] },
  { id: 'vec-09', yTrue: 2, yPred: 2, probs: [0.02, 0.09, 0.79, 0.08, 0.02] },
  { id: 'vec-10', yTrue: 2, yPred: 1, probs: [0.08, 0.48, 0.39, 0.04, 0.01] },
  { id: 'vec-11', yTrue: 2, yPred: 2, probs: [0.01, 0.07, 0.76, 0.14, 0.02] },
  { id: 'vec-12', yTrue: 3, yPred: 3, probs: [0.00, 0.02, 0.16, 0.71, 0.11] },
  { id: 'vec-13', yTrue: 3, yPred: 3, probs: [0.00, 0.01, 0.12, 0.75, 0.12] },
  { id: 'vec-14', yTrue: 3, yPred: 2, probs: [0.01, 0.04, 0.49, 0.42, 0.04] },
  { id: 'vec-15', yTrue: 4, yPred: 4, probs: [0.00, 0.01, 0.04, 0.17, 0.78] },
  { id: 'vec-16', yTrue: 4, yPred: 4, probs: [0.00, 0.00, 0.02, 0.14, 0.84] },
  { id: 'vec-17', yTrue: 4, yPred: 3, probs: [0.00, 0.01, 0.06, 0.51, 0.42] },
  { id: 'vec-18', yTrue: 0, yPred: 0, probs: [0.95, 0.03, 0.01, 0.01, 0.00] },
  { id: 'vec-19', yTrue: 2, yPred: 3, probs: [0.01, 0.05, 0.41, 0.48, 0.05] },
  { id: 'vec-20', yTrue: 1, yPred: 0, probs: [0.53, 0.41, 0.05, 0.01, 0.00] },
];

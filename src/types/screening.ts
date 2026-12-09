export type DRStageIndex = 0 | 1 | 2 | 3 | 4;

export interface DRStageDefinition {
  stage: DRStageIndex;
  shortName: string;
  clinicalName: string;
  description: string;
  referralUrgency: 'routine' | 'monitor' | 'prompt' | 'urgent';
  colorHex: string;
}

export type LesionCode = 'MA' | 'HE' | 'EX' | 'CWS';

export interface LesionDefinition {
  code: LesionCode;
  name: string;
  description: string;
  colorHex: string;
  rgbaOverlay: string;
}

export type QualityVerdict = 'Good Quality' | 'Acceptable Quality' | 'Poor Quality';

export interface QualityMetrics {
  verdict: QualityVerdict;
  blurScore: number; // Laplacian variance
  blurStatus: 'Sharp' | 'Mild Blur' | 'Severe Blur';
  meanLuminance: number; // 0-255
  underexposedRatio: number; // 0-1
  overexposedRatio: number; // 0-1
  illuminationUniformity: number; // 0-1
  fovCoverageRatio: number; // 0-1
  isIncompleteFov: boolean;
  issues: string[];
  guidance: string;
  canProceedAutomatically: boolean;
  width: number;
  height: number;
}

export interface PreprocessingOptions {
  targetSize: 224 | 512;
  claheClipLimit: number;
  claheGridSize: 8 | 16;
  channelMode: 'green-clahe' | 'rgb-clahe';
}

export interface PreprocessingOutputs {
  croppedDataUrl: string;
  claheDataUrl: string;
  normalizedDataUrl: string;
  augmentedRotationDataUrl: string;
  augmentedFlipDataUrl: string;
  roiBounds: { x: number; y: number; width: number; height: number };
  originalSize: { width: number; height: number };
  processedSize: { width: number; height: number };
  channelMeans: [number, number, number];
  channelStds: [number, number, number];
}

export type ClassifierArchitecture = 'EfficientNet-B1' | 'ViT-B/16' | 'ResNet50';
export type LossFunctionType = 'Focal Loss' | 'Cross-Entropy';

export interface ClassificationResult {
  mode: 'demonstration' | 'external-api';
  clinicallyValid: boolean;
  modelConnected: boolean;
  architecture: ClassifierArchitecture;
  lossFunction: LossFunctionType;
  predictedStage: DRStageIndex | null;
  confidence: number | null;
  entropy: number | null;
  probabilities: number[]; // Length 5 for classes 0..4
  uncertaintyWarning: string | null;
  statusMessage: string;
}

export interface LesionBlob {
  x: number; // Normalized 0..1 relative to cropped square ROI
  y: number; // Normalized 0..1
  rx: number; // Normalized radius x
  ry: number; // Normalized radius y
  confidence: number;
}

export interface LesionSegmentationItem {
  code: LesionCode;
  detected: boolean;
  count: number;
  areaPercent: number;
  meanConfidence: number;
  blobs: LesionBlob[];
}

export interface LesionSegmentationResult {
  mode: 'demonstration' | 'external-api';
  clinicallyValid: boolean;
  modelConnected: boolean;
  architecture: string;
  lesions: Record<LesionCode, LesionSegmentationItem>;
  summaryNote: string;
}

export interface GradCamHotspot {
  x: number; // Normalized 0..1
  y: number; // Normalized 0..1
  sigma: number; // Normalized radius
  intensity: number; // 0..1
  anatomicalLabel: string;
}

export interface ShapFeatureAttribution {
  feature: string;
  region: string;
  contribution: number; // -1 to +1
}

export interface ExplainabilityResult {
  mode: 'demonstration' | 'external-api';
  modelConnected: boolean;
  gradCamHotspots: GradCamHotspot[];
  shapAttributions: ShapFeatureAttribution[];
  scientificNote: string;
}

export interface ReferralAssessment {
  level: 'Urgent Ophthalmological Review' | 'Prompt Ophthalmologist Referral' | 'Routine Monitoring' | 'Recapture Required — Poor Image Quality' | 'Pending Model Connection';
  severityTone: 'crimson' | 'amber' | 'emerald' | 'slate';
  recommendation: string;
  disclaimer: string;
  isUncertainOrAbnormal: boolean;
}

export interface ScreeningSession {
  id: string;
  timestamp: string;
  imageName: string;
  fileSizeBytes: number;
  fileType: string;
  sourceType: 'upload' | 'sample';
  sampleId?: string;
  originalDataUrl: string;
  quality: QualityMetrics | null;
  preprocessing: PreprocessingOutputs | null;
  classification: ClassificationResult | null;
  lesions: LesionSegmentationResult | null;
  explainability: ExplainabilityResult | null;
  referral: ReferralAssessment | null;
  qualityOverrideAccepted: boolean;
}

export type WorkflowStageId =
  | 'overview'
  | 'upload'
  | 'quality'
  | 'classification'
  | 'lesions'
  | 'explainability'
  | 'report'
  | 'evaluation';

export interface DatasetSpec {
  id: string;
  name: string;
  role: 'Primary DR Grading' | 'Lesion-Aware Training & Validation' | 'External Testing';
  totalImages: string;
  labelGranularity: string;
  lesionAnnotations: string[];
  formatAndNotes: string;
  separationRule: string;
}

export interface EvaluationRecord {
  id: string;
  yTrue: DRStageIndex;
  yPred: DRStageIndex;
  probs: [number, number, number, number, number];
}

export interface ClassMetricRow {
  stage: DRStageIndex;
  name: string;
  support: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision: number;
  recall: number;
  sensitivity: number;
  specificity: number;
  f1: number;
  auc: number;
}

export interface CalibrationBin {
  binLabel: string;
  midpoint: number;
  avgConfidence: number;
  empiricalAccuracy: number;
  count: number;
}

export interface EvaluationSummary {
  sampleCount: number;
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  meanSensitivity: number;
  meanSpecificity: number;
  macroAuc: number;
  qwk: number;
  ece: number;
  confusionMatrix: number[][];
  perClass: ClassMetricRow[];
  calibrationBins: CalibrationBin[];
}

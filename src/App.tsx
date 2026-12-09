import { useState } from 'react';
import { ClassificationSection } from './components/ClassificationSection';
import { EvaluationAndDatasetsSection } from './components/EvaluationAndDatasetsSection';
import { ExplainableAISection } from './components/ExplainableAISection';
import { LesionDetectionSection } from './components/LesionDetectionSection';
import { OverviewSection } from './components/OverviewSection';
import { QualityAndPreprocessingSection } from './components/QualityAndPreprocessingSection';
import { ScreeningReportSection } from './components/ScreeningReportSection';
import { UploadSection } from './components/UploadSection';
import { WorkflowStepper } from './components/WorkflowStepper';
import { DEMO_SAMPLE_CASES, DR_STAGES } from './data/samplesAndDatasets';
import type {
  ClassificationResult,
  ClassifierArchitecture,
  ExplainabilityResult,
  LesionCode,
  LesionSegmentationItem,
  LesionSegmentationResult,
  LossFunctionType,
  PreprocessingOptions,
  QualityMetrics,
  ReferralAssessment,
  ScreeningSession,
  WorkflowStageId,
} from './types/screening';
import {
  assessRetinalImageQuality,
  preprocessRetinalImage,
} from './utils/imageProcessing';

const EMPTY_LESIONS: Record<LesionCode, LesionSegmentationItem> = {
  MA: { code: 'MA', detected: false, count: 0, areaPercent: 0, meanConfidence: 0, blobs: [] },
  HE: { code: 'HE', detected: false, count: 0, areaPercent: 0, meanConfidence: 0, blobs: [] },
  EX: { code: 'EX', detected: false, count: 0, areaPercent: 0, meanConfidence: 0, blobs: [] },
  CWS: { code: 'CWS', detected: false, count: 0, areaPercent: 0, meanConfidence: 0, blobs: [] },
};

function buildReferralAssessment(
  quality: QualityMetrics,
  classification: ClassificationResult | null,
  overrideAccepted: boolean
): ReferralAssessment {
  const disclaimer =
    'Important: This is an AI-assisted screening-support prototype and NOT an autonomous medical diagnostic system. Always refer abnormal, uncertain, or poor-quality cases for professional ophthalmological review.';

  if (quality.verdict === 'Poor Quality' && !overrideAccepted) {
    return {
      level: 'Recapture Required — Poor Image Quality',
      severityTone: 'crimson',
      recommendation:
        'Image quality failed the automated retinal quality gate (blur, exposure, or field-of-view deficiency). Recapture the fundus photograph or refer for slit-lamp / dilated ophthalmic examination.',
      disclaimer,
      isUncertainOrAbnormal: true,
    };
  }

  if (!classification || classification.predictedStage === null) {
    return {
      level: 'Pending Model Connection',
      severityTone: 'slate',
      recommendation:
        'Image quality and CLAHE preprocessing completed on the uploaded scan. Connect a trained PyTorch FastAPI inference endpoint to obtain real DR severity grading and automated clinical referral routing.',
      disclaimer,
      isUncertainOrAbnormal: true,
    };
  }

  const stage = classification.predictedStage;
  const conf = classification.confidence ?? 0;
  const isLowConf = conf < 0.72 || Boolean(classification.uncertaintyWarning);

  if (stage >= 3) {
    return {
      level: 'Urgent Ophthalmological Review',
      severityTone: 'crimson',
      recommendation: `Findings correspond to ${DR_STAGES[stage].shortName}. Urgent referral to a retina specialist / ophthalmologist is recommended for dilated fundus examination and potential intervention.`,
      disclaimer,
      isUncertainOrAbnormal: true,
    };
  }

  if (stage === 2 || isLowConf) {
    return {
      level: 'Prompt Ophthalmologist Referral',
      severityTone: 'amber',
      recommendation: isLowConf
        ? `Prediction confidence (${(conf * 100).toFixed(1)}%) or class entropy indicates diagnostic uncertainty. Professional ophthalmological review is recommended.`
        : `Findings correspond to ${DR_STAGES[stage].shortName}. Schedule prompt ophthalmological evaluation and macular assessment.`,
      disclaimer,
      isUncertainOrAbnormal: true,
    };
  }

  if (stage === 1) {
    return {
      level: 'Prompt Ophthalmologist Referral',
      severityTone: 'amber',
      recommendation:
        'Early microvascular signs (Mild NPDR) noted in demonstration output. Recommend ophthalmologist verification and shortened diabetic retinal follow-up interval.',
      disclaimer,
      isUncertainOrAbnormal: true,
    };
  }

  return {
    level: 'Routine Monitoring',
    severityTone: 'emerald',
    recommendation:
      'No diabetic retinopathy lesions identified in this demonstration output. Continue standard annual diabetic retinal screening as advised by a clinician.',
    disclaimer,
    isUncertainOrAbnormal: false,
  };
}

export default function App() {
  const [activeSection, setActiveSection] = useState<WorkflowStageId>('overview');

  // Selected image state prior to / during screening
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const [selectedImageName, setSelectedImageName] = useState<string>('');
  const [selectedFileSize, setSelectedFileSize] = useState<number>(0);
  const [selectedFileType, setSelectedFileType] = useState<string>('image/jpeg');
  const [sourceType, setSourceType] = useState<'upload' | 'sample'>('sample');
  const [selectedSampleId, setSelectedSampleId] = useState<string | undefined>(undefined);

  // Modular pipeline configuration
  const [architecture, setArchitecture] = useState<ClassifierArchitecture>('EfficientNet-B1');
  const [lossFunction, setLossFunction] = useState<LossFunctionType>('Focal Loss');
  const [externalApiUrl, setExternalApiUrl] = useState<string>('');
  const [preprocessingOptions, setPreprocessingOptions] = useState<PreprocessingOptions>({
    targetSize: 512,
    claheClipLimit: 2.0,
    claheGridSize: 8,
    channelMode: 'green-clahe',
  });

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [session, setSession] = useState<ScreeningSession | null>(null);

  const runFullPipeline = async (params: {
    dataUrl: string;
    name: string;
    size: number;
    type: string;
    srcType: 'upload' | 'sample';
    sampleId?: string;
    arch: ClassifierArchitecture;
    loss: LossFunctionType;
    prepOpts: PreprocessingOptions;
    overrideQuality?: boolean;
  }) => {
    setIsAnalyzing(true);
    try {
      const quality = await assessRetinalImageQuality(params.dataUrl);
      const preprocessing = await preprocessRetinalImage(params.dataUrl, params.prepOpts);
      const overrideAccepted = Boolean(params.overrideQuality);
      const canRunModelStages =
        quality.verdict !== 'Poor Quality' || overrideAccepted;

      let classification: ClassificationResult | null = null;
      let lesions: LesionSegmentationResult | null = null;
      let explainability: ExplainabilityResult | null = null;

      if (canRunModelStages) {
        const cleanApi = externalApiUrl.trim();
        const sampleCase =
          params.srcType === 'sample'
            ? DEMO_SAMPLE_CASES.find((s) => s.id === params.sampleId)
            : undefined;

        if (cleanApi) {
          // Attempt real REST calls through Express API proxy to user's Python FastAPI server
          try {
            const [clsRes, segRes, xaiRes] = await Promise.all([
              fetch('/api/screening/classify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  externalApiUrl: cleanApi,
                  architecture: params.arch,
                  lossFunction: params.loss,
                  imageBase64: preprocessing.claheDataUrl,
                }),
              }),
              fetch('/api/screening/segment-lesions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  externalApiUrl: cleanApi,
                  imageBase64: preprocessing.claheDataUrl,
                }),
              }),
              fetch('/api/screening/explain', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  externalApiUrl: cleanApi,
                  architecture: params.arch,
                  imageBase64: preprocessing.claheDataUrl,
                }),
              }),
            ]);

            if (clsRes.ok && segRes.ok && xaiRes.ok) {
              const clsJson = await clsRes.json();
              const segJson = await segRes.json();
              const xaiJson = await xaiRes.json();
              if (clsJson.modelConnected) {
                classification = {
                  mode: 'external-api',
                  clinicallyValid: Boolean(clsJson.clinicallyValid ?? true),
                  modelConnected: true,
                  architecture: params.arch,
                  lossFunction: params.loss,
                  predictedStage: clsJson.predictedStage ?? null,
                  confidence: clsJson.confidence ?? null,
                  entropy: clsJson.entropy ?? null,
                  probabilities: clsJson.probabilities ?? [0, 0, 0, 0, 0],
                  uncertaintyWarning: clsJson.uncertaintyWarning ?? null,
                  statusMessage: 'Live prediction returned from connected external Python API.',
                };
                lesions = {
                  mode: 'external-api',
                  clinicallyValid: true,
                  modelConnected: true,
                  architecture: 'U-Net (Connected)',
                  lesions: segJson.lesions ?? EMPTY_LESIONS,
                  summaryNote: 'Live U-Net lesion masks returned from connected Python API.',
                };
                explainability = {
                  mode: 'external-api',
                  modelConnected: true,
                  gradCamHotspots: xaiJson.gradCamHotspots ?? [],
                  shapAttributions: xaiJson.shapAttributions ?? [],
                  scientificNote:
                    'Grad-CAM highlights regions influencing the classifier; U-Net segments lesions.',
                };
              }
            }
          } catch {
            // Fall through cleanly to honest disconnected / demo state below
          }
        }

        if (!classification) {
          // Notify Express endpoint so REST contract remains clean & inspectable
          fetch('/api/screening/classify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sampleId: params.sampleId,
              architecture: params.arch,
              lossFunction: params.loss,
              qualityVerdict: quality.verdict,
            }),
          }).catch(() => {});

          if (sampleCase && sampleCase.demoStage !== null) {
            const conf = sampleCase.demoConfidence ?? 0;
            const ent = sampleCase.demoEntropy ?? 0;
            classification = {
              mode: 'demonstration',
              clinicallyValid: false,
              modelConnected: false,
              architecture: params.arch,
              lossFunction: params.loss,
              predictedStage: sampleCase.demoStage,
              confidence: conf,
              entropy: ent,
              probabilities: sampleCase.demoProbabilities,
              uncertaintyWarning:
                conf < 0.78
                  ? `Moderate prediction entropy (${ent.toFixed(2)}). Professional ophthalmological confirmation advised.`
                  : null,
              statusMessage:
                'Showing pre-annotated demonstration case outputs. No live trained PyTorch classifier is connected; demonstration results are not clinically valid.',
            };
            lesions = {
              mode: 'demonstration',
              clinicallyValid: false,
              modelConnected: false,
              architecture: 'U-Net (Demonstration Sample Overlay)',
              lesions: sampleCase.demoLesions,
              summaryNote:
                'Displaying curated demonstration lesion masks aligned to this sample case. Connect a trained U-Net PyTorch model for real segmentation inference.',
            };
            explainability = {
              mode: 'demonstration',
              modelConnected: false,
              gradCamHotspots: sampleCase.demoGradCam,
              shapAttributions: sampleCase.demoShap,
              scientificNote:
                'Grad-CAM highlights regions influencing classification; U-Net identifies specific lesion categories.',
            };
          } else {
            // Custom user upload with NO connected PyTorch model: NEVER invent random predictions!
            classification = {
              mode: 'demonstration',
              clinicallyValid: false,
              modelConnected: false,
              architecture: params.arch,
              lossFunction: params.loss,
              predictedStage: null,
              confidence: null,
              entropy: null,
              probabilities: [0, 0, 0, 0, 0],
              uncertaintyWarning:
                'Trained classification weights are not connected. Predictions are withheld rather than fabricated.',
              statusMessage:
                'Pixel-level quality assessment and CLAHE preprocessing ran on your uploaded image. Because no trained PyTorch classifier endpoint is connected, no fake DR stage prediction is generated. Connect your FastAPI server URL in the Upload section or select one of the 4 demonstration cases.',
            };
            lesions = {
              mode: 'demonstration',
              clinicallyValid: false,
              modelConnected: false,
              architecture: 'U-Net (Not Connected)',
              lesions: EMPTY_LESIONS,
              summaryNote:
                'No trained U-Net lesion segmentation weights are connected for this custom upload. Lesion masks are not fabricated.',
            };
            explainability = {
              mode: 'demonstration',
              modelConnected: false,
              gradCamHotspots: [],
              shapAttributions: [],
              scientificNote:
                'Trained model gradients are required to compute real Grad-CAM heatmaps for custom uploads.',
            };
          }
        }
      }

      const referral = buildReferralAssessment(
        quality,
        classification,
        overrideAccepted
      );

      setSession({
        id: `DR-${Date.now().toString().slice(-6)}`,
        timestamp: new Date().toISOString(),
        imageName: params.name,
        fileSizeBytes: params.size,
        fileType: params.type,
        sourceType: params.srcType,
        sampleId: params.sampleId,
        originalDataUrl: params.dataUrl,
        quality,
        preprocessing,
        classification,
        lesions,
        explainability,
        referral,
        qualityOverrideAccepted: overrideAccepted,
      });

      setActiveSection('quality');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectSampleAndRun = async (sampleId: string) => {
    const sample = DEMO_SAMPLE_CASES.find((s) => s.id === sampleId);
    if (!sample) return;
    setSelectedImageUrl(sample.imageUrl);
    setSelectedImageName(sample.filename);
    setSelectedFileSize(428000);
    setSelectedFileType('image/jpeg');
    setSourceType('sample');
    setSelectedSampleId(sample.id);

    await runFullPipeline({
      dataUrl: sample.imageUrl,
      name: sample.filename,
      size: 428000,
      type: 'image/jpeg',
      srcType: 'sample',
      sampleId: sample.id,
      arch: architecture,
      loss: lossFunction,
      prepOpts: preprocessingOptions,
    });
  };

  const handleUpdatePreprocessing = async (nextOpts: PreprocessingOptions) => {
    setPreprocessingOptions(nextOpts);
    if (!session) return;
    setIsReprocessing(true);
    try {
      const updatedPrep = await preprocessRetinalImage(
        session.originalDataUrl,
        nextOpts
      );
      setSession((prev) =>
        prev ? { ...prev, preprocessing: updatedPrep } : null
      );
    } finally {
      setIsReprocessing(false);
    }
  };

  const handleOverridePoorQuality = async () => {
    if (!session) return;
    await runFullPipeline({
      dataUrl: session.originalDataUrl,
      name: session.imageName,
      size: session.fileSizeBytes,
      type: session.fileType,
      srcType: session.sourceType,
      sampleId: session.sampleId,
      arch: architecture,
      loss: lossFunction,
      prepOpts: preprocessingOptions,
      overrideQuality: true,
    });
  };

  const handleChangeArchitecture = (arch: ClassifierArchitecture) => {
    setArchitecture(arch);
    if (session?.classification) {
      setSession((prev) =>
        prev && prev.classification
          ? {
              ...prev,
              classification: { ...prev.classification, architecture: arch },
            }
          : prev
      );
    }
  };

  const handleChangeLoss = (loss: LossFunctionType) => {
    setLossFunction(loss);
    if (session?.classification) {
      setSession((prev) =>
        prev && prev.classification
          ? {
              ...prev,
              classification: { ...prev.classification, lossFunction: loss },
            }
          : prev
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single Text Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            RetinaXAI
          </button>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                activeSection === 'overview'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('quality')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                activeSection === 'quality' || activeSection === 'classification'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Screening
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('lesions')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                activeSection === 'lesions' || activeSection === 'explainability'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Lesions & XAI
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('report')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                activeSection === 'report'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Report
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('evaluation')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                activeSection === 'evaluation'
                  ? 'text-sky-700 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Evaluation
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action Button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveSection('upload')}
              className="rounded-md bg-sky-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            >
              Upload Fundus
            </button>
          </div>
        </div>
      </header>

      {/* Interactive 8-Stage Pipeline Stepper */}
      <WorkflowStepper
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        session={session}
      />

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {activeSection === 'overview' && (
          <OverviewSection
            onNavigate={setActiveSection}
            onSelectSample={handleSelectSampleAndRun}
          />
        )}

        {activeSection === 'upload' && (
          <UploadSection
            selectedImageUrl={selectedImageUrl}
            selectedImageName={selectedImageName}
            selectedFileSize={selectedFileSize}
            selectedFileType={selectedFileType}
            sourceType={sourceType}
            selectedSampleId={selectedSampleId}
            isAnalyzing={isAnalyzing}
            architecture={architecture}
            lossFunction={lossFunction}
            externalApiUrl={externalApiUrl}
            onChangeArchitecture={handleChangeArchitecture}
            onChangeLoss={handleChangeLoss}
            onChangeExternalApiUrl={setExternalApiUrl}
            onImageSelected={(payload) => {
              setSelectedImageUrl(payload.dataUrl);
              setSelectedImageName(payload.name);
              setSelectedFileSize(payload.size);
              setSelectedFileType(payload.type);
              setSourceType(payload.sourceType);
              setSelectedSampleId(payload.sampleId);
            }}
            onRemoveImage={() => {
              setSelectedImageUrl(null);
              setSelectedImageName('');
              setSelectedFileSize(0);
              setSelectedSampleId(undefined);
              setSession(null);
            }}
            onStartAnalysis={() => {
              if (!selectedImageUrl) return;
              runFullPipeline({
                dataUrl: selectedImageUrl,
                name: selectedImageName,
                size: selectedFileSize,
                type: selectedFileType,
                srcType: sourceType,
                sampleId: selectedSampleId,
                arch: architecture,
                loss: lossFunction,
                prepOpts: preprocessingOptions,
              });
            }}
          />
        )}

        {activeSection === 'quality' && (
          <QualityAndPreprocessingSection
            session={session}
            preprocessingOptions={preprocessingOptions}
            isReprocessing={isReprocessing}
            onUpdatePreprocessing={handleUpdatePreprocessing}
            onOverridePoorQuality={handleOverridePoorQuality}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'classification' && (
          <ClassificationSection
            session={session}
            architecture={architecture}
            lossFunction={lossFunction}
            onChangeArchitecture={handleChangeArchitecture}
            onChangeLoss={handleChangeLoss}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'lesions' && (
          <LesionDetectionSection
            session={session}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'explainability' && (
          <ExplainableAISection
            session={session}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'report' && (
          <ScreeningReportSection
            session={session}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'evaluation' && <EvaluationAndDatasetsSection />}
      </main>

      {/* Clean Editorial Footer */}
      <footer className="no-print border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-slate-500 sm:px-6 lg:px-8">
          <p>
            Lesion-Aware Explainable AI for Diabetic Retinopathy Screening · Academic Research & Screening-Support Prototype
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              className="hover:text-slate-800"
            >
              Project Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('evaluation')}
              className="hover:text-slate-800"
            >
              Datasets & Validation
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

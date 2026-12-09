import { ArrowRight, Eye, Layers, ShieldAlert, Upload } from 'lucide-react';
import { DEMO_SAMPLE_CASES, DR_STAGES, LESION_DEFINITIONS } from '../data/samplesAndDatasets';
import type { LesionCode, WorkflowStageId } from '../types/screening';

interface OverviewSectionProps {
  onNavigate: (section: WorkflowStageId) => void;
  onSelectSample: (sampleId: string) => void;
}

const WORKFLOW_STAGES = [
  {
    step: '01',
    title: 'Fundus Image Acquisition',
    detail: 'Validated JPG, JPEG, or PNG retinal photograph upload with preview and metadata checks.',
    target: 'upload' as WorkflowStageId,
  },
  {
    step: '02',
    title: 'Image Quality Assessment',
    detail: 'Pixel-level Laplacian blur, luminance, over/underexposure, and field-of-view gating.',
    target: 'quality' as WorkflowStageId,
  },
  {
    step: '03',
    title: 'Retinal Preprocessing',
    detail: 'Circular ROI cropping, standardized resizing, green-channel CLAHE, and normalization.',
    target: 'quality' as WorkflowStageId,
  },
  {
    step: '04',
    title: '5-Stage DR Classification',
    detail: 'Modular ResNet50 / EfficientNet-B1 / ViT grading across Classes 0 to 4 with class probabilities.',
    target: 'classification' as WorkflowStageId,
  },
  {
    step: '05',
    title: 'U-Net Lesion Segmentation',
    detail: 'Separate masks for Microaneurysms (MA), Hemorrhages (HE), Hard Exudates (EX), and Cotton-Wool Spots (CWS).',
    target: 'lesions' as WorkflowStageId,
  },
  {
    step: '06',
    title: 'Explainable AI (Grad-CAM & SHAP)',
    detail: 'Class-discriminative saliency heatmaps juxtaposed against preprocessed retinal anatomy and lesion overlays.',
    target: 'explainability' as WorkflowStageId,
  },
  {
    step: '07',
    title: 'Confidence & Referral Gate',
    detail: 'Entropy-based uncertainty flagging and ophthalmological review recommendations for abnormal or poor-quality scans.',
    target: 'classification' as WorkflowStageId,
  },
  {
    step: '08',
    title: 'Final Screening Report',
    detail: 'Printable and downloadable multi-section summary combining original image, quality, grading, lesions, and XAI.',
    target: 'report' as WorkflowStageId,
  },
];

export function OverviewSection({
  onNavigate,
  onSelectSample,
}: OverviewSectionProps) {
  return (
    <div className="space-y-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-8">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-teal-700">
              <span>Ophthalmic Research Prototype</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>Interpretable Screening Pipeline</span>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl text-balance">
              Lesion-Aware Explainable AI for Diabetic Retinopathy Screening
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-600">
              Black-box severity predictions are insufficient for clinical trust. This screening prototype pairs five-stage diabetic retinopathy classification with automated retinal quality gating, CLAHE enhancement, pixel-level lesion segmentation, and Grad-CAM visual explanations.
            </p>
          </div>

          <div className="mt-8 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
              >
                <Upload className="h-4 w-4" />
                <span>Upload Fundus Image</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('evaluation')}
                className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <span>Evaluation & Datasets</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-start gap-2.5 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-600">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                <strong className="font-semibold text-slate-800">Research & Screening-Support Notice:</strong>{' '}
                This system is a non-autonomous academic prototype. Always recommend professional ophthalmological examination for abnormal, uncertain, or poor-quality images.
              </p>
            </div>
          </div>
        </div>

        {/* Right Sample Quick-Launch Preview */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Demonstration Fundus Cases
              </h2>
              <p className="text-xs text-slate-500">
                Click any case to inspect the complete 8-stage pipeline
              </p>
            </div>
            <Eye className="h-4 w-4 text-teal-700 shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-3 flex-1">
            {DEMO_SAMPLE_CASES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectSample(sample.id)}
                className="group flex flex-col overflow-hidden rounded-md border border-slate-200 bg-slate-50 text-left transition-colors hover:border-sky-400 hover:bg-white focus-visible:outline-2 focus-visible:outline-sky-600"
              >
                <div className="relative aspect-square w-full overflow-hidden bg-slate-950">
                  <img
                    src={sample.imageUrl}
                    alt={sample.label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-2.5">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {sample.label}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {sample.expectedQualityHint}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Core Taxonomy Strip: 5 DR Stages & 4 Lesion Types */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Five-Stage DR Classification Scale
            </h2>
            <span className="text-xs font-mono text-slate-500">Classes 0–4</span>
          </div>
          <div className="divide-y divide-slate-100">
            {DR_STAGES.map((stage) => (
              <div key={stage.stage} className="flex items-start gap-3 py-3 first:pt-1 last:pb-0">
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-xs font-semibold text-white tabular-nums"
                  style={{ backgroundColor: stage.colorHex }}
                >
                  {stage.stage}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{stage.shortName}</p>
                  <p className="text-xs leading-relaxed text-slate-600">{stage.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Four Segmented Retinal Lesion Categories
            </h2>
            <Layers className="h-4 w-4 text-teal-700" />
          </div>
          <div className="divide-y divide-slate-100">
            {(Object.keys(LESION_DEFINITIONS) as LesionCode[]).map((code) => {
              const lesion = LESION_DEFINITIONS[code];
              return (
                <div key={code} className="flex items-start gap-3 py-3.5 first:pt-1 last:pb-0">
                  <span
                    className="mt-1 h-3.5 w-3.5 shrink-0 rounded-sm border border-black/10"
                    style={{ backgroundColor: lesion.colorHex }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">{lesion.code}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-sm font-semibold text-slate-900">{lesion.name}</span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {lesion.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8-Stage Screening Methodology Grid */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              End-to-End Screening Methodology
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Eight sequential, inspectable stages separating image quality gating, preprocessing, classification, lesion localization, and XAI attribution.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="text-sm font-medium text-sky-700 hover:text-sky-900 hover:underline whitespace-nowrap shrink-0"
          >
            Begin Screening Workflow →
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STAGES.map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => onNavigate(item.target)}
              className="flex flex-col justify-between rounded-md border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-sky-300 hover:bg-white focus-visible:outline-2 focus-visible:outline-sky-600"
            >
              <div>
                <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                  Stage {item.step}
                </span>
                <h3 className="mt-1 font-display text-sm font-semibold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {item.detail}
                </p>
              </div>
              <span className="mt-3 text-xs font-medium text-sky-700">
                Open stage →
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

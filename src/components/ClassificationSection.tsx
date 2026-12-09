import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  Info,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { DR_STAGES } from '../data/samplesAndDatasets';
import type {
  ClassifierArchitecture,
  LossFunctionType,
  ScreeningSession,
  WorkflowStageId,
} from '../types/screening';

interface ClassificationSectionProps {
  session: ScreeningSession | null;
  architecture: ClassifierArchitecture;
  lossFunction: LossFunctionType;
  onChangeArchitecture: (arch: ClassifierArchitecture) => void;
  onChangeLoss: (loss: LossFunctionType) => void;
  onNavigate: (section: WorkflowStageId) => void;
}

export function ClassificationSection({
  session,
  architecture,
  lossFunction,
  onChangeArchitecture,
  onChangeLoss,
  onNavigate,
}: ClassificationSectionProps) {
  if (!session || !session.quality) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          No Screening Session Active
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Upload a fundus image or load a sample case to view 5-stage DR classification and referral assessment.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="mt-5 inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800"
        >
          <Upload className="h-4 w-4" />
          <span>Go to Image Upload</span>
        </button>
      </div>
    );
  }

  const blockedByQuality =
    session.quality.verdict === 'Poor Quality' && !session.qualityOverrideAccepted;

  if (blockedByQuality) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-8">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold text-red-950">
              DR Classification Halted — Poor Image Quality
            </h2>
            <p className="text-sm leading-relaxed text-red-900">
              Automatic DR severity grading is intentionally withheld because the uploaded image failed the retinal quality gate ({session.quality.issues.join('; ')}). Running a classifier on blurred, severely shadowed, or incomplete retinal scans creates unsafe false negatives.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="rounded-md bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800"
              >
                Upload Clearer Image
              </button>
              <button
                type="button"
                onClick={() => onNavigate('quality')}
                className="rounded-md border border-red-300 bg-white px-4 py-2 text-xs font-medium text-red-900 hover:bg-red-100"
              >
                Review Quality Metrics
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const cls = session.classification;
  const referral = session.referral;
  const stageDef =
    cls && cls.predictedStage !== null ? DR_STAGES[cls.predictedStage] : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            04 & 07. DR Severity Classification & Referral Assessment
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Five-stage diabetic retinopathy classification (Classes 0–4) paired with probability distribution, entropy uncertainty check, and clinical referral guidance.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('lesions')}
          className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
        >
          <span>Inspect Lesion Detection</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Mode / Integrity Banner */}
      {cls && !cls.modelConnected && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">
              {cls.mode === 'demonstration' && cls.predictedStage !== null
                ? 'Demonstration Mode — Not Clinically Valid Inference'
                : 'Trained Classification Model Not Connected'}
            </p>
            <p className="mt-0.5 text-amber-900">{cls.statusMessage}</p>
          </div>
        </div>
      )}

      {/* Architecture Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Cpu className="h-4 w-4 text-sky-700" />
          <span className="font-semibold text-slate-900">Modular Classifier Architecture:</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['EfficientNet-B1', 'ViT-B/16', 'ResNet50'] as ClassifierArchitecture[]).map(
              (arch) => (
                <button
                  key={arch}
                  type="button"
                  onClick={() => onChangeArchitecture(arch)}
                  className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    architecture === arch
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {arch}
                </button>
              )
            )}
          </div>
          <select
            value={lossFunction}
            onChange={(e) => onChangeLoss(e.target.value as LossFunctionType)}
            aria-label="Training Loss Function"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="Focal Loss">Focal Loss</option>
            <option value="Cross-Entropy">Cross-Entropy</option>
          </select>
        </div>
      </div>

      {/* Main Classification Output + Probability Chart */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Predicted Stage Summary */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-6">
          <div>
            <p className="text-xs font-medium text-slate-500">Predicted DR Severity Stage</p>
            {stageDef && cls ? (
              <div className="mt-3 space-y-3">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md font-mono text-lg font-bold text-white tabular-nums"
                    style={{ backgroundColor: stageDef.colorHex }}
                  >
                    {stageDef.stage}
                  </span>
                  <div>
                    <h3 className="font-display text-xl font-bold text-slate-900">
                      {stageDef.shortName}
                    </h3>
                    <p className="text-xs text-slate-500">{stageDef.clinicalName}</p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">
                  {stageDef.description}
                </p>
              </div>
            ) : (
              <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <p className="font-semibold text-slate-900">Awaiting Trained PyTorch Endpoint</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Real pixel preprocessing succeeded on your uploaded image, and no fabricated severity prediction was generated. Connect a trained EfficientNet-B1, ViT-B/16, or ResNet50 endpoint in the Upload tab to obtain real predictions on arbitrary custom images.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4">
            <div>
              <p className="text-xs text-slate-500">Top-Class Confidence</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {cls?.confidence !== null && cls?.confidence !== undefined
                  ? `${(cls.confidence * 100).toFixed(1)}%`
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Prediction Entropy</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {cls?.entropy !== null && cls?.entropy !== undefined
                  ? cls.entropy.toFixed(2)
                  : '—'}
              </p>
            </div>
          </div>

          {cls?.uncertaintyWarning && (
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{cls.uncertaintyWarning}</span>
            </div>
          )}
        </div>

        {/* 5-Class Probability Distribution Bar Chart */}
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6">
          <div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Class Probability Distribution (Classes 0–4)
              </h3>
              <p className="text-xs text-slate-500">
                Softmax probabilities across the five ICDR diabetic retinopathy stages
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500">
              {architecture} · {lossFunction}
            </span>
          </div>

          <div className="space-y-4">
            {DR_STAGES.map((stage) => {
              const prob = cls?.probabilities[stage.stage] ?? 0;
              const pct = prob * 100;
              const isPredicted = cls?.predictedStage === stage.stage;

              return (
                <div key={stage.stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-slate-700 tabular-nums">
                        Class {stage.stage}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          isPredicted ? 'text-slate-900 font-semibold' : 'text-slate-600'
                        }`}
                      >
                        {stage.shortName}
                      </span>
                      {isPredicted && (
                        <span className="text-[11px] font-semibold text-sky-700">
                          (Predicted)
                        </span>
                      )}
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {cls?.predictedStage !== null ? `${pct.toFixed(1)}%` : 'N/A'}
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded bg-slate-100">
                    <div
                      className="h-full rounded transition-all duration-300"
                      style={{
                        width: `${cls?.predictedStage !== null ? Math.max(pct, 1) : 0}%`,
                        backgroundColor: stage.colorHex,
                        opacity: isPredicted ? 1 : 0.45,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stage 7: Confidence & Referral Assessment */}
      {referral && (
        <div
          className={`rounded-lg border p-6 ${
            referral.severityTone === 'crimson'
              ? 'border-red-200 bg-red-50/60'
              : referral.severityTone === 'amber'
              ? 'border-amber-200 bg-amber-50/60'
              : referral.severityTone === 'emerald'
              ? 'border-emerald-200 bg-emerald-50/60'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Stage 07 · Confidence & Clinical Referral Assessment
              </p>
              <h3 className="font-display text-lg font-bold text-slate-900">
                {referral.level}
              </h3>
              <p className="text-sm leading-relaxed text-slate-700">
                {referral.recommendation}
              </p>
              <p className="pt-1 text-xs text-slate-500">{referral.disclaimer}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              View Full Screening Report
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

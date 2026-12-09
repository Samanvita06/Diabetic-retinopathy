import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Sliders,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  PreprocessingOptions,
  ScreeningSession,
  WorkflowStageId,
} from '../types/screening';

interface QualityAndPreprocessingSectionProps {
  session: ScreeningSession | null;
  preprocessingOptions: PreprocessingOptions;
  isReprocessing: boolean;
  onUpdatePreprocessing: (opts: PreprocessingOptions) => void;
  onOverridePoorQuality: () => void;
  onNavigate: (section: WorkflowStageId) => void;
}

export function QualityAndPreprocessingSection({
  session,
  preprocessingOptions,
  isReprocessing,
  onUpdatePreprocessing,
  onOverridePoorQuality,
  onNavigate,
}: QualityAndPreprocessingSectionProps) {
  const [splitPercent, setSplitPercent] = useState(50);

  if (!session || !session.quality) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          No Fundus Image Analyzed Yet
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Upload a retinal fundus image or select a demonstration case to compute pixel-level image quality metrics and CLAHE preprocessing.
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

  const q = session.quality;
  const prep = session.preprocessing;

  const verdictStyle =
    q.verdict === 'Good Quality'
      ? {
          box: 'border-emerald-200 bg-emerald-50/60 text-emerald-950',
          badge: 'text-emerald-700',
          icon: <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />,
        }
      : q.verdict === 'Acceptable Quality'
      ? {
          box: 'border-amber-200 bg-amber-50/60 text-amber-950',
          badge: 'text-amber-700',
          icon: <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />,
        }
      : {
          box: 'border-red-200 bg-red-50/70 text-red-950',
          badge: 'text-red-700',
          icon: <XCircle className="h-5 w-5 text-red-600 shrink-0" />,
        };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            02–03. Image Quality Assessment & Retinal Preprocessing
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Live pixel-level quality gating (blur, illumination, exposure, FOV) followed by ROI cropping, resizing, CLAHE contrast enhancement, and channel normalization.
          </p>
        </div>
        {q.verdict !== 'Poor Quality' || session.qualityOverrideAccepted ? (
          <button
            type="button"
            onClick={() => onNavigate('classification')}
            className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
          >
            <span>Proceed to DR Classification</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Quality Gate Verdict Banner */}
      <div className={`rounded-lg border p-5 ${verdictStyle.box}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {verdictStyle.icon}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-bold">
                  Quality Gate Result: <span className={verdictStyle.badge}>{q.verdict}</span>
                </h3>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono text-xs text-slate-700 tabular-nums">
                  {q.width} × {q.height} px
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed opacity-90">{q.guidance}</p>

              {q.issues.length > 0 && (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-xs">
                  {q.issues.map((issue, i) => (
                    <li key={i}>{issue}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {q.verdict === 'Poor Quality' && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="rounded-md bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 whitespace-nowrap"
              >
                Upload Better Image
              </button>
              {!session.qualityOverrideAccepted && (
                <button
                  type="button"
                  onClick={onOverridePoorQuality}
                  className="rounded-md border border-red-300 bg-white px-3.5 py-2 text-xs font-medium text-red-800 hover:bg-red-50 whitespace-nowrap"
                >
                  Inspect Pipeline Anyway (Research Only)
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 6 Quantitative Quality Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Sharpness (Laplacian)</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {q.blurScore.toFixed(1)}
          </p>
          <p className="mt-1 text-xs text-slate-600">{q.blurStatus}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Mean Luminance</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {q.meanLuminance.toFixed(1)}
            <span className="ml-1 text-xs font-normal text-slate-400">/255</span>
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {q.meanLuminance < 68 ? 'Too dark' : q.meanLuminance > 195 ? 'Overbright' : 'Balanced'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Underexposure</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {(q.underexposedRatio * 100).toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-600">Pixels &lt; 40 luma</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Overexposure</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {(q.overexposedRatio * 100).toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-600">Pixels &gt; 228 luma</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Quadrant Uniformity</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {(q.illuminationUniformity * 100).toFixed(0)}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {q.illuminationUniformity < 0.62 ? 'Shadowed' : 'Even lighting'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Retinal FOV Area</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {(q.fovCoverageRatio * 100).toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {q.isIncompleteFov ? 'Clipped / Incomplete' : 'Complete disc'}
          </p>
        </div>
      </div>

      {/* Preprocessing Lab */}
      {prep && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2.5">
              <Sliders className="h-4 w-4 text-teal-700" />
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Retinal Preprocessing & CLAHE Enhancement
                </h3>
                <p className="text-xs text-slate-500">
                  ROI bounding box ({prep.roiBounds.width}×{prep.roiBounds.height} px) → Resized ({prep.processedSize.width}×{prep.processedSize.height}) → CLAHE → Normalization
                </p>
              </div>
            </div>

            {/* Preprocessing Controls */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5">
                <span className="text-slate-600">Size:</span>
                <select
                  value={preprocessingOptions.targetSize}
                  onChange={(e) =>
                    onUpdatePreprocessing({
                      ...preprocessingOptions,
                      targetSize: Number(e.target.value) as 224 | 512,
                    })
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                >
                  <option value={512}>512×512</option>
                  <option value={224}>224×224</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-slate-600">CLAHE Mode:</span>
                <select
                  value={preprocessingOptions.channelMode}
                  onChange={(e) =>
                    onUpdatePreprocessing({
                      ...preprocessingOptions,
                      channelMode: e.target.value as 'green-clahe' | 'rgb-clahe',
                    })
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="green-clahe">Green-Channel CLAHE</option>
                  <option value="rgb-clahe">Luminance CLAHE</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-slate-600">Clip Limit:</span>
                <input
                  type="range"
                  min={1.0}
                  max={4.0}
                  step={0.5}
                  value={preprocessingOptions.claheClipLimit}
                  onChange={(e) =>
                    onUpdatePreprocessing({
                      ...preprocessingOptions,
                      claheClipLimit: Number(e.target.value),
                    })
                  }
                  className="w-20 accent-teal-700"
                />
                <span className="font-mono w-7 tabular-nums">
                  {preprocessingOptions.claheClipLimit.toFixed(1)}
                </span>
              </label>
            </div>
          </div>

          {isReprocessing && (
            <p className="text-xs font-medium text-sky-700">
              Recomputing CLAHE and normalization tensors...
            </p>
          )}

          {/* 4-Stage Visual Comparison */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                <img
                  src={session.originalDataUrl}
                  alt="Original Fundus"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="text-xs font-semibold text-slate-900">1. Original Upload</p>
              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                {prep.originalSize.width} × {prep.originalSize.height} px
              </p>
            </div>

            <div className="space-y-2">
              <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                <img
                  src={prep.croppedDataUrl}
                  alt="ROI Cropped and Resized Fundus"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="text-xs font-semibold text-slate-900">2. ROI Cropped & Resized</p>
              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                {prep.processedSize.width} × {prep.processedSize.height} px
              </p>
            </div>

            <div className="space-y-2">
              <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                <img
                  src={prep.claheDataUrl}
                  alt="CLAHE Contrast Enhanced Fundus"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="text-xs font-semibold text-slate-900">3. CLAHE Enhanced</p>
              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                Clip {preprocessingOptions.claheClipLimit.toFixed(1)} · {preprocessingOptions.claheGridSize}×{preprocessingOptions.claheGridSize} grid
              </p>
            </div>

            <div className="space-y-2">
              <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                <img
                  src={prep.normalizedDataUrl}
                  alt="Normalized Input Tensor Preview"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="text-xs font-semibold text-slate-900">4. Standardized Tensor</p>
              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                μ=[{prep.channelMeans.join(', ')}]
              </p>
            </div>
          </div>

          {/* Interactive Split Wipe + Training Augmentation Preview */}
          <div className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-900">
                  Interactive Split Comparison (Cropped Original vs. CLAHE)
                </h4>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  Split: {splitPercent}%
                </span>
              </div>
              <div className="relative aspect-square max-h-[340px] w-full overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                <img
                  src={prep.claheDataUrl}
                  alt="CLAHE Layer"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-contain"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <img
                    src={prep.croppedDataUrl}
                    alt="Original Cropped Layer"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-teal-400"
                  style={{ left: `${splitPercent}%` }}
                />
                <span className="pointer-events-none absolute left-2 top-2 rounded bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
                  Cropped
                </span>
                <span className="pointer-events-none absolute right-2 top-2 rounded bg-teal-900/80 px-2 py-0.5 text-[11px] font-medium text-white">
                  CLAHE
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPercent}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                aria-label="Compare cropped original and CLAHE enhanced retinal image"
                className="w-full accent-sky-700"
              />
            </div>

            <div className="lg:col-span-6 space-y-3">
              <h4 className="text-xs font-semibold text-slate-900">
                Training-Time Data Augmentation Transforms (Preview)
              </h4>
              <p className="text-xs text-slate-500">
                Applied solely during model training on APTOS 2019, FGADR, and IDRiD (never during screening inference) to preserve orientation invariance.
              </p>
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5">
                  <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                    <img
                      src={prep.augmentedRotationDataUrl}
                      alt="Rotated Augmentation Preview"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <p className="text-xs font-medium text-slate-800">Random Rotation (+18°)</p>
                </div>
                <div className="space-y-1.5">
                  <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                    <img
                      src={prep.augmentedFlipDataUrl}
                      alt="Horizontal Flip Augmentation Preview"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <p className="text-xs font-medium text-slate-800">Horizontal Flip (L/R Eye)</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

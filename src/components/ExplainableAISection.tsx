import { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, Upload } from 'lucide-react';
import {
  renderGradCamHeatmapDataUrl,
  renderLesionOverlayDataUrl,
} from '../utils/imageProcessing';
import type { ScreeningSession, WorkflowStageId } from '../types/screening';

interface ExplainableAISectionProps {
  session: ScreeningSession | null;
  onNavigate: (section: WorkflowStageId) => void;
}

export function ExplainableAISection({
  session,
  onNavigate,
}: ExplainableAISectionProps) {
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.76);

  const gradCamUrl = useMemo(() => {
    if (!session?.explainability) return null;
    return renderGradCamHeatmapDataUrl(512, session.explainability.gradCamHotspots);
  }, [session?.explainability]);

  const lesionOverlayUrl = useMemo(() => {
    if (!session?.lesions) return null;
    return renderLesionOverlayDataUrl(512, session.lesions.lesions, {
      MA: true,
      HE: true,
      EX: true,
      CWS: true,
    });
  }, [session?.lesions]);

  if (!session || !session.preprocessing) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          No Screening Image Loaded
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Upload a fundus image or select a sample case to inspect Grad-CAM heatmaps, SHAP feature attributions, and four-way visual comparisons.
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

  const xai = session.explainability;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            06. Explainable AI (Grad-CAM & SHAP)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Compare original fundus anatomy, CLAHE enhancement, class-discriminative Grad-CAM saliency, and pixel-level U-Net lesion masks side by side.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('report')}
          className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
        >
          <span>Generate Final Screening Report</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Crucial Scientific Distinction Callout */}
      <div className="flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50/70 p-4 text-xs leading-relaxed text-sky-950">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        <div>
          <p className="font-semibold">
            Methodological Distinction: Saliency Attribution vs. Lesion Segmentation
          </p>
          <p className="mt-1 text-sky-900">
            Grad-CAM highlights spatial regions that most strongly influenced the DR classifier&apos;s stage decision, whereas the separate U-Net segmentation module delineates specific lesion categories (MA, HE, EX, CWS).{' '}
            <strong>A Grad-CAM heatmap must not be treated as proof that a specific retinal lesion has been detected.</strong>
          </p>
        </div>
      </div>

      {/* 4-Panel Synchronized Comparison */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-teal-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Four-Way Evidence Comparison
            </h3>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span>Grad-CAM Opacity:</span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={heatmapOpacity}
              onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
              className="w-24 accent-sky-700"
            />
            <span className="font-mono w-9 tabular-nums">
              {Math.round(heatmapOpacity * 100)}%
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Original */}
          <div className="space-y-2">
            <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
              <img
                src={session.originalDataUrl}
                alt="1. Original retinal image"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="text-xs font-semibold text-slate-900">1. Original Retinal Image</p>
            <p className="text-[11px] text-slate-500">Unaltered fundus camera capture</p>
          </div>

          {/* 2. Preprocessed */}
          <div className="space-y-2">
            <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
              <img
                src={session.preprocessing.claheDataUrl}
                alt="2. Preprocessed CLAHE retinal image"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="text-xs font-semibold text-slate-900">2. Preprocessed (CLAHE)</p>
            <p className="text-[11px] text-slate-500">ROI-cropped, contrast-normalized input</p>
          </div>

          {/* 3. Grad-CAM Heatmap */}
          <div className="space-y-2">
            <div className="relative aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
              <img
                src={session.preprocessing.croppedDataUrl}
                alt="3. Grad-CAM Base"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
              {gradCamUrl && (
                <img
                  src={gradCamUrl}
                  alt="Grad-CAM saliency overlay"
                  referrerPolicy="no-referrer"
                  style={{ opacity: heatmapOpacity }}
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                />
              )}
              {(!xai || xai.gradCamHotspots.length === 0) && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/65 p-4 text-center text-xs text-slate-200">
                  {xai?.modelConnected
                    ? 'No Grad-CAM hotspots returned.'
                    : 'Connect trained classifier or load a demonstration sample for Grad-CAM saliency.'}
                </div>
              )}
            </div>
            <p className="text-xs font-semibold text-slate-900">3. Grad-CAM Heatmap</p>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span>Low</span>
              <div
                className="h-2 flex-1 rounded-xs"
                style={{
                  background:
                    'linear-gradient(90deg, #2563eb 0%, #06b6d4 35%, #eab308 70%, #dc2626 100%)',
                }}
              />
              <span>High Influence</span>
            </div>
          </div>

          {/* 4. Lesion Segmentation Overlay */}
          <div className="space-y-2">
            <div className="relative aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
              <img
                src={session.preprocessing.claheDataUrl}
                alt="4. Lesion overlay base"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
              {lesionOverlayUrl && (
                <img
                  src={lesionOverlayUrl}
                  alt="Lesion segmentation overlay"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                />
              )}
            </div>
            <p className="text-xs font-semibold text-slate-900">4. Lesion Segmentation Overlay</p>
            <p className="text-[11px] text-slate-500">
              U-Net masks: MA (red) · HE (crimson) · EX (amber) · CWS (cyan)
            </p>
          </div>
        </div>
      </div>

      {/* Grad-CAM Regions + SHAP Regional Attribution */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Grad-CAM Spatial Focus Regions
          </h3>
          {xai && xai.gradCamHotspots.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {xai.gradCamHotspots.map((spot, idx) => (
                <div key={idx} className="flex items-center justify-between py-3 first:pt-1 last:pb-0">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {spot.anatomicalLabel}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                      Normalized center ({spot.x.toFixed(2)}, {spot.y.toFixed(2)})
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-sky-800 tabular-nums">
                    {(spot.intensity * 100).toFixed(0)}% peak
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No Grad-CAM spatial regions active for this session.
            </p>
          )}
        </div>

        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                SHAP Feature & Anatomical Cue Attribution
              </h3>
              <p className="text-xs text-slate-500">
                Directional Shapley contribution toward DR severity (+) or healthy baseline (−)
              </p>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {xai?.modelConnected ? 'Live SHAP' : 'Demonstration Mode'}
            </span>
          </div>

          {xai && xai.shapAttributions.length > 0 ? (
            <div className="space-y-3">
              {xai.shapAttributions.map((item, idx) => {
                const isPositive = item.contribution >= 0;
                const widthPct = Math.min(100, Math.abs(item.contribution) * 100);
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-slate-900">{item.feature}</span>
                        <span className="ml-2 text-slate-500">({item.region})</span>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          isPositive ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {isPositive ? '+' : ''}
                        {item.contribution.toFixed(2)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded bg-slate-100">
                      <div
                        className="h-full rounded"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: isPositive ? '#E11D48' : '#059669',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Connect a trained classifier checkpoint in the Python backend to compute SHAP feature attributions for custom uploads.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

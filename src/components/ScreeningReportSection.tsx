import { useMemo } from 'react';
import { Download, Printer, ShieldAlert, Upload } from 'lucide-react';
import { DR_STAGES, LESION_DEFINITIONS } from '../data/samplesAndDatasets';
import {
  renderGradCamHeatmapDataUrl,
  renderLesionOverlayDataUrl,
} from '../utils/imageProcessing';
import type { LesionCode, ScreeningSession, WorkflowStageId } from '../types/screening';

interface ScreeningReportSectionProps {
  session: ScreeningSession | null;
  onNavigate: (section: WorkflowStageId) => void;
}

export function ScreeningReportSection({
  session,
  onNavigate,
}: ScreeningReportSectionProps) {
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

  if (!session || !session.quality) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          No Screening Report Generated
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Run the screening analysis on an uploaded fundus image or demonstration case to generate a downloadable report.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="mt-5 inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800"
        >
          <Upload className="h-4 w-4" />
          <span>Start Screening</span>
        </button>
      </div>
    );
  }

  const stageDef =
    session.classification && session.classification.predictedStage !== null
      ? DR_STAGES[session.classification.predictedStage]
      : null;

  const handleDownloadJson = () => {
    const exportPayload = {
      reportId: session.id,
      generatedAt: session.timestamp,
      imageName: session.imageName,
      disclaimer:
        'AI-assisted research screening output — NOT an autonomous clinical diagnosis.',
      qualityAssessment: session.quality,
      classification: session.classification,
      lesions: session.lesions,
      referralRecommendation: session.referral,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dr_screening_report_${session.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            08. Final Screening Report
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Structured screening summary combining image quality, DR classification, lesion evidence, Grad-CAM explainability, and referral recommendation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>Download JSON Report</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-xs font-medium text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <article className="rounded-lg border border-slate-200 bg-white p-6 sm:p-10 space-y-8">
        {/* Report Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Lesion-Aware Explainable AI · Diabetic Retinopathy Screening Report
            </p>
            <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
              Screening Case: {session.imageName}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              <span>Report ID: {session.id}</span>
              <span aria-hidden="true">·</span>
              <span>{new Date(session.timestamp).toLocaleString()}</span>
              <span aria-hidden="true">·</span>
              <span>
                {session.classification?.modelConnected
                  ? 'External Model Inference'
                  : 'Demonstration / Research Prototype Mode'}
              </span>
            </div>
          </div>
        </header>

        {/* A & B: Uploaded Image + Image Quality */}
        <section className="print-break-inside-avoid grid grid-cols-1 gap-6 md:grid-cols-12 border-b border-slate-200 pb-6">
          <div className="md:col-span-4 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              A. Uploaded Fundus Image
            </h4>
            <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
              <img
                src={session.originalDataUrl}
                alt="Uploaded fundus photograph"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          <div className="md:col-span-8 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              B. Image Quality Assessment
            </h4>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-lg font-bold text-slate-900">
                {session.quality.verdict}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                Blur Variance: {session.quality.blurScore} ({session.quality.blurStatus})
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                FOV Coverage: {(session.quality.fovCoverageRatio * 100).toFixed(1)}%
              </span>
            </div>
            <p className="text-sm text-slate-600">{session.quality.guidance}</p>
            {session.quality.issues.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                {session.quality.issues.map((issue, i) => (
                  <li key={i}>{issue}</li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* C: DR Classification */}
        <section className="print-break-inside-avoid border-b border-slate-200 pb-6 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            C. DR Severity Classification
          </h4>
          {stageDef && session.classification ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Predicted Stage</p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900">
                  {stageDef.clinicalName}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Confidence Score</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {session.classification.confidence !== null
                    ? `${(session.classification.confidence * 100).toFixed(1)}%`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Architecture & Status</p>
                <p className="mt-1 text-sm font-medium text-slate-800">
                  {session.classification.architecture} ·{' '}
                  {session.classification.clinicallyValid
                    ? 'Connected Model'
                    : 'Demonstration Mode'}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-700">
              DR grading was not produced (either halted due to poor retinal image quality, or awaiting connection of trained PyTorch weights for this custom upload).
            </p>
          )}
        </section>

        {/* D: Lesion Evidence */}
        <section className="print-break-inside-avoid border-b border-slate-200 pb-6 space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            D. Retinal Lesion Evidence (MA · HE · EX · CWS)
          </h4>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(Object.keys(LESION_DEFINITIONS) as LesionCode[]).map((code) => {
              const def = LESION_DEFINITIONS[code];
              const item = session.lesions?.lesions[code];
              return (
                <div key={code} className="rounded-md border border-slate-200 p-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: def.colorHex }}
                    />
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {def.code}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-700">{def.name}</p>
                  <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                    {item?.detected
                      ? `${item.count} regions (${item.areaPercent.toFixed(2)}%)`
                      : 'Not detected'}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* E: Explainability */}
        {session.preprocessing && (
          <section className="print-break-inside-avoid border-b border-slate-200 pb-6 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              E. Explainable AI & Lesion Overlays
            </h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                  <img
                    src={session.preprocessing.claheDataUrl}
                    alt="Preprocessed CLAHE"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </div>
                <p className="text-xs font-medium text-slate-700">Preprocessed (CLAHE)</p>
              </div>
              <div className="space-y-1.5">
                <div className="relative aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                  <img
                    src={session.preprocessing.croppedDataUrl}
                    alt="Grad-CAM Base"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                  {gradCamUrl && (
                    <img
                      src={gradCamUrl}
                      alt="Grad-CAM Overlay"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-contain opacity-75"
                    />
                  )}
                </div>
                <p className="text-xs font-medium text-slate-700">Grad-CAM Attribution</p>
              </div>
              <div className="space-y-1.5">
                <div className="relative aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                  <img
                    src={session.preprocessing.claheDataUrl}
                    alt="Lesion Mask Base"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                  {lesionOverlayUrl && (
                    <img
                      src={lesionOverlayUrl}
                      alt="Lesion Mask Overlay"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                  )}
                </div>
                <p className="text-xs font-medium text-slate-700">Lesion Segmentation Overlay</p>
              </div>
            </div>
          </section>
        )}

        {/* F: Referral Recommendation */}
        {session.referral && (
          <section className="print-break-inside-avoid space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              F. Referral Recommendation & Safety Notice
            </h4>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-2">
              <p className="text-base font-bold text-slate-900">
                {session.referral.level}
              </p>
              <p className="text-sm leading-relaxed text-slate-700">
                {session.referral.recommendation}
              </p>
            </div>
            <div className="flex items-start gap-2 pt-2 text-xs text-slate-600">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>{session.referral.disclaimer}</p>
            </div>
          </section>
        )}
      </article>
    </div>
  );
}

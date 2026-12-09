import { useMemo, useState } from 'react';
import { ArrowRight, Info, Layers, Upload } from 'lucide-react';
import { LESION_DEFINITIONS } from '../data/samplesAndDatasets';
import { renderLesionOverlayDataUrl } from '../utils/imageProcessing';
import type { LesionCode, ScreeningSession, WorkflowStageId } from '../types/screening';

interface LesionDetectionSectionProps {
  session: ScreeningSession | null;
  onNavigate: (section: WorkflowStageId) => void;
}

export function LesionDetectionSection({
  session,
  onNavigate,
}: LesionDetectionSectionProps) {
  const [visibleTypes, setVisibleTypes] = useState<Record<LesionCode, boolean>>({
    MA: true,
    HE: true,
    EX: true,
    CWS: true,
  });
  const [overlayOpacity, setOverlayOpacity] = useState(0.88);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);

  const lesionResult = session?.lesions ?? null;

  const overlayUrl = useMemo(() => {
    if (!lesionResult) return null;
    return renderLesionOverlayDataUrl(512, lesionResult.lesions, visibleTypes);
  }, [lesionResult, visibleTypes]);

  if (!session || !session.preprocessing) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          No Fundus Image Loaded
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Upload a retinal fundus image or choose a sample case to inspect U-Net lesion segmentation layers.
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

  const toggleType = (code: LesionCode) => {
    setVisibleTypes((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            05. Retinal Lesion Detection & Segmentation (U-Net)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Separate anatomical segmentation channels for Microaneurysms (MA), Hemorrhages (HE), Hard Exudates (EX), and Cotton-Wool Spots (CWS).
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('explainability')}
          className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
        >
          <span>Compare with Grad-CAM XAI</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {lesionResult && !lesionResult.modelConnected && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">
              {lesionResult.mode === 'demonstration' && session.sourceType === 'sample'
                ? 'Demonstration Lesion Visualization (Not Trained Inference)'
                : 'U-Net Segmentation Model Not Connected'}
            </p>
            <p className="mt-0.5 text-amber-900">{lesionResult.summaryNote}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Interactive Lesion Overlay Viewport */}
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-teal-700" />
              <span className="text-sm font-semibold text-slate-900">
                Preprocessed Retina + Lesion Mask Overlay
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label className="flex items-center gap-2">
                <span className="text-slate-600">Mask Opacity:</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="w-24 accent-teal-700"
                />
                <span className="font-mono w-9 tabular-nums">
                  {Math.round(overlayOpacity * 100)}%
                </span>
              </label>
            </div>
          </div>

          <div
            className="relative aspect-square w-full overflow-hidden rounded-md border border-slate-200 bg-slate-950 cursor-crosshair"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.round(((e.clientX - rect.left) / rect.width) * 512);
              const y = Math.round(((e.clientY - rect.top) / rect.height) * 512);
              setCursorCoords({ x, y });
            }}
            onMouseLeave={() => setCursorCoords(null)}
          >
            <img
              src={session.preprocessing.claheDataUrl}
              alt="CLAHE preprocessed retina"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
            {overlayUrl && (
              <img
                src={overlayUrl}
                alt="Lesion segmentation mask overlay"
                referrerPolicy="no-referrer"
                style={{ opacity: overlayOpacity }}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
            )}
            {cursorCoords && (
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded bg-slate-900/80 px-2.5 py-1 font-mono text-[11px] text-white tabular-nums">
                ROI Pixel ({cursorCoords.x}, {cursorCoords.y}) / 512×512
              </div>
            )}
          </div>

          {/* Toggleable Lesion Layer Bar */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(Object.keys(LESION_DEFINITIONS) as LesionCode[]).map((code) => {
              const def = LESION_DEFINITIONS[code];
              const active = visibleTypes[code];
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => toggleType(code)}
                  className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: def.colorHex }}
                  />
                  <span>
                    {def.code} · {def.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Legend & Quantitative Lesion Summary */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Lesion Detection Summary ({lesionResult?.architecture ?? 'U-Net'})
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Per-lesion mask statistics across the 512×512 preprocessed retinal field.
            </p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-2 font-medium">Lesion</th>
                    <th className="py-2 px-2 font-medium text-right">Status</th>
                    <th className="py-2 px-2 font-medium text-right">Regions</th>
                    <th className="py-2 pl-2 font-medium text-right">Area %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(Object.keys(LESION_DEFINITIONS) as LesionCode[]).map((code) => {
                    const def = LESION_DEFINITIONS[code];
                    const item = lesionResult?.lesions[code];
                    return (
                      <tr key={code} className="h-10">
                        <td className="py-2 pr-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3 w-3 shrink-0 rounded-xs"
                              style={{ backgroundColor: def.colorHex }}
                            />
                            <div>
                              <span className="font-mono font-semibold text-slate-900">
                                {def.code}
                              </span>
                              <span className="ml-1.5 text-slate-600">{def.name}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-medium">
                          {!lesionResult?.modelConnected && session.sourceType === 'upload' ? (
                            <span className="text-slate-400">Not run</span>
                          ) : item?.detected ? (
                            <span className="text-rose-700">Present</span>
                          ) : (
                            <span className="text-slate-500">None</span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-900">
                          {item ? item.count : 0}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-900">
                          {item ? `${item.areaPercent.toFixed(2)}%` : '0.00%'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Clinical Lesion Reference Legend
            </h3>
            <div className="divide-y divide-slate-100">
              {(Object.keys(LESION_DEFINITIONS) as LesionCode[]).map((code) => {
                const def = LESION_DEFINITIONS[code];
                return (
                  <div key={code} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: def.colorHex }}
                      />
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {def.code}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        {def.name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {def.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

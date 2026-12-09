import { useMemo, useState } from 'react';
import { Calculator, Database, FileSpreadsheet, Server } from 'lucide-react';
import {
  DATASET_SPECS,
  DR_STAGES,
  LESION_DEFINITIONS,
  VERIFICATION_EVAL_RECORDS,
} from '../data/samplesAndDatasets';
import {
  computeMaskOverlapMetrics,
  evaluateClassificationRecords,
} from '../utils/evaluationMath';
import type { DRStageIndex, EvaluationRecord, LesionCode } from '../types/screening';

const GRID_SIZE = 10;
const INITIAL_GT_MASK = Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, idx) => {
  const x = idx % GRID_SIZE;
  const y = Math.floor(idx / GRID_SIZE);
  return (x >= 2 && x <= 4 && y >= 2 && y <= 4) || (x >= 6 && x <= 7 && y >= 6 && y <= 7);
});
const INITIAL_PRED_MASK = Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, idx) => {
  const x = idx % GRID_SIZE;
  const y = Math.floor(idx / GRID_SIZE);
  return (x >= 2 && x <= 5 && y >= 2 && y <= 4) || (x === 6 && y >= 6 && y <= 7);
});

export function EvaluationAndDatasetsSection() {
  const [records, setRecords] = useState<EvaluationRecord[]>(VERIFICATION_EVAL_RECORDS);
  const [dataSourceLabel, setDataSourceLabel] = useState<string>(
    'Formula Verification Vectors (20 synthetic test rows to verify mathematical calculations)'
  );
  const [csvError, setCsvError] = useState<string | null>(null);

  // Interactive Pixel-Level Mask Evaluator (Dice & IoU)
  const [selectedLesionEval, setSelectedLesionEval] = useState<LesionCode>('EX');
  const [gtMask, setGtMask] = useState<boolean[]>(INITIAL_GT_MASK);
  const [predMask, setPredMask] = useState<boolean[]>(INITIAL_PRED_MASK);
  const [paintTarget, setPaintTarget] = useState<'gt' | 'pred'>('pred');

  const evalSummary = useMemo(
    () => evaluateClassificationRecords(records),
    [records]
  );

  const maskMetrics = useMemo(
    () => computeMaskOverlapMetrics(gtMask, predMask),
    [gtMask, predMask]
  );

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCsvError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '').trim();
        const lines = text.split(/\r?\n/).filter(Boolean);
        const parsed: EvaluationRecord[] = [];
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          if (i === 0 && line.toLowerCase().includes('y_true')) continue;
          const parts = line.split(',').map((s) => Number(s.trim()));
          if (parts.length < 7 || parts.some((n) => Number.isNaN(n))) {
            throw new Error(
              `Invalid CSV row at line ${i + 1}. Expected: y_true,y_pred,p0,p1,p2,p3,p4`
            );
          }
          const yTrue = Math.max(0, Math.min(4, Math.round(parts[0]))) as DRStageIndex;
          const yPred = Math.max(0, Math.min(4, Math.round(parts[1]))) as DRStageIndex;
          parsed.push({
            id: `row-${i + 1}`,
            yTrue,
            yPred,
            probs: [parts[2], parts[3], parts[4], parts[5], parts[6]],
          });
        }
        if (parsed.length === 0) throw new Error('No evaluation rows found in CSV.');
        setRecords(parsed);
        setDataSourceLabel(`Uploaded Validation CSV (${file.name} · ${parsed.length} samples)`);
      } catch (err) {
        setCsvError(err instanceof Error ? err.message : 'Failed to parse CSV file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toggleGridCell = (idx: number) => {
    if (paintTarget === 'gt') {
      setGtMask((prev) => prev.map((v, i) => (i === idx ? !v : v)));
    } else {
      setPredMask((prev) => prev.map((v, i) => (i === idx ? !v : v)));
    }
  };

  return (
    <div className="space-y-10">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Model Evaluation, Explainability Validation & Datasets
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Dataset separation architecture (APTOS 2019, FGADR, IDRiD, MAPLES-DR, EyePACS) and live mathematical evaluation calculators for classification metrics, calibration, and lesion mask Dice/IoU.
        </p>
      </div>

      {/* 1. Dataset Organization Module */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-sky-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Dataset Organization & Label Separation Policy
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Grading labels and pixel-level lesion masks remain strictly decoupled
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-semibold">Dataset</th>
                <th className="py-2.5 px-3 font-semibold">Project Role</th>
                <th className="py-2.5 px-3 font-semibold">Size & Format</th>
                <th className="py-2.5 px-3 font-semibold">Lesion Annotations</th>
                <th className="py-2.5 pl-3 font-semibold">Separation Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {DATASET_SPECS.map((ds) => (
                <tr key={ds.id} className="align-top">
                  <td className="py-3 pr-4 font-semibold text-slate-900">{ds.name}</td>
                  <td className="py-3 px-3 text-teal-800 font-medium whitespace-nowrap">
                    {ds.role}
                  </td>
                  <td className="py-3 px-3 text-slate-600">
                    <p className="font-mono text-[11px] text-slate-800">{ds.totalImages}</p>
                    <p className="mt-1">{ds.formatAndNotes}</p>
                  </td>
                  <td className="py-3 px-3 text-slate-700">
                    {ds.lesionAnnotations.join(', ')}
                  </td>
                  <td className="py-3 pl-3 text-slate-600">{ds.separationRule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Live Classification & Reliability Calibration Calculator */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-teal-700" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Classification & Reliability Validation Engine
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Active evaluation input: <strong className="text-slate-900">{dataSourceLabel}</strong>. Values below are computed dynamically from the loaded array—never hardcoded or fabricated.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Upload Validation CSV</span>
              <input
                type="file"
                accept=".csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setRecords(VERIFICATION_EVAL_RECORDS);
                setDataSourceLabel(
                  'Formula Verification Vectors (20 synthetic test rows to verify mathematical calculations)'
                );
                setCsvError(null);
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Reset Verification Vectors
            </button>
          </div>
        </div>

        {csvError && (
          <p className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {csvError}
          </p>
        )}

        <p className="text-[11px] font-mono text-slate-500">
          CSV format: y_true,y_pred,p0,p1,p2,p3,p4 (where y_true,y_pred ∈ 0..4 and p0..p4 are class probabilities)
        </p>

        {/* Top Computed KPI Row */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { label: 'Accuracy', value: `${(evalSummary.accuracy * 100).toFixed(1)}%` },
            { label: 'Precision', value: `${(evalSummary.macroPrecision * 100).toFixed(1)}%` },
            { label: 'Recall', value: `${(evalSummary.macroRecall * 100).toFixed(1)}%` },
            { label: 'F1-Score', value: `${(evalSummary.macroF1 * 100).toFixed(1)}%` },
            { label: 'Sensitivity', value: `${(evalSummary.meanSensitivity * 100).toFixed(1)}%` },
            { label: 'Specificity', value: `${(evalSummary.meanSpecificity * 100).toFixed(1)}%` },
            { label: 'Macro AUC', value: evalSummary.macroAuc.toFixed(3) },
            { label: 'QWK (κ)', value: evalSummary.qwk.toFixed(3) },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-md border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {kpi.value}
              </p>
            </div>
          ))}
        </div>

        {/* Per-Class Error Table & Confusion Matrix */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 overflow-x-auto">
            <h4 className="mb-3 text-xs font-semibold text-slate-900">
              Per-Class Sensitivity, Specificity, F1 & AUC Breakdown
            </h4>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">Class</th>
                  <th className="py-2 px-2 font-medium text-right">Support</th>
                  <th className="py-2 px-2 font-medium text-right">Sens.</th>
                  <th className="py-2 px-2 font-medium text-right">Spec.</th>
                  <th className="py-2 px-2 font-medium text-right">F1</th>
                  <th className="py-2 pl-2 font-medium text-right">AUC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {evalSummary.perClass.map((row) => (
                  <tr key={row.stage} className="h-9">
                    <td className="py-1.5 pr-2 font-sans font-medium text-slate-900">
                      {row.stage} · {row.name}
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-600">{row.support}</td>
                    <td className="py-1.5 px-2 text-right text-slate-900">
                      {(row.sensitivity * 100).toFixed(1)}%
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-900">
                      {(row.specificity * 100).toFixed(1)}%
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-900">
                      {(row.f1 * 100).toFixed(1)}%
                    </td>
                    <td className="py-1.5 pl-2 text-right text-slate-900">
                      {row.auc.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-900">
                5×5 Confusion Matrix (True × Pred)
              </h4>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                ECE: {evalSummary.ece.toFixed(3)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-center font-mono text-xs tabular-nums">
                <thead>
                  <tr>
                    <th className="p-1.5 text-[10px] text-slate-400">T \ P</th>
                    {DR_STAGES.map((s) => (
                      <th key={s.stage} className="p-1.5 text-[11px] font-semibold text-slate-600">
                        C{s.stage}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {evalSummary.confusionMatrix.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <td className="p-1.5 text-[11px] font-semibold text-slate-600">
                        C{rIdx}
                      </td>
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`border border-slate-200 p-2 ${
                            rIdx === cIdx && cell > 0
                              ? 'bg-teal-50 font-bold text-teal-900'
                              : cell > 0
                              ? 'bg-amber-50/70 text-amber-900'
                              : 'bg-white text-slate-400'
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Explainability & Lesion Segmentation Dice / IoU Interactive Validator */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Explainability & Lesion Mask Validation (Dice Coefficient & IoU)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Interactive spatial overlap calculator comparing ground-truth lesion annotations (IDRiD / FGADR / MAPLES-DR) against predicted U-Net or thresholded Grad-CAM masks.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-600">Lesion Type:</span>
            <select
              value={selectedLesionEval}
              onChange={(e) => setSelectedLesionEval(e.target.value as LesionCode)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
            >
              {(Object.keys(LESION_DEFINITIONS) as LesionCode[]).map((c) => (
                <option key={c} value={c}>
                  {c} — {LESION_DEFINITIONS[c].name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setPaintTarget('gt')}
                  className={`rounded px-3 py-1 font-medium ${
                    paintTarget === 'gt'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Edit Ground Truth Mask
                </button>
                <button
                  type="button"
                  onClick={() => setPaintTarget('pred')}
                  className={`rounded px-3 py-1 font-medium ${
                    paintTarget === 'pred'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Edit Predicted Mask
                </button>
              </div>
              <span className="text-[11px] text-slate-500">Click grid cells to toggle overlap</span>
            </div>

            <div className="grid grid-cols-10 gap-1 rounded-md border border-slate-200 bg-slate-100 p-2 max-w-[360px]">
              {gtMask.map((isGt, idx) => {
                const isPred = predMask[idx];
                const bg =
                  isGt && isPred
                    ? 'bg-teal-600 text-white' // TP
                    : isGt
                    ? 'bg-sky-400 text-white' // FN (GT only)
                    : isPred
                    ? 'bg-amber-400 text-slate-900' // FP (Pred only)
                    : 'bg-white text-slate-300';
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleGridCell(idx)}
                    aria-label={`Grid cell ${idx}`}
                    className={`aspect-square rounded-xs text-[9px] font-mono font-semibold transition-colors ${bg}`}
                  >
                    {isGt && isPred ? 'TP' : isGt ? 'GT' : isPred ? 'PR' : ''}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-teal-600" /> True Positive (Overlap)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" /> Ground Truth Only (FN)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" /> Predicted Only (FP)
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">
                  Dice Coefficient ({selectedLesionEval})
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {maskMetrics.dice.toFixed(4)}
                </p>
                <p className="mt-1 text-[11px] font-mono text-slate-500">
                  2·TP / (2·TP + FP + FN)
                </p>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">
                  Intersection over Union (IoU)
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {maskMetrics.iou.toFixed(4)}
                </p>
                <p className="mt-1 text-[11px] font-mono text-slate-500">
                  TP / (TP + FP + FN)
                </p>
              </div>
            </div>

            <div className="rounded-md border border-slate-200 p-4 text-xs space-y-2">
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-slate-600">True Positive Pixels (TP):</span>
                <span className="font-semibold text-slate-900">{maskMetrics.tp}</span>
              </div>
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-slate-600">False Positive Pixels (FP):</span>
                <span className="font-semibold text-slate-900">{maskMetrics.fp}</span>
              </div>
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-slate-600">False Negative Pixels (FN):</span>
                <span className="font-semibold text-slate-900">{maskMetrics.fn}</span>
              </div>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Server className="h-3.5 w-3.5 text-sky-700" />
                <span>Modular Python REST API Contract</span>
              </div>
              <p className="text-xs text-slate-600">
                Ready-to-run FastAPI modules in <code className="font-mono text-slate-800">/python_backend/</code> expose decoupled endpoints for quality gating, preprocessing, classification, U-Net lesion segmentation, and Grad-CAM/SHAP attribution.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

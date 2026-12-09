import { DR_STAGES } from '../data/samplesAndDatasets';
import type {
  CalibrationBin,
  ClassMetricRow,
  DRStageIndex,
  EvaluationRecord,
  EvaluationSummary,
} from '../types/screening';

/**
 * Computes exact multi-class ROC-AUC for one binary target class via trapezoidal rule.
 */
function computeBinaryAuc(scores: number[], labels: number[]): number {
  const paired = scores.map((score, i) => ({ score, label: labels[i] }));
  paired.sort((a, b) => b.score - a.score);

  const posCount = labels.filter((l) => l === 1).length;
  const negCount = labels.length - posCount;
  if (posCount === 0 || negCount === 0) return 0;

  let tp = 0;
  let fp = 0;
  let prevTpr = 0;
  let prevFpr = 0;
  let auc = 0;

  for (let i = 0; i < paired.length; i++) {
    if (paired[i].label === 1) tp++;
    else fp++;

    const isLastOrChanged =
      i === paired.length - 1 || paired[i].score !== paired[i + 1].score;
    if (isLastOrChanged) {
      const tpr = tp / posCount;
      const fpr = fp / negCount;
      auc += ((fpr - prevFpr) * (tpr + prevTpr)) / 2;
      prevTpr = tpr;
      prevFpr = fpr;
    }
  }
  return auc;
}

/**
 * Computes exact Quadratic Weighted Kappa (QWK) across 5 ordinal DR severity classes.
 */
function computeQwk(confusion: number[][]): number {
  const numClasses = 5;
  const n = confusion.reduce(
    (sum, row) => sum + row.reduce((a, b) => a + b, 0),
    0
  );
  if (n === 0) return 0;

  const histTrue = new Array(numClasses).fill(0);
  const histPred = new Array(numClasses).fill(0);

  for (let i = 0; i < numClasses; i++) {
    for (let j = 0; j < numClasses; j++) {
      histTrue[i] += confusion[i][j];
      histPred[j] += confusion[i][j];
    }
  }

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < numClasses; i++) {
    for (let j = 0; j < numClasses; j++) {
      const w = ((i - j) ** 2) / ((numClasses - 1) ** 2);
      const expected = (histTrue[i] * histPred[j]) / n;
      numerator += w * confusion[i][j];
      denominator += w * expected;
    }
  }

  if (denominator === 0) return 1;
  return 1 - numerator / denominator;
}

export function evaluateClassificationRecords(
  records: EvaluationRecord[]
): EvaluationSummary {
  const numClasses = 5;
  const confusionMatrix: number[][] = Array.from({ length: numClasses }, () =>
    new Array(numClasses).fill(0)
  );

  let correct = 0;
  for (const r of records) {
    confusionMatrix[r.yTrue][r.yPred]++;
    if (r.yTrue === r.yPred) correct++;
  }

  const n = Math.max(1, records.length);
  const accuracy = records.length > 0 ? correct / n : 0;

  const perClass: ClassMetricRow[] = [];
  for (let c = 0; c < numClasses; c++) {
    const tp = confusionMatrix[c][c];
    let fn = 0;
    let fp = 0;
    for (let k = 0; k < numClasses; k++) {
      if (k !== c) {
        fn += confusionMatrix[c][k];
        fp += confusionMatrix[k][c];
      }
    }
    const tn = records.length - tp - fn - fp;
    const support = tp + fn;
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const specificity = tn + fp > 0 ? tn / (tn + fp) : 0;
    const f1 =
      precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    const scores = records.map((r) => r.probs[c] ?? 0);
    const binaryLabels = records.map((r) => (r.yTrue === c ? 1 : 0));
    const auc = computeBinaryAuc(scores, binaryLabels);

    perClass.push({
      stage: c as DRStageIndex,
      name: DR_STAGES[c].shortName,
      support,
      tp,
      fp,
      fn,
      tn,
      precision,
      recall,
      sensitivity: recall,
      specificity,
      f1,
      auc,
    });
  }

  const activeClasses = perClass.filter((c) => c.support > 0);
  const denom = Math.max(1, activeClasses.length);
  const macroPrecision =
    activeClasses.reduce((s, r) => s + r.precision, 0) / denom;
  const macroRecall = activeClasses.reduce((s, r) => s + r.recall, 0) / denom;
  const macroF1 = activeClasses.reduce((s, r) => s + r.f1, 0) / denom;
  const meanSensitivity = macroRecall;
  const meanSpecificity =
    activeClasses.reduce((s, r) => s + r.specificity, 0) / denom;
  const macroAuc = activeClasses.reduce((s, r) => s + r.auc, 0) / denom;
  const qwk = computeQwk(confusionMatrix);

  // 5-bin calibration curve & Expected Calibration Error (ECE)
  const numBins = 5;
  const calibrationBins: CalibrationBin[] = [];
  let ece = 0;

  for (let b = 0; b < numBins; b++) {
    const low = b / numBins;
    const high = (b + 1) / numBins;
    const inBin = records.filter((r) => {
      const conf = r.probs[r.yPred] ?? 0;
      return b === numBins - 1 ? conf >= low && conf <= high : conf >= low && conf < high;
    });
    const avgConf =
      inBin.length > 0
        ? inBin.reduce((s, r) => s + (r.probs[r.yPred] ?? 0), 0) / inBin.length
        : (low + high) / 2;
    const empAcc =
      inBin.length > 0
        ? inBin.filter((r) => r.yTrue === r.yPred).length / inBin.length
        : 0;
    if (inBin.length > 0) {
      ece += (inBin.length / n) * Math.abs(empAcc - avgConf);
    }
    calibrationBins.push({
      binLabel: `${Math.round(low * 100)}–${Math.round(high * 100)}%`,
      midpoint: (low + high) / 2,
      avgConfidence: avgConf,
      empiricalAccuracy: empAcc,
      count: inBin.length,
    });
  }

  return {
    sampleCount: records.length,
    accuracy,
    macroPrecision,
    macroRecall,
    macroF1,
    meanSensitivity,
    meanSpecificity,
    macroAuc,
    qwk,
    ece,
    confusionMatrix,
    perClass,
    calibrationBins,
  };
}

/**
 * Computes exact Dice Coefficient and IoU (Jaccard Index) for binary segmentation masks.
 */
export function computeMaskOverlapMetrics(
  groundTruthMask: boolean[],
  predictedMask: boolean[]
): {
  tp: number;
  fp: number;
  fn: number;
  dice: number;
  iou: number;
  precision: number;
  recall: number;
} {
  let tp = 0;
  let fp = 0;
  let fn = 0;

  const len = Math.min(groundTruthMask.length, predictedMask.length);
  for (let i = 0; i < len; i++) {
    const gt = groundTruthMask[i];
    const pr = predictedMask[i];
    if (gt && pr) tp++;
    else if (!gt && pr) fp++;
    else if (gt && !pr) fn++;
  }

  const dice = 2 * tp + fp + fn > 0 ? (2 * tp) / (2 * tp + fp + fn) : 1;
  const iou = tp + fp + fn > 0 ? tp / (tp + fp + fn) : 1;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;

  return { tp, fp, fn, dice, iou, precision, recall };
}

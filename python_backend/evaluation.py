"""
Evaluation & Explainability Validation Module (NumPy + Scikit-learn).
Computes Dice, IoU, Accuracy, Precision, Recall, F1, Sensitivity, Specificity, ROC-AUC, and QWK.
"""

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    cohen_kappa_score,
    confusion_matrix,
    precision_recall_fscore_support,
    roc_auc_score,
)


def compute_dice_and_iou(gt_mask: np.ndarray, pred_mask: np.ndarray) -> dict:
    gt = gt_mask.astype(bool)
    pr = pred_mask.astype(bool)
    intersection = np.logical_and(gt, pr).sum()
    union = np.logical_or(gt, pr).sum()
    denom_dice = gt.sum() + pr.sum()
    dice = (2.0 * intersection / denom_dice) if denom_dice > 0 else 1.0
    iou = (intersection / union) if union > 0 else 1.0
    return {"dice": float(dice), "iou": float(iou)}


def compute_classification_metrics(y_true: np.ndarray, y_pred: np.ndarray, y_probs: np.ndarray) -> dict:
    acc = accuracy_score(y_true, y_pred)
    p, r, f1, _ = precision_recall_fscore_support(y_true, y_pred, average="macro", zero_division=0)
    qwk = cohen_kappa_score(y_true, y_pred, weights="quadratic")
    auc = roc_auc_score(y_true, y_probs, multi_class="ovr", average="macro")
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1, 2, 3, 4])
    return {
        "accuracy": float(acc),
        "macro_precision": float(p),
        "macro_recall": float(r),
        "macro_f1": float(f1),
        "qwk": float(qwk),
        "macro_auc": float(auc),
        "confusion_matrix": cm.tolist(),
    }

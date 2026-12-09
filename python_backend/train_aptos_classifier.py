"""
Training Script for 5-Stage DR Severity Classifier on APTOS 2019.
Trains ResNet50 (baseline), EfficientNet-B1, or ViT-B/16 using Focal Loss or Weighted Cross-Entropy.
Evaluates with Quadratic Weighted Kappa (QWK), Accuracy, and Macro F1, saving:
  1) Best PyTorch checkpoint -> weights/dr_classifier.pth
  2) Validation predictions CSV -> weights/val_predictions.csv (compatible with the React Evaluation tab)

Usage (Colab / Kaggle / Local GPU):
  python train_aptos_classifier.py \
      --data_dir /path/to/aptos2019 \
      --arch EfficientNet-B1 \
      --loss focal \
      --epochs 20 \
      --batch_size 16
"""

import argparse
import os
import cv2
import numpy as np
import pandas as pd
import timm
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
from sklearn.model_selection import StratifiedShuffleSplit
from sklearn.metrics import cohen_kappa_score, f1_score, accuracy_score

from preprocessing import crop_retinal_roi, apply_clahe_green_channel
from classifier import FocalLoss, ARCH_TO_TIMM


class APTOSDataset(Dataset):
    def __init__(
        self,
        df: pd.DataFrame,
        img_dir: str,
        img_size: int,
        is_train: bool = True,
        augment_classes: set[int] | None = None,
    ):
        self.df = df.reset_index(drop=True)
        self.img_dir = img_dir
        self.img_size = img_size
        self.is_train = is_train
        self.augment_classes = augment_classes
        self.mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        self.std = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    def __len__(self) -> int:
        return len(self.df)

    def _resolve_path(self, id_code: str) -> str:
        for ext in (".png", ".jpg", ".jpeg"):
            p = os.path.join(self.img_dir, f"{id_code}{ext}")
            if os.path.exists(p):
                return p
        raise FileNotFoundError(f"Fundus image not found for id_code={id_code} in {self.img_dir}")

    def _apply_augmentation(self, img: np.ndarray) -> np.ndarray:
        if np.random.rand() < 0.5:
            img = cv2.flip(img, 1)
        if np.random.rand() < 0.5:
            img = cv2.flip(img, 0)
        angle = np.random.uniform(-20.0, 20.0)
        m = cv2.getRotationMatrix2D((self.img_size / 2, self.img_size / 2), angle, 1.0)
        img = cv2.warpAffine(img, m, (self.img_size, self.img_size), borderValue=(0, 0, 0))
        alpha = np.random.uniform(0.9, 1.1)
        beta = np.random.uniform(-10.0, 10.0)
        return np.clip(img.astype(np.float32) * alpha + beta, 0, 255).astype(np.uint8)

    def __getitem__(self, idx: int):
        row = self.df.iloc[idx]
        label_int = int(row["diagnosis"])
        img_path = self._resolve_path(str(row["id_code"]))
        img = cv2.imread(img_path)
        if img is None:
            raise RuntimeError(f"Failed to read image: {img_path}")

        img = crop_retinal_roi(img)
        img = cv2.resize(img, (self.img_size, self.img_size), interpolation=cv2.INTER_AREA)
        img = apply_clahe_green_channel(img, clip_limit=2.0, grid_size=8)

        force_aug = bool(row["force_augment"]) if "force_augment" in row.index else None
        if self.is_train:
            if force_aug is True:
                img = self._apply_augmentation(img)
            elif force_aug is None and (
                self.augment_classes is None or label_int in self.augment_classes
            ):
                img = self._apply_augmentation(img)

        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        norm = (rgb - self.mean) / self.std
        tensor = torch.from_numpy(np.transpose(norm, (2, 0, 1))).float()
        label = torch.tensor(label_int, dtype=torch.long)
        return tensor, label


def identify_minority_classes(train_df: pd.DataFrame, minority_ratio: float) -> tuple[dict[int, int], set[int]]:
    counts_series = train_df["diagnosis"].value_counts().sort_index().reindex([0, 1, 2, 3, 4], fill_value=0)
    counts = {int(k): int(v) for k, v in counts_series.items()}
    max_count = max(counts.values()) if counts else 0
    threshold = max_count * minority_ratio
    minority = {cls for cls, cnt in counts.items() if 0 < cnt < threshold}
    return counts, minority


def oversample_minority_df(
    train_df: pd.DataFrame,
    minority_classes: set[int],
    target_count: int,
    seed: int = 42,
) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    base_df = train_df.copy()
    base_df["force_augment"] = False
    extra_parts = [base_df]
    for cls in sorted(minority_classes):
        cls_df = train_df[train_df["diagnosis"] == cls]
        needed = target_count - len(cls_df)
        if needed > 0 and len(cls_df) > 0:
            sampled_idx = rng.choice(cls_df.index.to_numpy(), size=needed, replace=True)
            aug_df = train_df.loc[sampled_idx].copy()
            aug_df["force_augment"] = True
            extra_parts.append(aug_df)
    return pd.concat(extra_parts, ignore_index=True)


def train(args):
    os.makedirs(args.output_dir, exist_ok=True)
    csv_path = os.path.join(args.data_dir, "train.csv")
    img_dir = os.path.join(args.data_dir, "train_images")

    df = pd.read_csv(csv_path)
    splitter = StratifiedShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_idx, val_idx = next(splitter.split(df, df["diagnosis"]))
    train_df = df.iloc[train_idx].copy()
    val_df = df.iloc[val_idx].copy()

    class_counts, auto_minority = identify_minority_classes(train_df, args.minority_ratio)
    if args.augment_classes is not None:
        augment_classes = {
            int(c.strip()) for c in args.augment_classes.split(",") if c.strip() != ""
        }
    else:
        augment_classes = auto_minority

    print("Training split class distribution (minority-only augmentation):")
    for cls in range(5):
        tag = "AUGMENTED (minority)" if cls in augment_classes else "UNCHANGED (majority)"
        print(f"  Class {cls}: {class_counts[cls]:4d} images -> {tag}")

    if args.oversample_minority and augment_classes:
        non_zero = [c for c in class_counts.values() if c > 0]
        target_count = int(max(non_zero) * args.minority_ratio)
        train_df = oversample_minority_df(train_df, augment_classes, target_count=target_count)
        print(
            f"Oversampled minority classes {sorted(augment_classes)} with augmented copies "
            f"up to {target_count} images/class (total train rows: {len(train_df)})."
        )

    img_size = 224 if args.arch == "ViT-B/16" else args.img_size
    train_ds = APTOSDataset(
        train_df,
        img_dir,
        img_size=img_size,
        is_train=True,
        augment_classes=augment_classes,
    )
    val_ds = APTOSDataset(val_df, img_dir, img_size=img_size, is_train=False)

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=2, pin_memory=True)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False, num_workers=2, pin_memory=True)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    timm_name = ARCH_TO_TIMM[args.arch]
    model = timm.create_model(timm_name, pretrained=True, num_classes=5).to(device)

    counts = train_df["diagnosis"].value_counts().sort_index().reindex([0, 1, 2, 3, 4], fill_value=1).values
    weights = torch.tensor(counts.sum() / (5.0 * counts), dtype=torch.float32, device=device)

    if args.loss == "focal":
        criterion = FocalLoss(gamma=2.0, weight=weights)
    else:
        criterion = nn.CrossEntropyLoss(weight=weights)

    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)

    best_qwk = -1.0
    ckpt_path = os.path.join(args.output_dir, "dr_classifier.pth")
    val_csv_path = os.path.join(args.output_dir, "val_predictions.csv")

    for epoch in range(1, args.epochs + 1):
        model.train()
        running_loss = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            logits = model(x)
            loss = criterion(logits, y)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * x.size(0)
        scheduler.step()

        # Validation
        model.eval()
        all_true, all_pred, all_probs = [], [], []
        with torch.no_grad():
            for x, y in val_loader:
                x = x.to(device)
                logits = model(x)
                probs = torch.softmax(logits, dim=1).cpu().numpy()
                preds = np.argmax(probs, axis=1)
                all_true.extend(y.numpy().tolist())
                all_pred.extend(preds.tolist())
                all_probs.extend(probs.tolist())

        qwk = cohen_kappa_score(all_true, all_pred, weights="quadratic")
        acc = accuracy_score(all_true, all_pred)
        macro_f1 = f1_score(all_true, all_pred, average="macro", zero_division=0)
        train_loss = running_loss / len(train_ds)

        print(
            f"Epoch {epoch:02d}/{args.epochs} | Train Loss: {train_loss:.4f} | "
            f"Val Acc: {acc:.4f} | Macro F1: {macro_f1:.4f} | QWK: {qwk:.4f}"
        )

        if qwk > best_qwk:
            best_qwk = qwk
            torch.save(
                {
                    "architecture": args.arch,
                    "timm_name": timm_name,
                    "img_size": img_size,
                    "best_qwk": float(best_qwk),
                    "augmented_classes": sorted(augment_classes),
                    "state_dict": model.state_dict(),
                },
                ckpt_path,
            )
            val_out = pd.DataFrame(
                {
                    "y_true": all_true,
                    "y_pred": all_pred,
                    "p0": [p[0] for p in all_probs],
                    "p1": [p[1] for p in all_probs],
                    "p2": [p[2] for p in all_probs],
                    "p3": [p[3] for p in all_probs],
                    "p4": [p[4] for p in all_probs],
                }
            )
            val_out.to_csv(val_csv_path, index=False)
            print(f"  -> Saved new best checkpoint ({ckpt_path}) & CSV ({val_csv_path})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train DR Classifier on APTOS 2019")
    parser.add_argument("--data_dir", type=str, required=True, help="Path containing train.csv and train_images/")
    parser.add_argument("--output_dir", type=str, default="weights")
    parser.add_argument("--arch", type=str, default="EfficientNet-B1", choices=["EfficientNet-B1", "ViT-B/16", "ResNet50"])
    parser.add_argument("--loss", type=str, default="focal", choices=["focal", "ce"])
    parser.add_argument("--img_size", type=int, default=512)
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--batch_size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument(
        "--minority_ratio",
        type=float,
        default=0.5,
        help="Auto-augment classes with fewer than ratio * max_class_count train images (default: 0.5)",
    )
    parser.add_argument(
        "--augment_classes",
        type=str,
        default=None,
        help="Optional comma-separated class indices to augment, e.g. '1,3,4' (overrides auto-detection)",
    )
    parser.add_argument(
        "--oversample_minority",
        action="store_true",
        help="Keep originals unaugmented and append augmented copies for minority classes up to minority_ratio * max_class_count",
    )
    train(parser.parse_args())

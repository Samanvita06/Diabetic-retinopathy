"""
Training Script for 4-Channel Retinal Lesion Segmentation U-Net (MA, HE, EX, CWS).
Designed for pixel-annotated datasets such as IDRiD, FGADR, or MAPLES-DR.

Expected directory structure under --data_dir:
  images/   -> fundus images (.jpg / .png)
  masks/
    MA/     -> binary mask per image (same filename stem)
    HE/
    EX/
    CWS/

Usage:
  python train_lesion_unet.py --data_dir /path/to/idrid_or_fgadr --epochs 40 --batch_size 8
"""

import argparse
import glob
import os
import cv2
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader

from preprocessing import apply_clahe_green_channel
from segmentation_unet import LesionUNet

LESION_TYPES = ["MA", "HE", "EX", "CWS"]


def _read_binary_mask(mask_root: str, stem: str, lesion_code: str, img_size: int | None = None) -> np.ndarray | None:
    folder = os.path.join(mask_root, lesion_code)
    for ext in (".png", ".tif", ".jpg", ".bmp"):
        p = os.path.join(folder, f"{stem}{ext}")
        if os.path.exists(p):
            m = cv2.imread(p, cv2.IMREAD_COLOR)
            if m is not None:
                # Using max across RGB channels safely supports both white PNGs and pure-red IDRiD .tif masks
                binary = (np.max(m, axis=2) > 30).astype(np.float32)
                if img_size is not None:
                    binary = cv2.resize(binary, (img_size, img_size), interpolation=cv2.INTER_NEAREST)
                return binary
    return None


def scan_lesion_counts(
    image_paths: list[str],
    mask_root: str,
    minority_ratio: float,
) -> tuple[dict[str, int], dict[str, set[str]], set[str]]:
    img_counts = {code: 0 for code in LESION_TYPES}
    present_by_code: dict[str, set[str]] = {code: set() for code in LESION_TYPES}
    for img_path in image_paths:
        stem = os.path.splitext(os.path.basename(img_path))[0]
        for code in LESION_TYPES:
            mask = _read_binary_mask(mask_root, stem, code, img_size=None)
            if mask is not None and np.any(mask > 0):
                img_counts[code] += 1
                present_by_code[code].add(img_path)

    max_count = max(img_counts.values()) if img_counts else 0
    threshold = max_count * minority_ratio
    minority = {code for code, cnt in img_counts.items() if 0 < cnt < threshold}
    return img_counts, present_by_code, minority


class LesionSegmentationDataset(Dataset):
    def __init__(
        self,
        image_paths: list[str],
        mask_root: str,
        img_size: int = 512,
        is_train: bool = True,
        augment_lesions: set[str] | None = None,
        force_augment_flags: list[bool] | None = None,
    ):
        self.image_paths = image_paths
        self.mask_root = mask_root
        self.img_size = img_size
        self.is_train = is_train
        self.augment_indices = (
            {i for i, code in enumerate(LESION_TYPES) if code in augment_lesions}
            if augment_lesions is not None
            else None
        )
        self.force_augment_flags = force_augment_flags
        self.mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        self.std = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    def __len__(self) -> int:
        return len(self.image_paths)

    def _load_mask(self, stem: str, lesion_code: str) -> np.ndarray:
        mask = _read_binary_mask(self.mask_root, stem, lesion_code, img_size=self.img_size)
        if mask is not None:
            return mask
        return np.zeros((self.img_size, self.img_size), dtype=np.float32)

    def _apply_synced_augmentation(self, img: np.ndarray, masks: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        if np.random.rand() < 0.5:
            img = cv2.flip(img, 1)
            masks = masks[:, :, ::-1].copy()
        if np.random.rand() < 0.5:
            img = cv2.flip(img, 0)
            masks = masks[:, ::-1, :].copy()
        angle = np.random.uniform(-20.0, 20.0)
        m = cv2.getRotationMatrix2D((self.img_size / 2, self.img_size / 2), angle, 1.0)
        img = cv2.warpAffine(img, m, (self.img_size, self.img_size), borderValue=(0, 0, 0))
        rot_masks = np.stack(
            [
                cv2.warpAffine(
                    masks[c],
                    m,
                    (self.img_size, self.img_size),
                    flags=cv2.INTER_NEAREST,
                    borderValue=0,
                )
                for c in range(masks.shape[0])
            ],
            axis=0,
        )
        alpha = np.random.uniform(0.9, 1.1)
        beta = np.random.uniform(-10.0, 10.0)
        img = np.clip(img.astype(np.float32) * alpha + beta, 0, 255).astype(np.uint8)
        return img, rot_masks

    def __getitem__(self, idx: int):
        img_path = self.image_paths[idx]
        stem = os.path.splitext(os.path.basename(img_path))[0]

        img = cv2.imread(img_path)
        if img is None:
            raise RuntimeError(f"Failed to read image: {img_path}")
        img = cv2.resize(img, (self.img_size, self.img_size), interpolation=cv2.INTER_AREA)
        img = apply_clahe_green_channel(img, clip_limit=2.0, grid_size=8)

        masks = np.stack([self._load_mask(stem, code) for code in LESION_TYPES], axis=0)

        if self.is_train:
            if self.force_augment_flags is not None:
                should_aug = self.force_augment_flags[idx]
            elif self.augment_indices is None:
                should_aug = True
            else:
                should_aug = any(np.any(masks[c] > 0) for c in self.augment_indices)

            if should_aug:
                img, masks = self._apply_synced_augmentation(img, masks)

        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        norm = (rgb - self.mean) / self.std
        x = torch.from_numpy(np.transpose(norm, (2, 0, 1))).float()
        y = torch.from_numpy(masks).float()
        return x, y


def dice_bce_loss(logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
    bce = nn.functional.binary_cross_entropy(logits, targets)
    smooth = 1e-6
    inter = (logits * targets).sum(dim=(2, 3))
    union = logits.sum(dim=(2, 3)) + targets.sum(dim=(2, 3))
    dice_loss = 1.0 - ((2.0 * inter + smooth) / (union + smooth)).mean()
    return 0.5 * bce + 0.5 * dice_loss


def train(args):
    os.makedirs(args.output_dir, exist_ok=True)
    img_dir = os.path.join(args.data_dir, "images")
    mask_dir = os.path.join(args.data_dir, "masks")
    all_imgs = sorted(
        glob.glob(os.path.join(img_dir, "*.jpg"))
        + glob.glob(os.path.join(img_dir, "*.png"))
    )
    if len(all_imgs) < 4:
        raise RuntimeError(f"Expected training images under {img_dir}")

    split = int(0.8 * len(all_imgs))
    train_imgs = all_imgs[:split]
    val_imgs = all_imgs[split:]

    img_counts, present_by_code, auto_minority = scan_lesion_counts(
        train_imgs, mask_dir, args.minority_ratio
    )
    if args.augment_lesions is not None:
        augment_lesions = {
            c.strip().upper()
            for c in args.augment_lesions.split(",")
            if c.strip().upper() in LESION_TYPES
        }
    else:
        augment_lesions = auto_minority

    print("Training split lesion presence (minority-only synchronized augmentation):")
    for code in LESION_TYPES:
        tag = "AUGMENTED (minority)" if code in augment_lesions else "UNCHANGED (majority)"
        print(f"  {code:3s}: {img_counts[code]:4d}/{len(train_imgs)} images -> {tag}")

    force_flags = None
    if args.oversample_minority and augment_lesions:
        rng = np.random.default_rng(42)
        target_count = int(max(img_counts.values()) * args.minority_ratio)
        expanded_imgs = list(train_imgs)
        force_flags = [False] * len(train_imgs)
        for code in sorted(augment_lesions):
            pool = sorted(present_by_code[code])
            needed = target_count - len(pool)
            if needed > 0 and pool:
                extras = rng.choice(pool, size=needed, replace=True).tolist()
                expanded_imgs.extend(extras)
                force_flags.extend([True] * len(extras))
        train_imgs = expanded_imgs
        print(
            f"Oversampled images containing minority lesions {sorted(augment_lesions)} "
            f"(total train items: {len(train_imgs)})."
        )

    train_ds = LesionSegmentationDataset(
        train_imgs,
        mask_dir,
        args.img_size,
        is_train=True,
        augment_lesions=augment_lesions,
        force_augment_flags=force_flags,
    )
    val_ds = LesionSegmentationDataset(val_imgs, mask_dir, args.img_size, is_train=False)

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=2)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False, num_workers=2)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = LesionUNet(in_channels=3, num_lesion_classes=4).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)

    best_dice = -1.0
    start_epoch = 1
    ckpt_path = os.path.join(args.output_dir, "lesion_unet.pth")
    last_ckpt_path = os.path.join(args.output_dir, "lesion_unet_last.pth")

    if args.resume:
        if not os.path.isfile(args.resume):
            raise FileNotFoundError(f"Resume checkpoint not found: {args.resume}")
        ckpt = torch.load(args.resume, map_location=device)
        state = ckpt["state_dict"] if "state_dict" in ckpt else ckpt
        model.load_state_dict(state)
        if "optimizer_state_dict" in ckpt:
            optimizer.load_state_dict(ckpt["optimizer_state_dict"])
        best_dice = float(ckpt.get("best_mean_dice", -1.0))
        saved_epoch = int(ckpt.get("epoch", 0))
        start_epoch = args.start_epoch if args.start_epoch is not None else (saved_epoch + 1)
        print(
            f"Resumed from {args.resume} | best_mean_dice={best_dice:.4f} | "
            f"continuing from Epoch {start_epoch} to {args.epochs}"
        )

    for epoch in range(start_epoch, args.epochs + 1):
        model.train()
        train_loss = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            probs = model(x)
            loss = dice_bce_loss(probs, y)
            loss.backward()
            optimizer.step()
            train_loss += loss.item() * x.size(0)

        model.eval()
        inter_sum = np.zeros(4, dtype=np.float64)
        union_sum = np.zeros(4, dtype=np.float64)
        with torch.no_grad():
            for x, y in val_loader:
                probs = (model(x.to(device)).cpu().numpy() > 0.5).astype(np.float32)
                gt = y.numpy()
                for c in range(4):
                    inter_sum[c] += np.sum(probs[:, c] * gt[:, c])
                    union_sum[c] += np.sum(probs[:, c]) + np.sum(gt[:, c])

        per_class_dice = [(2.0 * inter_sum[c] + 1e-6) / (union_sum[c] + 1e-6) for c in range(4)]
        mean_dice = float(np.mean(per_class_dice))
        print(
            f"Epoch {epoch:02d}/{args.epochs} | Loss: {train_loss / len(train_ds):.4f} | "
            f"Mean Dice: {mean_dice:.4f} (MA={per_class_dice[0]:.3f}, HE={per_class_dice[1]:.3f}, "
            f"EX={per_class_dice[2]:.3f}, CWS={per_class_dice[3]:.3f})"
        )

        checkpoint_payload = {
            "epoch": epoch,
            "img_size": args.img_size,
            "best_mean_dice": max(best_dice, mean_dice),
            "augmented_lesions": sorted(augment_lesions),
            "state_dict": model.state_dict(),
            "optimizer_state_dict": optimizer.state_dict(),
        }
        torch.save(checkpoint_payload, last_ckpt_path)

        if mean_dice > best_dice:
            best_dice = mean_dice
            checkpoint_payload["best_mean_dice"] = best_dice
            torch.save(checkpoint_payload, ckpt_path)
            print(f"  -> Saved new best U-Net checkpoint ({ckpt_path})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train 4-Class Lesion U-Net")
    parser.add_argument("--data_dir", type=str, required=True)
    parser.add_argument("--output_dir", type=str, default="weights")
    parser.add_argument("--img_size", type=int, default=512)
    parser.add_argument("--epochs", type=int, default=40)
    parser.add_argument("--batch_size", type=int, default=8)
    parser.add_argument("--lr", type=float, default=5e-4)
    parser.add_argument(
        "--minority_ratio",
        type=float,
        default=0.75,
        help="Auto-augment lesion classes present in fewer than ratio * max_lesion_image_count train images (default: 0.75)",
    )
    parser.add_argument(
        "--augment_lesions",
        type=str,
        default=None,
        help="Optional comma-separated lesion codes to augment, e.g. 'CWS,MA' (overrides auto-detection)",
    )
    parser.add_argument(
        "--oversample_minority",
        action="store_true",
        help="Keep originals unaugmented and append augmented copies for images containing minority lesions",
    )
    parser.add_argument(
        "--resume",
        type=str,
        default=None,
        help="Path to an existing checkpoint (e.g. weights/lesion_unet.pth) to resume training from",
    )
    parser.add_argument(
        "--start_epoch",
        type=int,
        default=None,
        help="Optional epoch number to resume from if checkpoint has no saved epoch key",
    )
    train(parser.parse_args())

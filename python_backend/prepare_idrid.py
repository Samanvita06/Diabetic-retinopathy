"""
Dataset Preparation Script for IDRiD Segmentation (A. Segmentation).
Keeps your original downloaded IDRiD folders untouched and builds the exact
clean structure required by train_lesion_unet.py:
  <out_dir>/
    images/  (IDRiD_01.jpg, ...)
    masks/
      MA/    (IDRiD_01.png, ...)
      HE/    (IDRiD_01.png, ...)
      EX/    (IDRiD_01.png, ...)
      CWS/   (IDRiD_01.png, ...)

Also strips _MA / _HE / _EX / _SE suffixes and converts pure-red .tif masks
into clean 0/255 binary PNGs.

Usage:
  python prepare_idrid.py \
      --raw_img_dir "C:/path/to/IDRiD/1. Original Images/a. Training Set" \
      --raw_mask_root "C:/path/to/IDRiD/2. All Segmentation Groundtruths/a. Training Set" \
      --out_dir "C:/path/to/lesion_data"
"""

import argparse
import glob
import os
import shutil
import cv2
import numpy as np


FOLDER_MAP = {
    "MA": ("1. Microaneurysms", "_MA"),
    "HE": ("2. Haemorrhages", "_HE"),
    "EX": ("3. Hard Exudates", "_EX"),
    "CWS": ("4. Soft Exudates", "_SE"),
}


def find_subfolder(root: str, target_name: str, fallback_keyword: str) -> str | None:
    direct = os.path.join(root, target_name)
    if os.path.isdir(direct):
        return direct
    for entry in os.listdir(root):
        full = os.path.join(root, entry)
        if os.path.isdir(full) and fallback_keyword.lower() in entry.lower():
            return full
    return None


def prepare(raw_img_dir: str, raw_mask_root: str, out_dir: str) -> None:
    if not os.path.isdir(raw_img_dir):
        raise FileNotFoundError(f"Image directory not found: {raw_img_dir}")
    if not os.path.isdir(raw_mask_root):
        raise FileNotFoundError(f"Mask root directory not found: {raw_mask_root}")

    out_img_dir = os.path.join(out_dir, "images")
    os.makedirs(out_img_dir, exist_ok=True)

    img_files = sorted(
        glob.glob(os.path.join(raw_img_dir, "*.jpg"))
        + glob.glob(os.path.join(raw_img_dir, "*.jpeg"))
        + glob.glob(os.path.join(raw_img_dir, "*.png"))
    )
    if not img_files:
        raise RuntimeError(f"No .jpg/.jpeg/.png images found in: {raw_img_dir}")

    for p in img_files:
        shutil.copy2(p, os.path.join(out_img_dir, os.path.basename(p)))

    print(f"Copied {len(img_files)} original images -> {out_img_dir}")

    keywords = {
        "MA": "microaneurysm",
        "HE": "haemorrhage",
        "EX": "hard exudate",
        "CWS": "soft exudate",
    }

    for code, (subfolder_name, suffix) in FOLDER_MAP.items():
        out_mask_dir = os.path.join(out_dir, "masks", code)
        os.makedirs(out_mask_dir, exist_ok=True)

        src_dir = find_subfolder(raw_mask_root, subfolder_name, keywords[code])
        if src_dir is None:
            print(f"  [WARN] Subfolder '{subfolder_name}' not found under {raw_mask_root}; {code} will have 0 masks.")
            continue

        mask_files = sorted(glob.glob(os.path.join(src_dir, "*")))
        saved = 0
        for p in mask_files:
            if not os.path.isfile(p):
                continue
            stem = os.path.splitext(os.path.basename(p))[0]
            if stem.endswith(suffix):
                stem = stem[: -len(suffix)]
            m = cv2.imread(p, cv2.IMREAD_COLOR)
            if m is None:
                continue
            # Handle pure-red .tif masks as well as standard grayscale/white masks
            binary = (np.max(m, axis=2) > 0).astype(np.uint8) * 255
            cv2.imwrite(os.path.join(out_mask_dir, f"{stem}.png"), binary)
            saved += 1

        print(f"  Prepared {saved:3d} {code:3s} masks -> {out_mask_dir}")

    print("\nDone! Now run training with:")
    print(f'  python train_lesion_unet.py --data_dir "{out_dir}" --output_dir weights --img_size 512 --epochs 60 --batch_size 4')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Prepare IDRiD segmentation folders for train_lesion_unet.py")
    parser.add_argument("--raw_img_dir", type=str, required=True, help="Path to IDRiD 'a. Training Set' original images")
    parser.add_argument("--raw_mask_root", type=str, required=True, help="Path to IDRiD 'a. Training Set' segmentation groundtruths")
    parser.add_argument("--out_dir", type=str, default="lesion_data", help="Output folder where images/ and masks/ will be created")
    args = parser.parse_args()
    prepare(args.raw_img_dir, args.raw_mask_root, args.out_dir)

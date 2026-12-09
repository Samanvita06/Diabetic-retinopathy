"""
Modular Retinal Lesion Segmentation Module (PyTorch U-Net).
Segments 4 retinal lesion categories:
  MA  - Microaneurysms
  HE  - Hemorrhages
  EX  - Hard Exudates
  CWS - Cotton-Wool Spots
Trained independently on FGADR / IDRiD / MAPLES-DR pixel-level masks.
"""

import os
import cv2
import numpy as np
import torch
import torch.nn as nn


class DoubleConv(nn.Module):
    def __init__(self, in_ch: int, out_ch: int):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(in_ch, out_ch, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_ch, out_ch, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


class LesionUNet(nn.Module):
    def __init__(self, in_channels: int = 3, num_lesion_classes: int = 4):
        super().__init__()
        self.enc1 = DoubleConv(in_channels, 64)
        self.enc2 = DoubleConv(64, 128)
        self.enc3 = DoubleConv(128, 256)
        self.pool = nn.MaxPool2d(2)
        self.up2 = nn.ConvTranspose2d(256, 128, kernel_size=2, stride=2)
        self.dec2 = DoubleConv(256, 128)
        self.up1 = nn.ConvTranspose2d(128, 64, kernel_size=2, stride=2)
        self.dec1 = DoubleConv(128, 64)
        self.out_conv = nn.Conv2d(64, num_lesion_classes, kernel_size=1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        e1 = self.enc1(x)
        e2 = self.enc2(self.pool(e1))
        b = self.enc3(self.pool(e2))
        d2 = self.dec2(torch.cat([self.up2(b), e2], dim=1))
        d1 = self.dec1(torch.cat([self.up1(d2), e1], dim=1))
        return torch.sigmoid(self.out_conv(d1))


class LesionUNetSegmenter:
    def __init__(self, checkpoint_path: str | None = None):
        self.checkpoint_path = checkpoint_path or os.getenv("LESION_UNET_WEIGHTS", "weights/lesion_unet.pth")
        self.lesion_channels = ["MA", "HE", "EX", "CWS"]
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model = None

        if self.checkpoint_path and os.path.exists(self.checkpoint_path):
            ckpt = torch.load(self.checkpoint_path, map_location=self.device)
            self.model = LesionUNet(in_channels=3, num_lesion_classes=4)
            state = ckpt["state_dict"] if "state_dict" in ckpt else ckpt
            self.model.load_state_dict(state)
            self.model.to(self.device).eval()

    def segment(self, tensor_nchw: np.ndarray, threshold: float = 0.5) -> dict:
        if self.model is None:
            raise RuntimeError(
                f"No trained U-Net checkpoint found at '{self.checkpoint_path}'. "
                "Run train_lesion_unet.py first or set LESION_UNET_WEIGHTS."
            )
        with torch.no_grad():
            probs = self.model(torch.from_numpy(tensor_nchw).to(self.device)).cpu().numpy()[0]

        h, w = probs.shape[1], probs.shape[2]
        lesions_out = {}

        for i, code in enumerate(self.lesion_channels):
            prob_map = probs[i]
            binary = (prob_map > threshold).astype(np.uint8)
            num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(binary)

            blobs = []
            for lbl in range(1, num_labels):
                area = stats[lbl, cv2.CC_STAT_AREA]
                if area < 4:
                    continue
                bx = stats[lbl, cv2.CC_STAT_LEFT]
                by = stats[lbl, cv2.CC_STAT_TOP]
                bw = stats[lbl, cv2.CC_STAT_WIDTH]
                bh = stats[lbl, cv2.CC_STAT_HEIGHT]
                cx, cy = centroids[lbl]
                comp_conf = float(np.mean(prob_map[labels == lbl]))
                blobs.append({
                    "x": float(cx / w),
                    "y": float(cy / h),
                    "rx": float(max(0.01, (bw / 2.0) / w)),
                    "ry": float(max(0.01, (bh / 2.0) / h)),
                    "confidence": comp_conf,
                })

            area_pct = float(np.mean(binary) * 100.0)
            mean_conf = float(np.mean(prob_map[binary == 1])) if np.any(binary) else 0.0
            lesions_out[code] = {
                "code": code,
                "detected": len(blobs) > 0,
                "count": len(blobs),
                "areaPercent": round(area_pct, 3),
                "meanConfidence": round(mean_conf, 3),
                "blobs": blobs[:40],
            }

        return {"lesions": lesions_out}

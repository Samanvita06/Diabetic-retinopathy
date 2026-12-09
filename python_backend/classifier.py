"""
Modular 5-Stage DR Severity Classification Module (PyTorch).
Supports ResNet50 (baseline), EfficientNet-B1, and Vision Transformer (ViT-B/16),
with Cross-Entropy or Focal Loss for imbalanced APTOS 2019 grading.
"""

import os
import numpy as np
import timm
import torch
import torch.nn as nn
import torch.nn.functional as F

ARCH_TO_TIMM = {
    "EfficientNet-B1": "efficientnet_b1",
    "ViT-B/16": "vit_base_patch16_224",
    "ResNet50": "resnet50",
}


class FocalLoss(nn.Module):
    def __init__(self, gamma: float = 2.0, weight: torch.Tensor | None = None):
        super().__init__()
        self.gamma = gamma
        self.weight = weight

    def forward(self, logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
        ce = F.cross_entropy(logits, targets, reduction="none", weight=self.weight)
        pt = torch.exp(-ce)
        return (((1.0 - pt) ** self.gamma) * ce).mean()


class DRSeverityClassifier:
    def __init__(self, architecture: str = "EfficientNet-B1", checkpoint_path: str | None = None):
        self.architecture = architecture
        self.checkpoint_path = checkpoint_path or os.getenv("DR_CLASSIFIER_WEIGHTS", "weights/dr_classifier.pth")
        self.classes = [
            "No DR",
            "Mild NPDR",
            "Moderate NPDR",
            "Severe NPDR",
            "Proliferative DR",
        ]
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model = None
        self.img_size = 224 if architecture == "ViT-B/16" else 512

        if self.checkpoint_path and os.path.exists(self.checkpoint_path):
            ckpt = torch.load(self.checkpoint_path, map_location=self.device)
            ckpt_arch = ckpt.get("architecture", architecture)
            timm_name = ckpt.get("timm_name", ARCH_TO_TIMM.get(ckpt_arch, "efficientnet_b1"))
            self.img_size = int(ckpt.get("img_size", self.img_size))
            self.architecture = ckpt_arch
            self.model = timm.create_model(timm_name, pretrained=False, num_classes=5)
            state = ckpt["state_dict"] if "state_dict" in ckpt else ckpt
            self.model.load_state_dict(state)
            self.model.to(self.device).eval()

    def predict(self, tensor_nchw: np.ndarray) -> dict:
        if self.model is None:
            raise RuntimeError(
                f"No trained classifier checkpoint found at '{self.checkpoint_path}'. "
                "Run train_aptos_classifier.py first or set DR_CLASSIFIER_WEIGHTS."
            )
        with torch.no_grad():
            x = torch.from_numpy(tensor_nchw).to(self.device)
            if x.shape[-1] != self.img_size:
                x = F.interpolate(x, size=(self.img_size, self.img_size), mode="bilinear", align_corners=False)
            logits = self.model(x)
            probs = F.softmax(logits, dim=1).cpu().numpy()[0]
            pred_idx = int(np.argmax(probs))
            entropy = float(-np.sum(probs * np.log(np.clip(probs, 1e-8, 1.0))))
            return {
                "modelConnected": True,
                "clinicallyValid": False,  # Research screening prototype
                "architecture": self.architecture,
                "predictedStage": pred_idx,
                "probabilities": [float(p) for p in probs],
                "confidence": float(probs[pred_idx]),
                "entropy": entropy,
                "uncertaintyWarning": (
                    f"Elevated prediction entropy ({entropy:.2f}). Ophthalmologist review recommended."
                    if probs[pred_idx] < 0.72 or entropy > 0.95
                    else None
                ),
            }

"""
Explainable AI Module (Grad-CAM & Regional Occlusion Attribution).
Computes spatial class-discriminative saliency maps from the loaded PyTorch classifier
and quadrant/regional importance scores matching the frontend XAI schema.
"""

import numpy as np
import torch
import torch.nn.functional as F
from pytorch_grad_cam import GradCAM


def _find_target_layer(model, architecture: str):
    if "ResNet" in architecture and hasattr(model, "layer4"):
        return [model.layer4[-1]]
    if "EfficientNet" in architecture and hasattr(model, "conv_head"):
        return [model.conv_head]
    # Generic fallback: last Conv2d layer
    conv_layers = [m for m in model.modules() if isinstance(m, torch.nn.Conv2d)]
    if conv_layers:
        return [conv_layers[-1]]
    raise RuntimeError(f"Could not resolve target Grad-CAM layer for {architecture}")


def generate_gradcam_and_shap(classifier, tensor_nchw: np.ndarray) -> dict:
    if classifier.model is None:
        raise RuntimeError(
            "Trained classifier weights required to compute Grad-CAM gradients and attributions."
        )

    x = torch.from_numpy(tensor_nchw).to(classifier.device)
    if x.shape[-1] != classifier.img_size:
        x = F.interpolate(
            x,
            size=(classifier.img_size, classifier.img_size),
            mode="bilinear",
            align_corners=False,
        )

    target_layers = _find_target_layer(classifier.model, classifier.architecture)
    cam = GradCAM(model=classifier.model, target_layers=target_layers)
    grayscale_cam = cam(input_tensor=x, targets=None)[0]  # H x W in [0, 1]

    # Extract top spatial saliency peaks from the 4x4 grid for overlay hotspots
    h, w = grayscale_cam.shape
    hotspots = []
    grid = 4
    cell_h, cell_w = h // grid, w // grid
    quadrant_names = [
        "Superonasal", "Superior Arcade", "Superotemporal", "Temporal Periphery",
        "Nasal Mid-Periphery", "Central Macula", "Perimacular Zone", "Optic Disc Region",
        "Inferonasal", "Inferior Macula", "Inferotemporal", "Lateral Field",
        "Inferior Periphery", "Inferior Arcade", "Inferior Temporal", "Outer Periphery",
    ]
    for gy in range(grid):
        for gx in range(grid):
            patch = grayscale_cam[gy * cell_h:(gy + 1) * cell_h, gx * cell_w:(gx + 1) * cell_w]
            peak = float(np.max(patch))
            if peak >= 0.45:
                py, px = np.unravel_index(np.argmax(patch), patch.shape)
                hotspots.append({
                    "x": float((gx * cell_w + px) / w),
                    "y": float((gy * cell_h + py) / h),
                    "sigma": 0.14,
                    "intensity": round(peak, 3),
                    "anatomicalLabel": quadrant_names[gy * grid + gx],
                })
    hotspots.sort(key=lambda item: item["intensity"], reverse=True)

    # Regional occlusion sensitivity as fast Shapley-style spatial attribution
    with torch.no_grad():
        base_probs = torch.softmax(classifier.model(x), dim=1)[0]
        pred_cls = int(torch.argmax(base_probs).item())
        base_score = float(base_probs[pred_cls].item())

        regions = [
            ("Central Macular Zone", "Macula", 0.3, 0.7, 0.3, 0.7),
            ("Superior Vascular Arcade", "Superior Retina", 0.15, 0.85, 0.1, 0.35),
            ("Inferior Vascular Arcade", "Inferior Retina", 0.15, 0.85, 0.65, 0.9),
            ("Nasal Retinal Quadrant", "Nasal Field", 0.05, 0.35, 0.25, 0.75),
            ("Temporal Retinal Quadrant", "Temporal Field", 0.65, 0.95, 0.25, 0.75),
        ]
        shap_attributions = []
        for feat_name, reg_name, x0, x1, y0, y1 in regions:
            occluded = x.clone()
            occluded[:, :, int(y0 * classifier.img_size):int(y1 * classifier.img_size), int(x0 * classifier.img_size):int(x1 * classifier.img_size)] = 0.0
            occ_prob = float(torch.softmax(classifier.model(occluded), dim=1)[0, pred_cls].item())
            contrib = base_score - occ_prob
            shap_attributions.append({
                "feature": feat_name,
                "region": reg_name,
                "contribution": round(contrib, 3),
            })

    return {
        "gradCamHotspots": hotspots[:5],
        "shapAttributions": shap_attributions,
    }

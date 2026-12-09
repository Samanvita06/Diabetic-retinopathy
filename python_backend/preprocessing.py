"""
Retinal Image Preprocessing Module (OpenCV + NumPy).
Includes retinal ROI cropping, resizing, green-channel CLAHE, normalization, and training augmentations.
"""

import cv2
import numpy as np


def crop_retinal_roi(image_bgr: np.ndarray, threshold: int = 12) -> np.ndarray:
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    mask = gray > threshold
    coords = np.argwhere(mask)
    if coords.size == 0:
        return image_bgr
    y0, x0 = coords.min(axis=0)
    y1, x1 = coords.max(axis=0) + 1
    return image_bgr[y0:y1, x0:x1]


def apply_clahe_green_channel(image_bgr: np.ndarray, clip_limit: float = 2.0, grid_size: int = 8) -> np.ndarray:
    b, g, r = cv2.split(image_bgr)
    clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=(grid_size, grid_size))
    g_enh = clahe.apply(g)
    return cv2.merge((b, g_enh, r))


def preprocess_fundus_image(image_bgr: np.ndarray, target_size: int = 512) -> dict:
    cropped = crop_retinal_roi(image_bgr)
    resized = cv2.resize(cropped, (target_size, target_size), interpolation=cv2.INTER_AREA)
    enhanced = apply_clahe_green_channel(resized)

    rgb = cv2.cvtColor(enhanced, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    normalized = (rgb - mean) / std
    tensor = np.transpose(normalized, (2, 0, 1))[None, ...]  # NCHW

    return {
        "cropped_bgr": cropped,
        "enhanced_bgr": enhanced,
        "normalized_tensor": tensor,
    }

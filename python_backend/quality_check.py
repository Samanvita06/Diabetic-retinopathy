"""
Retinal Image Quality Assessment Module (OpenCV + NumPy).
Checks blur (Laplacian variance), illumination, over/underexposure, and retinal FOV.
"""

import cv2
import numpy as np


def assess_retinal_quality(image_bgr: np.ndarray) -> dict:
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    mask = gray > 15
    retina_pixels = gray[mask]

    if retina_pixels.size == 0:
        return {
            "verdict": "Poor Quality",
            "issues": ["No retinal field of view detected."],
            "canProceedAutomatically": False,
        }

    fov_ratio = float(retina_pixels.size) / float(gray.size)
    laplacian = cv2.Laplacian(gray, cv2.CV_64F)
    blur_score = float(np.var(laplacian[mask]))

    mean_luma = float(np.mean(retina_pixels))
    under_ratio = float(np.mean(retina_pixels < 40))
    over_ratio = float(np.mean(retina_pixels > 228))

    issues = []
    if blur_score < 45.0:
        issues.append(f"Blur detected (Laplacian variance={blur_score:.2f})")
    if under_ratio > 0.28 or mean_luma < 68.0:
        issues.append(f"Underexposure / poor illumination ({under_ratio*100:.1f}% dark pixels)")
    if over_ratio > 0.14:
        issues.append(f"Overexposure / specular glare ({over_ratio*100:.1f}% saturated pixels)")
    if fov_ratio < 0.34:
        issues.append(f"Incomplete retinal field of view ({fov_ratio*100:.1f}% coverage)")

    verdict = "Good Quality"
    if blur_score < 22.0 or under_ratio > 0.36 or over_ratio > 0.22 or len(issues) >= 2:
        verdict = "Poor Quality"
    elif len(issues) == 1:
        verdict = "Acceptable Quality"

    return {
        "verdict": verdict,
        "blurScore": round(blur_score, 2),
        "meanLuminance": round(mean_luma, 1),
        "underexposedRatio": round(under_ratio, 3),
        "overexposedRatio": round(over_ratio, 3),
        "fovCoverageRatio": round(fov_ratio, 3),
        "issues": issues,
        "canProceedAutomatically": verdict != "Poor Quality",
    }

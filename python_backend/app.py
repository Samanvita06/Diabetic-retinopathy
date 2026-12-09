"""
Modular Python FastAPI Reference Server for Lesion-Aware Explainable AI DR Screening.
Connect this server to the React frontend via the External Model API settings panel.
"""

import base64
import os
import cv2
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from quality_check import assess_retinal_quality
from preprocessing import preprocess_fundus_image
from classifier import DRSeverityClassifier
from segmentation_unet import LesionUNetSegmenter
from explainability import generate_gradcam_and_shap

app = FastAPI(
    title="Lesion-Aware Explainable AI DR Screening Backend",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Lazy-loaded model cache
_CLASSIFIER_CACHE: dict[str, DRSeverityClassifier] = {}
_SEGMENTER_CACHE: LesionUNetSegmenter | None = None


def get_classifier(arch: str) -> DRSeverityClassifier:
    if arch not in _CLASSIFIER_CACHE:
        _CLASSIFIER_CACHE[arch] = DRSeverityClassifier(architecture=arch)
    return _CLASSIFIER_CACHE[arch]


def get_segmenter() -> LesionUNetSegmenter:
    global _SEGMENTER_CACHE
    if _SEGMENTER_CACHE is None:
        _SEGMENTER_CACHE = LesionUNetSegmenter()
    return _SEGMENTER_CACHE


class InferenceRequest(BaseModel):
    imageBase64: str
    architecture: str = "EfficientNet-B1"
    lossFunction: str = "Focal Loss"


def decode_base64_image(data_url: str) -> np.ndarray:
    encoded = data_url.split(",")[-1]
    raw = base64.b64decode(encoded)
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Invalid image payload")
    return img


@app.get("/health")
def health():
    cls_ready = os.path.exists(os.getenv("DR_CLASSIFIER_WEIGHTS", "weights/dr_classifier.pth"))
    unet_ready = os.path.exists(os.getenv("LESION_UNET_WEIGHTS", "weights/lesion_unet.pth"))
    return {
        "status": "ok",
        "classifier_weights_found": cls_ready,
        "unet_weights_found": unet_ready,
    }


@app.post("/api/screening/quality-check")
def api_quality_check(req: InferenceRequest):
    img = decode_base64_image(req.imageBase64)
    return assess_retinal_quality(img)


@app.post("/api/screening/classify")
def api_classify(req: InferenceRequest):
    img = decode_base64_image(req.imageBase64)
    quality = assess_retinal_quality(img)
    if quality["verdict"] == "Poor Quality":
        return {
            "modelConnected": True,
            "clinicallyValid": False,
            "predictedStage": None,
            "probabilities": [0.0, 0.0, 0.0, 0.0, 0.0],
            "uncertaintyWarning": "Poor image quality detected; classification withheld.",
        }
    preprocessed = preprocess_fundus_image(img, target_size=512)
    model = get_classifier(req.architecture)
    return model.predict(preprocessed["normalized_tensor"])


@app.post("/api/screening/segment-lesions")
def api_segment_lesions(req: InferenceRequest):
    segmenter = get_segmenter()
    if segmenter.model is None:
        return {
            "lesions": {
                code: {"code": code, "detected": False, "count": 0, "areaPercent": 0.0, "meanConfidence": 0.0, "blobs": []}
                for code in ["MA", "HE", "EX", "CWS"]
            }
        }
    img = decode_base64_image(req.imageBase64)
    preprocessed = preprocess_fundus_image(img, target_size=512)
    return segmenter.segment(preprocessed["normalized_tensor"])


@app.post("/api/screening/explain")
def api_explain(req: InferenceRequest):
    img = decode_base64_image(req.imageBase64)
    preprocessed = preprocess_fundus_image(img, target_size=512)
    model = get_classifier(req.architecture)
    return generate_gradcam_and_shap(model, preprocessed["normalized_tensor"])

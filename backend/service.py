from typing import Any, Dict, Optional

import cv2
import numpy as np
from deepguard.data import get_test_transforms
from inference.image_predictor import ImagePredictor

from forensic_tools.analyzer import analyze_image_forensics


def interpret_fake_score(fake_score: float) -> str:
    """Map an uncalibrated [0, 1] fake score to a descriptive signal label."""
    if fake_score >= 0.7:
        return "stronger_fake_signal"
    if fake_score <= 0.3:
        return "stronger_real_signal"
    return "uncertain_signal"


def create_image_predictor() -> ImagePredictor:
    """Initialize the official DeepGuard ImagePredictor once for CPU inference."""
    return ImagePredictor(
        margin_ratio=0.2,
        conf_thres=0.5,
        min_face_ratio=0.01,
        model_name="ms_eff_gcvit_b0",
        dataset="celeb_df_v2",
    )


def decode_image_bytes(image_bytes: bytes) -> Optional[np.ndarray]:
    """Decode raw uploaded image bytes into an RGB numpy array, or None if invalid."""
    if not image_bytes:
        return None
    np_buf = np.frombuffer(image_bytes, dtype=np.uint8)
    img_bgr = cv2.imdecode(np_buf, cv2.IMREAD_COLOR)
    if img_bgr is None:
        return None
    return cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)


def analyze_image_rgb(
    predictor: ImagePredictor,
    img_rgb: np.ndarray,
    filename: str,
    image_bytes: Optional[bytes] = None,
) -> Dict[str, Any]:
    """Run face detection, cropping, MS-EffGCViT B0 inference, and forensic analysis."""
    forensic_analysis = (
        analyze_image_forensics(image_bytes) if image_bytes is not None else None
    )

    bbox = predictor._get_face_bbox(img_rgb)
    if bbox is None:
        result: Dict[str, Any] = {
            "success": True,
            "filename": filename,
            "status": "no_face_detected",
            "detection": None,
            "face_analysis": {
                "face_detected": False,
                "face_count": 0,
            },
            "message": "No detectable face found in the image. Deepfake classification was skipped.",
        }
        if forensic_analysis is not None:
            result["forensic_analysis"] = forensic_analysis
        return result

    cropped_face = predictor._crop_face(img_rgb, bbox)
    if cropped_face is None:
        result = {
            "success": True,
            "filename": filename,
            "status": "no_face_detected",
            "detection": None,
            "face_analysis": {
                "face_detected": False,
                "face_count": 0,
            },
            "message": "Face region could not be cropped cleanly. Deepfake classification was skipped.",
        }
        if forensic_analysis is not None:
            result["forensic_analysis"] = forensic_analysis
        return result

    transforms = get_test_transforms(img_size=predictor.img_size, tta_hflip=0.0)
    tensor = transforms(image=cropped_face)["image"].unsqueeze(0).to(predictor.device)
    fake_score = float(predictor._forward(tensor)[0])

    result = {
        "success": True,
        "filename": filename,
        "status": "analysis_complete",
        "detection": {
            "model": "MS-EffGCViT B0",
            "fake_score": round(fake_score, 6),
            "interpretation": interpret_fake_score(fake_score),
            "calibrated_probability": False,
        },
        "face_analysis": {
            "face_detected": True,
            "face_count": 1,
        },
    }
    if forensic_analysis is not None:
        result["forensic_analysis"] = forensic_analysis
    return result

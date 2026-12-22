from typing import Any, Dict, Optional

import cv2
import numpy as np
from inference.image_predictor import ImagePredictor

from agent.orchestrator import run_image_agent
from agent.video_orchestrator import run_video_agent
from detection.ai_image_detector import AIImageDetector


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


def create_ai_image_detector() -> AIImageDetector:
    """Initialize the full-image AI-generation detector once for CPU inference."""
    return AIImageDetector()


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
    ai_detector: Optional[AIImageDetector] = None,
) -> Dict[str, Any]:
    """Run the agentic workflow coordinating forensics, dual detectors, and evaluation."""
    return run_image_agent(
        predictor=predictor,
        img_rgb=img_rgb,
        filename=filename,
        image_bytes=image_bytes,
        ai_detector=ai_detector,
    )


def analyze_video_bytes(
    predictor: ImagePredictor,
    video_bytes: bytes,
    filename: str,
    suffix: str = ".mp4",
    ai_detector: Optional[AIImageDetector] = None,
) -> Dict[str, Any]:
    """Run the frame-based video agentic workflow."""
    return run_video_agent(
        predictor=predictor,
        video_bytes=video_bytes,
        filename=filename,
        suffix=suffix,
        ai_detector=ai_detector,
    )

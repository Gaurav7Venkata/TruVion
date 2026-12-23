import gc
import os
import threading
from typing import Any, Dict, Optional

import cv2
import numpy as np
import torch
from inference.image_predictor import ImagePredictor

from agent.orchestrator import run_image_agent
from agent.video_orchestrator import run_video_agent
from detection.ai_image_detector import AIImageDetector

_model_lock = threading.Lock()


def is_low_memory_mode() -> bool:
    """Return True when running in a memory-constrained environment (e.g., Render Free)."""
    flag = os.getenv("LOW_MEMORY_MODE", "").strip().lower()
    if flag in {"1", "true", "yes"}:
        return True
    if flag in {"0", "false", "no"}:
        return False
    return bool(os.getenv("RENDER"))


def configure_cpu_threads() -> None:
    """Limit PyTorch intra-op threads in low-memory mode to reduce arena overhead."""
    if is_low_memory_mode():
        try:
            torch.set_num_threads(1)
        except Exception:
            pass


class _SequentialAIDetector:
    """Lazy-load AIImageDetector once per request/batch and release afterwards."""

    def __init__(self):
        self._inner: Optional[AIImageDetector] = None

    def predict(self, img_rgb: np.ndarray) -> Dict[str, Any]:
        if self._inner is None:
            self._inner = create_ai_image_detector()
        return self._inner.predict(img_rgb)

    def release(self) -> None:
        if self._inner is not None:
            del self._inner
            self._inner = None
            gc.collect()


def interpret_fake_score(fake_score: float) -> str:
    """Map an uncalibrated [0, 1] fake score to a descriptive signal label."""
    if fake_score >= 0.7:
        return "stronger_fake_signal"
    if fake_score <= 0.3:
        return "stronger_real_signal"
    return "uncertain_signal"


def create_image_predictor() -> ImagePredictor:
    """Initialize the official DeepGuard ImagePredictor once for CPU inference."""
    configure_cpu_threads()
    return ImagePredictor(
        margin_ratio=0.2,
        conf_thres=0.5,
        min_face_ratio=0.01,
        model_name="ms_eff_gcvit_b0",
        dataset="celeb_df_v2",
    )


def create_ai_image_detector() -> AIImageDetector:
    """Initialize the full-image AI-generation detector once for CPU inference."""
    configure_cpu_threads()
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
    predictor: Optional[ImagePredictor],
    img_rgb: np.ndarray,
    filename: str,
    image_bytes: Optional[bytes] = None,
    ai_detector: Optional[AIImageDetector] = None,
) -> Dict[str, Any]:
    """Run the agentic workflow coordinating forensics, dual detectors, and evaluation."""
    if predictor is not None and ai_detector is not None:
        return run_image_agent(
            predictor=predictor,
            img_rgb=img_rgb,
            filename=filename,
            image_bytes=image_bytes,
            ai_detector=ai_detector,
        )

    with _model_lock:
        active_predictor = predictor or create_image_predictor()
        seq_ai = _SequentialAIDetector() if ai_detector is None else None
        try:
            return run_image_agent(
                predictor=active_predictor,
                img_rgb=img_rgb,
                filename=filename,
                image_bytes=image_bytes,
                ai_detector=ai_detector or seq_ai,
            )
        finally:
            if seq_ai is not None:
                seq_ai.release()
            if predictor is None:
                del active_predictor
            gc.collect()


def analyze_video_bytes(
    predictor: Optional[ImagePredictor],
    video_bytes: bytes,
    filename: str,
    suffix: str = ".mp4",
    ai_detector: Optional[AIImageDetector] = None,
) -> Dict[str, Any]:
    """Run the frame-based video agentic workflow."""
    if predictor is not None and ai_detector is not None:
        return run_video_agent(
            predictor=predictor,
            video_bytes=video_bytes,
            filename=filename,
            suffix=suffix,
            ai_detector=ai_detector,
        )

    with _model_lock:
        active_predictor = predictor or create_image_predictor()
        seq_ai = _SequentialAIDetector() if ai_detector is None else None
        try:
            return run_video_agent(
                predictor=active_predictor,
                video_bytes=video_bytes,
                filename=filename,
                suffix=suffix,
                ai_detector=ai_detector or seq_ai,
            )
        finally:
            if seq_ai is not None:
                seq_ai.release()
            if predictor is None:
                del active_predictor
            gc.collect()

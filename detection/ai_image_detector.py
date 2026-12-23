from typing import Any, Dict

import numpy as np
import torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForImageClassification

DEFAULT_AI_DETECTOR_MODEL = "Ateeqq/ai-vs-human-image-detector"
DEFAULT_AI_LOW_THRESHOLD = 0.25
DEFAULT_AI_HIGH_THRESHOLD = 0.75


def interpret_ai_score(
    ai_score: float,
    low_threshold: float = DEFAULT_AI_LOW_THRESHOLD,
    high_threshold: float = DEFAULT_AI_HIGH_THRESHOLD,
) -> str:
    """Map an uncalibrated [0, 1] AI-generation score using provisional thresholds."""
    if ai_score >= high_threshold:
        return "stronger_ai_signal"
    if ai_score <= low_threshold:
        return "stronger_human_signal"
    return "uncertain_ai_signal"


class AIImageDetector:
    """Full-image AI-generation detector running on CPU with torch.inference_mode()."""

    def __init__(
        self,
        model_id: str = DEFAULT_AI_DETECTOR_MODEL,
        low_threshold: float = DEFAULT_AI_LOW_THRESHOLD,
        high_threshold: float = DEFAULT_AI_HIGH_THRESHOLD,
    ):
        self.model_id = model_id
        self.device = "cpu"
        self.low_threshold = low_threshold
        self.high_threshold = high_threshold
        self.processor = AutoImageProcessor.from_pretrained(model_id)
        self.model = AutoModelForImageClassification.from_pretrained(
            model_id,
            low_cpu_mem_usage=True,
        )
        self.model.to(self.device)
        self.model.eval()

        id2label = {int(k): str(v).lower() for k, v in self.model.config.id2label.items()}
        self.ai_idx = next((idx for idx, lbl in id2label.items() if "ai" in lbl), 0)
        self.hum_idx = next((idx for idx, lbl in id2label.items() if "hum" in lbl or "real" in lbl), 1)

    def predict(self, img_rgb: np.ndarray) -> Dict[str, Any]:
        """Classify the complete uncropped RGB image for AI-generation signals."""
        pil_img = Image.fromarray(img_rgb)
        inputs = self.processor(images=pil_img, return_tensors="pt")
        inputs = {k: v.to(self.device) for k, v in inputs.items()}

        with torch.inference_mode():
            logits = self.model(**inputs).logits
            probs = torch.softmax(logits, dim=-1)[0]

        ai_score = float(probs[self.ai_idx].item())
        human_score = float(probs[self.hum_idx].item())
        del inputs, logits, probs, pil_img

        return {
            "model": self.model_id,
            "ai_score": round(ai_score, 6),
            "human_score": round(human_score, 6),
            "predicted_label": "ai" if ai_score >= human_score else "hum",
            "interpretation": interpret_ai_score(
                ai_score,
                low_threshold=self.low_threshold,
                high_threshold=self.high_threshold,
            ),
            "calibrated_probability": False,
        }

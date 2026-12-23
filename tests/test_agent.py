import io
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

from agent.orchestrator import run_image_agent
from detection.ai_image_detector import interpret_ai_score


def _make_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(100, 120, 140)).save(buf, format="PNG")
    return buf.getvalue()


class _FakeFacePredictor:
    img_size = [224, 224]
    device = "cpu"

    def __init__(self, bbox=None, score: float = 0.1, fail: bool = False):
        self._bbox = bbox
        self._score = score
        self._fail = fail

    def _get_face_bbox(self, img_rgb):
        if self._fail:
            raise RuntimeError("YOLO face detector failure")
        return self._bbox

    def _crop_face(self, img_rgb, bbox):
        return img_rgb

    def _forward(self, tensor):
        return np.array([self._score], dtype=np.float32)


class _FakeAIDetector:
    def __init__(self, ai_score: float = 0.1, fail: bool = False):
        self._ai_score = ai_score
        self._fail = fail

    def predict(self, img_rgb):
        if self._fail:
            raise RuntimeError("AI image detector failure")
        return {
            "model": "Ateeqq/ai-vs-human-image-detector",
            "ai_score": self._ai_score,
            "human_score": round(1.0 - self._ai_score, 6),
            "predicted_label": "ai" if self._ai_score >= 0.5 else "hum",
            "interpretation": interpret_ai_score(self._ai_score),
            "calibrated_probability": False,
        }


class TestDualDetectorAgentWorkflow(unittest.TestCase):
    def setUp(self):
        self.raw_png = _make_png_bytes()
        self.img_rgb = np.zeros((64, 64, 3), dtype=np.uint8)

    def test_both_detectors_agreeing_likely_authentic(self):
        res = run_image_agent(
            _FakeFacePredictor(bbox=[0, 0, 64, 64], score=0.12),
            self.img_rgb,
            "real.png",
            image_bytes=self.raw_png,
            ai_detector=_FakeAIDetector(ai_score=0.08),
        )
        self.assertEqual(res["status"], "analysis_complete")
        self.assertEqual(res["detection"]["fake_score"], 0.12)
        self.assertEqual(res["ai_detection"]["ai_score"], 0.08)
        self.assertEqual(res["agent_assessment"]["outcome"], "Likely Authentic")
        statuses = {s["tool"]: s["status"] for s in res["agent_assessment"]["tool_trace"]}
        self.assertEqual(statuses["deepfake_detection"], "completed")
        self.assertEqual(statuses["ai_image_detection"], "completed")

    def test_ai_generation_signal_without_face_detection(self):
        res = run_image_agent(
            _FakeFacePredictor(bbox=None),
            self.img_rgb,
            "ai_landscape.png",
            image_bytes=self.raw_png,
            ai_detector=_FakeAIDetector(ai_score=0.92),
        )
        self.assertEqual(res["status"], "no_face_detected")
        self.assertIsNone(res["detection"])
        self.assertEqual(res["ai_detection"]["ai_score"], 0.92)
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")
        self.assertIn("verification", res["agent_assessment"]["summary"].lower())
        statuses = {s["tool"]: s["status"] for s in res["agent_assessment"]["tool_trace"]}
        self.assertEqual(statuses["deepfake_detection"], "skipped")
        self.assertEqual(statuses["ai_image_detection"], "completed")

    def test_face_manipulation_signal_potentially_manipulated(self):
        res = run_image_agent(
            _FakeFacePredictor(bbox=[0, 0, 64, 64], score=0.88),
            self.img_rgb,
            "faceswap.png",
            image_bytes=self.raw_png,
            ai_detector=_FakeAIDetector(ai_score=0.10),
        )
        self.assertEqual(res["agent_assessment"]["outcome"], "Potentially Manipulated")

    def test_conflicting_or_uncertain_results_inconclusive(self):
        res = run_image_agent(
            _FakeFacePredictor(bbox=[0, 0, 64, 64], score=0.50),
            self.img_rgb,
            "uncertain.png",
            image_bytes=self.raw_png,
            ai_detector=_FakeAIDetector(ai_score=0.10),
        )
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")

    def test_conflicting_low_face_and_high_ai_is_inconclusive(self):
        res = run_image_agent(
            _FakeFacePredictor(bbox=[0, 0, 64, 64], score=0.001),
            self.img_rgb,
            "conflict.png",
            image_bytes=self.raw_png,
            ai_detector=_FakeAIDetector(ai_score=0.999),
        )
        self.assertEqual(res["detection"]["fake_score"], 0.001)
        self.assertEqual(res["ai_detection"]["ai_score"], 0.999)
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")
        summary_lower = res["agent_assessment"]["summary"].lower()
        self.assertIn("conflicting", summary_lower)
        self.assertIn("does not establish authenticity", summary_lower)

    def test_both_detectors_elevated_potentially_manipulated_notes_both(self):
        res = run_image_agent(
            _FakeFacePredictor(bbox=[0, 0, 64, 64], score=0.88),
            self.img_rgb,
            "both_high.png",
            image_bytes=self.raw_png,
            ai_detector=_FakeAIDetector(ai_score=0.92),
        )
        self.assertEqual(res["detection"]["fake_score"], 0.88)
        self.assertEqual(res["ai_detection"]["ai_score"], 0.92)
        self.assertEqual(res["agent_assessment"]["outcome"], "Potentially Manipulated")
        summary_lower = res["agent_assessment"]["summary"].lower()
        self.assertIn("ai-generation score", summary_lower)
        self.assertIn("corroboration", summary_lower)

    def test_one_detector_failing_does_not_block_other_and_is_inconclusive(self):
        res = run_image_agent(
            _FakeFacePredictor(fail=True),
            self.img_rgb,
            "partial_fail.png",
            image_bytes=self.raw_png,
            ai_detector=_FakeAIDetector(ai_score=0.05),
        )
        self.assertEqual(res["status"], "detection_failed")
        self.assertIsNone(res["detection"])
        self.assertEqual(res["ai_detection"]["ai_score"], 0.05)
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")
        statuses = {s["tool"]: s["status"] for s in res["agent_assessment"]["tool_trace"]}
        self.assertEqual(statuses["deepfake_detection"], "failed")
        self.assertEqual(statuses["ai_image_detection"], "completed")

    def test_both_detectors_failing_produces_inconclusive(self):
        res = run_image_agent(
            _FakeFacePredictor(fail=True),
            self.img_rgb,
            "both_fail.png",
            image_bytes=self.raw_png,
            ai_detector=_FakeAIDetector(fail=True),
        )
        self.assertEqual(res["status"], "detection_failed")
        self.assertIsNone(res["detection"])
        self.assertIsNone(res["ai_detection"])
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")
        statuses = {s["tool"]: s["status"] for s in res["agent_assessment"]["tool_trace"]}
        self.assertEqual(statuses["deepfake_detection"], "failed")
        self.assertEqual(statuses["ai_image_detection"], "failed")
        self.assertEqual(statuses["forensic_metadata"], "completed")
        self.assertEqual(statuses["c2pa_preliminary_scan"], "completed")

    def test_failed_metadata_does_not_block_detectors(self):
        with patch("agent.orchestrator.extract_image_metadata", side_effect=RuntimeError("exif err")):
            res = run_image_agent(
                _FakeFacePredictor(bbox=[0, 0, 64, 64], score=0.12),
                self.img_rgb,
                "real.png",
                image_bytes=self.raw_png,
                ai_detector=_FakeAIDetector(ai_score=0.08),
            )
        self.assertEqual(res["agent_assessment"]["outcome"], "Likely Authentic")
        statuses = {s["tool"]: s["status"] for s in res["agent_assessment"]["tool_trace"]}
        self.assertEqual(statuses["forensic_metadata"], "failed")
        self.assertEqual(statuses["deepfake_detection"], "completed")
        self.assertEqual(statuses["ai_image_detection"], "completed")


if __name__ == "__main__":
    unittest.main()

import os
import tempfile
import unittest
from unittest.mock import patch

import cv2
import numpy as np

from agent.video_orchestrator import run_video_agent
from detection.ai_image_detector import interpret_ai_score
from detection.video_processor import extract_video_frames


def _make_test_mp4_bytes(num_frames: int = 30, fps: float = 10.0) -> bytes:
    with tempfile.NamedTemporaryFile(delete=False, suffix=".mp4") as tmp:
        path = tmp.name
    try:
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(path, fourcc, fps, (64, 64))
        for i in range(num_frames):
            frame = np.full((64, 64, 3), (i * 5) % 255, dtype=np.uint8)
            writer.write(frame)
        writer.release()
        with open(path, "rb") as f:
            return f.read()
    finally:
        if os.path.exists(path):
            os.remove(path)


class _SeqFacePredictor:
    img_size = [224, 224]
    device = "cpu"

    def __init__(self, scores=None, bbox=None, fail: bool = False):
        self._scores = list(scores or [])
        self._idx = 0
        self._bbox = bbox
        self._fail = fail

    def _get_face_bbox(self, img_rgb):
        if self._fail:
            raise RuntimeError("Face detector error")
        return self._bbox

    def _crop_face(self, img_rgb, bbox):
        return img_rgb

    def _forward(self, tensor):
        val = self._scores[self._idx] if self._idx < len(self._scores) else 0.1
        self._idx += 1
        return np.array([val], dtype=np.float32)


class _SeqAIDetector:
    def __init__(self, scores=None, fail: bool = False):
        self._scores = list(scores or [])
        self._idx = 0
        self._fail = fail

    def predict(self, img_rgb):
        if self._fail:
            raise RuntimeError("AI detector error")
        val = self._scores[self._idx] if self._idx < len(self._scores) else 0.1
        self._idx += 1
        return {
            "model": "Ateeqq/ai-vs-human-image-detector",
            "ai_score": val,
            "human_score": round(1.0 - val, 6),
            "predicted_label": "ai" if val >= 0.5 else "hum",
            "interpretation": interpret_ai_score(val),
            "calibrated_probability": False,
        }


class TestVideoAnalysis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mp4_bytes = _make_test_mp4_bytes(num_frames=30, fps=10.0)  # 3.0s video

    def test_valid_video_multiple_sampled_frames_likely_authentic(self):
        res = run_video_agent(
            _SeqFacePredictor(scores=[0.1, 0.15, 0.12], bbox=[0, 0, 64, 64]),
            self.mp4_bytes,
            "sample.mp4",
            ai_detector=_SeqAIDetector(scores=[0.05, 0.08, 0.1]),
            sample_interval_sec=1.0,
            max_frames=6,
        )
        self.assertEqual(res["status"], "analysis_complete")
        self.assertEqual(len(res["frame_results"]), 3)
        self.assertEqual(res["agent_assessment"]["outcome"], "Likely Authentic")
        self.assertTrue(any("not every frame" in lim for lim in res["agent_assessment"]["limitations"]))

    def test_invalid_video_raises_value_error(self):
        with self.assertRaises(ValueError):
            extract_video_frames(b"not-a-valid-video-file", suffix=".mp4")

    def test_no_extractable_frames_returns_inconclusive(self):
        with patch(
            "agent.video_orchestrator.extract_video_frames",
            return_value={
                "sha256": "abc",
                "fps": 10.0,
                "total_frames": 0,
                "duration_sec": 0.0,
                "width": 64,
                "height": 64,
                "sample_interval_sec": 1.0,
                "max_frames": 6,
                "frames": [],
            },
        ):
            res = run_video_agent(_SeqFacePredictor(), self.mp4_bytes, "empty.mp4")
        self.assertEqual(res["status"], "no_frames_extracted")
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")

    def test_single_suspicious_frame_is_inconclusive_multiple_is_manipulated(self):
        res_one = run_video_agent(
            _SeqFacePredictor(scores=[0.90, 0.10, 0.10], bbox=[0, 0, 64, 64]),
            self.mp4_bytes,
            "one_flagged.mp4",
            ai_detector=_SeqAIDetector(scores=[0.1, 0.1, 0.1]),
        )
        self.assertEqual(res_one["agent_assessment"]["outcome"], "Inconclusive")

        res_two = run_video_agent(
            _SeqFacePredictor(scores=[0.90, 0.85, 0.10], bbox=[0, 0, 64, 64]),
            self.mp4_bytes,
            "two_flagged.mp4",
            ai_detector=_SeqAIDetector(scores=[0.1, 0.1, 0.1]),
        )
        self.assertEqual(res_two["agent_assessment"]["outcome"], "Potentially Manipulated")

    def test_detector_failure_does_not_block_other_detector(self):
        res = run_video_agent(
            _SeqFacePredictor(fail=True),
            self.mp4_bytes,
            "fail_face.mp4",
            ai_detector=_SeqAIDetector(scores=[0.1, 0.1, 0.1]),
        )
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")
        self.assertTrue(all(f["face_status"] == "failed" for f in res["frame_results"]))
        self.assertTrue(all(f["ai_status"] == "completed" for f in res["frame_results"]))

    def test_video_with_no_detectable_faces(self):
        res = run_video_agent(
            _SeqFacePredictor(bbox=None),
            self.mp4_bytes,
            "nofaces.mp4",
            ai_detector=_SeqAIDetector(scores=[0.91, 0.88, 0.95]),
        )
        self.assertTrue(all(not f["face_detected"] and f["face_status"] == "skipped" for f in res["frame_results"]))
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")
        self.assertIn("do not prove the entire video is ai-generated", res["agent_assessment"]["summary"].lower())


if __name__ == "__main__":
    unittest.main()

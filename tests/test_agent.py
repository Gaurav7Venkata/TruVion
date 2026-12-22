import io
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

from agent.orchestrator import run_image_agent


def _make_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(100, 120, 140)).save(buf, format="PNG")
    return buf.getvalue()


class _FakePredictor:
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


class TestAgentWorkflow(unittest.TestCase):
    def setUp(self):
        self.raw_png = _make_png_bytes()
        self.img_rgb = np.zeros((64, 64, 3), dtype=np.uint8)

    def test_likely_authentic_outcome_and_limitations(self):
        res = run_image_agent(
            _FakePredictor(bbox=[0, 0, 64, 64], score=0.12),
            self.img_rgb,
            "real.png",
            image_bytes=self.raw_png,
        )
        self.assertEqual(res["status"], "analysis_complete")
        self.assertEqual(res["detection"]["fake_score"], 0.12)
        self.assertTrue(res["face_analysis"]["face_detected"])
        self.assertIn("forensic_analysis", res)

        assessment = res["agent_assessment"]
        self.assertEqual(assessment["outcome"], "Likely Authentic")
        self.assertTrue(any("Provisional prototype thresholds" in lim for lim in assessment["limitations"]))
        self.assertTrue(any("uncalibrated" in lim.lower() for lim in assessment["limitations"]))
        statuses = {s["tool"]: s["status"] for s in assessment["tool_trace"]}
        self.assertEqual(
            statuses,
            {
                "forensic_metadata": "completed",
                "c2pa_preliminary_scan": "completed",
                "deepfake_detection": "completed",
            },
        )

    def test_potentially_manipulated_outcome(self):
        res = run_image_agent(
            _FakePredictor(bbox=[0, 0, 64, 64], score=0.88),
            self.img_rgb,
            "fake.png",
            image_bytes=self.raw_png,
        )
        self.assertEqual(res["agent_assessment"]["outcome"], "Potentially Manipulated")

    def test_uncertain_score_produces_inconclusive(self):
        res = run_image_agent(
            _FakePredictor(bbox=[0, 0, 64, 64], score=0.5),
            self.img_rgb,
            "uncertain.png",
            image_bytes=self.raw_png,
        )
        self.assertEqual(res["agent_assessment"]["outcome"], "Inconclusive")

    def test_no_face_produces_inconclusive_and_skips_detection(self):
        res = run_image_agent(
            _FakePredictor(bbox=None),
            self.img_rgb,
            "blank.png",
            image_bytes=self.raw_png,
        )
        self.assertEqual(res["status"], "no_face_detected")
        self.assertIsNone(res["detection"])
        assessment = res["agent_assessment"]
        self.assertEqual(assessment["outcome"], "Inconclusive")
        statuses = {s["tool"]: s["status"] for s in assessment["tool_trace"]}
        self.assertEqual(statuses["deepfake_detection"], "skipped")
        self.assertEqual(statuses["forensic_metadata"], "completed")
        self.assertEqual(statuses["c2pa_preliminary_scan"], "completed")

    def test_failed_detection_does_not_block_forensics(self):
        res = run_image_agent(
            _FakePredictor(fail=True),
            self.img_rgb,
            "error.png",
            image_bytes=self.raw_png,
        )
        self.assertEqual(res["status"], "detection_failed")
        self.assertIsNone(res["detection"])
        self.assertIn("forensic_analysis", res)
        assessment = res["agent_assessment"]
        self.assertEqual(assessment["outcome"], "Inconclusive")
        statuses = {s["tool"]: s["status"] for s in assessment["tool_trace"]}
        self.assertEqual(statuses["deepfake_detection"], "failed")
        self.assertEqual(statuses["forensic_metadata"], "completed")
        self.assertEqual(statuses["c2pa_preliminary_scan"], "completed")

    def test_failed_metadata_and_c2pa_do_not_block_detection(self):
        with (
            patch("agent.orchestrator.extract_image_metadata", side_effect=RuntimeError("exif err")),
            patch("agent.orchestrator.scan_c2pa_markers", side_effect=RuntimeError("c2pa err")),
        ):
            res = run_image_agent(
                _FakePredictor(bbox=[0, 0, 64, 64], score=0.15),
                self.img_rgb,
                "face.png",
                image_bytes=self.raw_png,
            )
        self.assertEqual(res["status"], "analysis_complete")
        self.assertEqual(res["agent_assessment"]["outcome"], "Likely Authentic")
        statuses = {s["tool"]: s["status"] for s in res["agent_assessment"]["tool_trace"]}
        self.assertEqual(statuses["forensic_metadata"], "failed")
        self.assertEqual(statuses["c2pa_preliminary_scan"], "failed")
        self.assertEqual(statuses["deepfake_detection"], "completed")


if __name__ == "__main__":
    unittest.main()

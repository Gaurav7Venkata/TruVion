import hashlib
import io
import struct
import unittest

import numpy as np
import torch
from PIL import Image

from backend.service import analyze_image_rgb
from forensic_tools import analyze_image_forensics, extract_image_metadata, scan_c2pa_markers


def _make_png_bytes(width: int = 32, height: int = 24) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color=(120, 140, 160)).save(buf, format="PNG")
    return buf.getvalue()


def _make_jpeg_with_exif_bytes() -> bytes:
    img = Image.new("RGB", (40, 30), color=(200, 180, 160))
    exif = Image.Exif()
    exif[0x010F] = "Canon"  # Make
    exif[0x0110] = "EOS R5"  # Model
    exif[0x0131] = "Adobe Photoshop 25.0"  # Software
    exif[0x9003] = "2026:12:22 10:15:00"  # DateTimeOriginal
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif.tobytes())
    return buf.getvalue()


class TestForensicMetadata(unittest.TestCase):
    def test_png_without_exif_and_sha256(self):
        raw = _make_png_bytes(32, 24)
        meta = extract_image_metadata(raw)

        self.assertEqual(meta["sha256"], hashlib.sha256(raw).hexdigest())
        self.assertEqual(meta["format"], "PNG")
        self.assertEqual(meta["width"], 32)
        self.assertEqual(meta["height"], 24)
        self.assertFalse(meta["exif_present"])
        self.assertTrue(
            any("does not by itself indicate manipulation" in obs for obs in meta["observations"])
        )

    def test_jpeg_with_exif_and_neutral_software_observation(self):
        raw = _make_jpeg_with_exif_bytes()
        meta = extract_image_metadata(raw)

        self.assertTrue(meta["exif_present"])
        self.assertEqual(meta["camera"]["make"], "Canon")
        self.assertEqual(meta["camera"]["model"], "EOS R5")
        self.assertEqual(meta["software"], "Adobe Photoshop 25.0")
        self.assertEqual(meta["timestamps"]["datetime_original"], "2026:12:22 10:15:00")
        self.assertTrue(
            any("do not independently indicate manipulation" in obs for obs in meta["observations"])
        )

    def test_corrupted_bytes_handled_gracefully(self):
        raw = b"not-a-valid-image-payload"
        meta = extract_image_metadata(raw)

        self.assertEqual(meta["sha256"], hashlib.sha256(raw).hexdigest())
        self.assertIsNone(meta["format"])
        self.assertFalse(meta["exif_present"])


class TestC2PAScanner(unittest.TestCase):
    def test_standard_images_report_not_found(self):
        for raw in (_make_png_bytes(), _make_jpeg_with_exif_bytes()):
            res = scan_c2pa_markers(raw)
            self.assertEqual(res["status"], "not-found")
            self.assertTrue(res["preliminary_scan_only"])
            self.assertFalse(res["cryptographic_verification"])

    def test_jpeg_app11_c2pa_marker_detected_without_verified(self):
        base_jpg = _make_jpeg_with_exif_bytes()
        payload = b"jumb\x00\x00\x00\x00c2pa"
        seg_len = len(payload) + 2
        app11 = b"\xff\xeb" + struct.pack(">H", seg_len) + payload
        jpg_with_app11 = base_jpg[:2] + app11 + base_jpg[2:]

        res = scan_c2pa_markers(jpg_with_app11)
        self.assertEqual(res["status"], "manifest-detected")
        self.assertNotEqual(res["status"], "verified")
        self.assertTrue(res["preliminary_scan_only"])
        self.assertFalse(res["cryptographic_verification"])

    def test_png_cabx_chunk_detected_without_verified(self):
        base_png = _make_png_bytes()
        chunk_data = b"c2pa-manifest-placeholder"
        chunk = struct.pack(">I", len(chunk_data)) + b"caBX" + chunk_data + b"\x00\x00\x00\x00"
        # Insert caBX right after 8-byte PNG signature
        png_with_cabx = base_png[:8] + chunk + base_png[8:]

        res = scan_c2pa_markers(png_with_cabx)
        self.assertEqual(res["status"], "manifest-detected")
        self.assertNotEqual(res["status"], "verified")
        self.assertFalse(res["cryptographic_verification"])


class _DummyPredictor:
    img_size = [224, 224]
    device = "cpu"

    def __init__(self, bbox):
        self._bbox = bbox

    def _get_face_bbox(self, img_rgb):
        return self._bbox

    def _crop_face(self, img_rgb, bbox):
        return img_rgb

    def _forward(self, tensor: torch.Tensor):
        return np.array([0.123456], dtype=np.float32)


class TestBackendForensicIntegration(unittest.TestCase):
    def test_analyze_image_forensics_structure(self):
        raw = _make_jpeg_with_exif_bytes()
        forensic = analyze_image_forensics(raw)
        self.assertIn("metadata", forensic)
        self.assertIn("c2pa", forensic)

    def test_no_face_response_includes_forensic_analysis(self):
        raw = _make_png_bytes(64, 64)
        img_rgb = np.zeros((64, 64, 3), dtype=np.uint8)
        res = analyze_image_rgb(_DummyPredictor(bbox=None), img_rgb, "blank.png", image_bytes=raw)

        self.assertEqual(res["status"], "no_face_detected")
        self.assertIsNone(res["detection"])
        self.assertIn("forensic_analysis", res)
        self.assertEqual(res["forensic_analysis"]["metadata"]["sha256"], hashlib.sha256(raw).hexdigest())

    def test_face_detected_response_preserves_detection_and_includes_forensics(self):
        raw = _make_jpeg_with_exif_bytes()
        img_rgb = np.zeros((64, 64, 3), dtype=np.uint8)
        res = analyze_image_rgb(_DummyPredictor(bbox=[0, 0, 64, 64]), img_rgb, "face.jpg", image_bytes=raw)

        self.assertEqual(res["status"], "analysis_complete")
        self.assertEqual(res["detection"]["model"], "MS-EffGCViT B0")
        self.assertAlmostEqual(res["detection"]["fake_score"], 0.123456, places=5)
        self.assertTrue(res["face_analysis"]["face_detected"])
        self.assertIn("forensic_analysis", res)
        self.assertEqual(res["forensic_analysis"]["metadata"]["camera"]["make"], "Canon")


if __name__ == "__main__":
    unittest.main()

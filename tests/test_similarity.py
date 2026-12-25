import io
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image, ImageDraw

from backend import db
from backend.auth import get_current_user_id
from backend.main import app
from forensic_tools.similarity import SIMILARITY_LIMITATION, compare_images


def _make_patterned_image(width: int = 128, height: int = 128, variant: str = "a") -> bytes:
    if variant == "b":
        rng = np.random.default_rng(42)
        arr = rng.integers(0, 255, size=(height, width, 3), dtype=np.uint8)
        img = Image.fromarray(arr, mode="RGB")
    else:
        img = Image.new("RGB", (width, height), color=(235, 240, 245))
        draw = ImageDraw.Draw(img)
        draw.rectangle([16, 16, width - 16, height // 2], fill=(30, 80, 160))
        draw.ellipse([width // 4, height // 2, (3 * width) // 4, height - 10], fill=(210, 90, 40))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


class TestLocalSimilarity(unittest.TestCase):
    def test_identical_images_exact_match(self):
        raw = _make_patterned_image(128, 128, "a")
        res = compare_images(raw, raw)
        self.assertEqual(res["match_label"], "Exact File Match")
        self.assertEqual(res["status"], "matched")
        self.assertEqual(res["similarity"], 1.0)
        self.assertTrue(res["exact_file_match"])
        self.assertEqual(res["limitation"], SIMILARITY_LIMITATION)

    def test_resized_image_visually_similar(self):
        orig_bytes = _make_patterned_image(256, 256, "a")
        with Image.open(io.BytesIO(orig_bytes)) as im:
            resized_im = im.resize((128, 128), Image.Resampling.BILINEAR)
            buf = io.BytesIO()
            resized_im.save(buf, format="JPEG", quality=85)
            resized_bytes = buf.getvalue()

        res = compare_images(orig_bytes, resized_bytes)
        self.assertEqual(res["match_label"], "Visually Similar")
        self.assertFalse(res["exact_file_match"])
        self.assertGreaterEqual(res["similarity"], 0.8)
        self.assertTrue(any("Dimensions differ" in d for d in res["differences"]))

    def test_visually_similar_cropped_or_shifted(self):
        img1 = _make_patterned_image(160, 160, "a")
        with Image.open(io.BytesIO(img1)) as im:
            # Slight brightness/tint shift
            arr = im.point(lambda p: min(255, int(p * 0.9) + 10))
            buf = io.BytesIO()
            arr.save(buf, format="PNG")
            img2 = buf.getvalue()

        res = compare_images(img1, img2)
        self.assertIn(res["match_label"], ("Visually Similar", "Weak Similarity"))
        self.assertGreaterEqual(res["similarity"], 0.7)

    def test_unrelated_images_no_match(self):
        img_a = _make_patterned_image(128, 128, "a")
        img_b = _make_patterned_image(128, 128, "b")
        res = compare_images(img_a, img_b)
        self.assertEqual(res["match_label"], "No Match")
        self.assertEqual(res["status"], "conflicting")

    def test_invalid_image_raises_value_error(self):
        valid = _make_patterned_image(64, 64, "a")
        with self.assertRaises(ValueError):
            compare_images(valid, b"not-an-image")


class TestCompareReferenceAPIAndPersistence(unittest.TestCase):
    def setUp(self):
        app.dependency_overrides[get_current_user_id] = lambda: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)
        self.img_bytes = _make_patterned_image(128, 128, "a")

    def test_compare_reference_missing_optional_metadata(self):
        res = self.client.post(
            "/api/compare/reference",
            files={
                "investigation_image": ("inv.png", self.img_bytes, "image/png"),
                "reference_image": ("ref.png", self.img_bytes, "image/png"),
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["success"])
        sm = body["source_match"]
        self.assertEqual(sm["matchLabel"], "Exact File Match")
        self.assertEqual(sm["sourceType"], "User-Supplied Reference")
        self.assertEqual(sm["publisher"], "Not provided (User-Supplied Reference)")
        self.assertEqual(sm["credibility"], "unknown")
        self.assertEqual(sm["limitation"], SIMILARITY_LIMITATION)
        self.assertFalse(body["persisted"])

    def test_compare_reference_invalid_url_and_invalid_file(self):
        bad_url = self.client.post(
            "/api/compare/reference",
            files={
                "investigation_image": ("inv.png", self.img_bytes, "image/png"),
                "reference_image": ("ref.png", self.img_bytes, "image/png"),
            },
            data={"source_url": "ftp://invalid.example.com/file"},
        )
        self.assertEqual(bad_url.status_code, 400)

        bad_file = self.client.post(
            "/api/compare/reference",
            files={
                "investigation_image": ("inv.png", self.img_bytes, "image/png"),
                "reference_image": ("bad.png", b"corrupted", "image/png"),
            },
        )
        self.assertEqual(bad_file.status_code, 400)

    def test_append_source_to_investigation_persistence(self):
        mock_client = MagicMock()
        existing_row = {
            "id": "11111111-1111-1111-1111-111111111111",
            "report": {"filename": "inv.png", "status": "analysis_complete"},
        }
        mock_client.table.return_value.update.return_value.eq.return_value.eq.return_value.execute.return_value = SimpleNamespace(data=[{}])

        with (
            patch("backend.db.get_supabase_client", return_value=mock_client),
            patch("backend.db.get_investigation_by_id", return_value=existing_row),
        ):
            ok = db.append_source_to_investigation(
                "11111111-1111-1111-1111-111111111111",
                "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
                {"id": "src-1", "title": "User-Supplied Reference (Visually Similar)"},
            )

        self.assertTrue(ok)
        updated_payload = mock_client.table.return_value.update.call_args[0][0]["report"]
        self.assertEqual(len(updated_payload["sources"]), 1)
        self.assertEqual(updated_payload["sources"][0]["id"], "src-1")


if __name__ == "__main__":
    unittest.main()

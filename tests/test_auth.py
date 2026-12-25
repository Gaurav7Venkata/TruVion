import io
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from PIL import Image

from backend import db
from backend.main import app

USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
USER_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
INV_A = "11111111-1111-1111-1111-111111111111"
INV_B = "22222222-2222-2222-2222-222222222222"
INV_LEGACY = "33333333-3333-3333-3333-333333333333"


def _png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(10, 20, 30)).save(buf, format="PNG")
    return buf.getvalue()


class _FakeAuthClient:
    """In-memory mock of Supabase client supporting auth.get_user and table queries."""

    def __init__(self, tokens_to_users: dict[str, str], rows: list[dict]):
        self._tokens = tokens_to_users
        self._rows = rows
        self.auth = self

    def get_user(self, jwt: str):
        uid = self._tokens.get(jwt)
        if not uid:
            raise ValueError("Invalid or expired JWT")
        return SimpleNamespace(user=SimpleNamespace(id=uid))


class TestAuthAndOwnership(unittest.TestCase):
    def setUp(self):
        app.dependency_overrides.clear()
        self.client = TestClient(app)
        self.png = _png_bytes()

    def tearDown(self):
        app.dependency_overrides.clear()

    def test_missing_token_returns_401_on_protected_routes_and_health_is_public(self):
        health = self.client.get("/health")
        self.assertEqual(health.status_code, 200)

        self.assertEqual(self.client.get("/api/investigations").status_code, 401)
        self.assertEqual(self.client.get(f"/api/investigations/{INV_A}").status_code, 401)
        self.assertEqual(self.client.get(f"/api/investigations/{INV_A}/media").status_code, 401)
        self.assertEqual(
            self.client.post("/api/analyze/image", files={"file": ("a.png", self.png, "image/png")}).status_code,
            401,
        )
        self.assertEqual(
            self.client.post("/api/analyze/video", files={"file": ("a.mp4", b"fake", "video/mp4")}).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/compare/reference",
                files={
                    "investigation_image": ("a.png", self.png, "image/png"),
                    "reference_image": ("b.png", self.png, "image/png"),
                },
            ).status_code,
            401,
        )

    def test_invalid_token_returns_401(self):
        fake_client = _FakeAuthClient({"valid-token-a": USER_A}, [])
        with patch("backend.auth.get_supabase_client", return_value=fake_client):
            res = self.client.get(
                "/api/investigations",
                headers={"Authorization": "Bearer expired-or-invalid-token"},
            )
        self.assertEqual(res.status_code, 401)

    def test_user_a_can_access_own_investigation_and_media(self):
        fake_client = _FakeAuthClient({"token-a": USER_A}, [])
        row_a = {
            "id": INV_A,
            "user_id": USER_A,
            "filename": "own.png",
            "media_type": "image",
            "status": "analysis_complete",
            "result": "Likely Authentic",
            "report": {
                "filename": "own.png",
                "status": "analysis_complete",
                "media_storage": {"path": f"{USER_A}/{INV_A}/own.png", "mime_type": "image/png"},
            },
            "created_at": "2026-12-25T10:00:00+00:00",
        }

        with (
            patch("backend.auth.get_supabase_client", return_value=fake_client),
            patch("backend.main.list_investigations", return_value=[row_a]) as mock_list,
            patch("backend.main.get_investigation_by_id", return_value=row_a) as mock_get,
            patch("backend.main.create_signed_media_url", return_value="https://signed.example/a") as mock_sign,
        ):
            list_res = self.client.get("/api/investigations", headers={"Authorization": "Bearer token-a"})
            self.assertEqual(list_res.status_code, 200)
            self.assertEqual(list_res.json()["count"], 1)
            mock_list.assert_called_once_with(user_id=USER_A, limit=20)

            detail_res = self.client.get(f"/api/investigations/{INV_A}", headers={"Authorization": "Bearer token-a"})
            self.assertEqual(detail_res.status_code, 200)
            self.assertEqual(detail_res.json()["media_url"], "https://signed.example/a")
            mock_get.assert_called_with(INV_A, user_id=USER_A)
            mock_sign.assert_called_with(f"{USER_A}/{INV_A}/own.png")

            media_res = self.client.get(f"/api/investigations/{INV_A}/media", headers={"Authorization": "Bearer token-a"})
            self.assertEqual(media_res.status_code, 200)
            self.assertEqual(media_res.json()["media_url"], "https://signed.example/a")

    def test_user_a_cannot_access_user_b_or_legacy_null_records(self):
        # Verify explicit DB-layer ownership filtering rejects both User B rows and NULL-user_id legacy rows
        mock_client = MagicMock()
        mock_client.table.return_value.select.return_value.eq.return_value.eq.return_value.limit.return_value.execute.side_effect = [
            # Simulated DB returning a row whose user_id belongs to USER_B (defense-in-depth check)
            SimpleNamespace(data=[{"id": INV_B, "user_id": USER_B, "filename": "b.png"}]),
            # Simulated DB returning a legacy row with user_id = None
            SimpleNamespace(data=[{"id": INV_LEGACY, "user_id": None, "filename": "legacy.png"}]),
            # Simulated empty result from SQL .eq("user_id", USER_A)
            SimpleNamespace(data=[]),
        ]

        with patch("backend.db.get_supabase_client", return_value=mock_client):
            self.assertIsNone(db.get_investigation_by_id(INV_B, user_id=USER_A))
            self.assertIsNone(db.get_investigation_by_id(INV_LEGACY, user_id=USER_A))
            self.assertIsNone(db.get_investigation_by_id(INV_B, user_id=USER_A))

        # Verify API routes return 404 and never call create_signed_media_url
        fake_auth = _FakeAuthClient({"token-a": USER_A}, [])
        with (
            patch("backend.auth.get_supabase_client", return_value=fake_auth),
            patch("backend.main.get_investigation_by_id", return_value=None),
            patch("backend.main.create_signed_media_url") as mock_sign,
        ):
            self.assertEqual(
                self.client.get(f"/api/investigations/{INV_B}", headers={"Authorization": "Bearer token-a"}).status_code,
                404,
            )
            self.assertEqual(
                self.client.get(f"/api/investigations/{INV_B}/media", headers={"Authorization": "Bearer token-a"}).status_code,
                404,
            )
            self.assertEqual(
                self.client.get(f"/api/investigations/{INV_LEGACY}", headers={"Authorization": "Bearer token-a"}).status_code,
                404,
            )
            self.assertEqual(
                self.client.get(f"/api/investigations/{INV_LEGACY}/media", headers={"Authorization": "Bearer token-a"}).status_code,
                404,
            )
            mock_sign.assert_not_called()

    def test_new_investigation_associated_with_authenticated_user(self):
        fake_auth = _FakeAuthClient({"token-a": USER_A}, [])
        fake_result = {
            "success": True,
            "filename": "test.png",
            "status": "no_face_detected",
            "detection": None,
            "ai_detection": None,
            "face_analysis": {"face_detected": False, "face_count": 0},
            "agent_assessment": {"outcome": "Inconclusive", "summary": "ok", "confidence_note": "ok", "evidence": [], "limitations": [], "unresolved": [], "tool_trace": []},
        }

        with (
            patch("backend.auth.get_supabase_client", return_value=fake_auth),
            patch("backend.main.is_low_memory_mode", return_value=True),
            patch("backend.main.analyze_image_rgb", return_value=fake_result),
            patch("backend.main.save_investigation", return_value=INV_A) as mock_save,
        ):
            res = self.client.post(
                "/api/analyze/image",
                files={"file": ("test.png", self.png, "image/png")},
                headers={"Authorization": "Bearer token-a"},
            )

        self.assertEqual(res.status_code, 200)
        mock_save.assert_called_once()
        self.assertEqual(mock_save.call_args.kwargs["user_id"], USER_A)


if __name__ == "__main__":
    unittest.main()

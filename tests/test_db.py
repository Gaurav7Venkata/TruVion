import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from backend import db
from backend.auth import get_current_user_id
from backend.main import app

USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"


class TestSupabasePersistence(unittest.TestCase):
    def test_save_investigation_inserts_expected_fields(self):
        mock_client = MagicMock()
        mock_table = mock_client.table.return_value
        mock_table.insert.return_value.execute.return_value = SimpleNamespace(
            data=[{"id": "11111111-1111-1111-1111-111111111111"}]
        )

        sample_report = {
            "success": True,
            "filename": "portrait.jpg",
            "status": "analysis_complete",
            "agent_assessment": {"outcome": "Likely Authentic"},
        }

        with patch("backend.db.get_supabase_client", return_value=mock_client):
            inserted_id = db.save_investigation("image", sample_report, user_id=USER_A)

        self.assertEqual(inserted_id, "11111111-1111-1111-1111-111111111111")
        mock_client.table.assert_called_once_with("investigations")
        inserted_row = mock_table.insert.call_args[0][0]
        self.assertEqual(inserted_row["user_id"], USER_A)
        self.assertEqual(inserted_row["filename"], "portrait.jpg")
        self.assertEqual(inserted_row["media_type"], "image")
        self.assertEqual(inserted_row["status"], "analysis_complete")
        self.assertEqual(inserted_row["result"], "Likely Authentic")
        self.assertEqual(inserted_row["report"]["filename"], "portrait.jpg")
        self.assertIn("created_at", inserted_row)

    def test_save_investigation_never_raises_on_db_error(self):
        mock_client = MagicMock()
        mock_client.table.return_value.insert.return_value.execute.side_effect = RuntimeError("DB down")

        with patch("backend.db.get_supabase_client", return_value=mock_client):
            inserted_id = db.save_investigation("video", {"filename": "clip.mp4", "status": "analysis_complete"}, user_id=USER_A)

        self.assertIsNone(inserted_id)

    def test_save_investigation_returns_none_when_unconfigured(self):
        with patch("backend.db.get_supabase_client", return_value=None):
            self.assertIsNone(db.save_investigation("image", {"filename": "a.jpg"}, user_id=USER_A))

    def test_list_and_get_investigation_by_id(self):
        mock_client = MagicMock()
        (
            mock_client.table.return_value.select.return_value
            .eq.return_value.order.return_value.limit.return_value.execute.return_value
        ) = SimpleNamespace(data=[{"id": "11111111-1111-1111-1111-111111111111", "user_id": USER_A, "filename": "a.jpg"}])

        (
            mock_client.table.return_value.select.return_value
            .eq.return_value.eq.return_value.limit.return_value.execute.return_value
        ) = SimpleNamespace(data=[{"id": "11111111-1111-1111-1111-111111111111", "user_id": USER_A, "filename": "a.jpg"}])

        with patch("backend.db.get_supabase_client", return_value=mock_client):
            items = db.list_investigations(user_id=USER_A, limit=10)
            item = db.get_investigation_by_id("11111111-1111-1111-1111-111111111111", user_id=USER_A)

        self.assertEqual(len(items), 1)
        self.assertEqual(item["filename"], "a.jpg")

    def test_get_investigation_invalid_uuid_raises_value_error(self):
        with self.assertRaises(ValueError):
            db.get_investigation_by_id("not-a-uuid", user_id=USER_A)

    def test_save_investigation_uploads_media_and_handles_storage_failure(self):
        mock_client = MagicMock()
        mock_table = mock_client.table.return_value
        mock_table.insert.return_value.execute.return_value = SimpleNamespace(
            data=[{"id": "22222222-2222-2222-2222-222222222222"}]
        )
        mock_table.update.return_value.eq.return_value.eq.return_value.execute.return_value = SimpleNamespace(data=[{}])
        mock_client.storage.list_buckets.return_value = [SimpleNamespace(name="investigation-media")]

        sample_report = {"filename": "photo.jpg", "status": "analysis_complete", "agent_assessment": {"outcome": "Likely Authentic"}}
        with patch("backend.db.get_supabase_client", return_value=mock_client):
            inv_id = db.save_investigation("image", sample_report, user_id=USER_A, media_bytes=b"imgbytes", mime_type="image/jpeg")

        self.assertEqual(inv_id, "22222222-2222-2222-2222-222222222222")
        mock_client.storage.from_.assert_called_with("investigation-media")
        update_arg = mock_table.update.call_args[0][0]["report"]
        self.assertEqual(update_arg["media_storage"]["path"], f"{USER_A}/22222222-2222-2222-2222-222222222222/photo.jpg")
        self.assertEqual(update_arg["media_storage"]["mime_type"], "image/jpeg")

        # Storage upload failure must not corrupt or block saving the report
        mock_client.storage.from_.return_value.upload.side_effect = RuntimeError("storage outage")
        with patch("backend.db.get_supabase_client", return_value=mock_client):
            inv_id_2 = db.save_investigation("image", sample_report, user_id=USER_A, media_bytes=b"imgbytes", mime_type="image/jpeg")
        self.assertEqual(inv_id_2, "22222222-2222-2222-2222-222222222222")

    def test_investigation_media_endpoints_and_old_record_compatibility(self):
        app.dependency_overrides[get_current_user_id] = lambda: USER_A
        self.addCleanup(app.dependency_overrides.clear)
        client = TestClient(app)
        old_row = {
            "id": "33333333-3333-3333-3333-333333333333",
            "user_id": USER_A,
            "filename": "old.jpg",
            "media_type": "image",
            "status": "analysis_complete",
            "result": "Likely Authentic",
            "report": {"filename": "old.jpg", "status": "analysis_complete"},
            "created_at": "2026-12-22T21:00:00+00:00",
        }
        with patch("backend.main.get_investigation_by_id", return_value=old_row):
            res = client.get("/api/investigations/33333333-3333-3333-3333-333333333333")
            self.assertEqual(res.status_code, 200)
            self.assertIsNone(res.json()["media_url"])

            media_res = client.get("/api/investigations/33333333-3333-3333-3333-333333333333/media")
            self.assertEqual(media_res.status_code, 404)

        new_row = {
            **old_row,
            "report": {
                **old_row["report"],
                "media_storage": {"path": "33333333-3333-3333-3333-333333333333/old.jpg", "mime_type": "image/jpeg"},
            },
        }
        with (
            patch("backend.main.get_investigation_by_id", return_value=new_row),
            patch("backend.main.create_signed_media_url", return_value="https://signed.example/old.jpg"),
        ):
            res2 = client.get("/api/investigations/33333333-3333-3333-3333-333333333333")
            self.assertEqual(res2.status_code, 200)
            self.assertEqual(res2.json()["media_url"], "https://signed.example/old.jpg")

            media_res2 = client.get("/api/investigations/33333333-3333-3333-3333-333333333333/media")
            self.assertEqual(media_res2.status_code, 200)
            self.assertEqual(media_res2.json()["media_url"], "https://signed.example/old.jpg")


if __name__ == "__main__":
    unittest.main()

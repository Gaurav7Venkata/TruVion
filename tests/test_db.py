import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from backend import db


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
            inserted_id = db.save_investigation("image", sample_report)

        self.assertEqual(inserted_id, "11111111-1111-1111-1111-111111111111")
        mock_client.table.assert_called_once_with("investigations")
        inserted_row = mock_table.insert.call_args[0][0]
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
            inserted_id = db.save_investigation("video", {"filename": "clip.mp4", "status": "analysis_complete"})

        self.assertIsNone(inserted_id)

    def test_save_investigation_returns_none_when_unconfigured(self):
        with patch("backend.db.get_supabase_client", return_value=None):
            self.assertIsNone(db.save_investigation("image", {"filename": "a.jpg"}))

    def test_list_and_get_investigation_by_id(self):
        mock_client = MagicMock()
        (
            mock_client.table.return_value.select.return_value
            .order.return_value.limit.return_value.execute.return_value
        ) = SimpleNamespace(data=[{"id": "11111111-1111-1111-1111-111111111111", "filename": "a.jpg"}])

        (
            mock_client.table.return_value.select.return_value
            .eq.return_value.limit.return_value.execute.return_value
        ) = SimpleNamespace(data=[{"id": "11111111-1111-1111-1111-111111111111", "filename": "a.jpg"}])

        with patch("backend.db.get_supabase_client", return_value=mock_client):
            items = db.list_investigations(limit=10)
            item = db.get_investigation_by_id("11111111-1111-1111-1111-111111111111")

        self.assertEqual(len(items), 1)
        self.assertEqual(item["filename"], "a.jpg")

    def test_get_investigation_invalid_uuid_raises_value_error(self):
        with self.assertRaises(ValueError):
            db.get_investigation_by_id("not-a-uuid")


if __name__ == "__main__":
    unittest.main()

import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()

logger = logging.getLogger("truvion.db")

_client: Optional[Client] = None
_client_initialized = False


def is_supabase_configured() -> bool:
    """Return True if Supabase credentials are present in environment."""
    return bool(os.getenv("SUPABASE_URL") and os.getenv("SUPABASE_SECRET_KEY"))


def get_supabase_client() -> Optional[Client]:
    """Lazily initialize and return a backend-only Supabase client."""
    global _client, _client_initialized
    if _client_initialized:
        return _client

    _client_initialized = True
    url = os.getenv("SUPABASE_URL", "").strip()
    key = os.getenv("SUPABASE_SECRET_KEY", "").strip()
    if not url or not key:
        logger.warning("Supabase credentials are not configured; persistence disabled.")
        return None

    try:
        _client = create_client(url, key)
    except Exception as exc:
        logger.warning("Failed to initialize Supabase client (%s).", type(exc).__name__)
        _client = None
    return _client


def _to_json_safe(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Ensure report payload is strictly JSON-serializable."""
    return json.loads(json.dumps(payload, default=str))


def save_investigation(media_type: str, report: Dict[str, Any]) -> Optional[str]:
    """
    Persist a completed analysis report to public.investigations.
    Never raises on database/serialization failures so detection is never interrupted.
    """
    client = get_supabase_client()
    if client is None:
        return None

    try:
        safe_report = _to_json_safe(report)
        outcome = (safe_report.get("agent_assessment") or {}).get("outcome") or "Inconclusive"
        row = {
            "filename": str(safe_report.get("filename") or "unknown"),
            "media_type": media_type,
            "status": str(safe_report.get("status") or "unknown"),
            "result": str(outcome),
            "report": safe_report,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        res = client.table("investigations").insert(row).execute()
        if res.data and isinstance(res.data, list) and "id" in res.data[0]:
            return str(res.data[0]["id"])
        return None
    except Exception as exc:
        logger.warning("Failed to persist investigation to Supabase (%s).", type(exc).__name__)
        return None


def list_investigations(limit: int = 20) -> List[Dict[str, Any]]:
    """Retrieve recent investigations ordered by created_at descending."""
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Database persistence is not configured or unavailable.")

    bounded = max(1, min(int(limit), 100))
    res = (
        client.table("investigations")
        .select("id, filename, media_type, status, result, created_at")
        .order("created_at", desc=True)
        .limit(bounded)
        .execute()
    )
    return list(res.data or [])


def get_investigation_by_id(investigation_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a single investigation record by UUID."""
    uuid.UUID(investigation_id)  # Raises ValueError for invalid UUIDs
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Database persistence is not configured or unavailable.")

    res = (
        client.table("investigations")
        .select("id, filename, media_type, status, result, report, created_at")
        .eq("id", investigation_id)
        .limit(1)
        .execute()
    )
    if res.data:
        return res.data[0]
    return None

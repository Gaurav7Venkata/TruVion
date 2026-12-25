import json
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()

logger = logging.getLogger("truvion.db")

MEDIA_BUCKET = "investigation-media"
SIGNED_URL_EXPIRES_SECONDS = 3600

_client: Optional[Client] = None
_client_initialized = False
_bucket_checked = False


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


def _sanitize_filename(filename: str) -> str:
    """Return a safe single-segment filename for storage paths."""
    base = Path(filename or "media").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    return cleaned or "media"


def ensure_media_bucket() -> bool:
    """Ensure the private investigation-media bucket exists (best-effort)."""
    global _bucket_checked
    if _bucket_checked:
        return True
    client = get_supabase_client()
    if client is None:
        return False
    try:
        buckets = client.storage.list_buckets()
        if not any(getattr(b, "name", None) == MEDIA_BUCKET for b in buckets):
            client.storage.create_bucket(MEDIA_BUCKET, options={"public": False})
        _bucket_checked = True
        return True
    except Exception as exc:
        logger.warning("Failed to verify/create storage bucket (%s).", type(exc).__name__)
        return False


def upload_investigation_media(
    user_id: str,
    investigation_id: str,
    filename: str,
    media_bytes: bytes,
    mime_type: str,
) -> Optional[Dict[str, Any]]:
    """
    Upload original image/video bytes to private Supabase Storage under
    <user_id>/<investigation_id>/<filename>.
    Returns storage metadata dict or None on failure (never raises).
    """
    if not media_bytes:
        return None
    client = get_supabase_client()
    if client is None:
        return None
    try:
        normalized_user_id = str(uuid.UUID(str(user_id)))
        normalized_inv_id = str(uuid.UUID(str(investigation_id)))
        ensure_media_bucket()
        safe_name = _sanitize_filename(filename)
        storage_path = f"{normalized_user_id}/{normalized_inv_id}/{safe_name}"
        client.storage.from_(MEDIA_BUCKET).upload(
            path=storage_path,
            file=media_bytes,
            file_options={"content-type": mime_type, "upsert": "false"},
        )
        return {
            "bucket": MEDIA_BUCKET,
            "path": storage_path,
            "mime_type": mime_type,
            "filename": filename,
            "size": len(media_bytes),
        }
    except Exception as exc:
        logger.warning("Failed to upload media to Supabase Storage (%s).", type(exc).__name__)
        return None


def create_signed_media_url(
    storage_path: str,
    expires_in: int = SIGNED_URL_EXPIRES_SECONDS,
) -> Optional[str]:
    """Generate a short-lived signed URL for a private storage object."""
    if not storage_path:
        return None
    client = get_supabase_client()
    if client is None:
        return None
    try:
        res = client.storage.from_(MEDIA_BUCKET).create_signed_url(storage_path, expires_in)
        if isinstance(res, dict):
            return res.get("signedURL") or res.get("signedUrl")
        return None
    except Exception as exc:
        logger.warning("Failed to create signed URL (%s).", type(exc).__name__)
        return None


def save_investigation(
    media_type: str,
    report: Dict[str, Any],
    user_id: str,
    media_bytes: Optional[bytes] = None,
    mime_type: Optional[str] = None,
) -> Optional[str]:
    """
    Persist a completed analysis report to public.investigations scoped to user_id
    and optionally upload original media to private Supabase Storage. Never raises on failures.
    """
    normalized_user_id = str(uuid.UUID(str(user_id)))
    client = get_supabase_client()
    if client is None:
        return None

    try:
        safe_report = _to_json_safe(report)
        filename = str(safe_report.get("filename") or "unknown")
        outcome = (safe_report.get("agent_assessment") or {}).get("outcome") or "Inconclusive"
        row = {
            "user_id": normalized_user_id,
            "filename": filename,
            "media_type": media_type,
            "status": str(safe_report.get("status") or "unknown"),
            "result": str(outcome),
            "report": safe_report,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        res = client.table("investigations").insert(row).execute()
        if not (res.data and isinstance(res.data, list) and "id" in res.data[0]):
            return None

        investigation_id = str(res.data[0]["id"])

        # Upload original media only once on creation; storage failure never corrupts the saved report.
        if media_bytes and mime_type and "media_storage" not in safe_report:
            media_meta = upload_investigation_media(
                user_id=normalized_user_id,
                investigation_id=investigation_id,
                filename=filename,
                media_bytes=media_bytes,
                mime_type=mime_type,
            )
            if media_meta is not None:
                safe_report["media_storage"] = media_meta
                try:
                    (
                        client.table("investigations")
                        .update({"report": safe_report})
                        .eq("id", investigation_id)
                        .eq("user_id", normalized_user_id)
                        .execute()
                    )
                except Exception as exc:
                    logger.warning("Failed to attach media_storage metadata (%s).", type(exc).__name__)

        return investigation_id
    except Exception as exc:
        logger.warning("Failed to persist investigation to Supabase (%s).", type(exc).__name__)
        return None


def list_investigations(user_id: str, limit: int = 20) -> List[Dict[str, Any]]:
    """Retrieve recent investigations owned by user_id ordered by created_at descending."""
    normalized_user_id = str(uuid.UUID(str(user_id)))
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Database persistence is not configured or unavailable.")

    bounded = max(1, min(int(limit), 100))
    res = (
        client.table("investigations")
        .select("id, user_id, filename, media_type, status, result, created_at")
        .eq("user_id", normalized_user_id)
        .order("created_at", desc=True)
        .limit(bounded)
        .execute()
    )
    return [row for row in (res.data or []) if row.get("user_id") == normalized_user_id]


def get_investigation_by_id(investigation_id: str, user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a single investigation record by UUID only if owned by user_id."""
    uuid.UUID(investigation_id)  # Raises ValueError for invalid UUIDs
    normalized_user_id = str(uuid.UUID(str(user_id)))
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Database persistence is not configured or unavailable.")

    res = (
        client.table("investigations")
        .select("id, user_id, filename, media_type, status, result, report, created_at")
        .eq("id", investigation_id)
        .eq("user_id", normalized_user_id)
        .limit(1)
        .execute()
    )
    if res.data:
        row = res.data[0]
        if row.get("user_id") == normalized_user_id:
            return row
    return None


def append_source_to_investigation(
    investigation_id: str,
    user_id: str,
    source_match: Dict[str, Any],
) -> bool:
    """
    Append a SourceMatch entry to an existing investigation owned by user_id.
    Returns True if persisted, False otherwise (never raises).
    """
    try:
        uuid.UUID(investigation_id)
        normalized_user_id = str(uuid.UUID(str(user_id)))
    except ValueError:
        return False

    client = get_supabase_client()
    if client is None:
        return False

    try:
        existing = get_investigation_by_id(investigation_id, user_id=normalized_user_id)
        if not existing or not isinstance(existing.get("report"), dict):
            return False

        report = _to_json_safe(existing["report"])
        sources = list(report.get("sources") or [])
        sources.append(_to_json_safe(source_match))
        report["sources"] = sources

        (
            client.table("investigations")
            .update({"report": report})
            .eq("id", investigation_id)
            .eq("user_id", normalized_user_id)
            .execute()
        )
        return True
    except Exception as exc:
        logger.warning("Failed to append source match to Supabase (%s).", type(exc).__name__)
        return False

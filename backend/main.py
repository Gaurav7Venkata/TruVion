import os
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from inference.image_predictor import ImagePredictor

from backend.auth import get_current_user_id
from backend.db import (
    SIGNED_URL_EXPIRES_SECONDS,
    append_source_to_investigation,
    create_signed_media_url,
    get_investigation_by_id,
    is_supabase_configured,
    list_investigations,
    save_investigation,
)
from backend.service import (
    analyze_image_rgb,
    analyze_video_bytes,
    create_ai_image_detector,
    create_image_predictor,
    decode_image_bytes,
    is_low_memory_mode,
)
from detection.ai_image_detector import AIImageDetector
from detection.video_processor import MAX_VIDEO_DURATION_SECONDS
from forensic_tools.similarity import SIMILARITY_LIMITATION, compare_images

MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024  # 50 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/bmp",
}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm"}
ALLOWED_VIDEO_CONTENT_TYPES = {
    "video/mp4",
    "video/quicktime",
    "video/webm",
}


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load models at startup unless LOW_MEMORY_MODE defers loading to request time."""
    if is_low_memory_mode():
        app.state.predictor = None
        app.state.ai_detector = None
    else:
        app.state.predictor = create_image_predictor()
        app.state.ai_detector = create_ai_image_detector()
    yield
    app.state.predictor = None
    app.state.ai_detector = None


app = FastAPI(
    title="TruVion API",
    description="Backend API for TruVion deepfake detection and authenticity verification.",
    version="0.1.0",
    lifespan=lifespan,
)

def _infer_mime_type(filename: str, content_type: Optional[str], fallback: str) -> str:
    if content_type and "/" in content_type and content_type != "application/octet-stream":
        return content_type
    ext = Path(filename).suffix.lower()
    mapping = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".bmp": "image/bmp",
        ".mp4": "video/mp4",
        ".mov": "video/quicktime",
        ".webm": "video/webm",
    }
    return mapping.get(ext, fallback)


DEFAULT_CORS_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


def _get_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if not raw:
        return DEFAULT_CORS_ORIGINS
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or DEFAULT_CORS_ORIGINS


app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/health")
def health_check(request: Request):
    """Report server and model readiness."""
    predictor: Optional[ImagePredictor] = getattr(request.app.state, "predictor", None)
    ai_detector: Optional[AIImageDetector] = getattr(request.app.state, "ai_detector", None)
    low_mem = is_low_memory_mode()
    ready = low_mem or (predictor is not None and ai_detector is not None)
    return {
        "status": "ok" if ready else "initializing",
        "model_loaded": predictor is not None,
        "ai_detector_loaded": ai_detector is not None,
        "lazy_loading": low_mem,
        "database_configured": is_supabase_configured(),
        "model": "ms_eff_gcvit_b0",
        "ai_detector_model": ai_detector.model_id if ai_detector is not None else "Ateeqq/ai-vs-human-image-detector",
        "dataset": "celeb_df_v2",
        "device": predictor.device if predictor is not None else "cpu",
    }


@app.post("/api/analyze/image")
async def analyze_image(
    request: Request,
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
):
    """Analyze an uploaded image using the official DeepGuard ImagePredictor."""
    predictor: Optional[ImagePredictor] = getattr(request.app.state, "predictor", None)
    if predictor is None and not is_low_memory_mode():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Detection model is not loaded yet.",
        )

    filename = file.filename or "uploaded_image"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS and file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported file type. Allowed formats: JPEG, PNG, WEBP, BMP.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(image_bytes) > MAX_IMAGE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {MAX_IMAGE_SIZE_BYTES // (1024 * 1024)} MB.",
        )

    img_rgb = decode_image_bytes(image_bytes)
    if img_rgb is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        )

    ai_detector: Optional[AIImageDetector] = getattr(request.app.state, "ai_detector", None)
    result = await run_in_threadpool(
        analyze_image_rgb,
        predictor=predictor,
        img_rgb=img_rgb,
        filename=filename,
        image_bytes=image_bytes,
        ai_detector=ai_detector,
    )
    mime = _infer_mime_type(filename, file.content_type, "image/jpeg")
    save_investigation("image", result, user_id=user_id, media_bytes=image_bytes, mime_type=mime)
    return result


@app.post("/api/analyze/video")
async def analyze_video(
    request: Request,
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
):
    """Analyze representative sampled frames of an uploaded video."""
    predictor: Optional[ImagePredictor] = getattr(request.app.state, "predictor", None)
    if predictor is None and not is_low_memory_mode():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Detection model is not loaded yet.",
        )

    filename = file.filename or "uploaded_video.mp4"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS and file.content_type not in ALLOWED_VIDEO_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported video format. Allowed formats: MP4, MOV, WEBM.",
        )

    video_bytes = await file.read()
    if not video_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded video file is empty.",
        )

    if len(video_bytes) > MAX_VIDEO_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Video exceeds maximum allowed size of {MAX_VIDEO_SIZE_BYTES // (1024 * 1024)} MB.",
        )

    ai_detector: Optional[AIImageDetector] = getattr(request.app.state, "ai_detector", None)
    suffix = ext if ext in ALLOWED_VIDEO_EXTENSIONS else ".mp4"
    try:
        result = await run_in_threadpool(
            analyze_video_bytes,
            predictor=predictor,
            video_bytes=video_bytes,
            filename=filename,
            suffix=suffix,
            ai_detector=ai_detector,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    mime = _infer_mime_type(filename, file.content_type, "video/mp4")
    save_investigation("video", result, user_id=user_id, media_bytes=video_bytes, mime_type=mime)
    return result


@app.get("/api/investigations")
def get_investigations(
    limit: int = Query(default=20, ge=1, le=100),
    user_id: str = Depends(get_current_user_id),
):
    """Retrieve recent persisted investigations from Supabase for the authenticated user."""
    try:
        items = list_investigations(user_id=user_id, limit=limit)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Investigation history database is unavailable.",
        )
    return {"items": items, "count": len(items)}


@app.get("/api/investigations/{investigation_id}")
def get_investigation(
    investigation_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Retrieve a single persisted investigation by UUID if owned by the authenticated user."""
    try:
        item = get_investigation_by_id(investigation_id, user_id=user_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid investigation ID format.",
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Investigation history database is unavailable.",
        )

    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found.",
        )

    report = item.get("report") if isinstance(item.get("report"), dict) else {}
    media_storage = report.get("media_storage") if isinstance(report.get("media_storage"), dict) else None
    if media_storage and media_storage.get("path"):
        item["media_url"] = create_signed_media_url(str(media_storage["path"]))
        item["media_mime"] = media_storage.get("mime_type")
    else:
        item["media_url"] = None
        item["media_mime"] = None
    return item


@app.get("/api/investigations/{investigation_id}/media")
def get_investigation_media(
    investigation_id: str,
    user_id: str = Depends(get_current_user_id),
):
    """Generate a fresh short-lived signed URL for an investigation's stored media."""
    try:
        item = get_investigation_by_id(investigation_id, user_id=user_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid investigation ID format.",
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Investigation history database is unavailable.",
        )

    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found.",
        )

    report = item.get("report") if isinstance(item.get("report"), dict) else {}
    media_storage = report.get("media_storage") if isinstance(report.get("media_storage"), dict) else None
    if not media_storage or not media_storage.get("path"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No stored media available for this investigation.",
        )

    signed_url = create_signed_media_url(str(media_storage["path"]))
    if not signed_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to generate signed media URL.",
        )

    return {
        "investigation_id": investigation_id,
        "media_url": signed_url,
        "mime_type": media_storage.get("mime_type"),
        "expires_in": SIGNED_URL_EXPIRES_SECONDS,
    }


def _validate_image_upload(file: UploadFile, content: bytes, label: str) -> None:
    filename = file.filename or label
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS and file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file type for {label}. Allowed formats: JPEG, PNG, WEBP, BMP.",
        )
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Uploaded {label} file is empty.",
        )
    if len(content) > MAX_IMAGE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"{label} exceeds maximum allowed size of {MAX_IMAGE_SIZE_BYTES // (1024 * 1024)} MB.",
        )


@app.post("/api/compare/reference")
async def compare_reference_image(
    investigation_image: UploadFile = File(...),
    reference_image: UploadFile = File(...),
    investigation_id: Optional[str] = Form(default=None),
    source_url: Optional[str] = Form(default=None),
    publisher: Optional[str] = Form(default=None),
    published_at: Optional[str] = Form(default=None),
    user_id: str = Depends(get_current_user_id),
):
    """
    Compare an investigation image against a user-supplied reference image using
    local perceptual hashing (pHash/dHash) and SHA-256. Never fetches external URLs.
    """
    inv_bytes = await investigation_image.read()
    ref_bytes = await reference_image.read()
    _validate_image_upload(investigation_image, inv_bytes, "investigation image")
    _validate_image_upload(reference_image, ref_bytes, "reference image")

    clean_url = (source_url or "").strip()
    if clean_url:
        parsed = urlparse(clean_url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Source URL must be a valid http:// or https:// URL.",
            )

    try:
        comparison = await run_in_threadpool(compare_images, inv_bytes, ref_bytes)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    clean_publisher = (publisher or "").strip()
    clean_published_at = (published_at or "").strip() or None

    source_match = {
        "id": str(uuid.uuid4()),
        "title": f"User-Supplied Reference ({comparison['match_label']})",
        "url": clean_url,
        "publisher": clean_publisher or "Not provided (User-Supplied Reference)",
        "publishedAt": clean_published_at,
        "similarity": comparison["similarity"],
        "credibility": "unknown",
        "credibilityNote": "User-Supplied Reference — publisher credibility is not independently verified.",
        "differences": comparison["differences"],
        "status": comparison["status"],
        "sha256": comparison["reference"]["sha256"],
        "origin": "real",
        "matchLabel": comparison["match_label"],
        "sourceType": "User-Supplied Reference",
        "limitation": SIMILARITY_LIMITATION,
    }

    persisted = False
    if investigation_id and investigation_id.strip():
        persisted = append_source_to_investigation(
            investigation_id.strip(),
            user_id=user_id,
            source_match=source_match,
        )

    return {
        "success": True,
        "source_match": source_match,
        "persisted": persisted,
        "comparison": comparison,
    }

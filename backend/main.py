from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from inference.image_predictor import ImagePredictor

from backend.service import (
    analyze_image_rgb,
    analyze_video_bytes,
    create_ai_image_detector,
    create_image_predictor,
    decode_image_bytes,
)
from detection.ai_image_detector import AIImageDetector
from detection.video_processor import MAX_VIDEO_DURATION_SECONDS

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
    """Load DeepGuard ImagePredictor and AIImageDetector once at server startup."""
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check(request: Request):
    """Report server and model readiness."""
    predictor: Optional[ImagePredictor] = getattr(request.app.state, "predictor", None)
    ai_detector: Optional[AIImageDetector] = getattr(request.app.state, "ai_detector", None)
    return {
        "status": "ok" if (predictor is not None and ai_detector is not None) else "initializing",
        "model_loaded": predictor is not None,
        "ai_detector_loaded": ai_detector is not None,
        "model": "ms_eff_gcvit_b0",
        "ai_detector_model": ai_detector.model_id if ai_detector is not None else "Ateeqq/ai-vs-human-image-detector",
        "dataset": "celeb_df_v2",
        "device": predictor.device if predictor is not None else "cpu",
    }


@app.post("/api/analyze/image")
async def analyze_image(request: Request, file: UploadFile = File(...)):
    """Analyze an uploaded image using the official DeepGuard ImagePredictor."""
    predictor: Optional[ImagePredictor] = getattr(request.app.state, "predictor", None)
    if predictor is None:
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
    return analyze_image_rgb(
        predictor=predictor,
        img_rgb=img_rgb,
        filename=filename,
        image_bytes=image_bytes,
        ai_detector=ai_detector,
    )


@app.post("/api/analyze/video")
async def analyze_video(request: Request, file: UploadFile = File(...)):
    """Analyze representative sampled frames of an uploaded video."""
    predictor: Optional[ImagePredictor] = getattr(request.app.state, "predictor", None)
    if predictor is None:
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
        return analyze_video_bytes(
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

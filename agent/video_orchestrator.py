from typing import Any, Dict, List, Optional

from deepguard.data import get_test_transforms
from inference.image_predictor import ImagePredictor

from agent.evaluator import evaluate_video_evidence
from detection.video_processor import (
    DEFAULT_MAX_FRAMES,
    DEFAULT_SAMPLE_INTERVAL_SECONDS,
    extract_video_frames,
)


def run_video_agent(
    predictor: ImagePredictor,
    video_bytes: bytes,
    filename: str,
    suffix: str = ".mp4",
    ai_detector: Optional[Any] = None,
    sample_interval_sec: float = DEFAULT_SAMPLE_INTERVAL_SECONDS,
    max_frames: int = DEFAULT_MAX_FRAMES,
) -> Dict[str, Any]:
    """Extract representative video frames and run both image detectors independently per frame."""
    tool_trace: List[Dict[str, str]] = []

    extracted = extract_video_frames(
        video_bytes=video_bytes,
        suffix=suffix,
        sample_interval_sec=sample_interval_sec,
        max_frames=max_frames,
    )
    frames = extracted.pop("frames")

    if not frames:
        tool_trace.append({
            "tool": "video_frame_extraction",
            "status": "failed",
            "detail": "No extractable frames found in video.",
        })
        tool_trace.append({
            "tool": "deepfake_detection",
            "status": "skipped",
            "detail": "Skipped because no frames were extracted.",
        })
        tool_trace.append({
            "tool": "ai_image_detection",
            "status": "skipped",
            "detail": "Skipped because no frames were extracted.",
        })
        assessment = evaluate_video_evidence(extracted, [], tool_trace)
        return {
            "success": True,
            "filename": filename,
            "status": "no_frames_extracted",
            "video_metadata": extracted,
            "frame_results": [],
            "agent_assessment": assessment,
        }

    tool_trace.append({
        "tool": "video_frame_extraction",
        "status": "completed",
        "detail": f"Extracted {len(frames)} representative frame(s) at {sample_interval_sec}s interval.",
    })

    frame_results: List[Dict[str, Any]] = []
    face_completed = 0
    face_skipped = 0
    face_failed = 0
    ai_completed = 0
    ai_skipped = 0
    ai_failed = 0

    for item in frames:
        img_rgb = item["img_rgb"]
        face_detected = False
        face_fake_score: Optional[float] = None
        face_status = "skipped"

        try:
            bbox = predictor._get_face_bbox(img_rgb)
            if bbox is not None:
                cropped = predictor._crop_face(img_rgb, bbox)
                if cropped is not None:
                    transforms = get_test_transforms(img_size=predictor.img_size, tta_hflip=0.0)
                    tensor = transforms(image=cropped)["image"].unsqueeze(0).to(predictor.device)
                    face_fake_score = round(float(predictor._forward(tensor)[0]), 6)
                    face_detected = True
                    face_status = "completed"
                    face_completed += 1
                else:
                    face_skipped += 1
            else:
                face_skipped += 1
        except Exception:
            face_status = "failed"
            face_failed += 1

        ai_score: Optional[float] = None
        ai_status = "skipped"
        if ai_detector is None:
            ai_skipped += 1
        else:
            try:
                ai_res = ai_detector.predict(img_rgb)
                ai_score = float(ai_res["ai_score"])
                ai_status = "completed"
                ai_completed += 1
            except Exception:
                ai_status = "failed"
                ai_failed += 1

        frame_results.append({
            "frame_index": item["frame_index"],
            "timestamp_sec": item["timestamp_sec"],
            "face_detected": face_detected,
            "face_fake_score": face_fake_score,
            "face_status": face_status,
            "ai_score": ai_score,
            "ai_status": ai_status,
        })

    if face_completed > 0:
        face_trace_status = "completed"
    elif face_failed > 0:
        face_trace_status = "failed"
    else:
        face_trace_status = "skipped"

    tool_trace.append({
        "tool": "deepfake_detection",
        "status": face_trace_status,
        "detail": (
            f"Face detector: {face_completed} completed, {face_skipped} skipped (no face), "
            f"{face_failed} failed across {len(frames)} frame(s)."
        ),
    })

    if ai_completed > 0:
        ai_trace_status = "completed"
    elif ai_failed > 0:
        ai_trace_status = "failed"
    else:
        ai_trace_status = "skipped"

    tool_trace.append({
        "tool": "ai_image_detection",
        "status": ai_trace_status,
        "detail": (
            f"Full-image AI detector: {ai_completed} completed, {ai_skipped} skipped, "
            f"{ai_failed} failed across {len(frames)} frame(s)."
        ),
    })

    assessment = evaluate_video_evidence(extracted, frame_results, tool_trace)

    return {
        "success": True,
        "filename": filename,
        "status": "analysis_complete",
        "video_metadata": extracted,
        "frame_results": frame_results,
        "agent_assessment": assessment,
    }

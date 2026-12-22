from typing import Any, Dict, List, Optional

import numpy as np
from deepguard.data import get_test_transforms
from inference.image_predictor import ImagePredictor

from agent.evaluator import evaluate_evidence
from forensic_tools.metadata import extract_image_metadata
from forensic_tools.provenance import scan_c2pa_markers


def _interpret_fake_score(fake_score: float) -> str:
    """Map an uncalibrated [0, 1] fake score to a descriptive signal label."""
    if fake_score >= 0.7:
        return "stronger_fake_signal"
    if fake_score <= 0.3:
        return "stronger_real_signal"
    return "uncertain_signal"


def run_image_agent(
    predictor: ImagePredictor,
    img_rgb: np.ndarray,
    filename: str,
    image_bytes: Optional[bytes] = None,
    ai_detector: Optional[Any] = None,
) -> Dict[str, Any]:
    """
    Coordinate forensic metadata, preliminary C2PA scanning, face deepfake detection,
    and full-image AI-generation detection with independent error handling per tool.
    """
    tool_trace: List[Dict[str, str]] = []

    # 1. Forensic metadata extraction (independent error handling)
    metadata: Optional[Dict[str, Any]] = None
    if image_bytes is None:
        tool_trace.append({
            "tool": "forensic_metadata",
            "status": "skipped",
            "detail": "No raw image bytes provided.",
        })
    else:
        try:
            metadata = extract_image_metadata(image_bytes)
            tool_trace.append({
                "tool": "forensic_metadata",
                "status": "completed",
                "detail": "Extracted SHA-256 and image/EXIF metadata.",
            })
        except Exception as exc:
            tool_trace.append({
                "tool": "forensic_metadata",
                "status": "failed",
                "detail": f"Metadata extraction failed: {exc}",
            })

    # 2. Preliminary C2PA marker scan (independent error handling)
    c2pa: Optional[Dict[str, Any]] = None
    if image_bytes is None:
        tool_trace.append({
            "tool": "c2pa_preliminary_scan",
            "status": "skipped",
            "detail": "No raw image bytes provided.",
        })
    else:
        try:
            c2pa = scan_c2pa_markers(image_bytes)
            tool_trace.append({
                "tool": "c2pa_preliminary_scan",
                "status": "completed",
                "detail": f"Preliminary scan finished with status '{c2pa['status']}'.",
            })
        except Exception as exc:
            tool_trace.append({
                "tool": "c2pa_preliminary_scan",
                "status": "failed",
                "detail": f"Preliminary C2PA scan failed: {exc}",
            })

    forensic_analysis: Optional[Dict[str, Any]] = None
    if metadata is not None or c2pa is not None:
        forensic_analysis = {
            "metadata": metadata,
            "c2pa": c2pa,
        }

    # 3. Deepfake detection (independent error handling)
    detection: Optional[Dict[str, Any]] = None
    face_analysis: Dict[str, Any] = {"face_detected": False, "face_count": 0}
    status_str = "no_face_detected"
    message: Optional[str] = None

    try:
        bbox = predictor._get_face_bbox(img_rgb)
        if bbox is None:
            message = "No detectable face found in the image. Deepfake classification was skipped."
            tool_trace.append({
                "tool": "deepfake_detection",
                "status": "skipped",
                "detail": "No detectable face found.",
            })
        else:
            cropped_face = predictor._crop_face(img_rgb, bbox)
            if cropped_face is None:
                message = "Face region could not be cropped cleanly. Deepfake classification was skipped."
                tool_trace.append({
                    "tool": "deepfake_detection",
                    "status": "skipped",
                    "detail": "Face crop was empty or invalid.",
                })
            else:
                transforms = get_test_transforms(img_size=predictor.img_size, tta_hflip=0.0)
                tensor = transforms(image=cropped_face)["image"].unsqueeze(0).to(predictor.device)
                fake_score = float(predictor._forward(tensor)[0])

                face_analysis = {"face_detected": True, "face_count": 1}
                detection = {
                    "model": "MS-EffGCViT B0",
                    "fake_score": round(fake_score, 6),
                    "interpretation": _interpret_fake_score(fake_score),
                    "calibrated_probability": False,
                }
                status_str = "analysis_complete"
                tool_trace.append({
                    "tool": "deepfake_detection",
                    "status": "completed",
                    "detail": "Ran MS-EffGCViT B0 on cropped face region.",
                })
    except Exception as exc:
        status_str = "detection_failed"
        message = f"Deepfake detection failed: {exc}"
        tool_trace.append({
            "tool": "deepfake_detection",
            "status": "failed",
            "detail": f"Detection error: {exc}",
        })

    # 4. Full-image AI-generation detection (independent error handling)
    ai_detection: Optional[Dict[str, Any]] = None
    if ai_detector is None:
        tool_trace.append({
            "tool": "ai_image_detection",
            "status": "skipped",
            "detail": "Full-image AI-generation detector is not configured.",
        })
    else:
        try:
            ai_detection = ai_detector.predict(img_rgb)
            tool_trace.append({
                "tool": "ai_image_detection",
                "status": "completed",
                "detail": f"Ran {ai_detection['model']} on complete uncropped image.",
            })
        except Exception as exc:
            tool_trace.append({
                "tool": "ai_image_detection",
                "status": "failed",
                "detail": f"Full-image AI detection error: {exc}",
            })

    agent_assessment = evaluate_evidence(
        detection=detection,
        face_analysis=face_analysis,
        forensic_analysis=forensic_analysis,
        tool_trace=tool_trace,
        ai_detection=ai_detection,
    )

    result: Dict[str, Any] = {
        "success": True,
        "filename": filename,
        "status": status_str,
        "detection": detection,
        "ai_detection": ai_detection,
        "face_analysis": face_analysis,
    }
    if message is not None:
        result["message"] = message
    if forensic_analysis is not None:
        result["forensic_analysis"] = forensic_analysis
    result["agent_assessment"] = agent_assessment
    return result

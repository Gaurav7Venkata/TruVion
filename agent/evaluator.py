from typing import Any, Dict, List, Optional

# Provisional prototype thresholds for uncalibrated MS-EffGCViT B0 scores.
# These are NOT scientifically validated decision boundaries.
FACE_LOW_THRESHOLD = 0.3
FACE_HIGH_THRESHOLD = 0.7

# Provisional prototype thresholds for uncalibrated Ateeqq/ai-vs-human-image-detector scores.
# Separate from face-detector thresholds and NOT scientifically validated boundaries.
AI_LOW_THRESHOLD = 0.25
AI_HIGH_THRESHOLD = 0.75


def evaluate_evidence(
    detection: Optional[Dict[str, Any]],
    face_analysis: Dict[str, Any],
    forensic_analysis: Optional[Dict[str, Any]],
    tool_trace: List[Dict[str, str]],
    ai_detection: Optional[Dict[str, Any]] = None,
    face_low_threshold: float = FACE_LOW_THRESHOLD,
    face_high_threshold: float = FACE_HIGH_THRESHOLD,
    ai_low_threshold: float = AI_LOW_THRESHOLD,
    ai_high_threshold: float = AI_HIGH_THRESHOLD,
) -> Dict[str, Any]:
    """Deterministically evaluate complementary detectors and forensics without averaging scores."""
    evidence: List[str] = []
    unresolved: List[str] = []
    limitations: List[str] = [
        (
            f"Provisional prototype thresholds are used (face detector: {face_low_threshold}/{face_high_threshold}; "
            f"AI-image detector: {ai_low_threshold}/{ai_high_threshold}) and are not scientifically validated boundaries."
        ),
        "Detector scores are uncalibrated model outputs, not calibrated probabilities.",
        "Face deepfake detection and full-image AI-generation detection measure different signals and are never averaged.",
        "Preliminary testing found false-positive AI-generation scores on two genuine sample photographs; broader validation is still required before treating Ateeqq scores as standalone proof.",
        "C2PA check is a preliminary marker scan only; cryptographic signature verification is not implemented.",
    ]

    if face_analysis.get("face_detected"):
        evidence.append(
            f"Face detection located {face_analysis.get('face_count', 1)} primary face region for classification."
        )
    else:
        evidence.append("No detectable face region was available for face-based deepfake classification.")

    if detection is not None:
        evidence.append(
            f"{detection['model']} (cropped face) returned an uncalibrated fake score of "
            f"{detection['fake_score']:.6f} ({detection['interpretation']})."
        )

    if ai_detection is not None:
        evidence.append(
            f"{ai_detection['model']} (full image) returned an uncalibrated AI-generation score of "
            f"{ai_detection['ai_score']:.6f} ({ai_detection['interpretation']})."
        )

    metadata = (forensic_analysis or {}).get("metadata")
    if metadata is not None:
        sha_prefix = str(metadata.get("sha256", ""))[:16]
        fmt = metadata.get("format") or "unknown"
        w = metadata.get("width")
        h = metadata.get("height")
        dim_text = f"{w}x{h}" if w and h else "unknown dimensions"
        evidence.append(f"SHA-256 {sha_prefix}... computed from original bytes ({fmt}, {dim_text}).")
        for obs in metadata.get("observations", []):
            evidence.append(obs)
    else:
        unresolved.append("Image metadata extraction did not complete.")

    c2pa = (forensic_analysis or {}).get("c2pa")
    if c2pa is not None:
        evidence.append(f"Preliminary C2PA scan: {c2pa.get('status')} — {c2pa.get('detail')}")
    else:
        unresolved.append("Preliminary C2PA marker scan did not complete.")

    face_step = next((s for s in tool_trace if s.get("tool") == "deepfake_detection"), None)
    face_status = face_step.get("status") if face_step else "skipped"

    ai_step = next((s for s in tool_trace if s.get("tool") == "ai_image_detection"), None)
    ai_status = ai_step.get("status") if ai_step else "skipped"

    face_score = float(detection["fake_score"]) if (face_status == "completed" and detection is not None) else None
    ai_score = float(ai_detection["ai_score"]) if (ai_status == "completed" and ai_detection is not None) else None

    face_high = face_score is not None and face_score >= face_high_threshold
    face_low = face_score is not None and face_score <= face_low_threshold
    ai_high = ai_score is not None and ai_score >= ai_high_threshold
    ai_low = ai_score is not None and ai_score <= ai_low_threshold

    if face_status == "failed":
        unresolved.append(f"Face deepfake detection failed ({face_step.get('detail', 'unknown error')}).")
    elif face_status == "skipped":
        unresolved.append("Face-based deepfake classification was skipped due to no detectable face.")

    if ai_status == "failed":
        unresolved.append(f"Full-image AI-generation detection failed ({ai_step.get('detail', 'unknown error')}).")
    elif ai_status == "skipped":
        unresolved.append("Full-image AI-generation detection was skipped.")

    if face_high:
        outcome = "Potentially Manipulated"
        summary = (
            f"Assessment is Potentially Manipulated: MS-EffGCViT B0 produced an elevated uncalibrated "
            f"face-manipulation score ({face_score:.6f} >= {face_high_threshold} provisional threshold) on the detected face."
        )
        if ai_high:
            summary += (
                f" Full-image AI-generation score was also elevated ({ai_score:.6f} >= {ai_high_threshold} provisional threshold); "
                "both signals remain uncalibrated and require corroboration rather than serving as conclusive proof."
            )
    elif ai_high:
        outcome = "Inconclusive"
        if face_low:
            summary = (
                f"Assessment is Inconclusive due to conflicting detector signals: {ai_detection['model']} returned an elevated "
                f"uncalibrated AI-generation score ({ai_score:.6f} >= {ai_high_threshold} provisional threshold), while "
                f"MS-EffGCViT B0 returned a low face-manipulation score ({face_score:.6f} <= {face_low_threshold}). "
                "A low face-manipulation score does not establish authenticity, and the uncorroborated AI-image signal "
                "requires further verification."
            )
        else:
            summary = (
                f"Assessment is Inconclusive: {ai_detection['model']} returned an elevated uncalibrated AI-generation score "
                f"({ai_score:.6f} >= {ai_high_threshold} provisional threshold) without corroborating face-manipulation or "
                "provenance evidence. Preliminary testing found false positives on two genuine sample photographs; "
                "broader validation and independent verification are required."
            )
        unresolved.append(
            "Elevated full-image AI-generation signal requires independent verification (provenance, source check, or corroborating evidence)."
        )
    elif face_low and ai_low:
        outcome = "Likely Authentic"
        summary = (
            f"Assessment is Likely Authentic: both detectors completed with low uncalibrated synthetic signals "
            f"(face score {face_score:.6f} <= {face_low_threshold}; full-image AI score {ai_score:.6f} <= {ai_low_threshold}). "
            "Provenance remains unverified."
        )
    else:
        outcome = "Inconclusive"
        if face_score is None and ai_score is None:
            summary = (
                "Assessment is Inconclusive because neither face deepfake detection nor full-image AI-generation "
                "detection completed. Missing detector results cannot be interpreted as evidence of authenticity."
            )
        elif face_score is None or ai_score is None:
            summary = (
                "Assessment is Inconclusive because one detector did not complete while the available detector "
                "did not flag a strong synthetic signal. Missing detector results are never treated as evidence of authenticity."
            )
        else:
            summary = (
                f"Assessment is Inconclusive due to uncertain or mixed detector signals "
                f"(face score {face_score:.6f}; full-image AI score {ai_score:.6f})."
            )

    unresolved.append("Cryptographic C2PA Content Credentials verification has not been performed.")
    unresolved.append("External source discovery and cross-reference verification are not connected.")

    return {
        "outcome": outcome,
        "summary": summary,
        "confidence_note": (
            "Based on uncalibrated detector outputs with separate provisional thresholds "
            f"(face: {face_low_threshold}/{face_high_threshold}; AI-image: {ai_low_threshold}/{ai_high_threshold}); "
            "not calibrated probabilities."
        ),
        "evidence": evidence,
        "limitations": limitations,
        "unresolved": unresolved,
        "tool_trace": tool_trace,
    }


def evaluate_video_evidence(
    video_meta: Dict[str, Any],
    frame_results: List[Dict[str, Any]],
    tool_trace: List[Dict[str, str]],
    face_low_threshold: float = FACE_LOW_THRESHOLD,
    face_high_threshold: float = FACE_HIGH_THRESHOLD,
    ai_low_threshold: float = AI_LOW_THRESHOLD,
    ai_high_threshold: float = AI_HIGH_THRESHOLD,
) -> Dict[str, Any]:
    """
    Aggregate sampled frame results cautiously without blindly averaging scores.
    A single suspicious frame does not prove the entire video is fake.
    """
    total_sampled = len(frame_results)
    face_scores = [
        f["face_fake_score"]
        for f in frame_results
        if f.get("face_status") == "completed" and f.get("face_fake_score") is not None
    ]
    ai_scores = [
        f["ai_score"]
        for f in frame_results
        if f.get("ai_status") == "completed" and f.get("ai_score") is not None
    ]

    face_flagged = sum(1 for s in face_scores if s >= face_high_threshold)
    face_low = sum(1 for s in face_scores if s <= face_low_threshold)
    ai_flagged = sum(1 for s in ai_scores if s >= ai_high_threshold)
    ai_low = sum(1 for s in ai_scores if s <= ai_low_threshold)

    evidence: List[str] = [
        f"SHA-256 {str(video_meta.get('sha256', ''))[:16]}... computed from original video bytes.",
        f"Sampled {total_sampled} representative frame(s) at {video_meta.get('sample_interval_sec', 1.0)}s intervals.",
        f"Face deepfake detector ran on {len(face_scores)}/{total_sampled} sampled frame(s); {face_flagged} flagged (>= {face_high_threshold}).",
        f"Full-image AI detector ran on {len(ai_scores)}/{total_sampled} sampled frame(s); {ai_flagged} flagged (>= {ai_high_threshold}).",
    ]

    limitations: List[str] = [
        (
            f"Frame-based sampling only: {total_sampled} representative frame(s) were analysed, not every frame. "
            "This is not a dedicated temporal video deepfake model or real-time detector."
        ),
        (
            f"Provisional prototype thresholds are used (face: {face_low_threshold}/{face_high_threshold}; "
            f"AI-image: {ai_low_threshold}/{ai_high_threshold}) and are not scientifically validated boundaries."
        ),
        "Detector scores are uncalibrated per-frame outputs and are never averaged across frames or models.",
        "Audio tracks and video container C2PA provenance are not analysed in this phase.",
    ]

    unresolved: List[str] = [
        "Temporal consistency across unsampled frames was not examined.",
        "Audio deepfake analysis and video provenance verification are not implemented.",
    ]

    if total_sampled < 2 or (len(face_scores) == 0 and len(ai_scores) == 0):
        outcome = "Inconclusive"
        summary = (
            f"Assessment is Inconclusive: insufficient analysed frames ({total_sampled} sampled; "
            f"{len(face_scores)} face-classified, {len(ai_scores)} AI-classified). "
            "Missing or insufficient frame results cannot establish authenticity."
        )
    elif face_flagged >= 2:
        outcome = "Potentially Manipulated"
        summary = (
            f"Assessment is Potentially Manipulated: {face_flagged} of {len(face_scores)} face-analysed "
            f"sampled frames (out of {total_sampled} sampled) showed elevated face-manipulation signals "
            f"(>= {face_high_threshold} provisional threshold)."
        )
        if ai_flagged >= 2:
            summary += (
                f" Additionally, {ai_flagged} of {len(ai_scores)} AI-analysed sampled frame(s) were flagged "
                f"(>= {ai_high_threshold}); both signals remain uncalibrated and are not conclusive proof."
            )
    elif face_flagged == 1:
        outcome = "Inconclusive"
        summary = (
            f"Assessment is Inconclusive: 1 of {len(face_scores)} face-analysed sampled frames showed an elevated "
            "face-manipulation signal. A single suspicious frame is insufficient proof that the entire video is fake."
        )
    elif ai_flagged >= 2:
        outcome = "Inconclusive"
        summary = (
            f"Assessment is Inconclusive: {ai_flagged} of {len(ai_scores)} AI-analysed sampled frame(s) "
            f"(out of {total_sampled} total sampled) showed elevated uncalibrated AI-generation signals "
            f"(>= {ai_high_threshold} provisional threshold), while {face_flagged} of {len(face_scores)} "
            "face-analysed frame(s) were flagged for facial manipulation. Flagged sampled frames do not prove "
            "the entire video is AI-generated, and a low face-manipulation score does not establish authenticity; "
            "further verification is required."
        )
        unresolved.append(
            "Elevated per-frame AI-generation signals require independent verification; broader validation of the AI-image detector is still required."
        )
    elif ai_flagged == 1:
        outcome = "Inconclusive"
        summary = (
            f"Assessment is Inconclusive: 1 of {len(ai_scores)} sampled frames showed an elevated AI-generation signal. "
            "A single frame is insufficient to classify the entire video."
        )
    elif (
        len(face_scores) >= 2
        and len(ai_scores) >= 2
        and face_low == len(face_scores)
        and ai_low == len(ai_scores)
    ):
        outcome = "Likely Authentic"
        summary = (
            f"Assessment is Likely Authentic across {total_sampled} sampled frames: all analysed frames showed low "
            "synthetic signals on both detectors. Only sampled frames were inspected."
        )
    else:
        outcome = "Inconclusive"
        summary = (
            f"Assessment is Inconclusive: sampled frames had incomplete detector coverage "
            f"({len(face_scores)}/{total_sampled} face-analysed, {len(ai_scores)}/{total_sampled} AI-analysed) "
            "or intermediate scores."
        )

    return {
        "outcome": outcome,
        "summary": summary,
        "confidence_note": (
            "Frame-sampled evaluation using uncalibrated per-frame scores; "
            "not a temporal video model or calibrated probability."
        ),
        "evidence": evidence,
        "limitations": limitations,
        "unresolved": unresolved,
        "tool_trace": tool_trace,
    }

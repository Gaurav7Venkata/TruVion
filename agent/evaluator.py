from typing import Any, Dict, List, Optional

# Provisional prototype thresholds for uncalibrated MS-EffGCViT B0 scores.
# These are NOT scientifically validated decision boundaries.
LOW_FAKE_THRESHOLD = 0.3
HIGH_FAKE_THRESHOLD = 0.7


def evaluate_evidence(
    detection: Optional[Dict[str, Any]],
    face_analysis: Dict[str, Any],
    forensic_analysis: Optional[Dict[str, Any]],
    tool_trace: List[Dict[str, str]],
) -> Dict[str, Any]:
    """Deterministically evaluate observed tool outputs into an explainable assessment."""
    evidence: List[str] = []
    unresolved: List[str] = []
    limitations: List[str] = [
        (
            f"Provisional prototype thresholds ({LOW_FAKE_THRESHOLD} and {HIGH_FAKE_THRESHOLD}) "
            "are used to group model scores and are not scientifically validated boundaries."
        ),
        "MS-EffGCViT B0 outputs an uncalibrated score, not a calibrated probability.",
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
            f"{detection['model']} returned an uncalibrated fake score of "
            f"{detection['fake_score']:.6f} ({detection['interpretation']})."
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

    detection_step = next(
        (step for step in tool_trace if step.get("tool") == "deepfake_detection"),
        None,
    )
    detection_status = detection_step.get("status") if detection_step else "skipped"

    if detection_status == "failed":
        outcome = "Inconclusive"
        summary = (
            "Assessment is Inconclusive because the deepfake detection tool failed during execution. "
            "Metadata and preliminary C2PA checks alone cannot establish media authenticity."
        )
        unresolved.append(
            f"Deepfake detection failed ({detection_step.get('detail', 'unknown error')})."
        )
    elif detection_status == "skipped" or detection is None:
        outcome = "Inconclusive"
        summary = (
            "Assessment is Inconclusive because no detectable face was found for MS-EffGCViT B0 classification. "
            "Metadata and preliminary C2PA checks alone cannot establish media authenticity."
        )
        unresolved.append("Face-based deepfake classification was skipped due to no detectable face.")
    else:
        fake_score = float(detection["fake_score"])
        if fake_score >= HIGH_FAKE_THRESHOLD:
            outcome = "Potentially Manipulated"
            summary = (
                f"Assessment is Potentially Manipulated: MS-EffGCViT B0 produced an elevated uncalibrated "
                f"fake score ({fake_score:.6f} >= {HIGH_FAKE_THRESHOLD} provisional threshold) on the detected face. "
                "Provenance remains unverified."
            )
        elif fake_score <= LOW_FAKE_THRESHOLD:
            outcome = "Likely Authentic"
            summary = (
                f"Assessment is Likely Authentic: MS-EffGCViT B0 produced a low uncalibrated "
                f"fake score ({fake_score:.6f} <= {LOW_FAKE_THRESHOLD} provisional threshold) on the detected face. "
                "Provenance remains unverified."
            )
        else:
            outcome = "Inconclusive"
            summary = (
                f"Assessment is Inconclusive: MS-EffGCViT B0 produced an intermediate uncalibrated "
                f"fake score ({fake_score:.6f}) between the provisional prototype thresholds "
                f"({LOW_FAKE_THRESHOLD} and {HIGH_FAKE_THRESHOLD})."
            )

    unresolved.append("Cryptographic C2PA Content Credentials verification has not been performed.")
    unresolved.append("External source discovery and cross-reference verification are not connected.")

    return {
        "outcome": outcome,
        "summary": summary,
        "confidence_note": (
            "Based on an uncalibrated single-model score with provisional prototype thresholds "
            f"({LOW_FAKE_THRESHOLD}/{HIGH_FAKE_THRESHOLD}); not a calibrated probability."
        ),
        "evidence": evidence,
        "limitations": limitations,
        "unresolved": unresolved,
        "tool_trace": tool_trace,
    }

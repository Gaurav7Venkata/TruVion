import hashlib
import os
import tempfile
from typing import Any, Dict, List

import cv2

DEFAULT_SAMPLE_INTERVAL_SECONDS = 1.0
DEFAULT_MAX_FRAMES = 6
MAX_VIDEO_DURATION_SECONDS = 120.0


def extract_video_frames(
    video_bytes: bytes,
    suffix: str = ".mp4",
    sample_interval_sec: float = DEFAULT_SAMPLE_INTERVAL_SECONDS,
    max_frames: int = DEFAULT_MAX_FRAMES,
    max_duration_sec: float = MAX_VIDEO_DURATION_SECONDS,
) -> Dict[str, Any]:
    """
    Extract representative RGB frames from video bytes using OpenCV at a fixed
    sampling interval, capped at max_frames.
    """
    if not video_bytes:
        raise ValueError("Uploaded video file is empty.")

    sha256 = hashlib.sha256(video_bytes).hexdigest()
    tmp_path = None
    cap = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(video_bytes)
            tmp_path = tmp.name

        cap = cv2.VideoCapture(tmp_path)
        if not cap.isOpened():
            raise ValueError("Unable to open or decode video file.")

        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)

        duration_sec = (total_frames / fps) if (fps > 0 and total_frames > 0) else None
        if duration_sec is not None and duration_sec > max_duration_sec:
            raise ValueError(
                f"Video duration ({duration_sec:.1f}s) exceeds maximum allowed {max_duration_sec:.0f}s."
            )

        frame_step = max(1, int(round(fps * sample_interval_sec))) if fps > 0 else 1
        sampled: List[Dict[str, Any]] = []
        frame_idx = 0

        while len(sampled) < max_frames:
            ok, frame_bgr = cap.read()
            if not ok or frame_bgr is None:
                break

            if frame_idx % frame_step == 0:
                img_rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
                timestamp_sec = round(frame_idx / fps, 2) if fps > 0 else round(float(len(sampled)) * sample_interval_sec, 2)
                sampled.append({
                    "frame_index": frame_idx,
                    "timestamp_sec": timestamp_sec,
                    "img_rgb": img_rgb,
                })

            frame_idx += 1

        return {
            "sha256": sha256,
            "fps": round(fps, 2) if fps > 0 else None,
            "total_frames": total_frames if total_frames > 0 else frame_idx,
            "duration_sec": round(duration_sec, 2) if duration_sec is not None else None,
            "width": width if width > 0 else None,
            "height": height if height > 0 else None,
            "sample_interval_sec": sample_interval_sec,
            "max_frames": max_frames,
            "frames": sampled,
        }
    finally:
        if cap is not None:
            cap.release()
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass

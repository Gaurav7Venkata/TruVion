import hashlib
import io
from typing import Any, Dict, List, Optional

from PIL import ExifTags, Image


def _clean_exif_value(value: Any) -> Optional[str]:
    """Convert an EXIF tag value to a clean string, or None if empty."""
    if value is None:
        return None
    if isinstance(value, bytes):
        text = value.decode("utf-8", errors="replace")
    else:
        text = str(value)
    text = text.replace("\x00", "").strip()
    return text if text else None


def extract_image_metadata(image_bytes: bytes) -> Dict[str, Any]:
    """Extract SHA-256, basic image properties, and EXIF metadata safely."""
    sha256 = hashlib.sha256(image_bytes).hexdigest()

    img_format: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    mode: Optional[str] = None
    exif_present = False
    make: Optional[str] = None
    model: Optional[str] = None
    software: Optional[str] = None
    dt_original: Optional[str] = None
    dt_digitized: Optional[str] = None
    dt_modified: Optional[str] = None
    gps_present = False

    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            img_format = img.format
            width, height = img.size
            mode = img.mode

            exif = img.getexif()
            if exif and len(exif) > 0:
                exif_present = True
                tag_map: Dict[str, Any] = {}
                for tag_id, val in exif.items():
                    tag_name = ExifTags.TAGS.get(tag_id, str(tag_id))
                    tag_map[tag_name] = val

                # Also inspect the Exif sub-IFD for capture timestamps if present.
                try:
                    exif_ifd = exif.get_ifd(ExifTags.IFD.Exif)
                    for tag_id, val in exif_ifd.items():
                        tag_name = ExifTags.TAGS.get(tag_id, str(tag_id))
                        tag_map.setdefault(tag_name, val)
                except Exception:
                    pass

                # Check GPS IFD presence without exposing raw coordinates.
                try:
                    gps_ifd = exif.get_ifd(ExifTags.IFD.GPSInfo)
                    gps_present = bool(gps_ifd)
                except Exception:
                    gps_present = "GPSInfo" in tag_map

                make = _clean_exif_value(tag_map.get("Make"))
                model = _clean_exif_value(tag_map.get("Model"))
                software = _clean_exif_value(tag_map.get("Software"))
                dt_original = _clean_exif_value(tag_map.get("DateTimeOriginal"))
                dt_digitized = _clean_exif_value(tag_map.get("DateTimeDigitized"))
                dt_modified = _clean_exif_value(tag_map.get("DateTime"))
    except Exception:
        # Leave image/EXIF fields as None if unreadable; sha256 is still valid.
        pass

    observations: List[str] = []
    if not exif_present:
        observations.append(
            "No EXIF metadata found. Metadata is commonly stripped by messaging apps, "
            "social media platforms, or standard image exports and does not by itself indicate manipulation."
        )
    else:
        if make or model:
            camera_desc = " ".join(part for part in (make, model) if part)
            observations.append(f"Camera metadata recorded ({camera_desc}).")
        if dt_original or dt_digitized or dt_modified:
            observations.append("Timestamp metadata recorded (not independently verified).")
        if software:
            observations.append(
                f"Software tag present ('{software}'). Software tags can reflect routine camera "
                "processing, resizing, or editing tools and do not independently indicate manipulation."
            )
        if gps_present:
            observations.append("GPS metadata tag is present (coordinates omitted).")
        if not any([make, model, dt_original, dt_digitized, dt_modified, software, gps_present]):
            observations.append(
                "Minimal EXIF container present without camera, timestamp, or software tags."
            )

    return {
        "sha256": sha256,
        "format": img_format,
        "width": width,
        "height": height,
        "mode": mode,
        "exif_present": exif_present,
        "camera": {
            "make": make,
            "model": model,
        },
        "timestamps": {
            "datetime_original": dt_original,
            "datetime_digitized": dt_digitized,
            "datetime": dt_modified,
        },
        "software": software,
        "gps_present": gps_present,
        "observations": observations,
    }

from typing import Any, Dict

from forensic_tools.metadata import extract_image_metadata
from forensic_tools.provenance import scan_c2pa_markers


def analyze_image_forensics(image_bytes: bytes) -> Dict[str, Any]:
    """Run metadata extraction and preliminary C2PA marker scanning on image bytes."""
    return {
        "metadata": extract_image_metadata(image_bytes),
        "c2pa": scan_c2pa_markers(image_bytes),
    }

import struct
from typing import Any, Dict


def _scan_jpeg_app11_c2pa(image_bytes: bytes) -> bool:
    """Scan JPEG APP11 (0xFF 0xEB) segments for JUMBF/C2PA markers."""
    pos = 2  # skip SOI (0xFF 0xD8)
    length = len(image_bytes)
    while pos + 4 <= length:
        if image_bytes[pos] != 0xFF:
            break
        marker = image_bytes[pos + 1]
        if marker == 0xDA or marker == 0xD9:  # SOS or EOI
            break
        if marker == 0x00 or (0xD0 <= marker <= 0xD7):
            pos += 2
            continue
        seg_len = struct.unpack(">H", image_bytes[pos + 2 : pos + 4])[0]
        if seg_len < 2 or pos + 2 + seg_len > length:
            break
        if marker == 0xEB:  # APP11
            payload = image_bytes[pos + 4 : pos + 2 + seg_len]
            if b"jumb" in payload or b"c2pa" in payload:
                return True
        pos += 2 + seg_len
    return False


def _scan_png_cabx_c2pa(image_bytes: bytes) -> bool:
    """Scan PNG chunks for C2PA caBX or jumb chunks."""
    pos = 8  # skip PNG signature
    length = len(image_bytes)
    while pos + 12 <= length:
        chunk_len = struct.unpack(">I", image_bytes[pos : pos + 4])[0]
        chunk_type = image_bytes[pos + 4 : pos + 8]
        if chunk_type in (b"caBX", b"jumb"):
            return True
        next_pos = pos + 12 + chunk_len
        if next_pos <= pos or next_pos > length:
            break
        if chunk_type == b"IEND":
            break
        pos = next_pos
    return False


def scan_c2pa_markers(image_bytes: bytes) -> Dict[str, Any]:
    """
    Perform a preliminary scan for C2PA/JUMBF markers in image bytes.

    This is NOT cryptographic verification and will never return 'verified'.
    """
    detected = False
    if image_bytes.startswith(b"\xff\xd8"):
        detected = _scan_jpeg_app11_c2pa(image_bytes)
    elif image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        detected = _scan_png_cabx_c2pa(image_bytes)
    elif image_bytes.startswith(b"RIFF") and b"WEBP" in image_bytes[:16]:
        detected = b"jumb" in image_bytes and b"c2pa" in image_bytes

    if detected:
        return {
            "status": "manifest-detected",
            "preliminary_scan_only": True,
            "cryptographic_verification": False,
            "detail": (
                "Preliminary C2PA/JUMBF marker detected. Cryptographic signature "
                "verification is not implemented in this version."
            ),
        }

    return {
        "status": "not-found",
        "preliminary_scan_only": True,
        "cryptographic_verification": False,
        "detail": "No C2PA Content Credentials markers detected in preliminary scan.",
    }

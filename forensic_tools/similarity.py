import hashlib
import io
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image

SIMILARITY_LIMITATION = (
    "Visual similarity indicates a potentially related or derivative image. "
    "It does not establish authenticity, original authorship, publication chronology, or source ownership."
)


def _decode_rgb(image_bytes: bytes) -> Tuple[np.ndarray, int, int, Optional[str]]:
    """Decode image bytes into RGB numpy array along with width, height, and format."""
    if not image_bytes:
        raise ValueError("Image payload is empty.")
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            fmt = img.format
            rgb = img.convert("RGB")
            arr = np.asarray(rgb, dtype=np.uint8)
            h, w = arr.shape[:2]
            return arr, w, h, fmt
    except Exception as exc:
        raise ValueError(f"Unable to decode image file: {exc}") from exc


def compute_dhash(img_rgb: np.ndarray, hash_size: int = 8) -> str:
    """Compute a 64-bit difference hash (dHash) as a 16-char hex string."""
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    resized = cv2.resize(gray, (hash_size + 1, hash_size), interpolation=cv2.INTER_AREA)
    diff = resized[:, 1:] > resized[:, :-1]
    bits = diff.flatten()
    val = 0
    for b in bits:
        val = (val << 1) | int(bool(b))
    return f"{val:016x}"


def compute_phash(img_rgb: np.ndarray, hash_size: int = 8, highfreq_factor: int = 4) -> str:
    """Compute a 64-bit perceptual hash (pHash) via 2D DCT as a 16-char hex string."""
    img_size = hash_size * highfreq_factor
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    resized = cv2.resize(gray, (img_size, img_size), interpolation=cv2.INTER_AREA).astype(np.float32)
    dct = cv2.dct(resized)
    dct_low = dct[:hash_size, :hash_size]
    # Exclude DC component [0, 0] when computing median for brightness invariance
    flat = dct_low.flatten()[1:]
    median = float(np.median(flat))
    diff = dct_low > median
    bits = diff.flatten()
    val = 0
    for b in bits:
        val = (val << 1) | int(bool(b))
    return f"{val:016x}"


def hamming_distance(hash_a: str, hash_b: str) -> int:
    """Compute Hamming distance between two 64-bit hex hashes."""
    return (int(hash_a, 16) ^ int(hash_b, 16)).bit_count()


def compare_images(
    investigation_bytes: bytes,
    reference_bytes: bytes,
) -> Dict[str, Any]:
    """
    Compare an investigation image against a user-supplied reference image using
    SHA-256, pHash, dHash, dimensions, and aspect ratio.
    """
    inv_sha256 = hashlib.sha256(investigation_bytes).hexdigest()
    ref_sha256 = hashlib.sha256(reference_bytes).hexdigest()

    inv_rgb, inv_w, inv_h, inv_fmt = _decode_rgb(investigation_bytes)
    ref_rgb, ref_w, ref_h, ref_fmt = _decode_rgb(reference_bytes)

    inv_dhash = compute_dhash(inv_rgb)
    ref_dhash = compute_dhash(ref_rgb)
    inv_phash = compute_phash(inv_rgb)
    ref_phash = compute_phash(ref_rgb)

    dhash_dist = hamming_distance(inv_dhash, ref_dhash)
    phash_dist = hamming_distance(inv_phash, ref_phash)
    min_dist = min(dhash_dist, phash_dist)
    similarity = round(max(0.0, min(1.0, 1.0 - (min_dist / 64.0))), 4)

    inv_ar = round(inv_w / inv_h, 4) if inv_h else 0.0
    ref_ar = round(ref_w / ref_h, 4) if ref_h else 0.0
    ar_diff = round(abs(inv_ar - ref_ar), 4)

    exact_file_match = inv_sha256 == ref_sha256
    if exact_file_match:
        match_label = "Exact File Match"
        status = "matched"
        similarity = 1.0
    elif min_dist <= 10:
        match_label = "Visually Similar"
        status = "matched"
    elif min_dist <= 18:
        match_label = "Weak Similarity"
        status = "partial"
    else:
        match_label = "No Match"
        status = "conflicting"

    differences: List[str] = [
        f"{match_label} (pHash distance {phash_dist}/64, dHash distance {dhash_dist}/64)",
    ]
    if exact_file_match:
        differences.append("SHA-256 hashes are identical")
    else:
        differences.append("SHA-256 hashes differ (different file bytes or encoding)")

    if (inv_w, inv_h) == (ref_w, ref_h):
        differences.append(f"Identical dimensions ({inv_w}x{inv_h})")
    else:
        differences.append(f"Dimensions differ: upload {inv_w}x{inv_h} vs reference {ref_w}x{ref_h}")

    if ar_diff > 0.02:
        differences.append(f"Aspect ratio differs ({inv_ar:.2f} vs {ref_ar:.2f})")

    return {
        "match_label": match_label,
        "status": status,
        "similarity": similarity,
        "exact_file_match": exact_file_match,
        "phash_distance": phash_dist,
        "dhash_distance": dhash_dist,
        "investigation": {
            "sha256": inv_sha256,
            "width": inv_w,
            "height": inv_h,
            "format": inv_fmt,
            "aspect_ratio": inv_ar,
            "phash": inv_phash,
            "dhash": ref_dhash if exact_file_match else inv_dhash,
        },
        "reference": {
            "sha256": ref_sha256,
            "width": ref_w,
            "height": ref_h,
            "format": ref_fmt,
            "aspect_ratio": ref_ar,
            "phash": ref_phash,
            "dhash": ref_dhash,
        },
        "differences": differences,
        "limitation": SIMILARITY_LIMITATION,
    }

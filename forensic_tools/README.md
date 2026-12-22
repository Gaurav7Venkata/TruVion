# Forensic Tools

This folder contains non-ML forensic utilities for image metadata extraction, SHA-256 fingerprinting, and preliminary C2PA Content Credentials marker scanning.

## Modules

- `metadata.py` — Uses `Pillow` and `hashlib` to compute SHA-256 on the original uploaded bytes, extract image dimensions/format and EXIF fields (camera make/model, timestamps, software tag, GPS presence), and generate neutral, evidence-based observations.
- `provenance.py` — Performs a preliminary byte/chunk scan for C2PA/JUMBF markers (`APP11` in JPEG, `caBX`/`jumb` in PNG, `jumb`/`c2pa` in WebP). Cryptographic signature verification is **not** implemented (`cryptographic_verification: false` and never returns `"verified"`).
- `analyzer.py` — Combines `metadata.py` and `provenance.py` into a structured `forensic_analysis` dictionary for the backend and future agentic workflow.

## Interpretation Policy

- Missing EXIF metadata is common after messaging apps, social media compression, or standard exports and does **not** by itself indicate manipulation.
- Software tags (e.g., editing or processing tools) do **not** independently indicate manipulation.


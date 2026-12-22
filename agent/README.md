# Agent

This folder contains the deterministic agentic workflow for **TruVion**, coordinating forensic analysis and deepfake detection into an explainable, evidence-based assessment.

## Modules

- `orchestrator.py` — Runs `forensic_metadata`, `c2pa_preliminary_scan`, `deepfake_detection` (cropped face), and `ai_image_detection` (full image) with independent error handling per tool and records an accurate `tool_trace` (`completed`, `skipped`, `failed`).
- `video_orchestrator.py` — Extracts representative video frames and runs both detectors independently per frame.
- `evaluator.py` — Evaluates image and sampled-frame video outputs without averaging detector scores into `Likely Authentic`, `Potentially Manipulated`, `Potentially AI-Generated`, or `Inconclusive`.

## Limitations

- Uses separate provisional prototype thresholds (`0.3`/`0.7` for `MS-EffGCViT B0`; `0.25`/`0.75` for `Ateeqq/ai-vs-human-image-detector`); these are not scientifically validated boundaries.
- Missing detector results are never interpreted as evidence of authenticity.
- Missing EXIF metadata and missing C2PA markers are kept neutral and never treated as proof of manipulation.
- C2PA cryptographic verification is not implemented; only preliminary marker scanning is performed.


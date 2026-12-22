# Agent

This folder contains the deterministic agentic workflow for **TruVion**, coordinating forensic analysis and deepfake detection into an explainable, evidence-based assessment.

## Modules

- `orchestrator.py` — Runs `forensic_metadata`, `c2pa_preliminary_scan`, and `deepfake_detection` with independent error handling per tool and records an accurate `tool_trace` (`completed`, `skipped`, `failed`).
- `evaluator.py` — Evaluates observed tool outputs into one of three outcomes (`Likely Authentic`, `Potentially Manipulated`, `Inconclusive`) with `evidence`, `limitations`, `unresolved`, and `tool_trace`.

## Limitations

- Uses provisional prototype thresholds (`0.3` and `0.7`) for uncalibrated `MS-EffGCViT B0` scores; these are not scientifically validated boundaries.
- Missing EXIF metadata and missing C2PA markers are kept neutral and never treated as proof of manipulation.
- C2PA cryptographic verification is not implemented; only preliminary marker scanning is performed.


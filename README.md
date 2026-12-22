# TruVion

> **See Beyond the Screen. Verify What Is Real.**

## Problem Statement

**Agentic AI for Deepfake Detection and Authenticity Verification.**

## Project Overview

**TruVion** is a hackathon project building an AI-powered media verification platform for analyzing images and videos. By combining pretrained deepfake detection models, forensic metadata analysis, digital provenance verification, and an agentic AI workflow, TruVion aims to provide transparent, multi-signal authenticity assessments.

## Proposed Features

- **Deepfake Detection (`detection/`):** Analyze images and videos using pretrained deepfake detection models to identify visual and temporal manipulation artifacts.
- **Forensic & Provenance Analysis (`forensic_tools/`):** Inspect file metadata (e.g., EXIF), technical media properties, and digital provenance credentials (e.g., C2PA) when available.
- **Agentic AI Orchestration (`agent/`):** Dynamically select and coordinate detection and forensic tools, reason over combined evidence, and generate explainable verification reports.
- **Backend API (`backend/`):** Handle media uploads, validation, and communication between the web interface and verification modules.
- **Web Interface (`frontend/`):** Provide a clean, beginner-friendly UI for submitting media and reviewing authenticity results.

## Planned Technology Stack

> *Note: The technologies below are planned and have not been installed or integrated yet.*

- **Frontend:** Modern web framework (e.g., React / Next.js or Vite + TypeScript)
- **Backend:** Python (e.g., FastAPI)
- **Deepfake Detection:** Python, PyTorch / ONNX Runtime, pretrained vision and video models
- **Forensic Tools:** Python metadata and media inspection tools (e.g., Pillow, ExifTool, FFmpeg, C2PA tooling)
- **Agentic AI:** LLM/agent orchestration framework for tool selection and report synthesis
- **Testing:** `pytest` and frontend unit/integration tests

## Current Development Status

**Initial Repository Scaffolding:**
- The modular folder structure, `.gitignore`, and documentation placeholders are set up.
- No dependencies are installed, no models or datasets are downloaded, and no application code has been implemented yet.

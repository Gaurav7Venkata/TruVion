# Backend

This folder contains the FastAPI backend service for **TruVion**, responsible for handling media uploads, request validation, and running both `ImagePredictor` (`ms_eff_gcvit_b0`, `celeb_df_v2`) and `AIImageDetector` (`Ateeqq/ai-vs-human-image-detector`) on CPU.

## Files

- `main.py` — FastAPI application, CORS configuration, startup model loading (`lifespan`), `/health`, `/api/analyze/image`, `/api/analyze/video`, and `/api/investigations`.
- `db.py` — Backend-only Supabase client (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`) persisting completed image/video reports to `public.investigations` without interrupting detection on DB failures.
- `service.py` — Model initialization, image decoding, and routing image analysis through `agent.orchestrator.run_image_agent` (producing `detection`, `face_analysis`, `forensic_analysis`, and `agent_assessment`).
- `requirements.txt` — Backend web and Supabase dependencies (`fastapi`, `uvicorn`, `python-multipart`, `python-dotenv`, `supabase`).

## Starting the Server

From the project root (`C:\Users\Gaurav7\Desktop\TruVion`):

```powershell
.\.venv\Scripts\uvicorn.exe backend.main:app --host 127.0.0.1 --port 8000
```

## Testing the Endpoints

1. **Health Check:**

```powershell
curl.exe http://127.0.0.1:8000/health
```

2. **Image Analysis:**

```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/analyze/image" -F "file=@path\to\your\image.jpg"
```

3. **Video Analysis (Sampled Frames):**

```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/analyze/video" -F "file=@path\to\your\video.mp4"
```

## Cloud Deployment

- **Dependencies:** Root [requirements.txt](../requirements.txt) pins all backend, DeepGuard, Transformers, and headless OpenCV packages (with `--extra-index-url https://download.pytorch.org/whl/cpu`).
- **Container:** Root [Dockerfile](../Dockerfile) uses `python:3.13-slim`, sets writable cache/temp directories under `/tmp`, and starts with:
  ```bash
  uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}
  ```
- **Environment Variables:**
  - `PORT` — Listening port (defaults to `8000`).
  - `CORS_ORIGINS` — Comma-separated allowed frontend origins (defaults to local `localhost:3000`, `127.0.0.1:3000`, `localhost:5173`, `127.0.0.1:5173`).
  - `TORCH_HOME`, `HF_HOME`, `YOLO_CONFIG_DIR` — Model/config cache directories (set to `/tmp/cache/*` in `Dockerfile`).

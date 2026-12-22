# Backend

This folder contains the FastAPI backend service for **TruVion**, responsible for handling media uploads, request validation, and running both `ImagePredictor` (`ms_eff_gcvit_b0`, `celeb_df_v2`) and `AIImageDetector` (`Ateeqq/ai-vs-human-image-detector`) on CPU.

## Files

- `main.py` — FastAPI application, CORS configuration, startup model loading (`lifespan`), `/health`, `/api/analyze/image`, and `/api/analyze/video`.
- `service.py` — Model initialization, image decoding, and routing image analysis through `agent.orchestrator.run_image_agent` (producing `detection`, `face_analysis`, `forensic_analysis`, and `agent_assessment`).
- `requirements.txt` — Backend web dependencies (`fastapi`, `uvicorn`, `python-multipart`).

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

FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TORCH_HOME=/tmp/cache/torch \
    HF_HOME=/tmp/cache/huggingface \
    YOLO_CONFIG_DIR=/tmp/cache/ultralytics \
    YOLO_AUTOINSTALL=false \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    LOW_MEMORY_MODE=true \
    TMPDIR=/tmp \
    PORT=8000

WORKDIR /app

# Minimal system libraries required by OpenCV video/image codecs on slim Linux
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libgl1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.16.0 torchvision==0.29.2 \
    && pip install --no-cache-dir -r requirements.txt \
    && (pip uninstall -y opencv-python || true) \
    && pip install --no-cache-dir --no-deps --force-reinstall opencv-python-headless==5.1.0.95

COPY backend/ ./backend/
COPY agent/ ./agent/
COPY detection/ ./detection/
COPY forensic_tools/ ./forensic_tools/

RUN mkdir -p /tmp/cache/torch /tmp/cache/huggingface /tmp/cache/ultralytics

EXPOSE 8000

CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

# Detection

This folder contains complementary image detection modules for **TruVion** running on CPU:

- **Face Deepfake Detection (`inference.image_predictor.ImagePredictor`):** Uses `ms_eff_gcvit_b0` (`celeb_df_v2`) on YOLO-cropped face regions to detect face-swap / facial-manipulation signals.
- **Full-Image AI-Generation Detection (`detection/ai_image_detector.py`):** Uses `Ateeqq/ai-vs-human-image-detector` (Apache-2.0, ~92.9M parameters) on the complete uncropped image inside `torch.inference_mode()` to detect synthetic AI-generated images.
- **Video Frame Extraction (`detection/video_processor.py`):** Uses OpenCV (`cv2.VideoCapture`) to sample representative video frames at a configurable interval (default `1.0s`, capped at `6` frames and `120s` duration) for frame-based analysis.

## Limitations

- Both detectors output uncalibrated scores, not calibrated probabilities.
- Scores from the two detectors measure different phenomena (face-swap vs. full-image AI generation) and are never averaged.
- Video analysis is frame-based sampling only (not a dedicated temporal video deepfake model or real-time detector); unsampled frames and audio tracks are not analysed.


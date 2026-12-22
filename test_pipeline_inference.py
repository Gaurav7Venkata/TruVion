import argparse
from pathlib import Path
import sys

import cv2
from inference.image_predictor import ImagePredictor


def validate_image_path(image_path: str) -> Path:
    """Validate that the image path exists and can be decoded by OpenCV."""
    path = Path(image_path)
    if not path.is_file():
        raise FileNotFoundError(f"Image file not found: {path}")

    img_bgr = cv2.imread(str(path))
    if img_bgr is None:
        raise ValueError(f"Unable to open or decode image file: {path}")

    return path


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run official DeepGuard end-to-end ImagePredictor inference (face detection + crop + MS-EffGCViT B0)."
    )
    parser.add_argument(
        "image_path",
        nargs="?",
        help="Path to a local image file.",
    )
    args = parser.parse_args()

    image_path = args.image_path or input("Enter local image path: ").strip().strip('"')
    if not image_path:
        print("Error: No image path provided.")
        return 1

    try:
        validated_path = validate_image_path(image_path)
    except (FileNotFoundError, ValueError) as exc:
        print(f"Error: {exc}")
        return 1

    try:
        print("Initializing official DeepGuard ImagePredictor (ms_eff_gcvit_b0, celeb_df_v2)...")
        predictor = ImagePredictor(
            margin_ratio=0.2,
            conf_thres=0.5,
            min_face_ratio=0.01,
            model_name="ms_eff_gcvit_b0",
            dataset="celeb_df_v2",
        )
        print(f"Predictor ready: {predictor}")

        # ImagePredictor.predict_img() returns 0.5 when no face is detected, so check
        # _preprocess_img() first to distinguish "no face detected" from a real score.
        cropped_face = predictor._preprocess_img(str(validated_path))
        if cropped_face is None:
            print("No detectable face found in the image (or face crop was invalid). Inference skipped.")
            return 0

        print(f"Face detected and cropped to shape: {cropped_face.shape}")
        fake_score = predictor.predict_img(str(validated_path), tta_hflip=0.0)

    except Exception as exc:
        print(f"Error during DeepGuard pipeline execution: {exc}")
        return 1

    print(f"\nReturned fake score: {fake_score:.6f}")
    print(
        "Interpretation: ImagePredictor already applies sigmoid to the model logit, "
        "producing an uncalibrated score in [0.0, 1.0] where 0 = Real and 1 = Fake. "
        "Higher values indicate stronger fake signal, while lower values indicate stronger real signal."
    )
    print(
        "Note: This score is not a calibrated probability, and a single prediction does not establish model accuracy."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

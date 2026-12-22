import argparse
from pathlib import Path
import sys

import cv2
import torch
from deepguard import ms_eff_gcvit_b0
from deepguard.data.transforms import get_test_transforms


def load_and_preprocess_image(image_path: str) -> torch.Tensor:
    """Load a local image and apply DeepGuard's documented test preprocessing."""
    path = Path(image_path)
    if not path.is_file():
        raise FileNotFoundError(f"Image file not found: {path}")

    img_bgr = cv2.imread(str(path))
    if img_bgr is None:
        raise ValueError(f"Unable to decode image file (unsupported or corrupted): {path}")

    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    transform = get_test_transforms([224, 224])
    tensor = transform(image=img_rgb)["image"]
    return tensor.unsqueeze(0)  # (1, 3, 224, 224)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run CPU inference on a single local image using DeepGuard MS-EffGCViT B0."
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
        input_tensor = load_and_preprocess_image(image_path)
    except (FileNotFoundError, ValueError) as exc:
        print(f"Error: {exc}")
        return 1

    device = torch.device("cpu")
    input_tensor = input_tensor.to(device)

    print("Loading MS-EffGCViT B0 (celeb_df_v2) on CPU...")
    model = ms_eff_gcvit_b0(pretrained=True, dataset="celeb_df_v2")
    model.to(device)
    model.eval()

    with torch.inference_mode():
        raw_output = model(input_tensor)
        # DeepGuard uses num_classes=1 with 0=Real, 1=Fake; apply sigmoid to convert logit to P(Fake).
        fake_score = torch.sigmoid(raw_output).item()

    print(f"Input tensor shape: {tuple(input_tensor.shape)}")
    print(f"Raw model output (logit): {raw_output.squeeze().item():.6f} (shape: {tuple(raw_output.shape)})")
    print(f"Interpreted fake score [sigmoid(logit), 0=Real, 1=Fake]: {fake_score:.6f}")
    print("Note: A single prediction is only a functional inference check and does not establish model accuracy.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

import torch
from deepguard import ms_eff_gcvit_b0

print("Loading MS-EffGCViT B0...")

model = ms_eff_gcvit_b0(
    pretrained=True,
    dataset="celeb_df_v2"
)

model.eval()

print("\nTruVion detection model loaded successfully!")
print("PyTorch version:", torch.__version__)
print("Device: CPU")
print("Model:", type(model).__name__)

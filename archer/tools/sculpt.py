"""Offline reconstruction, using the project's locally cached multi-view model."""

import os, sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / ".tools/Hunyuan3D-2"))
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"
import torch
from PIL import Image
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

folder = root / "art/abhimanyu-casting"
pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
    "tencent/Hunyuan3D-2mv",
    subfolder="hunyuan3d-dit-v2-mv",
    variant="fp16",
    device="mps",
    dtype=torch.float16,
)
for kind in sys.argv[1:]:
    views = {
        k: Image.open(folder / f"scans/{kind}-{k}.png").convert("RGBA")
        for k in ["front", "left", "back", "right"]
    }
    geo = pipe(
        image=views,
        num_inference_steps=(35 if kind == "head" else 38),
        octree_resolution=(384 if kind == "head" else 398),
        num_chunks=14000,
        mc_algo="mc",
        generator=torch.Generator(device="cpu").manual_seed(
            1756 if kind == "head" else 181
        ),
        output_type="trimesh",
    )[0]
    print(kind, geo, geo.bounds)
    geo.export(str(folder / (kind + "-scan.glb")))

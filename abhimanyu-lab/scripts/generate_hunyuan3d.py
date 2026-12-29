import os
import sys
import time
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path('/Volumes/Suyash-External/Mahabharat-Game')
HY3D = ROOT / '.tools' / 'Hunyuan3D-2'
sys.path.insert(0, str(HY3D))

OUT_DIR = ROOT / 'art' / 'abhimanyu-lab'
VIEWS_DIR = OUT_DIR / 'views'
VIEWS_DIR.mkdir(parents=True, exist_ok=True)


def white_bg_to_rgba(pil_img: Image.Image, thresh: int = 244, feather: int = 10) -> Image.Image:
    """Clean exterior flood-fill white background removal (preserves white highlights inside character)."""
    rgb = np.array(pil_img.convert('RGB'), dtype=np.uint8)
    h, w, _ = rgb.shape
    # Pixels near pure white
    is_white = (rgb[:, :, 0] > thresh) & (rgb[:, :, 1] > thresh) & (rgb[:, :, 2] > thresh)
    # Connected components of white pixels; only remove components touching image border
    labeled, _ = ndimage.label(is_white)
    border_labels = set()
    border_labels.update(labeled[0, :].tolist())
    border_labels.update(labeled[-1, :].tolist())
    border_labels.update(labeled[:, 0].tolist())
    border_labels.update(labeled[:, -1].tolist())
    border_labels.discard(0)
    bg_mask = np.isin(labeled, list(border_labels))

    # Soft anti-aliased edge ramp around foreground boundary
    fg_mask = ~bg_mask
    # Distance inside bg from fg is 0 on fg; compute smooth alpha near border
    bright = rgb.min(axis=2).astype(np.float32)
    alpha = np.where(fg_mask, 255.0, 0.0)
    # 1px boundary feathering for near-white fringes
    dilated_bg = ndimage.binary_dilation(bg_mask, iterations=2)
    edge = fg_mask & dilated_bg & (bright > (thresh - feather * 2))
    alpha[edge] = np.clip((thresh - bright[edge]) / max(1.0, feather * 2.0) * 255.0, 0, 255)

    rgba = np.dstack([rgb, alpha.astype(np.uint8)])
    return Image.fromarray(rgba, mode='RGBA')


def normalize_view(rgba: Image.Image, target_size: int = 768, fill_ratio: float = 0.88) -> Image.Image:
    arr = np.array(rgba)
    ys, xs = np.where(arr[:, :, 3] > 20)
    if len(ys) == 0:
        return rgba.resize((target_size, target_size), Image.LANCZOS)
    y0, y1 = ys.min(), ys.max() + 1
    x0, x1 = xs.min(), xs.max() + 1
    crop = rgba.crop((x0, y0, x1, y1))
    cw, ch = crop.size
    scale = (target_size * fill_ratio) / max(cw, ch)
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new('RGBA', (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas


def extract_turnaround_views():
    sheet = Image.open(ROOT / 'art' / 'abhimanyu-turnaround.png').convert('RGB')
    W, H = sheet.size
    print(f'Loaded turnaround sheet: {W}x{H}')
    full_rgba = white_bg_to_rgba(sheet, thresh=244, feather=10)
    full_arr = np.array(full_rgba)

    # Find the 4 figures cleanly by horizontal foreground occupancy (pure white vertical gutters!)
    col_has_fg = (full_arr[:, :, 3] > 28).any(axis=0)
    spans = []
    in_span = False
    start = 0
    for x in range(W):
        if col_has_fg[x] and not in_span:
            in_span = True
            start = x
        elif not col_has_fg[x] and in_span:
            in_span = False
            if x - start > 40:
                spans.append((start, x))
    if in_span and W - start > 40:
        spans.append((start, W))
    assert len(spans) == 4, f'Expected 4 character spans, found {len(spans)}: {spans}'
    print('Detected 4 clean character spans:', spans)

    names = ['front', 'left', 'back', 'right']
    rgba_panels = []
    y_mins, y_maxs = [], []
    for name, (x0, x1) in zip(names, spans):
        pad = 6
        sx0, sx1 = max(0, x0 - pad), min(W, x1 + pad)
        crop = full_rgba.crop((sx0, 0, sx1, H))
        arr = np.array(crop)
        ys, xs = np.where(arr[:, :, 3] > 24)
        y_mins.append(int(ys.min()))
        y_maxs.append(int(ys.max()) + 1)
        rgba_panels.append((name, crop, int(xs.min()), int(xs.max()) + 1))

    gy0, gy1 = min(y_mins), max(y_maxs)
    gh = gy1 - gy0
    target_size = 768
    fill_h = int(round(target_size * 0.88))
    scale = fill_h / gh

    out_paths = {}
    head_paths = {}
    for name, rgba, x0, x1 in rgba_panels:
        crop = rgba.crop((x0, gy0, x1, gy1))
        nw = max(1, int(round((x1 - x0) * scale)))
        nh = fill_h
        resized = crop.resize((nw, nh), Image.LANCZOS)
        canvas = Image.new('RGBA', (target_size, target_size), (0, 0, 0, 0))
        canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
        p = VIEWS_DIR / f'{name}.png'
        canvas.save(p)
        out_paths[name] = p

        # Also save aligned upper-head crop (top 22.5% of figure, horizontally centered on the head!)
        head_h = int(round(gh * 0.225))
        head_strip = rgba.crop((0, max(0, gy0 - 6), rgba.width, min(H, gy0 + head_h)))
        harr = np.array(head_strip)
        hys, hxs = np.where(harr[:, :, 3] > 24)
        hx0, hx1 = int(hxs.min()), int(hxs.max()) + 1
        hy0, hy1 = int(hys.min()), int(hys.max()) + 1
        head_norm = normalize_view(head_strip.crop((hx0, hy0, hx1, hy1)), target_size=768, fill_ratio=0.80)
        hp = VIEWS_DIR / f'head_{name}.png'
        head_norm.save(hp)
        head_paths[name] = hp

    # Process dedicated high-res 1:1 orthographic front face portrait
    face_ortho = Image.open(OUT_DIR / 'face-ortho.png').convert('RGB')
    face_rgba = normalize_view(white_bg_to_rgba(face_ortho, thresh=242), target_size=1024, fill_ratio=0.86)
    face_path = VIEWS_DIR / 'face_ortho_rgba.png'
    face_rgba.save(face_path)
    print('Saved aligned RGBA views to', VIEWS_DIR)
    return out_paths, head_paths, face_path


def run_hunyuan3d(out_paths, head_paths, face_path):
    import torch
    from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

    device = 'mps' if torch.backends.mps.is_available() else 'cpu'
    # Use float16 on MPS if supported cleanly; float32 fallback if needed
    dtype = torch.float16 if device == 'mps' else torch.float32
    print(f'Loading Hunyuan3D-2mv on {device} ({dtype})...')
    t0 = time.time()
    pipeline = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
        'tencent/Hunyuan3D-2mv',
        subfolder='hunyuan3d-dit-v2-mv',
        variant='fp16',
        device=device,
        dtype=dtype,
    )
    print(f'Loaded Hunyuan3D-2mv in {time.time() - t0:.1f}s')

    # 1. Generate FULL-BODY Abhimanyu from all 4 orthographic views!
    full_out = OUT_DIR / 'hunyuan_fullbody_raw.glb'
    print('Generating full-body 3D mesh from 4 turnaround views...')
    t1 = time.time()
    mv_images = {k: Image.open(out_paths[k]).convert('RGBA') for k in ['front', 'left', 'back', 'right']}
    mesh_body = pipeline(
        image=mv_images,
        num_inference_steps=36,
        octree_resolution=320,
        num_chunks=16000,
        mc_algo='mc',
        generator=torch.Generator(device='cpu').manual_seed(42),
        output_type='trimesh',
    )[0]
    mesh_body.export(str(full_out))
    print(f'Saved {full_out} ({len(mesh_body.vertices)} verts, {len(mesh_body.faces)} faces) in {time.time() - t1:.1f}s')

    # 2. Generate HIGH-DETAIL HERO HEAD/BUST from face-ortho + side/back head views!
    head_out = OUT_DIR / 'hunyuan_head_raw.glb'
    print('Generating high-detail hero head/bust 3D mesh...')
    t2 = time.time()
    head_images = {
        'front': Image.open(face_path).convert('RGBA'),
        'left': Image.open(head_paths['left']).convert('RGBA'),
        'back': Image.open(head_paths['back']).convert('RGBA'),
        'right': Image.open(head_paths['right']).convert('RGBA'),
    }
    mesh_head = pipeline(
        image=head_images,
        num_inference_steps=36,
        octree_resolution=320,
        num_chunks=16000,
        mc_algo='mc',
        generator=torch.Generator(device='cpu').manual_seed(108),
        output_type='trimesh',
    )[0]
    mesh_head.export(str(head_out))
    print(f'Saved {head_out} ({len(mesh_head.vertices)} verts, {len(mesh_head.faces)} faces) in {time.time() - t2:.1f}s')


if __name__ == '__main__':
    out_paths, head_paths, face_path = extract_turnaround_views()
    if '--views-only' not in sys.argv:
        run_hunyuan3d(out_paths, head_paths, face_path)

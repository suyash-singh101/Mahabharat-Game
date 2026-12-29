import sys
import time
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path('/Volumes/Suyash-External/Mahabharat-Game')
HY3D = ROOT / '.tools' / 'Hunyuan3D-2'
sys.path.insert(0, str(HY3D))

OUT_DIR = ROOT / 'art' / 'gow-showcase'
VIEWS_DIR = OUT_DIR / 'views'
VIEWS_DIR.mkdir(parents=True, exist_ok=True)


def white_bg_to_rgba(pil_img: Image.Image, thresh: int = 242, feather: int = 12) -> Image.Image:
    rgb = np.array(pil_img.convert('RGB'), dtype=np.uint8)
    is_white = (rgb[:, :, 0] > thresh) & (rgb[:, :, 1] > thresh) & (rgb[:, :, 2] > thresh)
    labeled, _ = ndimage.label(is_white)
    border_labels = set()
    border_labels.update(labeled[0, :].tolist())
    border_labels.update(labeled[-1, :].tolist())
    border_labels.update(labeled[:, 0].tolist())
    border_labels.update(labeled[:, -1].tolist())
    border_labels.discard(0)
    bg_mask = np.isin(labeled, list(border_labels))

    fg_mask = ~bg_mask
    bright = rgb.min(axis=2).astype(np.float32)
    alpha = np.where(fg_mask, 255.0, 0.0)
    dilated_bg = ndimage.binary_dilation(bg_mask, iterations=2)
    edge = fg_mask & dilated_bg & (bright > (thresh - feather * 2))
    alpha[edge] = np.clip((thresh - bright[edge]) / max(1.0, feather * 2.0) * 255.0, 0, 255)
    return Image.fromarray(np.dstack([rgb, alpha.astype(np.uint8)]), mode='RGBA')


def normalize_view(rgba: Image.Image, target_size: int = 1024, fill_ratio: float = 0.86) -> Image.Image:
    arr = np.array(rgba)
    ys, xs = np.where(arr[:, :, 3] > 24)
    if len(ys) == 0:
        return rgba.resize((target_size, target_size), Image.LANCZOS)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop = rgba.crop((x0, y0, x1, y1))
    cw, ch = crop.size
    scale = (target_size * fill_ratio) / max(cw, ch)
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new('RGBA', (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas


def extract_views():
    sheet = Image.open(OUT_DIR / 'turnaround-aaa.png').convert('RGB')
    W, H = sheet.size
    print(f'Loaded AAA turnaround: {W}x{H}')
    full_rgba = white_bg_to_rgba(sheet, thresh=243, feather=10)
    full_arr = np.array(full_rgba)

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
    assert len(spans) == 4, f'Expected 4 character spans, got {spans}'
    print('Detected 4 clean AAA spans:', spans)

    names = ['front', 'left', 'back', 'right']
    panels = []
    y_mins, y_maxs = [], []
    for name, (x0, x1) in zip(names, spans):
        sx0, sx1 = max(0, x0 - 6), min(W, x1 + 6)
        crop = full_rgba.crop((sx0, 0, sx1, H))
        arr = np.array(crop)
        ys, xs = np.where(arr[:, :, 3] > 24)
        y_mins.append(int(ys.min()))
        y_maxs.append(int(ys.max()) + 1)
        panels.append((name, crop, int(xs.min()), int(xs.max()) + 1))

    gy0, gy1 = min(y_mins), max(y_maxs)
    gh = gy1 - gy0
    target_size = 1024
    fill_h = int(round(target_size * 0.88))
    scale = fill_h / gh

    out_paths = {}
    head_paths = {}
    for name, rgba, x0, x1 in panels:
        crop = rgba.crop((x0, gy0, x1, gy1))
        nw = max(1, int(round((x1 - x0) * scale)))
        nh = fill_h
        resized = crop.resize((nw, nh), Image.LANCZOS)
        canvas = Image.new('RGBA', (target_size, target_size), (0, 0, 0, 0))
        canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
        p = VIEWS_DIR / f'{name}.png'
        canvas.save(p)
        out_paths[name] = p

        # Extract aligned head+neck+collarbone crop (~23.5% of figure height) matching cropped face-aaa!
        head_h = int(round(gh * 0.235))
        head_strip = rgba.crop((0, max(0, gy0 - 6), rgba.width, min(H, gy0 + head_h)))
        harr = np.array(head_strip)
        hys, hxs = np.where(harr[:, :, 3] > 24)
        hx0, hx1 = int(hxs.min()), int(hxs.max()) + 1
        hy0, hy1 = int(hys.min()), int(hys.max()) + 1
        head_norm = normalize_view(head_strip.crop((hx0, hy0, hx1, hy1)), target_size=1024, fill_ratio=0.84)
        hp = VIEWS_DIR / f'head_{name}.png'
        head_norm.save(hp)
        head_paths[name] = hp

    face_src = OUT_DIR / 'face-aaa.png'
    face_path = None
    if face_src.exists():
        face_ortho = Image.open(face_src).convert('RGB')
        # Crop cleanly at collarbone (top 67%) so framing matches head_left/back/right 1:1 (zero shoulder bloat!)
        fw, fh = face_ortho.size
        face_crop = face_ortho.crop((0, 0, fw, int(round(fh * 0.67))))
        face_rgba = normalize_view(white_bg_to_rgba(face_crop, thresh=240), target_size=1024, fill_ratio=0.84)
        face_path = VIEWS_DIR / 'face_aaa_rgba.png'
        face_rgba.save(face_path)
    print('Saved high-res AAA RGBA views to', VIEWS_DIR)
    return out_paths, head_paths, face_path


def run_hunyuan(out_paths, head_paths, face_path):
    import torch
    from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

    device = 'mps' if torch.backends.mps.is_available() else 'cpu'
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
    print(f'Loaded in {time.time() - t0:.1f}s')

    # High-detail 380^3 48-step Full Body AAA Sculpt!
    body_out = OUT_DIR / 'gow_body_raw.glb'
    print('Sculpting 380^3 AAA full-body mesh from 4 photorealistic views...')
    t1 = time.time()
    mv_body = {k: Image.open(out_paths[k]).convert('RGBA') for k in ['front', 'left', 'back', 'right']}
    mesh_body = pipeline(
        image=mv_body,
        num_inference_steps=45,
        octree_resolution=360,
        num_chunks=20000,
        mc_algo='mc',
        generator=torch.Generator(device='cpu').manual_seed(777),
        output_type='trimesh',
    )[0]
    mesh_body.export(str(body_out))
    print(f'Saved {body_out} ({len(mesh_body.vertices)}v, {len(mesh_body.faces)}f) in {time.time() - t1:.1f}s')

    # High-detail 360^3 45-step Hero Head AAA Sculpt!
    head_out = OUT_DIR / 'gow_head_raw.glb'
    print('Sculpting 360^3 AAA Hero Head mesh...')
    t2 = time.time()
    mv_head = {
        'front': Image.open(face_path or head_paths['front']).convert('RGBA'),
        'left': Image.open(head_paths['left']).convert('RGBA'),
        'back': Image.open(head_paths['back']).convert('RGBA'),
        'right': Image.open(head_paths['right']).convert('RGBA'),
    }
    mesh_head = pipeline(
        image=mv_head,
        num_inference_steps=45,
        octree_resolution=360,
        num_chunks=20000,
        mc_algo='mc',
        generator=torch.Generator(device='cpu').manual_seed(999),
        output_type='trimesh',
    )[0]
    mesh_head.export(str(head_out))
    print(f'Saved {head_out} ({len(mesh_head.vertices)}v, {len(mesh_head.faces)}f) in {time.time() - t2:.1f}s')


if __name__ == '__main__':
    out_paths, head_paths, face_path = extract_views()
    if '--views-only' not in sys.argv:
        run_hunyuan(out_paths, head_paths, face_path)

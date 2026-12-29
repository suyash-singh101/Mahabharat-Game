#!/usr/bin/env python3
"""
Reusable High-Detail Multi-View Hunyuan3D-2mv Asset Sculptor (Apple MPS GPU)
Splits a 4-view orthographic turnaround sheet (front, left, back, right on white BG)
into clean RGBA views, optionally adds a dedicated close-up head portrait, and runs
Hunyuan3D-2mv at 320^3–360^3 octree resolution to produce sculpted raw .glb meshes.

Usage:
  .tools/Hunyuan3D-2/.venv/bin/python charge-ultra/scripts/sculpt_hunyuan.py <asset_name> <turnaround_path> [--face <portrait_path>] [--octree 320] [--steps 38]
"""
import argparse
import sys
import time
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path('/Volumes/Suyash-External/Mahabharat-Game')
HY3D = ROOT / '.tools' / 'Hunyuan3D-2'
sys.path.insert(0, str(HY3D))


def white_bg_to_rgba(pil_img: Image.Image, thresh: int = 238, feather: int = 14) -> Image.Image:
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
    ys, xs = np.where(arr[:, :, 3] > 28)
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


def split_four_views(sheet_path: Path, views_dir: Path, face_path: Path | None = None, head_frac: float = 0.25, crop_bottom: float = 0.0):
    views_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(sheet_path).convert('RGB')
    W, H = sheet.size
    if crop_bottom > 0.0:
        H = int(round(H * (1.0 - crop_bottom)))
        sheet = sheet.crop((0, 0, W, H))
    print(f'[Split] Loaded turnaround {sheet_path.name}: {W}x{H}')
    full_rgba = white_bg_to_rgba(sheet, thresh=236, feather=12)
    full_arr = np.array(full_rgba)

    # Smooth column occupancy with tiny 2px close so thin gaps inside one figure stay unified without bridging panels
    col_has_fg = (full_arr[:, :, 3] > 32).sum(axis=0) > max(4, int(H * 0.015))
    col_closed = ndimage.binary_closing(col_has_fg, iterations=2)

    spans = []
    in_span, start = False, 0
    for x in range(W):
        if col_closed[x] and not in_span:
            in_span, start = True, x
        elif not col_closed[x] and in_span:
            in_span = False
            if x - start > W // 20:
                spans.append((start, x))
    if in_span and W - start > W // 20:
        spans.append((start, W))

    if len(spans) != 4:
        print(f'[Split] Auto-detected {len(spans)} spans {spans}; falling back to equal 4-column split!')
        qw = W // 4
        spans = [(i * qw, (i + 1) * qw if i < 3 else W) for i in range(4)]
    else:
        print('[Split] Cleanly detected 4 spans:', spans)

    names = ['front', 'left', 'back', 'right']
    panels = []
    y_mins, y_maxs = [], []
    for name, (x0, x1) in zip(names, spans):
        sx0, sx1 = max(0, x0 - 4), min(W, x1 + 4)
        crop = full_rgba.crop((sx0, 0, sx1, H))
        arr = np.array(crop)
        ys, xs = np.where(arr[:, :, 3] > 28)
        if len(ys) == 0:
            raise RuntimeError(f'Empty panel {name} in {sheet_path}')
        y_mins.append(int(ys.min()))
        y_maxs.append(int(ys.max()) + 1)
        panels.append((name, crop, int(xs.min()), int(xs.max()) + 1))

    gy0, gy1 = min(y_mins), max(y_maxs)
    gh = gy1 - gy0
    target_size = 1024
    # Fit largest aspect across all 4 panels uniformly so front/side/back keep identical scale!
    max_span = max([gh] + [x1 - x0 for _, _, x0, x1 in panels])
    scale = (target_size * 0.86) / max_span

    out_paths = {}
    head_paths = {}
    for name, rgba, x0, x1 in panels:
        crop = rgba.crop((x0, gy0, x1, gy1))
        nw = max(1, int(round((x1 - x0) * scale)))
        nh = max(1, int(round(gh * scale)))
        resized = crop.resize((nw, nh), Image.LANCZOS)
        canvas = Image.new('RGBA', (target_size, target_size), (0, 0, 0, 0))
        # Bottom-align all 4 views at the same ground baseline so feet/hooves align 1:1!
        by = int(target_size * 0.93) - nh
        canvas.paste(resized, ((target_size - nw) // 2, max(0, by)), resized)
        p = views_dir / f'{name}.png'
        canvas.save(p)
        out_paths[name] = p

        if face_path is not None:
            head_h = int(round(gh * head_frac))
            strip = rgba.crop((0, max(0, gy0 - 6), rgba.width, min(H, gy0 + head_h)))
            harr = np.array(strip)
            hys, hxs = np.where(harr[:, :, 3] > 28)
            if len(hys) > 0:
                hnorm = normalize_view(
                    strip.crop((int(hxs.min()), int(hys.min()), int(hxs.max()) + 1, int(hys.max()) + 1)),
                    target_size=1024,
                    fill_ratio=0.84,
                )
                hp = views_dir / f'head_{name}.png'
                hnorm.save(hp)
                head_paths[name] = hp

    face_out = None
    if face_path is not None and face_path.exists():
        fi = Image.open(face_path).convert('RGB')
        fw, fh = fi.size
        fc = fi.crop((0, 0, fw, int(round(fh * 0.72))))
        frgba = normalize_view(white_bg_to_rgba(fc, thresh=236), target_size=1024, fill_ratio=0.84)
        face_out = views_dir / 'face_closeup.png'
        frgba.save(face_out)

    return out_paths, head_paths, face_out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('name')
    ap.add_argument('turnaround')
    ap.add_argument('--face', default=None)
    ap.add_argument('--octree', type=int, default=320)
    ap.add_argument('--steps', type=int, default=38)
    ap.add_argument('--seed', type=int, default=108)
    ap.add_argument('--crop-bottom', type=float, default=0.0)
    args = ap.parse_args()

    out_dir = ROOT / 'art' / 'charge-ultra' / args.name
    views_dir = out_dir / 'views'
    face_p = Path(args.face) if args.face else None
    out_paths, head_paths, face_out = split_four_views(Path(args.turnaround), views_dir, face_p, crop_bottom=args.crop_bottom)

    import torch
    from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

    device = 'mps' if torch.backends.mps.is_available() else 'cpu'
    dtype = torch.float16 if device == 'mps' else torch.float32
    print(f'[Hunyuan3D-2mv] Loading pipeline on {device} ({dtype})...')
    t0 = time.time()
    pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
        'tencent/Hunyuan3D-2mv',
        subfolder='hunyuan3d-dit-v2-mv',
        variant='fp16',
        device=device,
        dtype=dtype,
    )
    print(f'[Hunyuan3D-2mv] Loaded in {time.time() - t0:.1f}s')

    mv_body = {k: Image.open(out_paths[k]).convert('RGBA') for k in ['front', 'left', 'back', 'right']}
    body_glb = out_dir / f'{args.name}_raw.glb'
    t1 = time.time()
    print(f'[Hunyuan3D-2mv] Sculpting {args.name} ({args.octree}^3, {args.steps} steps)...')
    mesh_body = pipe(
        image=mv_body,
        num_inference_steps=args.steps,
        octree_resolution=args.octree,
        num_chunks=20000,
        mc_algo='mc',
        generator=torch.Generator(device='cpu').manual_seed(args.seed),
        output_type='trimesh',
    )[0]
    mesh_body.export(str(body_glb))
    print(f'[DONE] {body_glb} ({len(mesh_body.vertices)}v, {len(mesh_body.faces)}f) in {time.time() - t1:.1f}s')

    if face_out is not None and len(head_paths) == 4:
        mv_head = {
            'front': Image.open(face_out).convert('RGBA'),
            'left': Image.open(head_paths['left']).convert('RGBA'),
            'back': Image.open(head_paths['back']).convert('RGBA'),
            'right': Image.open(head_paths['right']).convert('RGBA'),
        }
        head_glb = out_dir / f'{args.name}_head_raw.glb'
        t2 = time.time()
        print(f'[Hunyuan3D-2mv] Sculpting {args.name} dedicated Hero Head ({args.octree}^3, {args.steps} steps)...')
        mesh_head = pipe(
            image=mv_head,
            num_inference_steps=args.steps,
            octree_resolution=args.octree,
            num_chunks=20000,
            mc_algo='mc',
            generator=torch.Generator(device='cpu').manual_seed(args.seed + 7),
            output_type='trimesh',
        )[0]
        mesh_head.export(str(head_glb))
        print(f'[DONE] {head_glb} ({len(mesh_head.vertices)}v, {len(mesh_head.faces)}f) in {time.time() - t2:.1f}s')


if __name__ == '__main__':
    main()

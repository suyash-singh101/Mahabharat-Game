# Abhimanyu • Three.js study

Run `npm run dev -- --host 127.0.0.1 --port 5177` from the game directory and open [Abhimanyu](http://127.0.0.1:5177/abhimanyu.html). The viewer runs through Vite in development. The standard production build excludes both this page and its assets. It reads only its own two meshes, four textures, a local font and the project favicon. It has no shared code with the charge or introductory film.

Drag or swipe to turn the model. Pinch or scroll to zoom. Use 1, 2 or 3 for the camera presets, R for slow rotation, H to hide the interface and 0 to reset the current camera. The clay and wireframe options let you inspect the underlying geometry. The camera, materials and light sources change in real time. The character is a static asset study with no facial or combat rig.

## Offline viewing and checks

- `node vijaya/tools/export.mjs` builds the portable file `output/Abhimanyu.html`. All viewer assets, fonts and rendering code are embedded. Open it directly in a browser with WebGL 2.
- `node vijaya/tools/inspect.mjs` runs the browser checks against the local URL. It saves captures under `.render/vijaya` and prints the observed requestAnimationFrame cadence during rotation. This measures a single figure in headless Chrome. It does not predict Ring I performance.
- `URL="file://$PWD/output/Abhimanyu.html" node vijaya/tools/inspect.mjs` repeats the check using the portable version.

## Source and reconstruction

The four original reference images in `art/vijaya` were generated for this character study. A four-angle reconstruction of the whole figure and a separate head reconstruction use the local Hunyuan3D-2mv environment. Both are reduced, smoothed, and joined at the collar. The browser loads the two GLBs in `vijaya/assets`, which contain geometry only. The shaders in `surfaces.js` project the new textures in model space, combining multi-view coverage with a higher-resolution face and chest. Mesh and texture alignment is specific to this sculpt. Embedded lighting cues and compression at some projection seams limit relighting. The eyes and fingers are part of the mesh, and the hair has an additional layer of strand geometry.

For model development, keep the dense scans. To rebuild from the original sheets, the following commands use the project's cached checkpoint, local Python environment and an Apple Silicon GPU. There is no ML dependency at runtime.

```sh
node vijaya/tools/scans.mjs suit
node vijaya/tools/scans.mjs head 0 547 1089 1627 2172
.tools/Hunyuan3D-2/.venv/bin/python vijaya/tools/sculpt.py suit head
.tools/Hunyuan3D-2/.venv/bin/python vijaya/tools/mesh.py suit head
.tools/Hunyuan3D-2/.venv/bin/python vijaya/tools/join.py
node vijaya/tools/materials.mjs
```

Changes in inference or model versions can change the geometry. Check the jaw, eyes, ears, shoulder and belt seams in profile after any regeneration.

**Local prototype only.** The [Hunyuan3D-2mv terms](https://huggingface.co/tencent/Hunyuan3D-2mv/blob/main/LICENSE) restrict output use and display in the EU, UK and South Korea. Plan on independently authored production geometry or separate rights for worldwide release. No hosted deployment is included.

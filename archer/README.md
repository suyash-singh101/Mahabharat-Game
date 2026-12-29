# Abhimanyu · the young archer

Open [the local viewer](http://127.0.0.1:5177/archer.html) with the game development server running. To start that server, run `npm run dev -- --host 127.0.0.1 --port 5177`. This page shares viewer controls and a hair helper with the [first study](http://127.0.0.1:5177/abhimanyu.html). The two designs have separate assets and materials. Neither is included in the standard game build.

The selected design is the left portrait in [the casting sheet](../art/abhimanyu-casting/portraits.png). The film's indigo cloth, small round earrings and white fletching informed the redesign. View the model from the front, behind the shoulder, or at full length with the 1, 2 and 3 keys. Drag to turn, scroll or pinch to zoom, R to orbit, H to hide controls, 0 to reset. Clay and wireframe freeze the scarf. The viewer respects the device's reduced motion setting for wind.

## What's in the scene

- The head and costume are newly reconstructed meshes. Projected maps combine four orthographic views with face and garment close-ups. The maps are tied to this mesh. Some lighting is baked into them and there is visible stretching along the profile, arms and hands.
- The gold studs, overlapping bronze shoulder guards, leather quiver, feathered arrows and animated saffron cloth are separate geometry built in `gear.js`. The mesh files alone omit these details and their materials. Open the viewer for the complete character.
- This is a design study. The eyes and fingers are part of the sculpt. Facial and combat animation, clothing collision and gameplay integration remain future work.

## Local checks and export

Run these commands from the game root. The test blocks web requests when running from the single-file export. It exercises cameras, orbit, zoom, display modes and lighting, and checks the layout at phone width in desktop Chrome.

```sh
node archer/tools/export.mjs
OUT=.render/archer/live URL=http://127.0.0.1:5177/archer.html node vijaya/tools/inspect.mjs
OUT=.render/archer/offline URL="file://$PWD/output/Abhimanyu-Archer.html" node vijaya/tools/inspect.mjs
```

## Rebuild geometry and textures

Keep the dense scans and cleaned meshes in `art/abhimanyu-casting`. For a fit adjustment run only the join step. Reconstructing the scans requires the local Hunyuan3D-2mv checkpoint and Apple Silicon environment and may produce slight changes in registration. No inference is needed to open the viewer.

```sh
node archer/tools/scans.mjs head
node archer/tools/scans.mjs suit
.tools/Hunyuan3D-2/.venv/bin/python archer/tools/sculpt.py head suit
.tools/Hunyuan3D-2/.venv/bin/python archer/tools/mesh.py head suit
.tools/Hunyuan3D-2/.venv/bin/python archer/tools/join.py
node archer/tools/materials.mjs
node archer/tools/export.mjs
```

This study is for local review. The [Hunyuan3D-2mv terms](https://huggingface.co/tencent/Hunyuan3D-2mv/blob/main/LICENSE) exclude use, distribution and display of outputs in the EU, UK and South Korea. Obtain appropriate rights or independently author the production mesh before global release.

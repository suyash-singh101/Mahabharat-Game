# Kaurava combat rigs

The four GLBs in `../assets/Enemies/` contain the original Yuva soldier geometry, faces, vertex colours, UV data where present, and baked combat actions. The compiler compares every source body vertex with the geometry builders before assigning weights. A geometry revision that changes construction order will need matching changes to the group markers in `rig.mjs`.

| Fighter | Skin bones | Vertices with blended weights | Weapon controls |
| --- | ---: | ---: | --- |
| Spearman A and B | 16 | 1,274 each | LanceGrip, SpearTip, SpearTail, ShieldBoss |
| Archer A and B | 18 | 2,306 each | String, Arrow, ArrowTip |

Both face local +Z with Y up and use metres. Use `SkeletonUtils.clone` for independent instances. Drive displacement, target facing and projectile flight from the game.

| Clip | Seconds | Playback |
| --- | ---: | --- |
| Guard | 2.00 | Loop |
| Attack | 1.35 | Strike or release at 0.600 seconds |
| Hit | 0.90 | Recoil and return |
| Block | 0.90 | Defend and return |
| Fall | 1.45 | Play once and hold the last frame |

At the strike key the spear extends from `[-0.3681, 1.076, -0.8867]` to `[0, 1.22, 1.96]`. Both archers release along +Z from a nock at `[-0.059, 1.39, 0.145]` and an arrowhead at `[-0.059, 1.39, 0.959]`. The arrow collapses out of view in the following frame and returns as the archer recovers. The string snaps independently. Spawn the projectile using the release pose since the marker follows the stored arrow afterward.

## Build and check

Run from `gow-pipeline-dusk/rigs`.

```sh
node rig.mjs
node verify.mjs
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --threads 1 --python-exit-code 1 --python verify-blender.py
```

The Node build reads the baseline `../sources/Enemies` and the cached `motion.json`. The optional source refresh uses the provided playable Ryse `mrus_base.glb` under the sibling Ryse extracted-assets directory. Refresh the cache with `../../.tools/Hunyuan3D-2/.venv/bin/python -B motion.py` and rebuild. This full JSON parse uses several gigabytes of working memory. The Python environment needs NumPy and SciPy for extraction and Pillow to encode the verification sheet.

The eight Ryse sources supply bind-axis motion deltas for the pelvis, spine and head, and guide elbow and knee directions. Each exported action names the source clips in its extras. The compiler limits torso rotations, blends back to guard and bakes two-bone IK and authored weapon paths at 60 Hz. The in-place root, reach, shield, bowstring, grip slide and impact timing are authored for these character proportions. Fingers, cloth and armour have no independent simulation. The fall is a fixed backward collapse on a flat plane.

`checks.json` records every clip's minimum vertex height, peak motion per key, ankle drift for standing actions and final head location. The verifier imports the exported GLBs with Three.js, checks all vertices at every key, and validates strike endpoints, limb reach and recoil continuity. `poses.jpg` shows a CPU projection of the imported meshes in guard, anticipation, strike, hit and fall poses. It does not measure battlefield rendering speed. `blender-checks.json` records the second importer's armatures, vertex groups and action lists.


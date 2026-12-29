# Dusk source inputs

These files support local rebuilds and comparisons. The game loads the packed models in [assets](../assets/) through [media.mjs](../media.mjs).

| File | Origin and use |
| --- | --- |
| `Abhimanyu-Regalia.glb` | Original Regalia export. [build.py](../native-rig/build.py) fits the face and costume to the combat body. |
| `Abhimanyu-Yuva.glb` | Original actor used by [bake.mjs](../bake.mjs) for the film and drill. |
| `Enemies/*.glb` | Four Yuva archer and spearman meshes used by [rig.mjs](../rigs/rig.mjs). The Vanguard reuses the fitted faces and armour. |
| `combat/First-Ring.mp4` | Original 60 FPS battlefield recording used by [wipe.mjs](../wipe.mjs) and [verify-reel.mjs](../verify-reel.mjs). |

The combat skeletons and animation banks remain in [Rotation Lab v2](../../output/Rotation-Lab-v2/README.md). See the [rig guide](../native-rig/README.md) for rebuilds.

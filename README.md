# Chakravyuha

> Source code only. Models, textures, audio, video and compiled runtime assets are kept locally. The play and build instructions below require those files.

[Play the campaign](http://127.0.0.1:5177/) · [Open the offline campaign in Chrome](gow-pipeline-dusk/offline/journey/Chakravyuha.html) · [Fight The Vanguard](http://127.0.0.1:5177/vanguard.html) · [Boss fights](http://127.0.0.1:5177/bosses.html)

Play Abhimanyu’s last battle across seven rings. Start on the chariot, break through the archer line, then fight on foot with sword and shield, a fallen wheel and a gada. **Enter the formation** starts the ride. The prologue is optional. **Continue** resumes the last checkpoint in this browser.

## Play locally

After cloning, run `npm ci` with Node.js 22.12+ and then `npm run dev`. The repository includes the runtime assets. Generate the offline campaign with `npm run build:journey` before using the offline link above. Some links below refer to local development archives, captures and model sources excluded from Git.

Run the commands below from the project root. Use a browser with hardware-accelerated WebGL2. The [campaign guide](gow-pipeline-dusk/journey/README.md) covers controls, replay checks, camera tests and the story handoffs.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite and open the campaign. Use the printed port if 5177 is busy. |
| `npm run check:journey` | Exercise every encounter, timed inputs, checkpoints, collisions and animated poses. |
| `npm run check:journey:browser` | Play through with a keyboard in Chrome against a running local server. Use `URL` to select a different server. |
| `npm run check:journey:devices` | Exercise touch input and a simulated controller, including holds, aiming, disconnects and menu navigation. |
| `npm run build:journey` | Rebuild the portable campaign. Keep the entire `gow-pipeline-dusk/offline/journey/` folder together. |
| `npm run check:vanguard` | Test the separate spear fight, including attack timing, movement and grip alignment. |
| `npm run check:bosses` | Check the three individual duels and shared rig. |
| `npm run build:bosses` | Regenerate the local boss viewer in `gow-pipeline-dusk/offline/`. |
| `npm run build` | Generate the full site in `dist/`, including the campaign and the stand-alone arena. |

## Game modes

- The [campaign](gow-pipeline-dusk/journey/) uses a 120 Hz simulation with live volumetric facial animation, Hindi phonetic lip sync, boarding pose corrections, and WebGL context recovery. All six campaign 2.5D cinematics (`opening`, `gate`, `order`, `counsel`, `silence`, `lament`) play seamlessly in-engine, and all ten chapters (6m 47s) are also watchable in **Story theatre** from the title screen. Both `dist/` and the portable `file://` build run completely offline. See [Returning control from a film](gow-pipeline-dusk/journey/CINEMATICS.md).
- [The Vanguard and three duels](gow-pipeline-dusk/README.md) are available separately. Fight 4 is a three-spearman encounter. [The original timing study](gow-pipeline-dusk/captures/Vanguard-Pace/Vanguard.mp4) and its [event trace](gow-pipeline-dusk/captures/Vanguard-Pace/Vanguard/replay.json) predate the current lighting, camera and weapon work.
- [Ring trials](ring-trials.html) preserves the earlier game.

## Source map

| Area | Start with |
| --- | --- |
| Campaign, ride and melee | [game.mjs](gow-pipeline-dusk/journey/game.mjs), [ride.mjs](gow-pipeline-dusk/journey/ride.mjs), [fight.mjs](gow-pipeline-dusk/journey/fight.mjs) |
| The Vanguard, attack speed, targeting and timing | [native-rig/vanguard.mjs](gow-pipeline-dusk/native-rig/vanguard.mjs) |
| Player movement and shared attacks | [driver.mjs](gow-pipeline-dusk/native-rig/driver.mjs), [boss-moves.mjs](gow-pipeline-dusk/boss-moves.mjs), [boss-strides.mjs](gow-pipeline-dusk/boss-strides.mjs) |
| Enemy armour, motion and contact | [formation.mjs](gow-pipeline-dusk/native-rig/formation.mjs), [legion.mjs](gow-pipeline-dusk/native-rig/legion.mjs), [guards.mjs](gow-pipeline-dusk/native-rig/guards.mjs) |
| Battlefield, controls and media | [main.js](gow-pipeline-dusk/main.js), [boss-ui.mjs](gow-pipeline-dusk/boss-ui.mjs), [media.mjs](gow-pipeline-dusk/media.mjs) |
| Rig sources and rebuild instructions | [Rig guide](gow-pipeline-dusk/native-rig/README.md), [source inputs](gow-pipeline-dusk/sources/README.md) |

Edit the Dusk source files in place. `dist/` and `offline/` are generated. The other pipeline directories are older studies. Runtime assets are already packed. Model rebuilds also use [Rotation Lab v2](output/Rotation-Lab-v2/README.md). Work has been local with zero additional Tencent credits. See the [credit log](TENCENT-CREDITS.md).

## Archive

The former Native, Combat, Regalia and Portrait projects were moved to the [external archive](../Archives/Mahabharat-Game/2026-12-28/README.md). The current game, tests and model rebuilds work without them. Only a fresh render of the old pre-Dusk comparison uses the archived Combat viewer. The existing comparison frames are already local.

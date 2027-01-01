# Chakravyuha

[Play the campaign](https://chakravyuha.suyashsingh.chatgpt.site/) · [Fight The Vanguard](https://chakravyuha.suyashsingh.chatgpt.site/vanguard) · [Boss fights](https://chakravyuha.suyashsingh.chatgpt.site/bosses)

Play Abhimanyu’s last battle across seven rings. Shoot from the chariot, break through the archer line and fight on foot. Throw planted spears, shelter behind a chariot wheel and take up the gada. **Enter the formation** starts the ride. The prologue is optional. **Continue** resumes the last checkpoint in this browser.

The game runs in the browser using Three.js, WebGL2 and WebAssembly. Start with the [campaign code](gow-pipeline-dusk/journey/), [combat controls](gow-pipeline-dusk/combat-controls.mjs) or [rendering guide](gow-pipeline-dusk/rendering.md).

> **Source only.** The links above open the playable release. Local builds and gameplay tests require the separate models, textures, audio, cinematic media and binary data. Cloning this repository alone won't produce a playable build.

## Play locally

With the local asset pack in place, use Node.js 22.12 or later and run `npm ci` followed by `npm run dev`. Open the address printed by Vite. The campaign starts at `/`, with separate fights at `/vanguard.html` and `/bosses.html`.

Keep the original asset paths under `public/`, `gow-pipeline-dusk/assets/`, `gow-pipeline-dusk/work/face-lab/runtime/` and `gow-pipeline-dusk/work/story-cinematics/media/`. The sky and ground maps sit directly in `gow-pipeline-dusk/`. See the [media list](gow-pipeline-dusk/media.mjs) and [build configuration](vite.config.mjs) for the filenames.

For offline play, run `npm run build:journey` and open `gow-pipeline-dusk/offline/journey/Chakravyuha.html` in Chrome. Keep the generated files together.

Run the commands below from the project root. Use a browser with hardware-accelerated WebGL2. The [campaign guide](gow-pipeline-dusk/journey/README.md) covers controls, replay checks, camera tests and the story handoffs.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite and open the campaign. Use the printed port if 5177 is busy. |
| `npm run check:journey` | Exercise every encounter, timed inputs, checkpoints, collisions and animated poses. |
| `npm run check:journey:loading` | Measure the title and battlefield separately in Chrome, check pre-Play downloads and skip the intro. Use `URL` to choose a build and optionally set `MAX_LOAD_GAP_MS` for a reference device. |
| `npm run check:journey:score` | Test music, pause, skips and all nine campaign transitions. Set `FULL=1` to watch from the start of every cut. |
| `npm run check:journey:browser` | Play through with a keyboard in Chrome against a running local server. Use `URL` to select a different server. |
| `npm run check:journey:devices` | Exercise mouse, keyboard, touch input and a simulated controller, including holds, aiming, disconnects and menu navigation. |
| `npm run build:journey` | Rebuild the portable campaign. Keep the entire `gow-pipeline-dusk/offline/journey/` folder together. |
| `npm run check:vanguard` | Test the separate spear fight, including attack timing, movement and grip alignment. |
| `npm run check:bosses` | Check the three individual duels and shared rig. |
| `npm run build:bosses` | Regenerate the local boss viewer in `gow-pipeline-dusk/offline/`. |
| `npm run build` | Generate the full site in `dist/`, including the campaign and the stand-alone arena. |

## Production build and download checks

Run `npm run build` and serve `dist/` with `npx vite preview --host 127.0.0.1 --port 4291`. The [media packer](gow-pipeline-dusk/delivery/pack.mjs) shares duplicate model data and losslessly encodes field textures, simulation tables and geometry. The builder uses Zstandard when Node provides it and falls back to gzip on older Node releases. It decodes and verifies the results on every build. The first build populates `node_modules/.cache/dusk-media/`.

Host `/media/` and the fingerprinted files in `/assets/` with long-lived immutable caching. Serve the HTML with revalidation, and enable HTTP compression for scripts. Media files have their own internal encoding. Serve them as written. Playback runs in the browser. Portable builds read the original local sources and work from `file://`.

| Command | Purpose |
| --- | --- |
| `npm run check:journey:entries` | Verify packed media and test the standalone fights with mouse, keyboard and simulated controllers. Run against `npx vite preview` or set `URL` to a production build. |
| `npm run check:journey:delivery` | Compare the hero and chariot pivots with the art exports and verify exact recovery of geometry and textures. |
| `URL=http://127.0.0.1:4291/ MAX_FIELD_BYTES=250000000 npm run check:journey:loading` | Check a cold, immediate skip against a 250 MB budget using a Zstandard build. |
| `URL=http://127.0.0.1:4291/ INTERRUPT_MEDIA=1 npm run check:journey:loading` | Recover from interrupted downloads in a production build. |
| `URL=http://127.0.0.1:4291/ BLOCK_MEDIA_WORKER=1 npm run check:journey:loading` | Exercise the same decoder on the main thread when a worker cannot start. |
| `URL=http://127.0.0.1:4291/ npm run check:journey:graphics` | Lose and restore WebGL and verify that the field redraws. |

## Game modes

- The [campaign](gow-pipeline-dusk/journey/) uses a 120 Hz simulation with live volumetric facial animation, Hindi phonetic lip sync and WebGL context recovery. Nine film segments connect the 16 playable encounters. The full ten chapters (6m 44s) remain available in **Story theatre** from the title screen. Both `dist/` and the portable `file://` build run completely offline. See [Returning control from a film](gow-pipeline-dusk/journey/CINEMATICS.md).
- [The Vanguard and three duels](gow-pipeline-dusk/README.md) are available separately. Fight 4 is a three-spearman encounter.
- [Ring trials](ring-trials.html) preserves the earlier game.

## Source map

| Area | Start with |
| --- | --- |
| Campaign, ride and melee | [game.mjs](gow-pipeline-dusk/journey/game.mjs), [ride.mjs](gow-pipeline-dusk/journey/ride.mjs), [fight.mjs](gow-pipeline-dusk/journey/fight.mjs) |
| The Vanguard, attack speed, targeting and timing | [native-rig/vanguard.mjs](gow-pipeline-dusk/native-rig/vanguard.mjs) |
| Player movement and shared attacks | [driver.mjs](gow-pipeline-dusk/native-rig/driver.mjs), [boss-moves.mjs](gow-pipeline-dusk/boss-moves.mjs), [boss-strides.mjs](gow-pipeline-dusk/boss-strides.mjs) |
| Sword, shield and gada timing | [sword-forms.mjs](gow-pipeline-dusk/native-rig/sword-forms.mjs), [gada-forms.mjs](gow-pipeline-dusk/native-rig/gada-forms.mjs) |
| Combat camera and frame pacing | [combat-framing.mjs](gow-pipeline-dusk/akasha/combat-framing.mjs), [pacing.mjs](gow-pipeline-dusk/akasha/pacing.mjs) |
| Enemy armour, motion and contact | [formation.mjs](gow-pipeline-dusk/native-rig/formation.mjs), [legion.mjs](gow-pipeline-dusk/native-rig/legion.mjs), [guards.mjs](gow-pipeline-dusk/native-rig/guards.mjs) |
| Battlefield, controls and media | [main.js](gow-pipeline-dusk/main.js), [boss-ui.mjs](gow-pipeline-dusk/boss-ui.mjs), [media.mjs](gow-pipeline-dusk/media.mjs) |
| Rig sources and rebuild instructions | [Rig guide](gow-pipeline-dusk/native-rig/README.md), [source inputs](gow-pipeline-dusk/sources/README.md) |

Edit files under `gow-pipeline-dusk/`. The build generates `dist/` and `gow-pipeline-dusk/offline/`. Some development guides refer to local captures and model sources kept outside Git.

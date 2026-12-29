# Chakravyuha project context

For the current game build, start with [README.md](README.md). The active Three.js and WebGL source is `gow-pipeline-dusk/`. The main campaign is served at `/` (`index.html`), The Vanguard (fight 4) at `/vanguard.html` (and `/vanguard`), and Boss Fights at `/bosses.html` (and `/bosses`). The legacy `/gow-pipeline-dusk/index.html?boss=4` path remains available for backwards compatibility. Vanguard combat logic lives in `gow-pipeline-dusk/native-rig/vanguard.mjs`.

Run the npm scripts from the project root. `npm run check:vanguard` exercises the current fight. `dist/` and `gow-pipeline-dusk/offline/` are generated outputs. The other pipeline folders are historical studies. The current work uses local assets and the credit history is in `TENCENT-CREDITS.md`.

## Browser runtime and offline play

Chakravyuha must run and render locally in the player's browser and remain playable offline. Do not use Unreal Pixel Streaming or any other remote rendering or gameplay streaming service. Gameplay must work without a network connection, a separate rendering machine or an installed game engine. Tools such as Unreal Engine and MetaHuman may be used during development to bake assets and animation data for local browser playback.

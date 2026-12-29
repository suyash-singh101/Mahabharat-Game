# Chakravyuha browser engineering handoff

Take ownership of startup, reliable offline loading, WebGL context recovery and frame pacing for the existing Chakravyuha build. Work directly in the shared workspace at `/Volumes/Suyash-External/Mahabharat-Game`. Implement, measure and verify your changes. Suyash is prioritizing visual fidelity. Preserve the new artwork, motion, composition and all rendering effects. The game must render locally in the browser and play offline.

## Start here

Read `AGENTS.md`, `README.md` and `gow-pipeline-dusk/rendering.md`. The active renderer is in `gow-pipeline-dusk/`. Run npm scripts from the repository root. Check the existing server at [Vanguard](http://127.0.0.1:5177/gow-pipeline-dusk/index.html?boss=4) and [the opening flythrough](http://127.0.0.1:5177/gow-pipeline-dusk/index.html?boss=4&formation). Reuse that server if it’s running. New work is landing concurrently. Read each file again before editing and keep changes narrowly scoped.

## Priorities

1. Measure a cold start, a warm start and first input on the Vite and local file builds. Separate reading and decoding, GPU uploads, shader compilation, shadow and reflection bakes, and first playable frame. Reduce stalls and peak memory. Show meaningful progress from real completed stages, including offline script registration. Keep the screen responsive. Match Dusk’s dark, warm gold design. Avoid fake percentages or decorative wait timers. Preserve `#loading-status`, the capture API, the selected boss, the flythrough and the first sound and input gestures.
2. Handle texture or archive load failures and WebGL context loss before or during play. Give the player a clear way to recover. On restore, rebuild any invalid cached light and GPU data, preserve the current game state where feasible and prevent duplicate frame loops or input listeners. Test using the browser's WebGL loss extension and a simulated missing asset in your own harness. Preserve local file playback.
3. Profile the live fight at true 1920 × 1080 with its current settings. Improve sustained frame time and stalls by removing redundant work, blocking GPU queries, excess allocations or unnecessary copies. Check the measurements before adopting each change. Preserve internal resolution, mesh detail, all 25,085 soldiers, shadows, materials, temporal filtering, lighting, cloth and motion. Avoid reducing simulation accuracy, adjusting game time, changing input timing or hiding missed frames. Lower cost at equal image quality is the goal. The prior native run measured about 16 FPS. Treat it as context and collect a fresh baseline.

## Boundaries for parallel work

You own the loading and recovery portions of `main.js`, the loading block in `index.html`, the offline loader in `offline.mjs`, and new startup, diagnostic and test modules. For measured CPU improvements you may work in `akasha/storage.mjs`, `akasha/pose-volume.mjs`, `akasha/visibility.mjs` and `akasha/distance.mjs`. Preserve existing hooks, asset paths and public APIs. Keep input, photo mode, composer, shaders, shadow and lighting logic, native rigs, character assets, audio, combat and fight HUD unchanged. The graphics agent owns those and the final visual comparisons and captures. The Journey agent owns `journey/` and its gameplay. Flag a needed cross-boundary change before editing it.

Use one heavy Chrome run at a time and coordinate windows with the other agents through Suyash if needed. Concurrent large boots have exhausted the GPU on this Mac. Start with code inspection or CPU work if the GPU is busy. Keep diagnostics in a dedicated `.render/engine/` directory. Leave the shared server and other worktrees intact.

## Verification and delivery

Run `npm run check:vanguard` and the relevant existing browser tests. Keep the historical test thresholds intact. For a private offline build use `OFFLINE_DIR=../.render/engine/offline node gow-pipeline-dusk/offline.mjs` from the project root. Play `.render/engine/offline/Bosses.html#4` with the browser offline and check zero network requests and no console or WebGL errors. Never edit generated bundles directly or overwrite Journey's offline build.

Use `NO_HMR=1 AUTO_1080=1 REVIEW_DIR=../.render/engine/after node gow-pipeline-dusk/native-performance.mjs` from the root to record a live match. Use a different directory for the baseline. The test writes JSON before its strict frame-count assertion. Report a miss accurately. Check identical camera poses and input outcomes before and after. Include changed files, measured startup stages, actual render dimensions, median and p95 frame times, FPS, any unresolved limitations, and repeatable verification commands. Leave the working source in place for the graphics agent to package.

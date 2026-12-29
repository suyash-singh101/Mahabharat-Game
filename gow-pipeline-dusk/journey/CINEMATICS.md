# Returning control from a film

The campaign in `game.mjs` advances a 120 Hz clock. Only gameplay and timed exchanges run on this clock. A handoff commits the next checkpoint and freezes combat, including incoming attacks. Playback gets a unique token. The same finish function handles a natural ending and a skip. A stale callback cannot dismiss a subsequent film. A reload uses the new checkpoint.

| ID | Last action in the game | Return to play |
| --- | --- | --- |
| opening | Starting a new campaign from the title screen | charge, before cutting the standard |
| gate | Dushasana and Karna driven off | crossfire, both flanks active |
| order | Lakshmana is hit after his escort falls | six, the encirclement begins |
| counsel | Breakthrough past the six archers | wreck, Karna has drawn his bow |
| silence | Kalikeya defeated | duel, both gada fighters ready |
| lament | The final blow after the Rise input | battle record |

The existing `cinema/sequence.js` supplies the prologue. Add a file such as `cinema/journey/order.js` (or `.mjs`) for each new sequence. The player finds it at build time. A missing sequence gets a brief, skippable card. No transform from the preceding cart is required.

Use the same exports as the opening. Export a positive `duration` in seconds and an asynchronous `createSequence()` returning an object with `pose(seconds)`, `scene`, `camera` and optionally `dispose()`. Each pose may replace both scene and camera. Optional exports include `mixFor()` or `audio` for the soundtrack URL, `fade(seconds)`, `title(seconds)`, `titleText` and `cueAt(seconds)` returning an object with a `line` or null. The player supplies its own 16:9 canvas. It uses the audio clock when available, observes pause, mute, volume and captions, and disposes a late result if the player has already skipped.

After `counsel` the wreck resumes on one of two clear approaches to the centre. Distance and lane from the checkpoint select the road and adjust its curve. The first playable frame shows Karna taking aim. Allow gameplay to handle his release, the broken bow, the charioteer, the axle and the jump.

The gameplay code owns the screen, input, transition, autosave and restoration of control. Film modules should avoid document-level input handlers, navigation or changes to player state.

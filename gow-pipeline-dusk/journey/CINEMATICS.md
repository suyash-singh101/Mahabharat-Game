# Returning control from a film

The campaign in `game.mjs` advances a 120 Hz clock. Only gameplay and timed exchanges run on this clock. A handoff commits the next checkpoint and freezes combat, including incoming attacks. Playback gets a unique token. The same finish function handles a natural ending and a skip. A stale callback cannot dismiss a subsequent film. A reload uses the new checkpoint.

| ID | Last action in the game | Return to play |
| --- | --- | --- |
| opening | Starting a new campaign from the title screen | charge, before cutting the standard |
| gate | Dushasana and Karna driven off | crossfire, both flanks active |
| order | Lakshmana is hit after his escort falls | six, the encirclement begins |
| counsel | Breakthrough past the six archers | wreck plays next |
| wreck | Karna has been ordered to attack from behind | vanguard, sword and shield in hand |
| disarm | The royal guard falls | run to the wheel and hold to lift it |
| silence | Kalikeya defeated | duel, both gada fighters ready |
| stand | The final duel ends | lament plays next |
| lament | The last stand ends | battle record |

## Music and picture

[The film player](films.mjs) keeps the recorded dialogue, effects and captions on the media clock. For a return to play, `battleStart` and `battleRise` are seconds in the **local edit**. [Battle sound](sound.mjs) starts the next scene’s loop once, then brings it and the field ambience up to playing level. That source keeps running during the last black frame, field preparation and the first live input. Pausing suspends both clocks. An early skip starts the normal field music immediately.

| Cut | First beat | Rise | Cue |
| --- | ---: | ---: | --- |
| opening | 58.12 | 58.88 | Charge under the title |
| gate | 50.39 | 55.54 | The arrow breaks the memory, Sumitra warns of the closing gap, then Abhimanyu answers |
| order | 24.11 | 24.82 | Both commands finish before the six surround Abhimanyu. The two shots of the embrace last 7.69 seconds together. |
| wreck | 17.58 | 18.37 | Sword draw leads into Vanguard |
| disarm | 3.14 | 7.46 | Broken hilt, then the wheel comes into view |
| silence | 17.23 | 17.36 | A low pulse after the last accent, kept quiet under the mace duel |

The campaign uses the 57.7-second `gateGame` edit and the longer `orderGame` edit. The `counsel` and `wreck` pair shares a single checkpoint at `vanguard`. Skipping one segment advances to the next. The ending lets `stand` and the continuous edit of `lament` finish before the battle record. Both pairs prepare the following shot in the last five seconds of the first film. Neither starts battle music between shots.

The Wheel has two campaign mixes. `wreckGame` covers 0–20.02 seconds through the sword draw. After the sword fights, `disarmGame` covers 20.02–28.92 seconds through the reveal of the wheel. Audio starts at zero in each file. Only picture and captions use `pictureOffset`. The wheel pickup, three blocked volleys, final brace and gada pickup stay playable. **Story Theatre** retains every full chapter and its original mix.

To rebuild both wheel edits from the original stems, run `RIM_GAME_ONLY=1 python3 gow-pipeline-dusk/work/story-cinematics/tools/mix.py`. With the game served locally on port 5177, run `npm run check:journey:score` to test all nine transitions. Set `URL` for a different origin or the offline file. Set `FULL=1` to play from the beginning of each film.

The prologue and shared chapters come from [sequence.mjs](../work/story-cinematics/src/sequence.mjs). Place new campaign sequences under `cinema/journey/` as JS or MJS modules. The player finds them at build time. A missing sequence gets a brief, skippable card.

Use the same exports as the opening. Export a positive `duration` in seconds and an asynchronous `createSequence()` returning an object with `pose(seconds)`, `scene`, `camera` and optionally `dispose()`. Each pose may replace both scene and camera. Optional exports include `mixFor()` or `audio` for the soundtrack URL, `fade(seconds)`, `title(seconds)`, `titleText` and `cueAt(seconds)` returning an object with a `line` or null. The player supplies its own 16:9 canvas. It uses the audio clock when available, observes pause, mute, volume and captions, and disposes a late result if the player has already skipped.

The gameplay code owns the screen, input, transition, autosave and restoration of control. Film modules should avoid document-level input handlers, navigation or changes to player state.

# Ring I · Spear Captain

Run `npm run dev -- --port 5173 --strictPort` from the project root and open [the game](http://localhost:5173/). **Enter the formation** plays the Hindi opening. **Quick duel** starts the fight immediately. Losing returns to a screen that offers a rematch or a replay of the opening.

## Play

Move with WASD. Hold a direction and press Space to dodge, or press Space alone to retreat. Press K when the spear flashes gold. While the Captain is staggered, close the distance and strike with J or a left click. On a touchscreen, hold an arrow with one finger and tap an action with another. Use Controls or Escape to pause.

| Move | Stamina | Timing |
| --- | ---: | --- |
| Strike | 16 | Hits 190 ms into a 480 ms swing |
| Parry | 12 | First 320 ms of guard, staggers for 1.55 s |
| Dodge | 23 | 370 ms of evasive movement |

## Implementation

- [main.js](../main.js) owns movement, damage, sound events, pausing and scene changes. Combat time stops briefly on impact. The menu and first ring use [duel.js](duel.js) with the existing Three.js renderer. Later rings and story interludes retain the original renderer path.
- [parts.js](parts.js) defines the outlines and joint positions in source pixels. [fighter.js](fighter.js) poses the bones, solves foot placement and animates the fabric. When changing attack timing, match the pose curves here to the combat timers in main.js.
- [field.js](field.js) projects the ground, surrounding ranks and shadows. [effects.js](effects.js) maps the weapon and foot positions to screen coordinates for effects. The [original paintings and prompts](../art/ring/source.md) correspond to the [runtime textures](../public/ring).
- [Gameplay preview](../art/previews/ring-one.mp4) shows the first thrust dodged and the second parried, followed by three attacks. The recording uses timed inputs and the battle sound cues.

## Checks

With the local server running, use `node arena/check.mjs` for a winning run and a defeat followed by a retry. Use `node cinematic-check.mjs` for the opening through Ring I, `node opening-check.mjs` for unavailable audio and `node cinema/audio-check.mjs` for casting and combat sound. These checks use Playwright with Chrome. Run `npm run build` for a production build.

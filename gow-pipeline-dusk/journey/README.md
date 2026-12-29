# Chakravyuha · Abhimanyu’s last battle

[Play locally](http://127.0.0.1:5177/) · [Portable campaign](../offline/journey/Chakravyuha.html) · [The Vanguard on its own](http://127.0.0.1:5177/gow-pipeline-dusk/index.html?boss=4)

Run `npm run dev` in the project root. Open the address printed by Vite in a WebGL2 browser. **Enter the formation** goes straight to the chariot. **Prologue & battle** plays the opening first. **Continue** picks up the last checkpoint in this browser. The portable build uses its own save. Keep its whole folder together.

## In battle

| Move | Keyboard or mouse | Xbox · PlayStation |
| --- | --- | --- |
| Steer the chariot or move relative to the camera on foot | WASD or arrow keys | Left stick |
| Surge or focus on the road | Forward or back | Push or pull the left stick |
| Quick arrow or light strike | J or left click | RB · R1 |
| Heavy attack or draw | L or middle click | RT · R2 |
| Guard or deflect | K or right click | LB · L1 |
| Evade | Space | A · × |
| Choose a target | Q, scroll, or click the enemy | RS · R3, right stick flick, or D-pad left and right |
| Release the Sun | U | Y · △ |
| Finish or recover a weapon | E | B · ○ |
| Pause or resume | P or Escape | Menu · Options |

On a touch screen, play in landscape. Use the left pad to steer and the buttons on the right to fight. Tap an enemy to choose a target. Press the on-screen seal for timed actions. A second circle fills on a hold. When **Release** appears, lift your finger or let go of the indicated control.

- **On the chariot**, hold a heavy draw and release in the gold window. A quick shot after a deflection is much faster. Use focus to slow the field while stamina lasts. During the boarding struggle, catch the spear, then keep pushing until the inner ring fills.
- **On foot**, the surrounding ranks mark the edge of the fight. After two attacks, a red attack or a parry, the line regroups. Use that pause to move around a flank, recover stamina or counter. The final duelist finishes his combination before he gives ground.
- **With the sword**, close distance with a quick cut. J J L drives the shield forward. J L L rises into an overhead strike. Press K just before gold attacks reach you and answer with J or L. Dodge red attacks. A charging elephant can hit the soldiers as well.
- **After the sword breaks**, cover your face. Hold E to heave up a new weapon. An early release lets it slip. Pull again when ready. The wheel can catch three arrows, even under a red volley. A heavy blow spends the stored pressure on contact.
- **With the gada**, the weight carries past a miss. Dodge early to cancel a heavy wind-up. In the last duel, parry a combination to interrupt it or wait for the recovery after its last hit. Strike the raised haft to wear down the opponent’s balance.
- **If you fall**, choose **Restart checkpoint** or press R on the defeat screen. You can also restart from pause. The last stand has a story ending and a separate battle record.

Pause to adjust difficulty, automatic timed actions, camera motion, hints, subtitles, rumble, brightness, graphics and audio. M toggles sound. Select **Fast** if the camera stutters.

## Local checks

Run from the project root. The browser checks use Playwright with Chrome and a fresh profile. Start Vite first, or use a rebuilt portable copy. Set `URL` to override the default root and `OUT` for frames and traces.

| Command | Coverage |
| --- | --- |
| `npm run check:journey` | Campaign, saves, skips, successes and failures, mounted exchanges, animated contact, misses, interrupted strikes, footwork and weapon changes |
| `npm run check:journey:browser` | Live frame loop, keyboard input, timed holds and releases, every encounter, real save and final record |
| `npm run check:journey:devices` | Simulated touch and controller, simultaneous inputs, cancellation, disconnection, vibration events, audio decoding and menu navigation |
| `npm run check:vanguard` | Separate three-spearman fight |
| `npm run build:journey` | Pack the local campaign, lighting, audio and opening into `gow-pipeline-dusk/offline/journey/` |

The live keyboard run uses Warrior with automatic timed actions off. It can lose and retry. Device checks use the study clock to reach individual interactions. A simulated controller verifies the requests sent to the motors. Physical vibration and button mapping still depend on the controller, browser and operating system.

## Working on the campaign

[game.mjs](game.mjs) steps at 120 Hz. The elapsed clock keeps the prompts and camera moving during a hit. The combat clock governs stamina, the weapon path, target movement and damage. [story.mjs](story.mjs) defines seven rings and twenty encounters. [The film contract](CINEMATICS.md) describes how the opening and five later slots freeze gameplay, return control and support skipping. Missing film modules get short skippable cards.

[ride.mjs](ride.mjs), [royal.mjs](royal.mjs) and [raid.mjs](raid.mjs) drive mounted combat. [fight.mjs](fight.mjs), [contacts.mjs](contacts.mjs) and [duelist.mjs](duelist.mjs) resolve on-foot attacks. [company.mjs](company.mjs) samples the rigs used for both collision and presentation. [camera.mjs](camera.mjs) routes into shot-specific solvers. The mounted struggle uses the paired performance prepared by [fit-boarding.py](../native-rig/fit-boarding.py). Run the animation checks after changing contact frames.

The score, ambience, chariot, existing Hindi performances and combat sounds are local. [sound.mjs](sound.mjs) mixes them in Web Audio. [fit-sound.py](fit-sound.py) rebuilds the optional material effects in `public/journey/arms.mp3` and the matching [cue offsets](arms.mjs) using NumPy, SciPy, ffmpeg, the supplied Ryse Foley collection and the project recordings. Set `RYSE_SFX` to the folder containing `combat/`, `foleys/` and `arrow_impacts/` if it moved. Only a sound rebuild needs that folder.

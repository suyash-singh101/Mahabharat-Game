# Chakravyuha · Abhimanyu’s last battle

[Play the campaign](https://chakravyuha.suyashsingh.chatgpt.site/) · [Fight The Vanguard](https://chakravyuha.suyashsingh.chatgpt.site/vanguard) · [Local and offline setup](../../README.md#play-locally)

Run `npm run dev` in the project root. Open the address printed by Vite in a WebGL2 browser. **Enter the formation** plays the prologue while the battlefield loads. Skip with Enter, Space or the on-screen button. An early skip shows the remaining preparation stages before handing over control. **Continue** loads the last checkpoint in this browser. The portable build uses its own save. Keep its whole folder together.

Open `Chakravyuha.html` to start the portable game. The numbered `field-*.html` files are data chunks. During startup the player reads them in small batches, checks the lengths and retains the binary assets as local blob URLs. The temporary documents close before play. Rebuild or copy the entire folder when updating a portable version. The Vite site in `dist/` continues to use ordinary local asset files.

## In battle

| Move | Keyboard or mouse | Xbox · PlayStation |
| --- | --- | --- |
| Steer the chariot or move relative to the camera on foot | WASD or arrow keys | Left stick |
| Surge or focus on the road | Forward or back | Push or pull the left stick |
| Shoot from the chariot or strike on foot | Left click or J | RB · R1 |
| Heavy strike with sword or gada | Ctrl or L | RT · R2 |
| Tap to deflect or hold to guard | Right click or K | LB · L1 |
| Dodge | Space | B · ○ |
| Run on foot | Hold Shift | Hold B · ○ after dodging |
| Walk on foot | Hold left Alt | Tilt the left stick slightly |
| Lock onto the current target or return to automatic targeting | Middle click | Press the right stick · R3 |
| Switch targets | Scroll or Q | Flick the right stick or press D-pad left or right |
| Throw a nearby spear | F | LT · L2 |
| Release the Sun with sword or gada | U | Y · △ |
| Finish or recover a weapon | E | X · □ |
| Pause or resume | P or Escape | Menu · Options |

When **Finish** appears, left click, J or RB · R1 also finishes the exposed foe. With a full sun meter, hold Guard and tap Light. Use right click with left click, K with J or hold LB · L1 and tap RB · R1 to release Solar Arc.

Click an enemy to aim and attack. When locked on, scroll to switch targets. A gold diamond marks the lock until you release it or the target falls. A · × also dodges during combat. Space and A · × confirm menus and skip films.

On a touch screen, play in landscape. Use the left pad to steer and the buttons on the right to fight. Tap an enemy to choose a target. Press the on-screen seal for timed actions. A second circle fills on a hold. When **Release** appears, lift your finger or let go of the indicated control.

- **On the chariot**, tap the left mouse button to shoot. Hold it to draw and release at the gold flash to pierce a guard. Right click to deflect gold attacks and press Space to dodge red ones. After two quick shots, the bow loses power. Hold to draw, give the string a moment to settle or shoot straight after a deflection. A drawn shot or a counter breaks a raised shield. Use focus to slow the field while stamina lasts.
- **On foot**, fight inside the wheel tracks. The distant ranks are reserves. Watch the green bar and break off after a short combination. A fourth consecutive strike or a swing with little stamina leaves Abhimanyu off balance. An exhausted overhead swing with the gada takes longer to land and delays stamina recovery. A timely parry or close dodge gives him time to recover and strike back. The final duelist finishes his combination before he gives ground.
- **Beside a planted spear**, choose a target and press F or tap **Throw**. Abhimanyu pulls it free, throws it and returns to his sword or gada. Gravity shapes the flight after release. Enemies can step aside or intercept it. Each group fight starts with three spears.
- **With the sword**, tap J three times to link a cut, a return and a third strike. The first step changes with your distance to the enemy. J J L drives the shield forward. J L L rises into an overhead strike. Press K just before gold attacks reach you and answer with J or L for a shield counter. Dodge red attacks. A charging elephant can hit the soldiers as well.
- **After the sword breaks**, hold E to lift the chariot wheel. Hold right click to block three volleys. A dodge avoids damage but does not count as a block. Brace against the final barrage, then hold E to lift the gada. If your grip slips, hold E again.
- **With the gada**, the weight carries past a miss. Dodge early to cancel a heavy wind-up. In the last duel, parry a combination to interrupt it or wait for the recovery after its last hit. Striking the raised haft fills his balance gauge. Fill it to stagger him.
- **If you fall before the last duel**, choose **Restart checkpoint** or press R on the defeat screen. You can also restart from pause. In the final duel the wounds from the volleys keep draining Abhimanyu’s strength. A parry buys time. When his strength runs out, the story continues into his final blow and the battle record shows how long he held out. The separate boss trials remain winnable.

Pause to adjust difficulty, automatic timed actions, camera motion, hints, subtitles, rumble, brightness, graphics and audio. M toggles sound. Select **Fast** if the camera stutters.

## Rendering and timing

The web menu opens on a 1920 × 1080 frame from the Ultra title camera (`public/journey/title.webp`). [main.js](main.js) handles the menu, controls and films. Choosing a battle starts [prepare-field.mjs](prepare-field.mjs), which warms the renderer with a separate simulation. The live campaign clock stays still until the field is ready and the prologue has ended or been skipped. Returning to the menu uses the live camera. The portable build and `?capture` checks prepare the field before the menu.

The production build resolves media through a generated catalog. The browser fetches content-addressed parts of up to 8 MiB and reconstructs them in a local worker. The two hero rigs share an immutable data frame. Each loader receives its own model views so posing one rig cannot mutate the other. The pack keeps the visible source geometry, animation curves and texture resolution. WebP maps use lossless RGBA with [codec notices](../../public/journey/WebP-licenses.txt). The browser can decode large maps natively when every color channel matches the build checksum, including RGB behind transparent pixels. Otherwise the packaged decoder reads the same bytes. If the worker is blocked, the browser yields between batches of atlas and mesh data. Vite development and portable builds use the original file paths.

After Play, [the transfer queue](../delivery/transfer.mjs) fetches selected compressed files for the next loading stage at low priority. Each transfer belongs to one consumer. Decode begins when that scene builder needs the file. Interrupted reads can retry twice. A missing file or a decode error does not restart the download.

[Camera B](../akasha/combat-framing.mjs) follows the wind-up, the turn of the sword and the incoming attack. Each camera checks the available space before closing in. The motion setting suppresses the added orbit, tilt and impact shake. The [standing water level](../akasha/bed.mjs) feeds both the ground shader and the splash samples under each foot.

Balanced targets 45 FPS and can run faster. At 16:9 the output reaches 1920 × 1080. The scene starts at 1520 × 855 on that display and adapts to sustained changes in frame time. Temporal reconstruction uses motion from the camera, the hero’s head and the visible combatants. The interface stays at display resolution. Fast and Ultra keep their fixed resolution profiles.

Continue and Restart checkpoint keep combat at the saved time while the actors settle, their clothing is simulated and WebGL finishes the first image. Keyboard, touch and controller input become active together.

After a long cinematic, the game warms the next camera behind the final black frame. It polls WebGL fences asynchronously and stops starting optional preview shots after 1.65 seconds. The polling limit for the entire handoff is 2.75 seconds. A ready GPU returns sooner and players can skip immediately.

The facial blend uses WebAssembly SIMD when available, with the same double-precision accumulation order as the JavaScript path. Normal builds use the bundled module. After editing `work/face-lab/runtime/skin-kernel.c`, regenerate it from the repository root with `node gow-pipeline-dusk/work/face-lab/runtime/build-skin-kernel.mjs` and Zig 0.14.1 on the path or in `ZIG`.

The campaign and standalone fights use [the same timing code](../akasha/pacing.mjs). The simulation runs at 120 Hz. Small timestamp errors carry into the next frame. A late frame advances multiple ticks so input, animation and combat stay aligned.

[The chariot rig](../akasha/axle.mjs) carries the original hull and wheel pivots. All teams use the same procedural carvings, so the browser can skip the source chariot model and its unused textures. Each camera can cull rigid carvings independently.

After upload, [rest-streams.mjs](../akasha/rest-streams.mjs) stores large fixed armour, hair and index arrays in lossless meshoptimizer blocks. It preserves exact index order, restores bytes on demand and keeps subsequent writes. The block size limits temporary memory during loading.

On upload, the renderer can release private CPU copies of static morph atlases, detail indices, atmospheric volumes and formation data. Positions and maps for distant ranks retain their offsets in the compressed files. Each formation is decoded once per recovery, including when using an offline copy of the campaign. WebGL recovery rebuilds them from source data retained in the tab. Animated position, stress and light updates upload the changed ranges. An unchanged range remains resident on the GPU.

During loading, the renderer draws the close-up faces, splash tracks and sun reflections into offscreen buffers. On Balanced, the hero's muscle simulation stays in sync during camera turns. The renderer updates the detailed skin surface once the face is visible again. This avoids restarting the solver in the middle of a parry.

All six horses start from one sculpt. The loader prepares it in stages so the browser can handle input and paint frames between batches. Each has a separate skeleton, including the eyelids, ears and nostrils. Matching manes on the two teams share strand geometry. Each coat has its own colours. The horses share a texture of signed 16-bit muscle corrections. Each horse sends its own stride phase and weight to the vertex shader. Colour, depth and motion passes use the same deformation before skinning. The motion pass retains the phase of the last displayed frame. The original CPU implementation remains available for the hoof contact tests.

[The pose pass](../akasha/pose-volume.mjs) keeps the full hierarchy for attachments, foot placement and contact. For large rigs it flattens only the joint transforms referenced by a nonzero skin weight, including hidden clothing. A new mesh or a change to its weight or index buffer restores the full palette. The shadow, reflection, motion and colour passes share one update.

The motion pass draws each fighter with the same triangles used in the main image. This keeps the velocity samples on moving armour. The temporal filter rejects old colour when a moving figure uncovers the background. Footsteps disturb the reflected light in the pools and seed spray from the same contact. Balanced traces reflections in screen space. Ultra also renders the reflected view.

On foot, Balanced and Fast keep the entire closing shield line, the two front rows of the first two turns and the front row of the next two. Beyond that, banners, elephants and arrow volleys remain visible above the dust. The separate flanks keep the nearest bank, two rows of the second bank and all their archers. Vanguard and Boss Fights use this same selection in Auto. The renderer filters these fixed lists by camera view each frame. Mounted views, Ultra, Native and photo mode retain all rows. The [front rank](ranks.mjs) packs separate lists for the camera and the sun so a soldier behind the camera can still cast a visible shadow.

A guard who has fallen out of combat continues his animation at the displayed frame time. His first 240 ms and all active weapon contacts retain the 120 Hz sampling path. Once the fall reaches full weight, the ground solver reuses its joint corrections while the supporting bones and ground are unchanged. Dropped weapons continue to move independently. The [fallen guards](fallen-file.mjs) can leave the field after a sustained turn away. Ultra retains them for reflections. The cut before the final duel clears the previous formation on both normal playback and skip.

The loader prepares the distant army’s shadows and the fog, fire, smoke and arrow shaders in small batches. The crowd geometry keeps its authored 16-bit float values in browsers with native half-float arrays. Older browsers expand the same data into 32-bit floats.

Character indices and common terrain detail levels reach the GPU before combat. A separate simulation draws an arrow in flight and the spear pickup with the gameplay cameras. The game repeats these draws behind the final black frame of the gate and wreck films to prepare the incoming view. These draws never dispatch live input, sound or saves.

Between frames the game can read ahead through the hero’s skin data and that of the opponent in focus. Browsers without idle callbacks use a short timer with a smaller budget. This work never changes a pose. The road renderer alternates two index buffers for each moving terrain cut and skips tiles whose boundaries are unchanged.

During the final five seconds of a film, browsers with idle callbacks can read ahead through the upcoming actors’ animation and face data. At the fade to black the game releases the film, draws the incoming field and checks the first refreshes and GPU completion before resuming play. It spends up to 220 ms checking for three consecutive refreshes within the 45 FPS budget. The combat clock stays stopped during this preparation. Skipping a movie still returns control immediately.

The [army loader](../delivery/formations.mjs) can release uploaded formation data while retaining a local copy of the compressed sources for context recovery. The [arrow renderer](../akasha/flight-sectors.mjs) groups adjacent flights and keeps their original draw order. Its culling bounds include the arc, wind and arrow length. The renderer skips arrows between flights, keeping any that could enter the camera during the next 160 ms. Timing uses the same release clock and period as the shader.

## Local checks

Run from the project root. The browser checks use Playwright with Chrome and a fresh profile. Start Vite first, or use a rebuilt portable copy. Set `URL` to override the default root and `OUT` for frames and traces.

| Command | Coverage |
| --- | --- |
| `npm run check:journey:delivery` | Check the model, rig data, reversible predictors and two successive restorations of both formations. |
| `npm run check:journey:graphics` | Lose and restore WebGL twice with the network and HTTP cache disabled. Check stable health, scene, time and a rendered image. |
| `npm run check:journey:entries` | Open the production fight pages and legacy Vanguard link. Check the fight index, detect unpacked model requests and run 120 frames per route. |
| `INTERRUPT_MEDIA=1 npm run check:journey:loading` | Simulate transient network failures for a queued asset, a texture, the sky and the texture decoder on a production build. |
| `npm run check:journey:loading` | Measure the web menu and verify an immediate skip. Use `FULL=1` to play the prologue while the field loads and time the handoff to the first charge. Both runs check for early model downloads and file sizes exposed in progress text. |
| `npm run check:journey` | Frame timing, adaptive resolution, campaign, saves, skips, successes and failures, mounted exchanges, animated contact, misses, interrupted strikes, footwork, weapon changes, repeated attacks, the final stand and obstacle clearance |
| `npm run check:journey:browser` | Live frame loop, keyboard input, timed holds and releases, every encounter, real save and final record. Set `OUT` to retain a trace, including the preceding simulation and rendering times for intervals over 40 ms. For this test, `MIN_FPS` checks each encounter’s average, `MIN_ROLLING_FPS` checks each complete 45-frame window and `MAX_MS` checks every recorded gameplay interval. Use `FULL=1` to let all films play out. The report also isolates the Crossfire approach from 2.95 to 3.80 seconds. |
| `node gow-pipeline-dusk/akasha/team-check.mjs` | Compare the stage horses with the offline sculpt, check independent bone poses and measure hoof slip and ground contact. |
| `npm run check:journey:portable` | Check local chunk decoding, split models, byte identity, cleanup and retry after a damaged chunk in an offline browser. |
| `npm run check:journey:frames` | Replay the Vanguard spear and parry, Crossfire dodge and volley, Bull entrance, final weapon lock and overlapping falls in the charge lane in Chrome at 1080p. Check for in-combat shader compilation, mesh and water uploads and face solver restarts. Exercise pause, skip and the first attack with a delayed GPU fence. Set `MAX_MS` to enforce a local maximum in the measured windows. |
| `npm run check:journey:devices` | Mouse, keyboard, simulated touch and controller, simultaneous inputs, cancellation, disconnection, vibration events, audio decoding, menu navigation and battle record layout |
| `npm run check:vanguard` | Separate three-spearman fight |
| `npm run build:journey` | Pack the local campaign, lighting, audio and opening into `gow-pipeline-dusk/offline/journey/` |

The spike check reports each encounter's average FPS, the slowest rolling 45 frames, and the worst interval. Set `MIN_FPS=45` to enforce the rolling target on a reference machine. Use `MAX_MS=40` to flag isolated stalls during the measured combat windows. The browser reports the display cadence. At 60 Hz a missed refresh takes about 33.3 ms.

The live keyboard run uses Warrior with automatic timed actions off. It can lose and retry. It normally skips the opening, Order and Silence to test skipping. Run `FULL=1 npm run check:journey:browser` to watch all nine films play through during one campaign. The test checks how each film ended. Device checks use the study clock to reach individual interactions. A simulated controller verifies the requests sent to the motors. Physical vibration and button mapping still depend on the controller, browser and operating system.

For a 1080p production test, start Vite preview after the build and run the following from the root.

```sh
export URL=http://127.0.0.1:4291/
WIDTH=1920 FULL=1 MIN_FPS=45 MIN_ROLLING_FPS=45 MAX_MS=40 OUT=.render/pacing npm run check:journey:browser
```

In the campaign test, `MIN_FPS` checks the average per encounter and `MIN_ROLLING_FPS` checks its slowest 45 consecutive gameplay frames. `MAX_MS` checks individual intervals. The test writes the full trace even when one of these checks fails. Inspect the preceding frame’s simulation, character, portrait and rendering times in `stalls` to locate expensive work.

## Working on the campaign

[game.mjs](game.mjs) steps at 120 Hz. The elapsed clock keeps the prompts and camera moving during a hit. The combat clock governs stamina, the weapon path, target movement and damage. [story.mjs](story.mjs) defines seven rings and 16 encounters. [The film contract](CINEMATICS.md) describes how the nine film segments freeze gameplay, return control and support skipping. Missing film modules get short skippable cards.

[ride.mjs](ride.mjs), [royal.mjs](royal.mjs) and [raid.mjs](raid.mjs) drive mounted combat. [fight.mjs](fight.mjs), [contacts.mjs](contacts.mjs) and [duelist.mjs](duelist.mjs) resolve on-foot attacks. [company.mjs](company.mjs) samples the rigs used for both collision and presentation. [camera.mjs](camera.mjs) routes into shot-specific solvers. [spears.mjs](spears.mjs) handles pickup, release, flight and contact. Run the animation checks after changing contact frames.

The local 30 Hz motion banks ship with the game. [fit-motion.py](../native-rig/fit-motion.py) selects the second chop from `attAxeFlurryChop` (0017), the sweep from `csHaymakerAxeCleave` (0047) and the rising stroke from `attBOOHeavy01a` (0506). [heavy.mjs](heavy.mjs) fits the hands to the gada, keeps the feet planted and matches the contact frame to each move. [fit-ryse.py](../native-rig/fit-ryse.py) retargets the forward pilum throw (5356). The hand releases the spear at frame 21. The original animation libraries are needed only to rebuild those banks.

The [chariot wheel pickup](wheel-lift.mjs) adapts the leg drive in [Rob Orlando’s tire demonstration](https://www.youtube.com/watch?v=aEL9f81F8Do&t=89s) and the [two pulls measured by Keogh and colleagues](https://pubmed.ncbi.nlm.nih.gov/20386131/). Holding E rocks the wheel on its hub until the far rim touches down. Abhimanyu looks down at the spokes and raises his hips and shoulders together. The distance from each shoulder to its grip limits how high he can rise while keeping his elbows slightly bent. As the wheel passes his knees, he straightens his legs and folds his elbows to bring it upright. His knees bend again to absorb the catch before he turns to block the first arrow.

The [gada pickup](gada-lift.mjs) adapts the two-handed lift in [Josh Wood’s steel mace demonstration](https://www.youtube.com/watch?v=9B2ZfpsB2Lc&t=67s). Holding E raises the pommel while the head stays planted. Completing the hold starts the leg drive. The forward hand slides back along the shaft as the head swings up into guard.

When Solar Arc reaches several opponents, the camera pulls up and holds its heading through the swing. Defeating a flanking guard can still change the target. The lens follows the survivor when the swing ends or the player dodges out. An isolated duel keeps the tighter framing.

[Blade contact](blade-clash.mjs) tests the moving edges during a timed guard. [The gada lock](clasp.mjs) solves the two grips against a common moving contact and lets one haft give way under pressure. Motion references include [rear-foot drive and shoulder acceleration in measured kendo strikes](https://www.jstage.jst.go.jp/article/ijshs/15/0/15_201611/_article/-char/en), [leverage in a sword bind](https://www.hema101.com/post/sword-and-buckler-102-i33-part-8-binds) and [impact and rebound in measured hammer strokes](https://www.frontiersin.org/journals/computational-neuroscience/articles/10.3389/fncom.2017.00045/full). The game uses its own timing and contact poses.

The score, ambience, chariot, existing Hindi performances and combat sounds are local. [sound.mjs](sound.mjs) mixes them in Web Audio. [fit-sound.py](fit-sound.py) rebuilds the optional material effects in `public/journey/arms.mp3` and the matching [cue offsets](arms.mjs) using NumPy, SciPy, ffmpeg, the supplied Ryse Foley collection and the project recordings. Set `RYSE_SFX` to the folder containing `combat/`, `foleys/` and `arrow_impacts/` if it moved. Only a sound rebuild needs that folder.

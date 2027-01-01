# Chakravyuha · Kurukshetra at dusk

[Play Abhimanyu’s campaign](https://chakravyuha.suyashsingh.chatgpt.site/) · [Campaign controls and tests](journey/README.md) · [Local setup](../README.md#play-locally)

This is the active game source. See the [project handoff](../README.md) for the current state and launch commands. The arena below runs independently of the campaign.

[Play The Vanguard](https://chakravyuha.suyashsingh.chatgpt.site/vanguard) · [Play the three boss fights](https://chakravyuha.suyashsingh.chatgpt.site/bosses) · [Controls and combos](#sword-and-shield) · [Rigs and frame times](native-rig/README.md)

Press **4** at the challenge screen to fight three spearmen together. All four fights use the same controls and Abhimanyu rig. Left click or tap **J** for a light strike. Press **Ctrl** or **L** for a heavy strike. Press again as the hit lands to keep attacking. Holding either button gives one strike. The film and spear drill keep their original actors.

The Vanguard soldiers wear their Kaurava armour and retain their Indian faces on three independently animated Einherjar bodies. Watch the second spearman lower his shoulder at the first deflection, then watch the captain lose his shield.

With the local assets installed, run `npm run build:bosses` from the project root to generate the offline arena and viewer.

Open `offline/Bosses.html` directly in Chrome with WebGL2 enabled. Keep the files under `offline/` together. The viewer and fights run without a server or network connection. Use `npm run vanguard` to play the current arena from source.

## Sword and shield

Press **B** in the viewer to enter or leave the fights. Pick a challenger with **1**, **2** or **3**, or choose **4** for the spear line. Press Enter to begin. After a win, Enter advances to the next challenger. The moves panel pauses combat and lets you restart or disable camera shake.

| Opponent | What to watch for |
| --- | --- |
| [The Vanguard](native-rig/README.md) | Chain light cuts into a shield ram and deflect the next soldier’s spear. Dodge a red thrust. |
| [Spear Captain](captures/Bosses/Spear-Captain.jpg) | Open with **J J L** to splinter his sun shield. After the break, wait for the gold flash on the delayed thrust. |
| [Vajra Guard](captures/Bosses/Vajra-Guard.jpg) | Dodge the ground slam. The long red lane marks the elephant's path. Tap dodge without steering to slip across the lane, then counter. |
| [Kritavarma](captures/Bosses/Kritavarma.jpg) | Deflect a single shot, then use a light or heavy counter to run in. Move out of the volley circle and evade the split shot. |

| Input | Action |
| --- | --- |
| WASD or arrow keys | Move relative to the camera while facing your opponent. Hold a direction to aim a dodge. |
| J or left click | Light cut. Tap again near contact for a return cut. |
| Ctrl or L | Heavy cleave. Heavy attacks and dodges cost stamina. |
| J J J | Thrust. Wait about a third of a second after the second hit before the last J for a low feint. |
| J J L | Shield ram. Break the Captain's guard with one clean string. |
| J L J or J L L | Rising cut into pursuit or an overhead blow. |
| Right click or K | Tap at the gold flash to deflect. Hold to block at a stamina cost. Follow a deflect with J or L. |
| Space | Dodge when the red prompt appears. Add a direction to steer. |
| Shift | Hold while moving to run. |
| Left Alt | Hold while moving to walk. |
| Middle click | Lock on or release the lock in The Vanguard. Scroll or press Q to switch spearmen. |
| U | Spend the full sun meter on Solar Arc. Vary strikes and time defenses to fill it. |
| E | Finish a weakened opponent when the opening appears. |
| P or Escape | Pause, review moves, switch camera shake, restart or exit. |
| R, M, F | Reset a completed round, toggle sound, toggle fullscreen. |

When **Finish** appears, left click, J or RB/R1 also finishes the exposed foe. With a full meter, hold Guard and tap Light. Use right click with left click, K with J or hold LB/L1 and tap RB/R1 for Solar Arc.

On a controller, move with the left stick. Use RB/R1 to strike, RT/R2 for heavy, LB/L1 to deflect or guard and B/Circle to dodge or run. X/Square finishes a vulnerable opponent and Y/Triangle releases Solar Arc. In The Vanguard, press the right stick to lock on and flick it sideways to change opponents.

Touch controls support simultaneous movement and attacks. The number at the bottom counts consecutive hits. The line beneath it shows how long the chain can continue. The thin bars under the health meters show stamina on the left and enemy guard on the right.

## Combat implementation and checks

All three bosses face the same [Abhimanyu](assets/Abhimanyu-Grip.glb) with his Regalia armour, original face, skinned hands and 1,458-joint Kratos rig. The [animation player](boss-hero.mjs) samples the local Kratos clips directly. The sword and shield stay on the right and left wrists. Try **J L L** for the rising edge and overhead blow, or **K** at a gold flash followed by **J** to see the deflect and counter.

The [combat simulation](boss-bout.mjs) runs at 120 Hz. [Strike timing](boss-strides.mjs) selects sections of each animation and uses the horizontal movement of `ZeroJoint` once. The opponent, ring boundary and input timing determine how much ground Abhimanyu can cover. The original full combo and heavy clips cover 4.92 m and 3.44 m respectively. The [contact solver](boss-contact.mjs) aims from the upper arm and uses the actual blade triangles and raised lotus. Sparks, light and shield fragments keep moving through the hit pause.

The opponents retain their [battlefield armour](champions.mjs), [weapon grips](grip.mjs) and [breakable shield](boss-splinters.mjs). The film and spear drill use their original animation player. After updating the shared rig, run `python boss-bank.py` from `gow-pipeline-dusk` in the [rig build environment](native-rig/README.md) to refresh the twelve additional action windows. The packed data includes the shared finger poses and root samples. Normal play and HTML rebuilds use the packed data directly.

[Browser playthrough checks](captures/Bosses/checks.json) · [Replay event log](captures/Bosses/replay.json) · [Shield break](captures/Bosses/Break.jpg) · [Elephant charge](captures/Bosses/Charge.jpg) · [High volley](captures/Bosses/Rain.jpg)

Run these commands from the repository root with the project's installed Node dependencies.

| Command | Result |
| --- | --- |
| `npm run dev` | Open The Vanguard directly at `/gow-pipeline-dusk/index.html?boss=4`. |
| `npm run check:vanguard` | Test the current three-soldier fight and light and heavy attack timings. |
| `npm run bosses` | Start Vite at the boss selection. Use `/gow-pipeline-dusk/index.html?boss=3` to open the archer directly. |
| `npm run build:bosses` | Rebuild the portable HTML and media folder. |
| `npm run check:bosses` | Check deformed grips, bounded particles, combo logic and posed targets at 30, 45, 60, 90, 120 and 144 Hz. |
| `npm run check:bosses:browser` | Rebuild and exercise all three fights offline in Chrome with Playwright. Includes touch emulation, pause, loss, retry and returning to the film. |
| `npm run export:bosses` | Render three encounters and their local sound cues in 1080p and 720p at 60 fps. Requires Chrome and FFmpeg. |
| `npm run build` | Build the full site including the main menu and battlefield. |

The gameplay capture uses scripted key presses and a fixed frame clock. The browser check measures real-time playback separately. The contact checks compare posed points on the loaded models. They do not measure the precision of the rendered pixels.

## Inspect the changes

[Drag the divider across 20 matched views](captures/Compare.html) or [open the three-view sheet](captures/Comparison.jpg). In the comparison, use the view selector or the bracket keys. Press Home or End with the image focused to see a full frame. This review uses the two [before](work/Before/frames.json) and [after](work/After/frames.json) image directories. The old and new versions used the same timestamp, world-space camera, target, vertical field of view, resolution and temporal accumulation count. The [camera list](survey.mjs) also contains the separate Vista moves.

The 16.5-second comparison uses the previous combat film and the new Film capture. The line sweeps from old to new and back. Both renders use the original 14 cuts and 990 ticks at 60 Hz. Vista uses eight new wide and low-angle shots. All footage comes from the real WebGL scene. The audio is the existing local effects mix.

## Controls

| Key or gesture | Action |
| --- | --- |
| 5 | Vista, the opening view |
| 1, 2, 3, 4 | Film, Field, Tactical, Orbit |
| Drag or scroll | Orbit or zoom |
| Space, R, S | Pause or resume, replay, change speed |
| Timeline or arrow keys | Scrub or step a frame |
| H, F, M | Toggle controls, fullscreen, sound |
| N | Switch between Auto and native pixel resolution |
| D | Play the one-on-one spear drill |
| A, J | Parry the thrust, then counter during the opening |
| P, R, Escape in the drill | Pause, retry a finished bout, return to the previous view |

The drill also has on-screen controls. Three counters win, three missed parries lose. [Viewer and contact checks](captures/viewer-check.json) · [Win, loss, retry and exit checks](captures/duel-check.json) · [Comparison checks](captures/comparison-check.json) · [Video checks](captures/video-check.json).

## Lighting and environment

- **Sky and dust.** Two cloud layers drift across a fixed low sun. The cloud lighting was integrated locally through 64 density slices. A 128 × 72 × 48 scattering volume uses shadow visibility and wind-driven density to separate the ranks. [Sky rebuild](sky-notes.md)
- **Light and contact.** The bright disc and shadow caster share one direction. A 2048² shadow map concentrates detail on the fighting space with softening over distance. Filtered reflections come from the sky and ground. The background receives a cooler fill, while backlit hair, worn metal and fabric respond to the low sun. The fog composite estimates small contact shadows from depth before temporal antialiasing.
- **Terrain.** Sand, clay, gravel, dry grass, straw, chips, compacted ruts and root shading vary across the field. A 10 mm adjustment seats Abhimanyu’s planted boots 2–4 mm into the base plane at sampled poses. The soil probe excludes shader displacement. Both timed spear contacts tested within 1 mm. [Ground details](work/soil/README.md) · [Sole measurements](work/soil/after-contact.json)
- **Depth and movement.** Three ridgelines, 45 trees and low scrub break up the horizon. Broken rails, burnt debris, sparks and low smoke occupy the flanks. The pennants fold in the prevailing wind, with the same displacement in the shadow pass. The rear formations have varied spacing, stance, tint and height. Rough hide and ground dust soften the charging elephant’s highlights.
- **Assets.** [soil-pack.mjs](soil-pack.mjs) packs Ryse sand with Ragnarök mud and gravel. [field-assets.mjs](field-assets.mjs) prepares local Ragnarök ash piles and broken planks alongside Ryse foliage, smoke and dust textures. The existing character rigs, animations and audio remain local. The copied `assets/First-Ring.blend` is the earlier staging project. The new environment and lighting live in the WebGL source.

## Earlier viewer performance

Chrome 159.0.8154.113, Apple M5 Pro, ANGLE Metal, WebGL2. Each foreground run had 150 warm-up frames followed by a continuous real-time test with audio and controls on. The first and last pixels were read back to check completion. Frame intervals come from requestAnimationFrame. The exports run separately and do not measure performance.

| Run | Drawing buffer | Frames | Average FPS | 99th percentile | Frames over 20 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| [Vista, Auto at 1440p](captures/vista-fps.json) | 2048 × 1152 | 1,980 | 60.00 | 16.8 ms | 0 |
| [Film, Auto at 1440p](captures/auto-fps.json) | 2048 × 1152 | 990 | 60.00 | 16.8 ms | 0 |
| [Duel, native](captures/duel-fps.json) | 1920 × 1080 | 990 | 60.00 | 16.8 ms | 0 |
| [Film, native](captures/film-fps.json) | 1920 × 1080 | 990 | 60.00 | 16.8 ms | 0 |
| [Film, native first run](captures/film-1440-first-fps.json) | 2560 × 1440 | 990 | 59.94 | 16.8 ms | 1 at 33.4 ms |
| [Film, native repeat](captures/film-fps.json) | 2560 × 1440 | 990 | 60.00 | 16.8 ms | 0 |

Auto targets 45 FPS and limits the output to 2048 × 1152 at 16:9. The renderer adjusts the scene resolution under sustained load and reconstructs the image at the output resolution. Native renders the device pixel count, which can exceed the display’s logical resolution. The final viewer prepares the reverse and east-facing views behind the loading screen. It draws the opaque front rank before the ground to avoid shading hidden terrain. Before those changes the first east-facing cut had a 133 ms stall and native 1440p Film averaged 58.8 FPS. [Earlier timings](work/first-timing/)

These measurements predate the playable boss encounters and apply to the local test machine. Clouds drift through a precomputed light field with a fixed sun. Reflections sample a sky and ground capture made at startup. Moving actors do not reflect in other actors. The far soldiers and elephant crews still use repeated geometry, and deep zoom reveals the foliage cards.

## Rebuild locally

Run from this directory with the parent project’s installed Node dependencies. The packed source assets and sky maps already exist. To regenerate environment inputs from the two sibling asset libraries, run `node field-assets.mjs`, `node soil-pack.mjs` and the optional [cloud bake](sky-notes.md). The packing scripts use ImageMagick and the existing canvas dependency. Video export requires FFmpeg and the installed Chrome browser.

```sh
node offline.mjs
export OFFLINE=1
node validate.mjs
node duel-check.mjs
W=1920 node stills.mjs
node comparison.mjs
node compare-check.mjs
MODE=Vista node film.mjs
node film.mjs
node wipe.mjs
node verify-reel.mjs
```

The comparison commands reuse the original stills in `work/Before/` and the movie in `sources/combat/`. To re-render those original stills, use `OLD=1 W=1920 node stills.mjs`. Only this optional step opens the archived Combat viewer. Set `BEFORE_VIEWER` to its offline `Preview.html` if the archive moves. Run the timing suite one command at a time, with no simultaneous recording.

```sh
NATIVE=1 SIZES=1440 OUT=captures/film-1440-first-fps.json node sustained.mjs
NATIVE=1 SIZES=1080,1440 OUT=captures/film-fps.json node sustained.mjs
NATIVE=1 MODE=Duel OUT=captures/duel-fps.json node sustained.mjs
SIZES=1440 MODE=Film OUT=captures/auto-fps.json node sustained.mjs
SIZES=1440 MODE=Vista FRAMES=1980 OUT=captures/vista-fps.json node sustained.mjs
```


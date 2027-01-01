# The Vanguard · Three spearmen at Kurukshetra

[Play offline](../offline/Bosses.html#4) · [Enemy comparison in 1080p60](../captures/Vanguard-Formation/Before-After-60.mp4) · [720p60](../captures/Vanguard-Formation/Before-After-720p60.mp4) · [Abhimanyu GLB](../assets/Abhimanyu-Grip.glb) · [Packed Blender project](../assets/Abhimanyu-Grip.blend)

Open **Boss fights** in the existing Dusk build and press **4** on the selection screen. With Vite running, the direct route is `/gow-pipeline-dusk/index.html?boss=4`. For offline play, keep all files in `offline/` together and open `Bosses.html` in Chrome.

## The three spearmen

Each soldier has his own copy of the [Einherjar body and rig](../assets/Enemies/Vanguard-Einherjar.glb). The [source check](../captures/Vanguard/formation.json) verifies all 1,200 joints, the original inverse bind matrices, the four body meshes' skin weights and 307,958 transform samples. The asset contains 20 complete body clips and two hand poses. Only the channels authored in each clip are animated. The four body meshes share one set of GPU joint matrices per soldier.

At load time the [wardrobe code](formation.mjs) attaches the Indian faces, tilaks, helmets, brass armour, skirts and greaves to the new skeletons. The undercoat is fitted beneath the chest armour. The spear and breakable dhal follow the hands. The standalone GLB supplies the body and animations. Open the game to see the assembled characters.

The supplied complete attack clips had no dedicated spear thrust. The [animation code](legion.mjs) uses Einherjar dagger stab 0137, heavy stab 0144, quick mace strike 0127 and underhand swing 0130. It adjusts the wrist, shaft travel and attack timing to reach the player or shield. The encounter controls horizontal travel, including a longer step for the player's rising strike to follow the new recoil. When a soldier falls, his spear leaves his hand and settles on the ground.

The [original fight](../captures/Vanguard-Formation/Before/Vanguard.mp4) used 16-joint spearmen with motion adapted from Kratos. The comparison replays identical button presses at the same speed with the same camera settings. Target tracking follows each fight. The second guard and captain attack in the replay. To see the first guard's attack, let him approach without striking.

## Manual attacks

**J** or left click makes one light cut. **L** or Ctrl makes one heavy cleave. On touch, use **Light** and **Heavy**. Holding either button gives one strike. Tap again as the weapon lands to choose the next move. Waiting more than 0.56 seconds of combat time after contact resets the sequence.

| Presses | Result |
| --- | --- |
| J J J | Three linked cuts. Start close for the shorter combination or step in from outside guard for a wider arc. |
| J J L | Cut, return cut, shield ram. |
| J L | Opening cut into a rising strike. |
| L J or L L | Cleave into pursuit or a heavy overhead blow. |
| K then J or L | Deflect on the gold flash, then drive the shield forward with a light or heavy counter. |

Use **WASD** to move and **Space** to dodge a red thrust. Hold **Shift** to run. Right click or press **K** to deflect, then hold to guard. Middle click locks the target. Scroll or press **Q** to change opponents. Guard and dodge can replace a queued attack. **U** spends the full sun meter on one sweep. **E** finishes one exposed opponent. Press **P** to open the [moves panel](../captures/Vanguard/Controls.jpg). [Touch controls](../captures/Vanguard/Touch.jpg) use the same actions.

## Sword and shield timing

[The shared move table](sword-forms.mjs) controls the campaign, Vanguard trial and individual duels. The opening distance selects the Ryse take. A buffered follow-up uses the matching return and third strike even when the first enemy recoils. The simulation samples the original joints and pelvis at fractional frames. A late follow-up blends from the current recovery pose.

| Opening | Local source clips | Source frames per second |
| --- | --- | --- |
| Advancing | 5922, 5379, 5391 | 28 |
| Inside 2.38 metres or following a shield counter | 5775, 5766, 5767 | 29 |
| Shield deflection and counter | 0053, 0054 from the fitted GoW rig | 30 with a timed lift |

The incoming strike determines when the shield must reach its contact pose. An incoming low sword thrust first meets the low brace. Crossing sword cuts can still meet edge to edge. The counter uses the centre of the shield for collision and leaves the sword trail off.

Run `python3 native-rig/fit-ryse.py` from `gow-pipeline-dusk` to regenerate the fitted tracks from the supplied local library. The generated module ships in the game bundle. From the repo root, `npm run check:journey` exercises both openings with the actual enemy and player rigs.

## Earlier sword pacing comparison

[Watch at 1080p60](../captures/Vanguard-Pace/Vanguard.mp4) · [Watch at 720p60](../captures/Vanguard-Pace/Vanguard-720p.mp4) · [Follow the contact log](../captures/Vanguard-Pace/Vanguard/replay.json)

## Earlier heavy attack timing

[Compare heavy attacks at 60 FPS](../captures/Vanguard-Heavy/Before-After-60.mp4) · [Before events](../captures/Vanguard-Heavy/Before/inputs.json) · [After events](../captures/Vanguard-Heavy/After/inputs.json)

This earlier comparison used the original 30 source frames per second for the cleave and overhead wind-ups. From the starting position the first hit landed in **0.52 s**, up from 0.39 s. Tapping **L** again 0.60 s after the first press put the second hit at **1.25 s**, up from 1.06 s.

Light strikes, damage, stamina costs, hitstop and the three individual duels retain their previous settings. The finisher prompt appears when damage lands.

## Earlier manual controls comparison

[Compare at 1080p60](../captures/Vanguard-Inputs/Before-After-60.mp4) · [Compare at 720p60](../captures/Vanguard-Inputs/Before-After-720p60.mp4) · [Previous fight](../captures/Vanguard-Inputs/Before/Vanguard.mp4)

These two recordings predate the heavier cleave. They use the same starting positions, camera settings and eight key presses. Each example resets the encounter. The counters distinguish swings from contacts. Sound follows the revised side.

| Time | Inputs | Automatic attacks | Manual attacks |
| --- | --- | --- | --- |
| 0.00 s | J | Three automatic swings | One cut |
| 4.55 s | L | Misses the first soldier | Cleave connects |
| 6.95 s | J J J | Continues the automatic sequence | Three strikes ending in a thrust |
| 9.85 s | J J L | Heavy interrupts the first cut | Three strikes ending in a shield ram |

The Vanguard shares the duels' [move choices](../boss-moves.mjs), [animation sampling](../boss-strides.mjs) and [animation player](../boss-hero.mjs). Its [group combat code](vanguard.mjs) tracks each weapon pass separately. The same swing can hit two soldiers once each with one impact pause. The shield ram uses the raised lotus for contact. A finisher only damages its target.

[Before inputs and contacts](../captures/Vanguard-Inputs/Before/inputs.json) · [After inputs and contacts](../captures/Vanguard-Inputs/After/inputs.json) · [Earlier hitstop comparison](../captures/Vanguard-Timing/Before-After-60.mp4)

## Character and weapons

All four combat choices share the face and armour from the approved version and the original 1,458-joint body rig. The film and drill keep their original casts. The [armour source](../sources/Abhimanyu-Regalia.glb) lives with Dusk. The original model comparison is in the [project archive](../../README.md#archive). This pass used local files and zero Tencent credits.

[See the sword hand](../captures/Vanguard/Sword.jpg) · [Inside the shield](../captures/Vanguard/Shield.jpg) · [Heavy cut](../captures/Vanguard/Grip-Heavy.jpg)

The glove mesh retains the donor hand weights. The fingers curl around a wrapped hilt and the shield's inner bar. The right and left hands use weapon poses 0566 and 0558 with a small amount of fist poses 0561 and 0553. Wrist speed controls grip pressure. All four of these clips, the body clips and the boss attack windows come from the supplied Kratos bank. No Marius motion is used for Abhimanyu in these fights.

The [rig check](../captures/Vanguard/verification.json) compares Abhimanyu's 20 actions against the source, checks the 36 finger channels separately, and samples blade clearance. The [Blender check](../captures/Vanguard/blender.json) covers the editable asset. The game handles pose transitions, steering, hit pauses and limits on root travel. The Vanguard samples 13 points along the curved blade at 120 Hz and checks the swept path against the moving opponents.

## Earlier enemy rig comparison and performance

The recordings and measurements below predate the 25% speed reduction. The current [input replay](pilot.mjs) shifts the guard and dodge taps to follow the later attacks.

Open the [local replay](../captures/Vanguard-Formation/index.html) for frame stepping, slow motion and full-size views of either recording. The markers keep the video clock fixed between views. The first parry registers on frame 230 in the original fight and frame 228 in the new one.

The full fight ([1080p60](../captures/Vanguard.mp4) or [720p60](../captures/Vanguard-720p.mp4)) replays [12 button presses](pilot.mjs) at 60 FPS. Watch the [shield ram](../captures/Vanguard/Ram.jpg) at 1.85 seconds, the [first deflection](../captures/Vanguard/Deflect.jpg) at 3.80 seconds and the [shield break](../captures/Vanguard/Shards.jpg) at 7.20 seconds. Nine attacks, two parries and one dodge defeat all three soldiers. The [replay log](../captures/Vanguard/replay.json) contains frame numbers and contacts.

### Repeated fights in the local production build

Chrome 159 on an Apple M5 Pro ran seven fights per mode at a 2560 × 1440 viewport with the HUD and sound enabled. The browser warmed up for 135 frames before each series. Timings cover real-time play from the first attack until victory, excluding resets, loading and video encoding. Each fight used all 12 inputs and ended with 100 HP.

| Mode and log | Render size | Seconds | Frames | Average FPS | Longest interval | Frames over 20 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Native](../captures/Vanguard/sustained.json) | 2560 × 1440 | 67.62 | 4,060 | 60.04 | 16.8 ms | 0 |
| [Auto](../captures/Vanguard/sustained-auto.json) | 2048 × 1152 | 67.70 | 4,063 | 60.02 | 16.8 ms | 0 |

An earlier native run with four separate copies of the skin matrices per soldier averaged 59.76 FPS and had 16 frame intervals over 20 ms. The final figures use the shared matrices. Results apply to this encounter on this machine.

### Offline viewer

[Live offline frame times](../captures/Vanguard/performance.json) were measured separately in Chrome 159 on an Apple M5 Pro using Metal, with sound and HUD on. After 135 warmup frames the browser played the same inputs in real time, from the first press to victory. Each run measured 579 or 580 frames over about 9.66 seconds. The 1080p Auto run had one 33.3 ms interval at frame 178. The other three runs stayed at or below 16.8 ms.

| Display and mode | Render size | Average FPS | Frames over 20 ms |
| --- | --- | ---: | ---: |
| 1080p native | 1920 × 1080 | 60.04 | 0 |
| 1440p Auto | 2048 × 1152 | 60.02 | 0 |
| 1440p native | 2560 × 1440 | 60.03 | 0 |
| 1080p Auto | 1920 × 1080 | 59.90 | 1 |

These measurements cover one short fight per mode on this Mac. The [previous measurements](../captures/Vanguard-Formation/Before/performance.json) use the same inputs before the enemy change.

## Gameplay checks

[Simulation checks](../captures/Vanguard/simulation.json) cover 29 input sequences, a deliberate miss, holding guard, defeat and the full fight at 30, 45, 60, 90, 120 and 144 Hz. [Browser checks](../captures/Vanguard/controls.json) cover the four fight choices, keyboard, mouse, touch, pause, retry and return to the film.

The simulation also checks independent skeletons across the three soldiers, the shared skin within each soldier, wrist rotation, spear travel and hand alignment during the fight.

## Local rebuild

Run from `gow-pipeline-dusk/` with the project dependencies, the existing Rotation Lab v2 files and the inputs under `sources/` in place. This updates the shared Dusk assets and offline viewer in place.

```sh
P=../.tools/Hunyuan3D-2/.venv/bin/python
mkdir -p captures/Vanguard work/Vanguard
"$P" -B native-rig/build.py
"$P" -B native-rig/verify.py
"$P" -B native-rig/einherjar.py
"$P" -B native-rig/verify-formation.py
"$P" -B boss-bank.py
/opt/homebrew/bin/blender -b -t 4 --factory-startup --python-exit-code 1 --python native-rig/blender.py
node native-sim.mjs
node offline.mjs
OFFLINE=1 node native-controls.mjs
OFFLINE=1 node native-study.mjs
OFFLINE=1 REVIEW_DIR=captures/Vanguard-Pace node native-performance.mjs
OFFLINE=1 REVIEW_DIR=captures/Vanguard-Pace AUTO_1080=1 node native-performance.mjs
OFFLINE=1 REVIEW_DIR=captures/Vanguard-Pace node native-film.mjs
node native-compare.mjs --formation
```

For the longer checks, serve the production build on localhost. Set `BASE_URL` to that local origin. Run `SUSTAINED=1 node native-performance.mjs` for native resolution and `SUSTAINED=auto node native-performance.mjs` for Auto. Each command opens Chrome directly on The Vanguard and restarts the fight six times.

Keep the reference fight in `captures/Vanguard-Formation/Before/` intact. The older `opponents.py` and `rig.mjs --vanguard` exporters belong to that version. Run `node native-compare.mjs --heavy`, `node native-compare.mjs` or `node native-compare.mjs --timing` for the archived heavy, manual control and hitstop studies.

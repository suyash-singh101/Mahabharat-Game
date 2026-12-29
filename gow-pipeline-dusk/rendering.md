# Dusk at Kurukshetra

[Ride with Abhimanyu](http://127.0.0.1:5177/) · [See the formation](http://127.0.0.1:5177/gow-pipeline-dusk/index.html?boss=4&formation) · [Fight The Vanguard](http://127.0.0.1:5177/gow-pipeline-dusk/index.html?boss=4)

Run `npm run dev` from the repository root. In The Vanguard, **V** on the ready screen takes the eye from the full spiral into the ring. **J** goes straight to the fight. **O** opens the photo lens. Return to play with **O** or **Esc**. **N** switches between automatic and native resolution. **H** hides or restores the interface during combat or the flythrough. Press **P** to pause. On supported systems, **Fine edges** adds four coverage samples per pixel at extra GPU and memory cost. It starts off by default. [Controls and combat](README.md) · [Source credits](rendering-credits.md) · [Initial visual study](rendering-research.md)

## What surrounds the duel

The army curls around the player in seven turns. [Drona Parva XXXII](https://www.wisdomlib.org/hinduism/book/the-mahabharata-mohan/d/doc493021.html) places ten thousand archers in the formation and describes the colour of the princes’ banners and garlands. The game places that many bowmen among 25,085 soldiers on the spiral. The other 15,085 carry spears. These numbers are choices for this production. Extra files, elephants, chariots and the immediate cast are counted separately.

The [spiral](akasha/vyuha.mjs) leaves the same lane open across turns. Each archer launches from his posed arrow at the frame of release. The [flight model](akasha/salvo.mjs) integrates wind, linear drag and gravity. There are no painted background soldiers. The [front companies](akasha/retinue.mjs) and [outer files](akasha/cohorts.mjs) animate skinned geometry with shared joint palettes. Each rendering pass selects a different set of triangles using projected size. The smallest models keep a complete spear or bow. The [mounted units](akasha/yutha.mjs) carry the rider with the mount. [GPU Gems 3 on animated crowds](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-2-animated-crowd-rendering) and [research on spotting duplicate characters](https://www.scss.tcd.ie/Rachel.McDonnell/papers/oldSiggraph08.pdf) informed this work.

**When a guard falls**, a section of the reserve moves through the grove. The three groups have 24, 23 and 37 spearmen. They move in response to the fight and stay outside its playable boundary. Journey has its own closing files. [Drona Parva XXXIV](https://www.swaveda.com/texts/mahabharata/7034/) describes the collective rush at Abhimanyu. The timing and placement here are original staging.

The reserve uses the forward movement in the supplied local animation bank and two takes derived from it. The shoulders, hands, lance and dhal are posed for the new equipment. Each footfall emits dust according to the ground. [Suspended dust](akasha/stampede.mjs) moves downwind in expanding puffs, borrowing the idea of discrete emissions from the [EPA INPUFF guide](https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=2000XI33.TXT). The renderer integrates that field with the rest of the atmospheric light.

## Wind, weather and light

The sky combines a calibrated sunset with a moving bank of cloud. The shape follows observations of [arcus clouds](https://cloudatlas.wmo.int/en/clouds-supplementary-features-arcus.html). [Squall](akasha/squall.mjs) projects the cloud volume into the incident-light grid. This lets the sun go behind the same cloud on an elephant, in a reflection and in a shaft of dust. The clouds draw on [Nubis Cubed](https://advances.realtimerendering.com/s2023/Nubis%20Cubed%20%28Advances%202023%29.pdf). The field has a finite extent and a painted far sky. The district’s [geography](https://kurukshetra.gov.in/geography/) guided the low river plain and weather.

The seven [cuts of silk](akasha/silk-cut.mjs) carry devices drawn from [Drona Parva CIV](https://www.swaveda.com/texts/mahabharata/7104/) and [the Virata Parva](https://www.gutenberg.org/cache/epub/15475/pg15475-images.html). [The solver](akasha/vayu.cpp) models yarn stretch, shear, bending and angle-dependent air loads in a periodic gust. [Flag flutter](https://arxiv.org/abs/physics/0403001) helped identify the important motion. A prescribed wind replaces a fully coupled fluid simulation. The game interpolates five seconds of cloth motion per cut and varies the rate and phase by mast. Incoming light can pass through a dyed area of cloth. The metallic decoration casts a darker silhouette. [Research on cloth transmission](https://sites.cs.ucsb.edu/~lingqi/publications/supplementary_sig23cloth.pdf) informed that distinction. Live shadows cover the moving flags inside the light camera. Beyond its reach the static shadow map leaves the cloth out.

## Rebuilding the army

The browser consumes the caches under `assets/Akasha`. No solver or Python install is needed to play. Rebuilding the army caches uses the existing project dependencies, [meshoptimizer](https://meshoptimizer.org/) and NumPy with the [xatlas](https://github.com/jpcy/xatlas) Python bindings. Set `PYTHON` to a suitable interpreter such as the local `.render/akash-unwrap/bin/python` environment with xatlas 0.0.11. Steps that compile C++ use `clang++` by default. These commands run from the project root.

```sh
export PYTHON="$PWD/.render/akash-unwrap/bin/python"
node gow-pipeline-dusk/akasha/bake-retinue.mjs
node gow-pipeline-dusk/akasha/bake-reserve.mjs
node gow-pipeline-dusk/akasha/bake-herd.mjs
node gow-pipeline-dusk/akasha/bake-wind.mjs
node gow-pipeline-dusk/akasha/wind-check.mjs
node gow-pipeline-dusk/akasha/reserve-check.mjs
```

Rebuild both infantry archives together after changing the hand grips, body, wardrobe, bind pose or joint order. The reserve check tests the joint palette against the front line, route clearance for four orders of arrival and release timing at five frame rates. The wind check compares coarse and fine stations, pinned seams, extension and velocity through the loop. The baked motion supports close-ups but cannot respond to a new runtime gust or collision with an arbitrary object.

## Light and motion

The [sunlight pass](gi-bridge.js) measures the footprint of a blocker before filtering a receiver. A wider map covers the field, a [second moving map](akasha/sun.mjs) follows the cast, and the [distant map](akasha/horizon.mjs) records the host’s silhouettes. The sun in the sky and the projected tip of the penumbra use the same angular radius. Nearby blockers and the field use different sample densities. [Percentage-closer soft shadows](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf) informed the implementation.

The [disk samples](akasha/sun-samples.mjs) minimize integrated squared coverage error for straight edges translated across the sun and rotated through every angle. The center is fixed. A radius of zero means contact. To refit the remaining points, run `python3 gow-pipeline-dusk/akasha/bake-disc.py` with NumPy and SciPy. This also reports coverage error at three different edge widths. In a separate Chrome comparison, the reference moved the main light across the visible solar disk 68 times at each of six held camera positions. The horizon cache and local detail pass remained fixed. This tests the field shadows only.

[Motion](akasha/motion.mjs) stores the last presented pose of the sword, fighters, hair, silk, standards and nearest files. The [resolve](taa.js) reconstructs the image from the known subpixel sampling offset, tests depth and colour before reusing a previous image, and lets a stationary camera accumulate fine detail. A foreground neighbour identifies an edge where movement differs. Leaving the background’s own vector in place avoids stretching strands and shafts behind a moving fighter. The trail of a cut is drawn separately in [shutter](akasha/shutter.mjs). Useful comparisons include the [Decima presentation](https://www.advances.realtimerendering.com/s2017/DecimaSiggraph2017.pdf) and [temporal reconstruction in FidelityFX](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-temporal/).

For the image comparison, the pilot advances the fight in sixtieths of a second and displays every third frame. Each endpoint has a separate reference integrating 16 subpixel views of that pose in linear light. Motion blur and depth of field are disabled for the test. We compare encoded luma at 1344 × 756. This tests accuracy during a repeatable movement. It cannot predict frame rate or measure the subjective quality of the entire game.


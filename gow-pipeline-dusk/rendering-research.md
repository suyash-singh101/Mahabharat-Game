# Kurukshetra at fighting distance

The Vanguard · Rendering study · 28 December 2026

These measurements describe the **starting build**. The experiments below are design recommendations. The playable build and its frame-time logs establish which changes shipped and how they performed.

## What the player can see

At the original [Vanguard camera](native-rig/vanguard.mjs), 41° vertical field of view and a subject 4 m away, one pixel spans approximately **2.77 mm at 1080p** and **2.08 mm at 1440p**. This follows from `2 × distance × tan(vertical FOV / 2) / height` for a plane perpendicular to the view. The original [combat armour shader](native-rig/portrait.js) fades its fine normal correction to zero when the length of the positional derivatives reaches 1.78 mm. Even a front-facing plate at 1440p can lose this entire layer.

**Experiment.** Give the bronze an irregular hammered pattern and worn bands visible over 8–35 mm, with fine scratches and threads taking over in close-up. Filter each frequency separately. Inspect a moving forearm across the sun. Bright points should travel over the changing curvature without showering the frame in white noise. Glossy highlights can carry substantial energy inside a single pixel. [Kaplanyan et al., filtering normal distributions](https://research.nvidia.com/publication/2016-06_filtering-distributions-normals-shading-antialiasing). For a more expensive option, discrete microfacets under filtered environment lighting can produce coherent glints. [Kneiphof and Klein, real-time glints](https://cg.cs.uni-bonn.de/publications/kneiphof-2025-real).

## Why the guards lose detail

In the [opening stance](captures/Vanguard-Pace/Vanguard/Ready.jpg), almost all the guards’ lower-body detail disappears. I sampled the four body primitives in [Vanguard-Einherjar.glb](assets/Enemies/Vanguard-Einherjar.glb), SHA-256 prefix `0350553dd876d89c`. For each primitive I drew 200,000 points on the rest mesh, choosing triangles by area and uniform barycentric coordinates using NumPy's default generator seeded with 23. I sampled the nearest base texel at wrapped UVs, decoded sRGB, applied the linear [material tint](native-rig/einherjar.py) and computed linear Rec. 709 luminance. [Khronos glTF material rules](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#materials).

| Body material | Median source RGB, 8 bit | Median tinted luminance | 99th percentile |
| --- | --- | ---: | ---: |
| Arms and hands | 51, 45, 44 | 0.0180 | 0.0752 |
| Liner | 56, 52, 49 | 0.0046 | 0.0128 |
| Undercoat | 44, 40, 35 | 0.0036 | 0.0345 |
| Legs and boots | 12, 11, 8 | 0.0015 | 0.0039 |

These are input values before lighting. The sample includes covered areas. The [original classifier](materials.js) gives all four materials the same base treatment and [the packer](native-rig/einherjar.py) assigns roughness 0.71 to each. A global exposure increase would raise the sky and the gold along with the boots.

**Experiment.** Remap the dark textures per material in linear light, preserve relative folds, then layer dry dirt at the shin and heel. Give cloth a soft grazing sheen and vary its hue with the weave. Bare metal reflects coloured light, while dirt, enamel and leather contribute much of their colour through diffuse reflection. Use coverage masks to reveal the underlying alloy at worn edges. [Filament material guidance](https://google.github.io/filament/main/materials.html), [Imageworks sheen model](https://blog.selfshadow.com/publications/s2017-shading-course/imageworks/s2017_pbs_imageworks_sheen.pdf).

## Faces, hair and action

- **Skin.** [The combat portrait](native-rig/portrait.js) already combines broad and detailed normals for diffuse light, varying oil response over the face. Compare the broad normal with a second, coarser normal-map sample scaled to a physical diffusion radius. Preserve fine normals for specular highlights. [NVIDIA FaceWorks](https://github.com/NVIDIAGameWorks/FaceWorks).
- **Hair.** The live `waves` material uses [updatePortraitHair](materials.js) and a fixed alpha threshold. Test coverage that remains stable under minification and maintain matching silhouettes in the shadow pass. Gate both sun highlights with visibility as a helmet or flag crosses the light. [Wyman and McGuire, hashed alpha testing](https://research.nvidia.com/publication/2017-02_hashed-alpha-testing).
- **Temporal stability.** The original [TAA pass](taa.js) reprojects camera motion. A swinging sword can move across a stationary camera. Store each visible fighter's previous world and bone transforms once per rendered frame, evaluate unjittered motion and prior depth, and reduce history on newly exposed pixels and blended sparks. Reset on cuts and restarts. [Yang et al., temporal antialiasing](https://research.nvidia.com/labs/rtr/publication/yang2020survey/), [AMD motion-vector and reactive-mask guidance](https://gpuopen.com/manuals/fsr_sdk/techniques/super-resolution-temporal/).

## One light across the field

- **Sky and dust.** Keep the sun, sky capture and shadow direction aligned. Earth's apparent solar diameter is about half a degree. A physical disc radius of roughly 0.0046 radians gives a useful comparison against the [starting sky](sky-dome.mjs), whose disc edge spans 0.0076–0.0092 radians from the centre. Separate that core from the much wider aerosol halo. [NASA](https://science.nasa.gov/learn/basics-of-space-flight/chapter1-1/). Spend sky texture detail near the horizon and use the same atmospheric lighting for the distant ranks and the sky. [Hillaire, production atmosphere](https://diglib.eg.org/items/8a3e5350-18b3-46bd-9274-3add5af88c75).
- **Path length.** [The fog integrator](froxel-fog.js) steps along view depth. For a perspective ray scaled to view Z of −1, the physical segment is the axial step times the length of that ray. At 41° and 16:9, the corner segment is about 1.26 times the centre segment. Apply the correction to both extinction and in-scattering. Distinguish shadowed forward scattering from diffuse skylight and carry this lighting into particle plumes. [Sucker Punch, atmospheric lighting and haze](https://advances.realtimerendering.com/s2021/jpatry_advances2021/index.html).
- **Contact.** [PCSS](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf) widens the soft edge as blocker and receiver separate. Preserve a clean boot contact while softening the distant standards. The starting [composite](composer.js) applies depth-based occlusion to already-lit colour. Prefer attenuating indirect light and test poles, shield rims and faces for dark halos. [Jimenez et al., indirect occlusion](https://www.activision.com/cdn/research/Practical_Real_Time_Strategies_for_Accurate_Indirect_Occlusion_NEW%20VERSION_COLOR.pdf), [Intel XeGTAO](https://github.com/GameTechDev/XeGTAO).
- **Earth.** Add actual planted-foot events to the [existing terrain stamps](terrain.js) and preserve broad wheel tracks. Randomized texture blending benefits from preserving contrast across tile seams. [Deliot and Heitz](https://eheitzresearch.wordpress.com/738-2/). If recent rain appears in the art direction, separate darker porous earth from surface water, which introduces reflections. [Jensen, Legakis and Dorsey](https://graphics.stanford.edu/~henrik/papers/egwr99/). For visible puddles, use confidence-weighted screen reflections with environment fallback near the frame edges. [AMD reflection inputs and fallback](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/stochastic-screen-space-reflections/).

## Lens and composition

Keep Abhimanyu, the active spear point and the response cue readable through a target change. Delay a camera push until the player has seen the incoming attack. Test a restrained camera with shake disabled. Ragnarök exposes separate lock-on, automatic recentering, shake and blur controls. [PlayStation's feature guide](https://www.playstation.com/en-us/games/god-of-war-ragnarok/accessibility/), [Santa Monica Studio's combat camera talk](https://media.gdcvault.com/gdc2023/Slides/Breaking%2BBarriers%2BCombat_Oliver_Adam.pdf#page=23).

The original [display pass](post-grade.js) gathers 15 extra colour and depth samples for out-of-focus background pixels. For stronger subject separation, compare a depth-aware half-resolution far blur and keep the entire active duel in the sharp band. [AMD depth of field](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/depth-of-field/). Test the same exposure with a sunlit and shadowed face. Separate lightness compression from colourfulness so that hot metal loses saturation smoothly while midtone saffron stays distinct. [ACES 2 rendering transform](https://docs.acescentral.com/system-components/output-transforms/technical-details/rendering-overview/).

Review the [same inputs](native-rig/pilot.mjs) at the initial stance, first deflection, shield break, dodge and final impact. Use a short moving sequence to check trails and shimmer. Run [live measurements](native-performance.mjs) separately with HUD and audio enabled. Fixed-step movie export provides visual evidence only.

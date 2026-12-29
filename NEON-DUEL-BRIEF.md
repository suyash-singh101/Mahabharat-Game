# Neon · Lighting and combat polish for Chakravyuha

Work in `/Volumes/Suyash-External/Mahabharat-Game`. Take ownership of a **real-time visual polish pass** on the Three.js duel at `/duel.html`. Implement it, run it, inspect the results in the browser, and deliver a side-by-side comparison. Work in the existing project. Keep the original version available for review.

## The shot to get right

At 6.46 seconds, Abhimanyu catches the Spear Captain’s thrust with his sword. From the side I should see the tip meet the blade, feel the weight of the deflection and immediately understand why the Captain is exposed. At 8.29 seconds the counter lands. These two hits should feel different even with the sound muted. Keep the full sequence at ten seconds and apply the same rendering improvements to **Take control**.

## Visual references and boundaries

Open the references before editing. Use `art/hero-shots.png` and `art/abhimanyu.png` for Abhimanyu’s face, palette, brushwork and silhouette. Use `art/battle-shots.png` and `art/ring/kurukshetra.png` for the light, dust and scale. Check `art/ring/captain.png` and `art/ring/arms.png` for material and emblem details.

Keep Abhimanyu young, with dark curls, a red tilak, gold earrings, layered shoulder plates, indigo cloth, saffron scarf and a quiver. Preserve the Captain’s red plume, moustache, scale mail and sun motif. The current characters are custom skinned meshes. Leave the models, rig, facial UVs, proportions and core choreography intact. If a silhouette or a joint needs remodeling, send me a timecoded frame and a specific description of the issue. Continue the lighting work independently.

Limit edits to `duel3d/` and, only if necessary, `duel.html`. Keep the main game, existing 2.5D cinematics, portraits, voice tracks, foley assets and other rings untouched. Keep both modes playable in the browser. Avoid paid services, external art packs and new framework dependencies.

## Work in priority order

1. **Lighting and materials.** Start with `duel3d/shading.js` and `lens.js`. The existing custom shader already handles skinning, a sun shadow map, rim light, bloom and depth of field. Check the texture and display color spaces before changing the grade. Recover engraved detail where gold turns lemon yellow. Separate worn warm brass, cool steel, matte indigo cloth, silk and skin by how they respond to light. Keep the face readable as the camera orbits. Add restrained contact shading under overlapping armour, the belt and the feet. Judge specular highlights in motion for shimmer.
2. **Battlefield depth.** In `field.js`, break up the uniform orange haze and repeated soldiers. Give the closest ranks distinct silhouettes, stagger the pennants and push distant ranks into a cooler dusty distance. Keep the existing painted horizon. Add subtle wind-driven dust close to the ground, with short puffs at planted feet on the dodge and recovery. Anchor them in world space and dissipate them quickly. At gameplay distance the spearhead, sword and hands must stand out immediately.
3. **Contact and camera.** In `scene.js` and `lens.js`, inspect how effects currently use fixed positions for the replay. Where feasible, derive the spark origin from the moving weapons at impact, then let the particles fly independently. Use a tight bright metallic burst for the parry and a heavier, shorter response for the counter. Replace the full-body orange damage flash with localized light. Keep both hits legible without relying on a large glow. Check the draw and recovery at quarter speed. Tune camera damping and recoil only where needed. Preserve the timing of the sound cues, the parry window and one-hit damage. Keep the player’s controls responsive.
4. **Performance.** Measure frame times in the same running browser before and after. The scene already uses multisampling, a shadow pass and a fullscreen lens pass. Prefer improving those passes to stacking new expensive effects. Aim for 60 fps at 1280×720 on the available desktop where feasible. Report what you measured, including browser, resolution and any fallback. Test portrait touch controls and desktop resizing.

## Run and verify

Use an existing Vite server at `http://localhost:5173/duel.html` if available. Otherwise run `npm run dev -- --port 5173 --strictPort`. **Watch 10s** plays the staged orbit, dodge, parry and counter. **Take control** uses WASD, Space for dodge, K for parry and J or click to strike. Escape pauses.

The baseline is in `art/previews/duel3d/`. Preserve it. With Vite running, generate matching captures during iteration and a final movie with these commands.

```sh
DUEL_OUT=.render/neon/review npm run export:duel -- --frames
npm run build
npm run check:duel
DUEL_OUT=art/previews/neon npm run export:duel
```

| Frame at 30 fps | Review |
| --- | --- |
| 000 | Face, tilak, curls, shoulder metal and scarf |
| 038 and 064 | Profile, orbit, lighting continuity and quiver |
| 099 | Both warriors against the army |
| 133 | Dodge clearance, grounded feet and dust |
| 183 and 195 | Wind-up and the instant after the parry |
| 250 and 260 | Counter contact, recoil and recovery |
| 297 | Final silhouettes and atmosphere |

Compare matching frames and watch both movies at normal speed. Test the interactive duel independently. Verify the browser console is clean, the parry still works, each counter deals damage once and the canvas stays visible after resizing. Revert effects that make the action harder to follow.

Deliver the working browser link, the ten-second MP4, a before-and-after sheet for frames 000, 099, 195 and 250, the measured performance change and a short list of remaining model or motion issues. Lead with the images so I can judge the improvement myself.


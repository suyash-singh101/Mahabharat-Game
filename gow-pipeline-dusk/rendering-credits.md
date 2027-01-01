# Chakravyuha · Dusk at Kurukshetra

These credits cover the new environment and animation inputs. The game also uses the existing local model, material, sound and motion libraries. Keep those libraries and builds containing them local. See the project README and asset inventories for their origins.

## Horse animation

[Arabian Horse](https://vinish.dev/free-3d-models/horses) by [vinish.dev](https://vinish.dev/free-3d-models/) is licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).

The user provided the unmodified GLB, kept alongside its [credit file](assets/horses/arabian-horse-credit.txt). Chakravyuha uses the Gallop, Trot, Walk and Idle clips on its own detailed warhorse. We sampled and retargeted the joint motion, adjusted timing and stride for travel on the road, fitted hoof contacts, and added skin, ear and hair motion. The game loads a derived animation cache. The same credit applies to that cache in the offline build.

## Scanned materials and light

The following Poly Haven assets were released under [CC0](https://polyhaven.com/license).

- Dario Barresi photographed [Cedar Bridge Sunset 1](https://polyhaven.com/a/cedar_bridge_sunset_1). The upper hemisphere provides the packed HDR sky. The renderer places the sun and distant landscape separately.
- Rob Tuytel and Rico Cilliers made [Dry Mud Field 001](https://polyhaven.com/a/dry_mud_field_001). Packed height, colour, normal and roughness maps contribute to the ground and the deformation underfoot.
- Rob Tuytel and Rico Cilliers made [River Small Rocks](https://polyhaven.com/a/river_small_rocks). The field uses sixteen pieces sampled from that surface and fitted to the local terrain.

- Charlotte Baglioni made [Chinese Hackberry Bark](https://polyhaven.com/a/chinese_hackberry_bark) and Dimitrios Savva made [Bark Blue gum](https://polyhaven.com/a/bark_bluegum). The game blends their surface measurements into a material for the procedural trees. The scans informed the appearance of the bark only.

## Web delivery

The production texture pipeline uses @jsquash/webp 1.5.0 and libwebp. The [WebP notices and license texts](../public/journey/WebP-licenses.txt) ship at `/journey/WebP-licenses.txt`.

## Visual references

The design combines the Mahabharata with later examples of South Asian craftsmanship and observations of living animals. The costumes, weapons and tack are artistic interpretations. See the research and rendering notes for sources and comparisons.

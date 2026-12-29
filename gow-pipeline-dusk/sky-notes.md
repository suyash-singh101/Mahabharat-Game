# Dusk atmosphere

[Sky shader](sky-dome.mjs) · [Fog injection](froxel-fog.js) · [Optical baker](sky-bake.cpp)

The main light and the visible sun share a normalized direction of (0.24, 0.21, −0.95). The lower cloud field represents a 13.2 km repeating volume, 1.28 km above ground with a thickness of 581 m. The bake integrates a 1,024 × 1,024 × 64 density grid and sweeps it along the light direction for self-shadowing. The 6,144 × 1,536 sky-clouds.png lookup stores opacity in red, square-root direct response in green and square-root upper-hemisphere response in blue. The 1,024 × 1,024 sky-veil.png contains higher ice filaments and turbulence. Keep both in a linear color space.

The sky shader advects the two layers separately and adds a bright solar disc, a warm forward-scattering lobe and cool skylight in HDR. The filtered reflection environment can await `cloudsReady`. The sky is rendered late in the opaque pass to skip pixels hidden by the scene. The lookups are imported with Vite asset URLs and embedded in the offline library build.

A seeded 32 KiB 3D texture feeds the existing 128 × 72 × 48 fog volume. Wind speed increases with height. Denser material forms around the outer ranks and fine detail fades with distance. The engine uses its existing sun-depth visibility, temporal reprojection and analytical extinction integration.

## Rebuild

The runtime only needs the two committed maps. To regenerate them locally from this folder, use a C++17 compiler and FFmpeg.

```sh
mkdir -p work/atmosphere
clang++ -std=c++17 -O3 -ffast-math -pthread sky-bake.cpp -o work/atmosphere/clouds
work/atmosphere/clouds | ffmpeg -loglevel error -f rawvideo -pix_fmt rgb24 -s 6144x1536 -i - -frames:v 1 -y sky-clouds.png
work/atmosphere/clouds --veil | ffmpeg -loglevel error -f rawvideo -pix_fmt rgb24 -s 1024x1024 -i - -frames:v 1 -y sky-veil.png
```

Changing the light direction materially requires updating all three sun constants in the baker and regenerating the maps. The field is a drifting precomputed response. It does not simulate evolving weather or time of day.

With the local Vite server running, use `WIDTH=1664 node work/atmosphere/render.mjs review` for the cardinal views and three combat close-ups. `node work/atmosphere/check.mjs` compares adjacent columns at the reverse-view longitude seam and samples 18 advancing frames. The development images can differ from the finished build as other lighting and scene changes were integrated concurrently.


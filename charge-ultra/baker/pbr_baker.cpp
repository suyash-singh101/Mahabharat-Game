// Multi-Scale Horizon-Based PBR Map Baker (C++20, multi-threaded)
// Takes flat-diffuse RGBA raw buffer -> outputs:
//   - Seamless de-lit albedo RGBA
//   - Multi-scale Tangent-Space Normal Map RGBA
//   - Packed ORM RGBA (R = 16-dir ray-marched heightfield micro-AO, G = calibrated Roughness, B = Metalness)
//   - Height / Parallax Occlusion Map RGBA
//
// Compile: clang++ -O3 -std=c++20 -pthread -march=native charge-ultra/baker/pbr_baker.cpp -o charge-ultra/baker/pbr_baker

#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <iostream>
#include <string>
#include <thread>
#include <vector>

static constexpr float PI = 3.14159265358979323846f;

inline int wrap(int i, int n) {
  int r = i % n;
  return r < 0 ? r + n : r;
}

int main(int argc, char** argv) {
  if (argc < 6) {
    std::cerr << "Usage: pbr_baker <in.rgba> <w> <h> <preset: bronze|shield|earth|horse|cloth|wood> <out_prefix>\n";
    return 1;
  }
  std::string inPath = argv[1];
  int W = std::atoi(argv[2]);
  int H = std::atoi(argv[3]);
  std::string preset = argv[4];
  std::string prefix = argv[5];

  std::vector<uint8_t> raw(size_t(W) * H * 4);
  {
    std::ifstream in(inPath, std::ios::binary);
    if (!in) { std::cerr << "Cannot open " << inPath << "\n"; return 1; }
    in.read(reinterpret_cast<char*>(raw.data()), raw.size());
  }

  // Convert sRGB to linear luminance & chroma
  std::vector<float> R(W * H), G(W * H), B(W * H), lum(W * H), height(W * H);
  for (int i = 0; i < W * H; i++) {
    float r = std::pow(raw[i * 4 + 0] / 255.0f, 2.2f);
    float g = std::pow(raw[i * 4 + 1] / 255.0f, 2.2f);
    float b = std::pow(raw[i * 4 + 2] / 255.0f, 2.2f);
    R[i] = r; G[i] = g; B[i] = b;
    lum[i] = 0.2126f * r + 0.7152f * g + 0.0722f * b;
  }

  // Separable Gaussian blur helper for multi-scale height / de-lighting
  auto blurField = [&](const std::vector<float>& src, int radius) {
    std::vector<float> tmp(W * H, 0.0f), dst(W * H, 0.0f);
    std::vector<float> k(radius * 2 + 1);
    float sigma = std::max(1.0f, radius * 0.45f), sum = 0.0f;
    for (int i = -radius; i <= radius; i++) {
      k[i + radius] = std::exp(-(i * i) / (2.0f * sigma * sigma));
      sum += k[i + radius];
    }
    for (float& v : k) v /= sum;
    for (int y = 0; y < H; y++) {
      for (int x = 0; x < W; x++) {
        float acc = 0;
        for (int dx = -radius; dx <= radius; dx++)
          acc += src[y * W + wrap(x + dx, W)] * k[dx + radius];
        tmp[y * W + x] = acc;
      }
    }
    for (int y = 0; y < H; y++) {
      for (int x = 0; x < W; x++) {
        float acc = 0;
        for (int dy = -radius; dy <= radius; dy++)
          acc += tmp[wrap(y + dy, H) * W + x] * k[dy + radius];
        dst[y * W + x] = acc;
      }
    }
    return dst;
  };

  auto lumLow = blurField(lum, 24);
  auto lumMid = blurField(lum, 5);
  auto lumFine = blurField(lum, 1);

  // Build normalized heightfield (combining fine relief + medium carving + gentle macro)
  float hMin = 1e9f, hMax = -1e9f;
  for (int i = 0; i < W * H; i++) {
    float hi = (lumFine[i] - lumMid[i]) * 1.45f + (lumMid[i] - lumLow[i]) * 1.15f + lumLow[i] * 0.35f;
    if (preset == "earth") {
      // Invert darker cracks/ruts into recessed height cleanly
      hi = lumFine[i] * 0.45f + (lumMid[i] - lumLow[i]) * 1.3f + lumLow[i] * 0.55f;
    } else if (preset == "bronze" || preset == "shield") {
      // Warm bright gold ridges stand proudly raised above dark oxidized recesses!
      float goldness = std::max(0.0f, (R[i] + G[i] * 0.85f) - B[i] * 1.5f);
      hi = lumFine[i] * 0.65f + goldness * 0.55f + (lumMid[i] - lumLow[i]) * 0.9f;
    }
    height[i] = hi;
    hMin = std::min(hMin, hi);
    hMax = std::max(hMax, hi);
  }
  float hSpan = std::max(1e-5f, hMax - hMin);
  for (float& h : height) h = std::clamp((h - hMin) / hSpan, 0.0f, 1.0f);

  // Parameters per material preset
  float normalStrength = 4.2f;
  float aoHeightScale = 0.055f;
  float roughLo = 0.25f, roughHi = 0.82f;
  bool isMetallicPreset = false;
  if (preset == "bronze") { normalStrength = 5.6f; aoHeightScale = 0.075f; roughLo = 0.20f; roughHi = 0.78f; isMetallicPreset = true; }
  else if (preset == "shield") { normalStrength = 5.2f; aoHeightScale = 0.070f; roughLo = 0.18f; roughHi = 0.74f; isMetallicPreset = true; }
  else if (preset == "earth") { normalStrength = 6.5f; aoHeightScale = 0.085f; roughLo = 0.58f; roughHi = 0.96f; }
  else if (preset == "horse") { normalStrength = 2.6f; aoHeightScale = 0.032f; roughLo = 0.48f; roughHi = 0.78f; }
  else if (preset == "cloth") { normalStrength = 3.2f; aoHeightScale = 0.040f; roughLo = 0.64f; roughHi = 0.94f; }
  else if (preset == "wood") { normalStrength = 4.8f; aoHeightScale = 0.065f; roughLo = 0.54f; roughHi = 0.90f; }

  std::vector<uint8_t> outNorm(W * H * 4), outORM(W * H * 4), outHeight(W * H * 4), outAlbedo(W * H * 4);
  unsigned nThreads = std::max(1u, std::thread::hardware_concurrency());
  std::atomic<int> nextRow{0};

  // De-light low-frequency uneven illumination from AI flat-diffuse textures (keep chroma & detail!)
  float avgLum = 0.0f;
  for (float v : lumLow) avgLum += v;
  avgLum = std::max(0.05f, avgLum / float(W * H));

  auto worker = [&]() {
    int y;
    while ((y = nextRow.fetch_add(1)) < H) {
      for (int x = 0; x < W; x++) {
        int i = y * W + x;
        // 1. Subtle high-pass de-lighting for even albedo (don't flatten intentional shield design)
        float dl = (preset == "shield") ? 1.0f : std::clamp(std::pow(avgLum / std::max(0.04f, lumLow[i]), 0.32f), 0.78f, 1.28f);
        auto linToSrgb8 = [](float v) {
          return static_cast<uint8_t>(std::round(std::pow(std::clamp(v, 0.0f, 1.0f), 1.0f / 2.2f) * 255.0f));
        };
        outAlbedo[i * 4 + 0] = linToSrgb8(R[i] * dl);
        outAlbedo[i * 4 + 1] = linToSrgb8(G[i] * dl);
        outAlbedo[i * 4 + 2] = linToSrgb8(B[i] * dl);
        outAlbedo[i * 4 + 3] = 255;

        // 2. Multi-scale Sobel Normal Map (1px + 3px taps for crisp carvings without aliasing)
        auto sampleH = [&](int sx, int sy) { return height[wrap(sy, H) * W + wrap(sx, W)]; };
        float dx1 = (sampleH(x + 1, y - 1) + 2 * sampleH(x + 1, y) + sampleH(x + 1, y + 1)) -
                    (sampleH(x - 1, y - 1) + 2 * sampleH(x - 1, y) + sampleH(x - 1, y + 1));
        float dy1 = (sampleH(x - 1, y + 1) + 2 * sampleH(x, y + 1) + sampleH(x + 1, y + 1)) -
                    (sampleH(x - 1, y - 1) + 2 * sampleH(x, y - 1) + sampleH(x + 1, y - 1));
        float dx3 = (sampleH(x + 3, y) - sampleH(x - 3, y)) * 0.5f;
        float dy3 = (sampleH(x, y + 3) - sampleH(x, y - 3)) * 0.5f;
        float gx = (dx1 * 0.65f + dx3 * 0.35f) * normalStrength;
        float gy = (dy1 * 0.65f + dy3 * 0.35f) * normalStrength;
        float gz = 1.0f;
        float invL = 1.0f / std::sqrt(gx * gx + gy * gy + gz * gz);
        outNorm[i * 4 + 0] = static_cast<uint8_t>(std::round((-gx * invL * 0.5f + 0.5f) * 255.0f));
        outNorm[i * 4 + 1] = static_cast<uint8_t>(std::round((-gy * invL * 0.5f + 0.5f) * 255.0f));
        outNorm[i * 4 + 2] = static_cast<uint8_t>(std::round((gz * invL * 0.5f + 0.5f) * 255.0f));
        outNorm[i * 4 + 3] = 255;

        // 3. Horizon-Based Ray-Marched Micro-AO (16 azimuth directions x 8 steps)
        float h0 = height[i];
        float aoSum = 0.0f;
        const int DIRS = 16, STEPS = 8;
        for (int d = 0; d < DIRS; d++) {
          float ang = (d * 2.0f * PI) / DIRS;
          float cs = std::cos(ang), sn = std::sin(ang);
          float maxSlope = 0.0f;
          for (int s = 1; s <= STEPS; s++) {
            float distPx = s * 2.0f;
            int sx = x + int(std::round(cs * distPx));
            int sy = y + int(std::round(sn * distPx));
            float dh = (sampleH(sx, sy) - h0) * aoHeightScale * float(W);
            float slope = dh / distPx;
            if (slope > maxSlope) maxSlope = slope;
          }
          float sinH = maxSlope / std::sqrt(1.0f + maxSlope * maxSlope);
          aoSum += (1.0f - sinH);
        }
        float ao = std::clamp(aoSum / float(DIRS), 0.12f, 1.0f);

        // 4. Physical Roughness & Metalness driven by relief height + chroma + cavity AO
        float metal = 0.0f;
        float rough = roughHi - (roughHi - roughLo) * std::pow(h0, 0.85f);
        if (isMetallicPreset) {
          float sat = (std::max({R[i], G[i], B[i]}) - std::min({R[i], G[i], B[i]})) / std::max(0.01f, std::max({R[i], G[i], B[i]}));
          if (preset == "shield") {
            // Distinguish hammered gold/brass sunburst & rim from crimson leather lacquer field!
            bool isCrimson = (R[i] > G[i] * 1.65f) && (G[i] < 0.22f);
            float goldMask = std::clamp((G[i] / std::max(0.02f, R[i]) - 0.35f) * 2.4f, 0.0f, 1.0f);
            metal = isCrimson ? 0.06f : std::clamp(0.35f + 0.62f * goldMask * (0.4f + 0.6f * h0), 0.0f, 0.96f);
            rough = isCrimson ? (0.48f + (1.0f - ao) * 0.34f) : (roughLo + (1.0f - h0 * ao) * 0.42f);
          } else {
            // Carved bronze frieze: raised carvings are metallic burnished bronze/gold, deep dusty crevices are matte!
            metal = std::clamp((h0 * 1.15f - 0.18f) * (0.65f + 0.35f * sat) * ao, 0.0f, 0.94f);
            rough = std::clamp(roughLo + (1.0f - metal) * 0.56f + (1.0f - ao) * 0.22f, 0.16f, 0.95f);
          }
        } else if (preset == "cloth") {
          // Gold zari border threads gleam metallically!
          float zari = std::clamp(((R[i] + G[i]) * 0.5f - B[i] * 1.8f - 0.25f) * 3.0f, 0.0f, 1.0f);
          bool nearBorder = (y < H * 0.16f || y > H * 0.84f);
          metal = nearBorder ? zari * 0.78f : zari * 0.12f;
          rough = nearBorder && zari > 0.3f ? 0.34f : rough;
        } else if (preset == "earth") {
          // Slightly smoother trampled wheel ruts catch grazing golden-hour specular sheen
          rough = std::clamp(roughHi - (1.0f - h0) * 0.22f, 0.52f, 0.97f);
        }

        outORM[i * 4 + 0] = static_cast<uint8_t>(std::round(ao * 255.0f));
        outORM[i * 4 + 1] = static_cast<uint8_t>(std::round(std::clamp(rough, 0.04f, 0.99f) * 255.0f));
        outORM[i * 4 + 2] = static_cast<uint8_t>(std::round(std::clamp(metal, 0.0f, 1.0f) * 255.0f));
        outORM[i * 4 + 3] = 255;

        uint8_t hb = static_cast<uint8_t>(std::round(h0 * 255.0f));
        outHeight[i * 4 + 0] = outHeight[i * 4 + 1] = outHeight[i * 4 + 2] = hb;
        outHeight[i * 4 + 3] = 255;
      }
    }
  };

  std::vector<std::thread> pool;
  for (unsigned t = 0; t < nThreads; t++) pool.emplace_back(worker);
  for (auto& th : pool) th.join();

  auto writeRaw = [&](const std::string& suffix, const std::vector<uint8_t>& buf) {
    std::ofstream out(prefix + suffix, std::ios::binary);
    out.write(reinterpret_cast<const char*>(buf.data()), buf.size());
  };
  writeRaw("_albedo.rgba", outAlbedo);
  writeRaw("_normal.rgba", outNorm);
  writeRaw("_orm.rgba", outORM);
  writeRaw("_height.rgba", outHeight);
  return 0;
}

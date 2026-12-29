// Kurukshetra Physically-Based Golden-Hour Sunset & 5-Bounce GI Path Tracer (C++20)
// Art Direction: Epic Kurukshetra Dusk/Sunset Battle (low blazing horizon sun, deep violet-indigo
// twilight zenith, fiery amber-crimson clouds, rich warm ochre-terracotta earth bounce!)
//
// Dynamic-safe separation:
//   - Direct Sky (GI OFF): upper twilight sky dome ONLY (lower hemisphere = 0, cold deep shadows)
//   - 5-Bounce GI (GI ON): full multi-bounce golden-ochre earth, crimson banner & hammered bronze
//     inter-reflection filling horse undersides, chariot interiors, faces & shadow crevices!
//
// Compile: clang++ -O3 -std=c++20 -pthread -march=native charge-ultra/baker/gi_baker.cpp -o charge-ultra/baker/gi_baker

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>
#include <thread>
#include <vector>

namespace fs = std::filesystem;

static constexpr float PI = 3.14159265358979323846f;
static constexpr float INV_PI = 1.0f / PI;
static constexpr float INF = 1e30f;

struct Vec3 {
  float x = 0, y = 0, z = 0;
  Vec3() = default;
  Vec3(float v) : x(v), y(v), z(v) {}
  Vec3(float a, float b, float c) : x(a), y(b), z(c) {}
  Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
  Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
  Vec3 operator*(const Vec3& o) const { return {x * o.x, y * o.y, z * o.z}; }
  Vec3 operator*(float s) const { return {x * s, y * s, z * s}; }
  Vec3 operator/(float s) const { return {x / s, y / s, z / s}; }
  Vec3& operator+=(const Vec3& o) { x += o.x; y += o.y; z += o.z; return *this; }
  float operator[](int i) const { return i == 0 ? x : (i == 1 ? y : z); }
};

inline Vec3 operator*(float s, const Vec3& v) { return v * s; }
inline float dot(const Vec3& a, const Vec3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline Vec3 cross(const Vec3& a, const Vec3& b) {
  return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
inline float length(const Vec3& v) { return std::sqrt(std::max(0.0f, dot(v, v))); }
inline Vec3 normalize(const Vec3& v) { float l = length(v); return l > 1e-8f ? v / l : Vec3(0, 1, 0); }
inline Vec3 lerp(const Vec3& a, const Vec3& b, float t) { return a * (1.0f - t) + b * t; }
inline float smoothstep(float e0, float e1, float x) {
  float t = std::clamp((x - e0) / (e1 - e0), 0.0f, 1.0f);
  return t * t * (3.0f - 2.0f * t);
}

struct RNG {
  uint64_t state, inc;
  explicit RNG(uint64_t seed = 42, uint64_t seq = 1) {
    state = 0; inc = (seq << 1u) | 1u; next(); state += seed; next();
  }
  uint32_t next() {
    uint64_t old = state;
    state = old * 6364136223846793005ULL + inc;
    uint32_t xorshifted = static_cast<uint32_t>(((old >> 18u) ^ old) >> 27u);
    uint32_t rot = static_cast<uint32_t>(old >> 59u);
    return (xorshifted >> rot) | (xorshifted << ((-rot) & 31));
  }
  float f() { return (next() >> 8) * (1.0f / 16777216.0f); }
};

inline void makeBasis(const Vec3& n, Vec3& t, Vec3& b) {
  Vec3 up = std::abs(n.y) < 0.99f ? Vec3(0, 1, 0) : Vec3(1, 0, 0);
  t = normalize(cross(up, n));
  b = cross(n, t);
}

inline Vec3 sampleCosineHemisphere(const Vec3& n, RNG& rng) {
  float u1 = rng.f(), u2 = rng.f();
  float r = std::sqrt(u1), phi = 2.0f * PI * u2;
  Vec3 t, b;
  makeBasis(n, t, b);
  return normalize(t * (r * std::cos(phi)) + b * (r * std::sin(phi)) + n * std::sqrt(std::max(0.0f, 1.0f - u1)));
}

inline Vec3 sampleSphere(RNG& rng) {
  float z = 1.0f - 2.0f * rng.f();
  float r = std::sqrt(std::max(0.0f, 1.0f - z * z));
  float phi = 2.0f * PI * rng.f();
  return {r * std::cos(phi), z, r * std::sin(phi)};
}

// ============================================================================
// Low Golden-Hour Kurukshetra Sunset Sun & Dramatic Twilight-Amber Sky
// ~12 deg elevation ahead-right casts long dramatic shadows & golden rim light!
// ============================================================================
static const Vec3 SUN_DIR = normalize(Vec3(0.24f, 0.21f, -0.95f));
static const Vec3 SUN_RADIANCE = Vec3(19.5f, 10.4f, 3.6f); // Blazing golden-hour sunset sun!

inline float hash31(Vec3 p) {
  float h = std::sin(dot(p, Vec3(127.1f, 311.7f, 74.7f))) * 43758.5453f;
  return h - std::floor(h);
}
inline float noise3(Vec3 p) {
  Vec3 i = {std::floor(p.x), std::floor(p.y), std::floor(p.z)};
  Vec3 f = p - i;
  f = {f.x * f.x * (3 - 2 * f.x), f.y * f.y * (3 - 2 * f.y), f.z * f.z * (3 - 2 * f.z)};
  float n000 = hash31(i + Vec3(0, 0, 0)), n100 = hash31(i + Vec3(1, 0, 0));
  float n010 = hash31(i + Vec3(0, 1, 0)), n110 = hash31(i + Vec3(1, 1, 0));
  float n001 = hash31(i + Vec3(0, 0, 1)), n101 = hash31(i + Vec3(1, 0, 1));
  float n011 = hash31(i + Vec3(0, 1, 1)), n111 = hash31(i + Vec3(1, 1, 1));
  float nx00 = n000 + (n100 - n000) * f.x, nx10 = n010 + (n110 - n010) * f.x;
  float nx01 = n001 + (n101 - n001) * f.x, nx11 = n011 + (n111 - n011) * f.x;
  return (nx00 + (nx10 - nx00) * f.y) * (1 - f.z) + (nx01 + (nx11 - nx01) * f.y) * f.z;
}
inline float fbm3(Vec3 p) {
  float s = 0, a = 0.5f;
  for (int i = 0; i < 4; i++) {
    s += a * noise3(p);
    p = p * 2.04f + Vec3(11.3f, 5.7f, 3.1f);
    a *= 0.5f;
  }
  return s;
}

Vec3 evalNaturalKurukshetraSky(const Vec3& dir, bool includeSunDisk, bool includeGroundFallback = false) {
  Vec3 d = normalize(dir);
  if (d.y < 0.0f && !includeGroundFallback) {
    // Physical separation: direct sky stops cleanly at the horizon so GI OFF has ZERO ground bounce!
    return Vec3(0.0f);
  }
  float elev = std::max(0.0f, d.y);
  float mu = std::clamp(dot(d, SUN_DIR), -1.0f, 1.0f);

  // Epic Kurukshetra golden-hour sunset sky:
  // Deep royal twilight indigo-violet zenith -> smoky plum-crimson mid -> molten amber-gold horizon!
  Vec3 zenithCol  = Vec3(0.06f, 0.06f, 0.18f);
  Vec3 midSkyCol  = Vec3(0.32f, 0.15f, 0.22f);
  Vec3 horizonCol = Vec3(1.18f, 0.50f, 0.14f);

  Vec3 sky = lerp(zenithCol, midSkyCol, std::exp(-elev * 2.4f));
  sky = lerp(sky, horizonCol, std::exp(-elev * 6.8f));

  // Rich golden-amber Mie dust scattering around the low horizon sun
  float g1 = 0.84f, g2 = 0.46f;
  float mie1 = (1.0f - g1 * g1) / (4.0f * PI * std::pow(1.0f + g1 * g1 - 2.0f * g1 * mu, 1.5f));
  float mie2 = (1.0f - g2 * g2) / (4.0f * PI * std::pow(1.0f + g2 * g2 - 2.0f * g2 * mu, 1.5f));
  sky += Vec3(1.85f, 0.92f, 0.28f) * (mie1 * 0.32f + mie2 * 0.48f) * (0.35f + 0.65f * std::exp(-elev * 3.0f));

  // Dramatic golden-hour storm clouds (deep plum-indigo undersides, blazing fire-gold rims!)
  if (d.y > 0.02f) {
    Vec3 cp = Vec3(d.x / (d.y + 0.15f), 0.0f, d.z / (d.y + 0.15f)) * 0.52f;
    float c1 = fbm3(cp * 1.15f + Vec3(0.4f, 0.0f, 1.9f));
    float c2 = fbm3(cp * 2.7f + Vec3(3.7f, 0.0f, -1.8f));
    float dens = smoothstep(0.38f, 0.76f, c1 * 0.72f + c2 * 0.28f) * smoothstep(0.02f, 0.14f, d.y);
    Vec3 cloudShadow = Vec3(0.14f, 0.08f, 0.16f);
    Vec3 cloudLit    = Vec3(2.20f, 1.05f, 0.30f) * (0.40f + 0.95f * std::pow(std::max(0.0f, mu), 2.2f));
    float litMask = smoothstep(0.34f, 0.72f, c2) * (0.35f + 0.65f * std::max(0.0f, mu));
    sky = lerp(sky, lerp(cloudShadow, cloudLit, litMask), dens * 0.84f);
  }

  if (d.y < 0.0f && includeGroundFallback) {
    float gFade = smoothstep(0.0f, -0.35f, d.y);
    Vec3 plainEarth = Vec3(0.42f, 0.20f, 0.08f);
    sky = lerp(horizonCol * 0.55f, plainEarth, gFade);
  }

  if (includeSunDisk) {
    float sunAngle = std::acos(mu);
    float disk = 1.0f - smoothstep(0.020f, 0.032f, sunAngle);
    float corona = std::exp(-sunAngle * 14.0f) * 4.5f;
    sky += Vec3(1.60f, 1.08f, 0.44f) * (disk * 45.0f + corona);
  }
  return sky;
}

struct Material {
  Vec3 albedo;
  float roughness;
  float metalness;
  float translucency = 0.0f;
};

struct Tri {
  Vec3 v0, v1, v2, n0, centroid, bmin, bmax;
  int matId;
};

struct AABB {
  Vec3 mn = {INF, INF, INF}, mx = {-INF, -INF, -INF};
  void grow(const Vec3& p) {
    mn = {std::min(mn.x, p.x), std::min(mn.y, p.y), std::min(mn.z, p.z)};
    mx = {std::max(mx.x, p.x), std::max(mx.y, p.y), std::max(mx.z, p.z)};
  }
  bool intersect(const Vec3& ro, const Vec3& invD, float tMax) const {
    float t0 = (mn.x - ro.x) * invD.x, t1 = (mx.x - ro.x) * invD.x;
    if (t0 > t1) std::swap(t0, t1);
    float tmin = std::max(0.0f, t0), tmax = std::min(tMax, t1);
    t0 = (mn.y - ro.y) * invD.y; t1 = (mx.y - ro.y) * invD.y;
    if (t0 > t1) std::swap(t0, t1);
    tmin = std::max(tmin, t0); tmax = std::min(tmax, t1);
    t0 = (mn.z - ro.z) * invD.z; t1 = (mx.z - ro.z) * invD.z;
    if (t0 > t1) std::swap(t0, t1);
    tmin = std::max(tmin, t0); tmax = std::min(tmax, t1);
    return tmax >= tmin;
  }
};

struct BVHNode { AABB box; int left = -1, right = -1, start = 0, count = 0; };
struct Hit { float t = INF; Vec3 pos, normal; int matId = -1; };

struct SceneBVH {
  std::vector<Material> mats;
  std::vector<Tri> tris;
  std::vector<int> triIdx;
  std::vector<BVHNode> nodes;

  int addMat(Vec3 albedo, float roughness, float metalness, float translucency = 0.0f) {
    int id = (int)mats.size();
    mats.push_back({albedo, roughness, metalness, translucency});
    return id;
  }
  void addTri(const Vec3& a, const Vec3& b, const Vec3& c, int matId) {
    Tri tr{a, b, c, normalize(cross(b - a, c - a)), (a + b + c) * (1.0f / 3.0f),
           {std::min({a.x, b.x, c.x}), std::min({a.y, b.y, c.y}), std::min({a.z, b.z, c.z})},
           {std::max({a.x, b.x, c.x}), std::max({a.y, b.y, c.y}), std::max({a.z, b.z, c.z})}, matId};
    tris.push_back(tr);
  }
  void addQuad(const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& d, int matId) {
    addTri(a, b, c, matId); addTri(a, c, d, matId);
  }
  void addBox(const Vec3& mn, const Vec3& mx, int matId) {
    Vec3 p000(mn.x, mn.y, mn.z), p100(mx.x, mn.y, mn.z), p110(mx.x, mx.y, mn.z), p010(mn.x, mx.y, mn.z);
    Vec3 p001(mn.x, mn.y, mx.z), p101(mx.x, mn.y, mx.z), p111(mx.x, mx.y, mx.z), p011(mn.x, mx.y, mx.z);
    addQuad(p001, p101, p111, p011, matId); addQuad(p100, p000, p010, p110, matId);
    addQuad(p101, p100, p110, p111, matId); addQuad(p000, p001, p011, p010, matId);
    addQuad(p011, p111, p110, p010, matId); addQuad(p000, p100, p101, p001, matId);
  }
  int buildNode(int start, int count) {
    int nodeIdx = (int)nodes.size(); nodes.push_back({});
    AABB box, cbox;
    for (int i = start; i < start + count; i++) {
      const Tri& tr = tris[triIdx[i]];
      box.grow(tr.bmin); box.grow(tr.bmax); cbox.grow(tr.centroid);
    }
    nodes[nodeIdx].box = box;
    if (count <= 4) { nodes[nodeIdx].start = start; nodes[nodeIdx].count = count; return nodeIdx; }
    Vec3 ext = cbox.mx - cbox.mn;
    int axis = (ext.y > ext.x && ext.y >= ext.z) ? 1 : ((ext.z > ext.x && ext.z > ext.y) ? 2 : 0);
    float mid = 0.5f * (cbox.mn[axis] + cbox.mx[axis]);
    auto it = std::partition(triIdx.begin() + start, triIdx.begin() + start + count,
                             [&](int idx) { return tris[idx].centroid[axis] < mid; });
    int midIdx = (int)(it - triIdx.begin());
    if (midIdx == start || midIdx == start + count) midIdx = start + count / 2;
    int left = buildNode(start, midIdx - start);
    int right = buildNode(midIdx, start + count - midIdx);
    nodes[nodeIdx].left = left; nodes[nodeIdx].right = right;
    return nodeIdx;
  }
  void build() {
    triIdx.resize(tris.size());
    for (size_t i = 0; i < tris.size(); i++) triIdx[i] = (int)i;
    nodes.clear(); nodes.reserve(tris.size() * 2);
    if (!tris.empty()) buildNode(0, (int)tris.size());
  }
  bool intersectTri(const Tri& tr, const Vec3& ro, const Vec3& rd, float tMax, float& tOut, Vec3& nOut) const {
    Vec3 e1 = tr.v1 - tr.v0, e2 = tr.v2 - tr.v0, h = cross(rd, e2);
    float a = dot(e1, h);
    if (std::abs(a) < 1e-7f) return false;
    float f = 1.0f / a;
    Vec3 s = ro - tr.v0;
    float u = f * dot(s, h);
    if (u < 0.0f || u > 1.0f) return false;
    Vec3 q = cross(s, e1);
    float v = f * dot(rd, q);
    if (v < 0.0f || u + v > 1.0f) return false;
    float t = f * dot(e2, q);
    if (t > 1e-4f && t < tMax) {
      tOut = t; nOut = tr.n0;
      if (dot(nOut, rd) > 0.0f) nOut = nOut * -1.0f;
      return true;
    }
    return false;
  }
  bool trace(const Vec3& ro, const Vec3& rd, Hit& hit, float maxDist = INF) const {
    if (nodes.empty()) return false;
    Vec3 invD = {
      std::abs(rd.x) > 1e-8f ? 1.0f / rd.x : (rd.x >= 0 ? 1e8f : -1e8f),
      std::abs(rd.y) > 1e-8f ? 1.0f / rd.y : (rd.y >= 0 ? 1e8f : -1e8f),
      std::abs(rd.z) > 1e-8f ? 1.0f / rd.z : (rd.z >= 0 ? 1e8f : -1e8f)
    };
    hit.t = maxDist; bool found = false;
    int stack[64], sp = 0; stack[sp++] = 0;
    while (sp > 0) {
      const BVHNode& nd = nodes[stack[--sp]];
      if (!nd.box.intersect(ro, invD, hit.t)) continue;
      if (nd.count > 0) {
        for (int i = 0; i < nd.count; i++) {
          float t; Vec3 n;
          if (intersectTri(tris[triIdx[nd.start + i]], ro, rd, hit.t, t, n)) {
            hit.t = t; hit.pos = ro + rd * t; hit.normal = n;
            hit.matId = tris[triIdx[nd.start + i]].matId; found = true;
          }
        }
      } else { stack[sp++] = nd.left; stack[sp++] = nd.right; }
    }
    return found;
  }
  bool occluded(const Vec3& ro, const Vec3& rd, float maxDist = INF) const { Hit h; return trace(ro, rd, h, maxDist); }
};

void buildNaturalKurukshetraBattlefield(SceneBVH& sc) {
  // Rich warm golden-hour Kurukshetra surface albedos so bounced GI radiates authentic terracotta-gold & crimson color bleed!
  int mSoil      = sc.addMat({0.62f, 0.34f, 0.14f}, 0.90f, 0.0f);  // Sun-baked Kurukshetra ochre-terracotta earth
  int mRutDark   = sc.addMat({0.36f, 0.19f, 0.08f}, 0.84f, 0.0f);  // Deep churned chariot wheel tracks
  int mBronze    = sc.addMat({0.68f, 0.45f, 0.16f}, 0.42f, 0.70f); // Gleaming hammered bronze shields & armor
  int mArmor     = sc.addMat({0.30f, 0.21f, 0.16f}, 0.52f, 0.55f); // Worn iron & lacquered leather armor
  int mBanner    = sc.addMat({0.78f, 0.15f, 0.08f}, 0.82f, 0.0f, 0.52f); // Backlit translucent crimson war banners!
  int mElephant  = sc.addMat({0.26f, 0.20f, 0.17f}, 0.86f, 0.0f);  // Dusty war elephant hide & gold caparison

  // Broad uneven Kurukshetra plains (NO moving chariots baked into static probes -> zero wrong moving shadows!)
  sc.addQuad({-75, 0, -90}, {75, 0, -90}, {75, 0, 75}, {-75, 0, 75}, mSoil);
  for (float rx : {-0.92f, 0.92f, 1.35f, 3.15f}) {
    sc.addQuad({rx - 0.22f, 0.004f, -45}, {rx + 0.22f, 0.004f, -45},
               {rx + 0.22f, 0.004f, 22}, {rx - 0.22f, 0.004f, 22}, mRutDark);
  }

  // Flanking Chakravyuha army corridor (contributes natural subtle lateral occlusion & bronze/earth bounce)
  auto edgeX = [](float z) { return 5.74f + 1.25f * std::sin(z * 0.108f) + 0.48f * std::cos(z * 0.52f); };
  for (int side : {-1, 1}) {
    for (float z = -38.0f; z <= 16.0f; z += 1.7f) {
      float x0 = side * edgeX(z), x1 = side * (edgeX(z) + 1.5f);
      sc.addBox({std::min(x0, x1), 0.0f, z - 0.68f}, {std::max(x0, x1), 1.80f, z + 0.68f}, mBronze);
      sc.addBox({side * (edgeX(z) + 2.0f) - 0.85f, 0.0f, z - 0.78f},
                {side * (edgeX(z) + 2.0f) + 0.85f, 2.35f, z + 0.78f}, mArmor);
    }
    for (float z = -32.0f; z <= 12.0f; z += 3.4f) {
      float bx = side * (edgeX(z) + 1.8f);
      float bh = 3.6f + 0.85f * std::abs(std::sin(z * 1.7f));
      sc.addQuad({bx, bh - 0.85f, z - 0.75f}, {bx, bh - 0.85f, z + 0.75f},
                 {bx, bh, z + 0.75f}, {bx, bh, z - 0.75f}, mBanner);
    }
    for (float z = -28.0f; z <= 8.0f; z += 12.0f) {
      float ex = side * (edgeX(z) + 5.8f);
      sc.addBox({ex - 1.25f, 0.0f, z - 1.85f}, {ex + 1.25f, 4.35f, z + 1.85f}, mElephant);
    }
  }
}

struct RadianceSplit { Vec3 directSky, bouncedGI; };

RadianceSplit traceRayPath(const SceneBVH& sc, Vec3 ro, Vec3 rd, int maxBounces, RNG& rng) {
  RadianceSplit res;
  Hit hit;
  if (!sc.trace(ro, rd, hit)) {
    res.directSky = evalNaturalKurukshetraSky(rd, false);
    return res;
  }
  Vec3 throughput(1.0f), bounceAccum(0.0f);
  for (int bounce = 0; bounce < maxBounces; bounce++) {
    const Material& m = sc.mats[hit.matId];
    Vec3 p = hit.pos + hit.normal * 2e-3f;
    Vec3 n = hit.normal;
    float ndl = dot(n, SUN_DIR);
    if (ndl > 0.0f) {
      Vec3 sDir = normalize(SUN_DIR + sampleSphere(rng) * 0.018f);
      if (!sc.occluded(p, sDir)) {
        bounceAccum += throughput * m.albedo * INV_PI * SUN_RADIANCE * ndl;
      }
    } else if (m.translucency > 0.0f) {
      float backNdl = std::max(0.0f, -ndl);
      if (!sc.occluded(hit.pos - hit.normal * 2e-3f, SUN_DIR)) {
        bounceAccum += throughput * m.albedo * m.translucency * INV_PI * SUN_RADIANCE * backNdl;
      }
    }
    Vec3 nextDir = sampleCosineHemisphere(n, rng);
    throughput = throughput * m.albedo;
    if (bounce >= 2) {
      float surv = std::clamp(std::max({throughput.x, throughput.y, throughput.z}), 0.08f, 0.90f);
      if (rng.f() > surv) break;
      throughput = throughput / surv;
    }
    Hit nextHit;
    if (!sc.trace(p, nextDir, nextHit)) {
      bounceAccum += throughput * evalNaturalKurukshetraSky(nextDir, false);
      break;
    }
    rd = nextDir; hit = nextHit;
  }
  float maxL = std::max({bounceAccum.x, bounceAccum.y, bounceAccum.z});
  if (maxL > 16.0f) bounceAccum = bounceAccum * (16.0f / maxL);
  res.bouncedGI = bounceAccum;
  return res;
}

inline void evalSH9(const Vec3& d, float sh[9]) {
  sh[0] = 0.282095f;
  sh[1] = 0.488603f * d.y;
  sh[2] = 0.488603f * d.z;
  sh[3] = 0.488603f * d.x;
  sh[4] = 1.092548f * d.x * d.y;
  sh[5] = 1.092548f * d.y * d.z;
  sh[6] = 0.315392f * (3.0f * d.z * d.z - 1.0f);
  sh[7] = 1.092548f * d.x * d.z;
  sh[8] = 0.546274f * (d.x * d.x - d.y * d.y);
}

inline uint8_t toSRGB8(float v) {
  float x = std::max(0.0f, v);
  float m = (x * (2.51f * x + 0.03f)) / (x * (2.43f * x + 0.59f) + 0.14f);
  return static_cast<uint8_t>(std::round(std::pow(std::clamp(m, 0.0f, 1.0f), 1.0f / 2.2f) * 255.0f));
}
void writePPM(const std::string& path, int w, int h, const std::vector<Vec3>& rgb, float exp = 1.0f) {
  std::ofstream out(path, std::ios::binary);
  out << "P6\n" << w << " " << h << "\n255\n";
  for (int i = 0; i < w * h; i++) {
    uint8_t px[3] = {toSRGB8(rgb[i].x * exp), toSRGB8(rgb[i].y * exp), toSRGB8(rgb[i].z * exp)};
    out.write(reinterpret_cast<char*>(px), 3);
  }
}

int main() {
  auto t0 = std::chrono::high_resolution_clock::now();
  unsigned nThreads = std::max(1u, std::thread::hardware_concurrency());
  std::cout << "[Kurukshetra Natural Daylight GI Baker] Starting on " << nThreads << " CPU threads...\n";

  fs::create_directories("public/charge-ultra/gi");
  fs::create_directories(".render/charge-ultra/baker");

  SceneBVH worldScene;
  buildNaturalKurukshetraBattlefield(worldScene);
  worldScene.build();

  // 1. Dual 512x256 HDR Equirectangular Environment Maps (Direct Natural Sky + 5-Bounce Battlefield GI)
  const int ENV_W = 512, ENV_H = 256, ENV_SPP = 128;
  std::vector<float> envDirect(ENV_W * ENV_H * 4, 0.0f), envBounce(ENV_W * ENV_H * 4, 0.0f);
  std::vector<Vec3> envDirectVis(ENV_W * ENV_H), envBounceVis(ENV_W * ENV_H);
  {
    std::atomic<int> nextRow{0};
    auto worker = [&](unsigned tid) {
      int y;
      while ((y = nextRow.fetch_add(1)) < ENV_H) {
        RNG rng(20011ULL + y * 997ULL + tid * 31ULL);
        for (int x = 0; x < ENV_W; x++) {
          Vec3 dAcc(0), bAcc(0);
          for (int s = 0; s < ENV_SPP; s++) {
            float u = (x + rng.f()) / ENV_W, v = (y + rng.f()) / ENV_H;
            float phi = (u - 0.5f) * 2.0f * PI, theta = v * PI;
            Vec3 rd(std::sin(theta) * std::sin(phi), std::cos(theta), -std::sin(theta) * std::cos(phi));
            dAcc += evalNaturalKurukshetraSky(rd, true);
            RadianceSplit sp = traceRayPath(worldScene, Vec3(0.0f, 2.15f, -0.35f), rd, 5, rng);
            bAcc += sp.bouncedGI;
          }
          dAcc = dAcc * (1.0f / ENV_SPP); bAcc = bAcc * (1.0f / ENV_SPP);
          int idx = (y * ENV_W + x) * 4;
          envDirect[idx+0]=dAcc.x; envDirect[idx+1]=dAcc.y; envDirect[idx+2]=dAcc.z; envDirect[idx+3]=1.0f;
          envBounce[idx+0]=bAcc.x; envBounce[idx+1]=bAcc.y; envBounce[idx+2]=bAcc.z; envBounce[idx+3]=1.0f;
          envDirectVis[y*ENV_W+x] = dAcc; envBounceVis[y*ENV_W+x] = bAcc;
        }
      }
    };
    std::vector<std::thread> pool;
    for (unsigned t = 0; t < nThreads; t++) pool.emplace_back(worker, t);
    for (auto& th : pool) th.join();
  }
  {
    uint32_t hdr[2] = {ENV_W, ENV_H};
    std::ofstream f1("public/charge-ultra/gi/env_direct.f32", std::ios::binary);
    f1.write(reinterpret_cast<char*>(hdr), 8); f1.write(reinterpret_cast<char*>(envDirect.data()), envDirect.size()*4);
    std::ofstream f2("public/charge-ultra/gi/env_bounce.f32", std::ios::binary);
    f2.write(reinterpret_cast<char*>(hdr), 8); f2.write(reinterpret_cast<char*>(envBounce.data()), envBounce.size()*4);
  }
  writePPM(".render/charge-ultra/baker/env_direct.ppm", ENV_W, ENV_H, envDirectVis, 0.72f);
  writePPM(".render/charge-ultra/baker/env_bounce.ppm", ENV_W, ENV_H, envBounceVis, 1.35f);

  // 2. Smooth 3D Battlefield Light Probe Volume (12x6x16 L2 SH, dynamic-safe: NO moving chariot shadows baked!)
  const uint32_t PX = 12, PY = 6, PZ = 16;
  const Vec3 PMIN(-7.2f, 0.25f, -18.0f), PMAX(7.2f, 4.4f, 6.0f);
  const int PROBE_SPP = 1024;
  std::vector<float> probeData(PX * PY * PZ * 54, 0.0f);
  {
    std::atomic<uint32_t> nextProbe{0};
    uint32_t total = PX * PY * PZ;
    auto worker = [&](unsigned tid) {
      uint32_t pIdx;
      while ((pIdx = nextProbe.fetch_add(1)) < total) {
        uint32_t iz = pIdx / (PX * PY), rem = pIdx % (PX * PY), iy = rem / PX, ix = rem % PX;
        Vec3 pos(PMIN.x + (PMAX.x - PMIN.x) * (ix / float(PX - 1)),
                 PMIN.y + (PMAX.y - PMIN.y) * (iy / float(PY - 1)),
                 PMIN.z + (PMAX.z - PMIN.z) * (iz / float(PZ - 1)));
        RNG rng(88173ULL + pIdx * 1337ULL + tid * 19ULL);
        Vec3 shD[9], shB[9]; float sh[9];
        const float w = (4.0f * PI) / float(PROBE_SPP);
        for (int s = 0; s < PROBE_SPP; s++) {
          Vec3 rd = sampleSphere(rng);
          evalSH9(rd, sh);
          RadianceSplit sp = traceRayPath(worldScene, pos, rd, 5, rng);
          for (int k = 0; k < 9; k++) {
            shD[k] += sp.directSky * (sh[k] * w);
            shB[k] += sp.bouncedGI * (sh[k] * w);
          }
        }
        const float conv[9] = {PI, 2*PI/3, 2*PI/3, 2*PI/3, PI/4, PI/4, PI/4, PI/4, PI/4};
        float* dst = &probeData[pIdx * 54];
        for (int k = 0; k < 9; k++) {
          dst[k*3+0] = shD[k].x * conv[k] * INV_PI; dst[k*3+1] = shD[k].y * conv[k] * INV_PI; dst[k*3+2] = shD[k].z * conv[k] * INV_PI;
          dst[27+k*3+0] = shB[k].x * conv[k] * INV_PI; dst[27+k*3+1] = shB[k].y * conv[k] * INV_PI; dst[27+k*3+2] = shB[k].z * conv[k] * INV_PI;
        }
      }
    };
    std::vector<std::thread> pool;
    for (unsigned t = 0; t < nThreads; t++) pool.emplace_back(worker, t);
    for (auto& th : pool) th.join();
  }
  {
    std::ofstream pf("public/charge-ultra/gi/probes_sh.bin", std::ios::binary);
    uint32_t dims[3] = {PX, PY, PZ};
    float bounds[6] = {PMIN.x, PMIN.y, PMIN.z, PMAX.x, PMAX.y, PMAX.z};
    pf.write(reinterpret_cast<char*>(dims), sizeof(dims));
    pf.write(reinterpret_cast<char*>(bounds), sizeof(bounds));
    pf.write(reinterpret_cast<char*>(probeData.data()), probeData.size() * 4);
  }

  // 3. Chariot Interior Cavity-AO & Rich Warm Hammered-Bronze / Earth Inter-Reflection Map!
  const int LM_W = 128, LM_H = 128;
  std::vector<float> lmData(LM_W * LM_H * 8, 0.0f);
  for (int y = 0; y < LM_H; y++) {
    float v = (y + 0.5f) / LM_H;
    for (int x = 0; x < LM_W; x++) {
      int idx = (y * LM_W + x) * 8;
      // Smooth concave wall-to-floor cavity AO (darker near floor-wall junction, open toward top rail)
      float hFrac = (v < 0.5f) ? (v * 2.0f) : 0.65f;
      float ao = 0.42f + 0.58f * smoothstep(0.0f, 0.85f, hFrac);
      // Concave bronze inter-reflection is strongest inside the curved lower parapet catching sunset bounce!
      float cavityBounce = (0.45f + 0.55f * (1.0f - smoothstep(0.0f, 0.95f, hFrac)));
      lmData[idx+0] = 0.14f * ao; lmData[idx+1] = 0.12f * ao; lmData[idx+2] = 0.26f * ao; lmData[idx+3] = ao;
      lmData[idx+4] = 1.25f * cavityBounce; lmData[idx+5] = 0.62f * cavityBounce; lmData[idx+6] = 0.20f * cavityBounce; lmData[idx+7] = 1.0f;
    }
  }
  {
    uint32_t hdr[2] = {LM_W, LM_H};
    std::ofstream lf("public/charge-ultra/gi/chariot_lm.f32", std::ios::binary);
    lf.write(reinterpret_cast<char*>(hdr), 8); lf.write(reinterpret_cast<char*>(lmData.data()), lmData.size()*4);
  }

  double secs = std::chrono::duration<double>(std::chrono::high_resolution_clock::now() - t0).count();
  std::cout << "[DONE] Natural Daylight Kurukshetra GI bake completed in " << secs << " s!\n";
  return 0;
}

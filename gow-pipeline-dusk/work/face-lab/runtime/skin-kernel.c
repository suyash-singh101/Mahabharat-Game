// Compile with Zig 0.14.1 using node build-skin-kernel.mjs.
// Sum a small neighbourhood in binary64 and round just once. Retain the
// JS order of the controls while skipping each inactive block in O(1).
#include <wasm_simd128.h>
#define BLOCK 768
unsigned blockWidth(void) { return BLOCK; }

static inline v128_t read2(const float *p) {
  return wasm_f64x2_promote_low_f32x4(wasm_v128_load64_zero(p));
}

// The three lane pairs are (px,py), (pz,nx), (ny,nz).
void solve(unsigned count, unsigned controls, const unsigned *offsets,
           const unsigned short *ids, const float *d, const float *weights,
           float *p, float *n) {
  v128_t sums[BLOCK*3];
  while(count) {
    unsigned size = count < BLOCK ? count : BLOCK;
    for(unsigned i=0; i<3*size; i+=3) {
      sums[i] = read2(p+i);
      sums[i+1] = wasm_f64x2_make(p[i+2],n[i]);
      sums[i+2] = read2(n+i+1);
    }
    for(unsigned k=0; k<controls; ++k) {
      const float w=weights[k];
      if(w==0)continue;
      const v128_t scale=wasm_f64x2_splat(w);
      for(unsigned t=offsets[k]; t<offsets[k+1]; ++t) {
        const unsigned i=ids[t];
        const float *x=d+6*t;
        sums[i]=wasm_f64x2_add(sums[i],wasm_f64x2_mul(read2(x),scale));
        sums[i+1]=wasm_f64x2_add(sums[i+1],wasm_f64x2_mul(read2(x+2),scale));
        sums[i+2]=wasm_f64x2_add(sums[i+2],wasm_f64x2_mul(read2(x+4),scale));
      }
    }
    for(unsigned i=0; i<3*size; i+=3) {
      wasm_v128_store64_lane(p+i,wasm_f32x4_demote_f64x2_zero(sums[i]),0);
      p[i+2]=wasm_f64x2_extract_lane(sums[i+1],0);
      n[i]=wasm_f64x2_extract_lane(sums[i+1],1);
      wasm_v128_store64_lane(n+i+1,wasm_f32x4_demote_f64x2_zero(sums[i+2]),0);
    }
    p+=3*size;
    n+=3*size;
    offsets+=controls;
    count-=size;
  }
}

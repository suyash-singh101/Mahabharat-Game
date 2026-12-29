// g++ -std=c++17 -O3 -ffast-math -pthread sky-bake.cpp -o work/atmosphere/clouds
// work/atmosphere/clouds | ffmpeg -f rawvideo -pix_fmt rgb24 -s 6144x1536 -i - -frames:v 1 -y sky-clouds.png
// work/atmosphere/clouds --veil | ffmpeg -f rawvideo -pix_fmt rgb24 -s 1024x1024 -i - -frames:v 1 -y sky-veil.png
// Straight-line extinction through a sheet of stratocumulus over a 13.2 km
// toroidal weather field. The lookup stores opacity, direct and ambient
// responses; color, aerial perspective, thin veil and sun remain live.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <thread>
#include <atomic>
#include <vector>
using namespace std;
constexpr float PI=3.14159265358979f;
constexpr int N=1024,L=64;
constexpr float sector=13.2f,base=1.28f,depth=.581f,dH=depth/L,invPitch=N/sector;
constexpr float sunX=.24f,sunZ=-.95f,sunY=.21f;
constexpr unsigned mask=N-1;
constexpr float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.f,1.f);}
float mix(float a,float b,float t){return a+t*(b-a);}
float s(float x){x=sat(x);return x*x*(3-2*x);}
template<class F> void parallel(int size,F f) {
 atomic<int> next{0}; vector<thread> workers;
 for(int k=0;k<8;k++)workers.emplace_back([&](){
   for(;;){int n=next.fetch_add(1);if(n>=size)return;f(n);}
 });
 for(auto& worker:workers)worker.join();
}
// Rotated, tileable band-limited lattice noise, [-1,1].
inline uint32_t hash32(uint32_t n){
 n ^= n>>16; n*=0x7feb352dU; n^=n>>15; n*=0x846ca68bU; n^=n>>16; return n;
}
inline float rv(int x,int y,int z,int m,unsigned seed){
 uint32_t n=hash32((x&m)+((y&m)<<12)+z*2341389381u+seed*153953u);
 return n*(2.f/4294967296.f)-1.f;
}
float noise3(float u,float v,float h,int r,int seed) {
 u*=r;v*=r;h*=r;
 int x=floorf(u),y=floorf(v),z=floorf(h);
 float a=s(u-x),b=s(v-y),c=s(h-z);
 auto n=[&](int l){
   return mix(mix(rv(x,y,l,r-1,seed),rv(x+1,y,l,r-1,seed),a),
              mix(rv(x,y+1,l,r-1,seed),rv(x+1,y+1,l,r-1,seed),a),b);
 };
 return mix(n(z),n(z+1),c);
}
float n2(float u,float v,int r,int seed){
 u*=r;v*=r;
 int x=floorf(u),y=floorf(v);
 float a=s(u-x),b=s(v-y);
 int m=r-1;
 return mix(mix(rv(x,y,0,m,seed),rv(x+1,y,0,m,seed),a),
            mix(rv(x,y+1,0,m,seed),rv(x+1,y+1,0,m,seed),a),b);
}
struct Cell{float density,beam,ambient;};
struct Weather{float x,z,amount,thickness,base;};
vector<Weather> weather(N*N);
vector<Cell> vox(size_t(N)*N*L);
inline Cell sample(int i,float x,float z){
 int a=floorf(x),b=floorf(z);
 float u=x-a,v=z-b;
 auto f=[&](int y){return &vox[(i*N+(y&mask))*N];};
 auto blend=[](const Cell&A,const Cell&B,float t){
    return Cell{mix(A.density,B.density,t),mix(A.beam,B.beam,t),mix(A.ambient,B.ambient,t)};
 };
 return blend(blend(f(b)[a&mask],f(b)[(a+1)&mask],u),blend(f(b+1)[a&mask],f(b+1)[(a+1)&mask],u),v);
}
void bake(){
 parallel(N,[](int j){
  for(int i=0;i<N;i++){
    float x=i/float(N),z=j/float(N);
    float warp=n2(x,z,4,800)+.31f*n2(x+z,x-z,8,801)+.11f*n2(x,z,32,812);
    float u=x+.039f*warp, v=z+.028f*warp+.029f*n2(x,z,4,842);
    float broad=n2(u,v,4,9);
    float cover=.51f*broad+.34f*n2(u+v,u-v,8,10)+.22f*n2(u,v,16,11)+.14f*n2(2*u+v,2*v-u,16,12)+.084f*n2(u,v,64,13);
    float detail=.19f*n2(u-v,u+v,32,3)+.107f*n2(u,v,128,7)+.069f*n2(u-v,u+v,128,61)+.040f*n2(u,v,512,62);
    float thickness=.52f+.21f*cover+.2f*n2(u,v,8,73);
    float cloudBase=.265f+.111f*n2(u,v,4,83)+.061f*n2(u,v,16,84)+.021f*n2(u,v,64,85);
    weather[j*N+i]=Weather{u,v,cover+detail,thickness,cloudBase};
  }
 });
 parallel(L,[](int k){
   float h=(k+.5f)/L;
   for(int j=0;j<N;j++)for(int i=0;i<N;i++){
    auto&w=weather[j*N+i];
    float height=(h-w.base)/w.thickness;
    Cell& cell=vox[(k*N+j)*N+i];
    if(height<-.21f||height>1.20f||w.amount<-.52f)continue;
    float u=w.x-h*.022f,v=w.z+h*.006f,q=h*.093f;
    float billow=.226f*noise3(u,v,q,16,24)+.172f*noise3(v,u+v,q,32,20)+.125f*noise3(u,v,q,64,18)+.098f*noise3(u+v,v-u,q,128,23)+.069f*noise3(u,v,q,256,21)+.046f*noise3(v,u,q,512,74);
    float bottom=.63f*max(0.f,(.15f-height)*3.8f);
    float top=.86f*max(0.f,(height-.27f)*1.42f);
    float cloud=w.amount+billow-.13f-bottom*bottom-top*top;
    float d=s(cloud*2.8f);
    cell.density=d*(.61f+.32f*s(height*2.2f))*14.3f*dH;
   }
 });
 // Self-shadowing via an upwind transport sweep from the top of the slab.
 float stepX=sunX/sunY*dH*invPitch,stepZ=sunZ/sunY*dH*invPitch;
 for(int k=L-1;k>=0;k--){
  parallel(N,[=](int j){
   for(int i=0;i<N;i++){
    auto&cell=vox[(k*N+j)*N+i];
    auto next=k==L-1?Cell{0,1,1}:sample(k+1,i+stepX,j+stepZ);
    cell.beam=next.beam*expf(-.503f*(next.density+cell.density)/sunY);
    auto above=k==L-1?Cell{0,1,1}:vox[((k+1)*N+j)*N+i];
    cell.ambient=above.ambient*expf(-.487f*(above.density+cell.density));
   }
  });
 }
}
// High wind shears long ice filaments. Compute a toroidally continuous
// scalar field in horizontal coordinates, plus two erosion channels.
void makeVeil(){
 constexpr int W=1024;
 vector<uint8_t> image(W*W*3);
 parallel(W,[&](int row){
   for(int i=0;i<W;i++){
     float x=float(i)/W,y=float(row)/W;
     float v=y+.087f*n2(x,y,2,40)+.046f*n2(x,y,4,41)+.012f*n2(x,y,8,42)
      +.006f*n2(x-y,y+x,16,43)+.002f*n2(x,y,64,61)+.001f*n2(x,y,128,44);
     float u=x+.043f*n2(x,v,4,345);
     float a=.59f*n2(u,v,4,130)+.38f*n2(u,2*v,8,772)+.286f*n2(u,4*v,16,542)
      +.185f*n2(u,5*v,32,827)+.11f*n2(u,5*v,64,178)+.062f*n2(u,5*v,128,652);
     float b=.5f*n2(x,y,16,23)+.36f*n2(x-y,x+y,32,24)+.19f*n2(x,y,128,25)+.128f*n2(x,y,256,26);
     float c=.5f*n2(x,y,16,33)+.36f*n2(x-y,x+y,32,34)+.19f*n2(x,y,128,35)+.128f*n2(x,y,256,36);
     auto p=&image[(row*W+i)*3];
     p[0]=uint8_t(255*sat(.48f+.57f*a));
     p[1]=uint8_t(255*sat(.5f+.58f*b));
     p[2]=uint8_t(255*sat(.5f+.58f*c));
   }
 });
 fwrite(image.data(),1,image.size(),stdout);
}
int main(int argc,char**argv){
 if(argc>1&&argv[1][0]=='-'){makeVeil();return 0;}
 const int W=argc>1?atoi(argv[1]):6144,H=W/4;
 float x=argc>2?atof(argv[2]):.21f,z=argc>3?atof(argv[3]):.31f;
 bake();
 vector<uint8_t> rgb(3*W*H);
 parallel(H,[&](int row){
   // An elevation coordinate biased toward the horizon.
   float t=(H-.5f-row)/H,a=t*(.62f+.38f*t)*PI*.5f;
   float dy=sinf(a),factor=cosf(a)/max(.012f,dy)*invPitch;
   if(dy<.024f)return;
   for(int i=0;i<W;i++){
     float longitude=((i+.5f)/W-.5f)*2*PI;
     float dx=sinf(longitude)*factor,dz=-cosf(longitude)*factor;
     float beam=0,ambient=0,T=1;
     int ns=dy<.25f?3:dy<.58f?2:1;
     for(int k=0;k<L&&T>.0035f;k++){
       for(int l=0;l<ns;l++){
        float h=base+(k+(l+.5f)/ns)*dH;
        Cell cell=sample(k,x*N+dx*h,z*N+dz*h);
        if(cell.density>0){
          float transport=expf(-cell.density/(dy*ns));
          float scatter=T*(1-transport);
          beam+=scatter*cell.beam;ambient+=scatter*cell.ambient;
          T*=transport;
        }
       }
     }
     auto dst=&rgb[(row*W+i)*3];
     dst[0]=uint8_t(255.49f*sat(1-T));
     dst[1]=uint8_t(255.49f*sqrtf(sat(beam)));
     dst[2]=uint8_t(255.49f*sqrtf(sat(ambient)));
   }
 });
 fwrite(rgb.data(),1,rgb.size(),stdout);
}

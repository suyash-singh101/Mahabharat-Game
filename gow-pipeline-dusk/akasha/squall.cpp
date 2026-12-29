// Offline optical cache for the low, late-afternoon weather. X crosses
// the solar meridian, Y is vertical and positive Z faces the sunset.
// All dimensions below are metres. Build with bake-squall.mjs.
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <thread>
#include <vector>
using namespace std;
namespace {
constexpr int W=416,H=96,D=416,L=W*H,N=L*D;
constexpr float dx=8.f,dy=8.f,base=-8.f;
using rgba=array<uint8_t,4>;
struct V {
 float x,y,z;
 V operator*(float k)const{return {x*k,y*k,z*k};}
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
};
inline float sat(float x){return min(1.f,max(0.f,x));}
inline float sq(float x){return x*x;}
inline float mix(float a,float b,float u){return a+(b-a)*u;}
inline float cubic(float a){return a*a*(3.f-2.f*a);}
inline float rise(float l,float r,float x){return cubic(sat((x-l)/(r-l)));}
constexpr uint32_t hx=0x882c6e17,hy=0x53721b57,hz=0x4ae19d43;
inline uint32_t hash32(uint32_t n){
 n=(n^n>>16)*0x7feb352du;
 n=(n^n>>15)*0x846ca68bu;
 return n^(n>>16);
}
inline float noise(V p){
 int x=floor(p.x),y=floor(p.y),z=floor(p.z);
 float u=cubic(p.x-x),v=cubic(p.y-y),w=cubic(p.z-z);
 uint32_t h=x*hx+y*hy+z*hz;
 auto row=[&](uint32_t j){
  return mix(float(hash32(j)),float(hash32(j+hx)),u);
 };
 float a=mix(row(h),row(h+hy),v),b=mix(row(h+hz),row(h+hz+hy),v);
 return mix(a,b,w)*(1.f/2147483648.f)-1.f;
}
// The peaks of the billows coalesce in the body of the cloud. A
// deformed cellular surface gives them a rounded silhouette.
float billow(V p){
 int x=floor(p.x),y=floor(p.y),z=floor(p.z);
 float best=1.6f;
 for(int k=z-1;k<=z+1;k++)for(int j=y-1;j<=y+1;j++)for(int i=x-1;i<=x+1;i++){
  uint32_t n=hash32(i*hx+j*hy+k*hz);
  float a=(i+.07f+.86f*float(n&1023)/1024)-p.x;
  float b=(j+.07f+.86f*float((n>>10)&1023)/1024)-p.y;
  float c=(k+.07f+.86f*float((n>>20)&1023)/1024)-p.z;
  best=min(best,a*a+b*b+c*c);
 }
 return .529f-sqrt(best);
}
float cloud[N],dust[N],shadow[N],ceiling[N];
// Centerline, width and height of the convective cells on either side
// of the opening. Tilted bases are lower at the upwind edge.
struct Bank {
 float bearing,range,width,depth,y,height,slope;
 float c=cos(bearing),s=sin(bearing);
};
const Bank cells[]={
 {-.858,1288,719,292,135,516,-.087},
 {-.571,1168,403,227,231,426,.09},
 {-.321,1394,291,115,324,245,.152},
 {-.218,958,312,115,317,102,-.164},
 {-.256,748,253,62,196,55,.238},
 {-.196,1124,238,73,97,29,.159},
 {.581,965,315,173,97,355,-.032},
 {.817,1150,597,298,105,542,.138},
 {.496,1245,266,104,282,195,.19},
 {.323,1054,178,90,107,78,-.032},
 {.155,1289,134,68,71,29,.122},
 {1.081,706,446,137,172,219,.043},
 {1.549,1163,355,219,122,372,.163},
 {1.427,1370,384,99,139,96,.04},
 {1.978,1322,314,172,168,233,.17},
 {2.341,934,598,169,238,93,.03},
 {2.617,1115,583,245,74,432,-.112},
 {3.094,1295,249,114,142,151,.181},
 {-2.771,816,296,128,154,305,-.11},
 {-2.522,1093,344,219,95,345,-.14},
 {-2.11,1254,289,225,176,226,.136},
 {-1.783,782,364,96,168,194,-.019},
 {-1.623,1389,641,305,74,449,-.213},
 {-1.345,1171,351,142,205,179,.12}
};
struct Cell{float h,top,r,t;};
rgba result[N];
void column(int i,int k){
 const float x=dx*(i+.5f-W/2),z=dx*(k+.5f-D/2),r=hypot(x,z);
 if(r<457||r>1623)return;
 const V m={x,0,z};
 const float angle=atan2(x,z);
 const float edge=rise(457,706,r)*(1-rise(1433,1623,r));
 const float district=noise(m*.00167f+V{2,19,5});
 const float front=noise(m*.00319f+V{1.7,9.1,7});
 const float air=noise(m*.00639f+V{9.2,3.1,1.3});
 const float crest=noise(m*.0085f+V{107,17,104});
 Cell list[sizeof(cells)/sizeof(cells[0])];
 int n=0;
 for(const auto &bank:cells){
   float lateral=x*bank.c-z*bank.s;
   float u=(lateral+37*air+18*crest)/bank.width;
   float v=(z*bank.c+x*bank.s-bank.range+42*district+26*front)/bank.depth;
   float a=sqrt(u*u+v*v);
   if(a>1.33f)continue;
   float y=bank.y+bank.slope*lateral+25*front+21*air+9*crest;
   float scale=.58f+.49f*sqrt(max(0.f,1.f-a*a));
   list[n++]={y,y+bank.height*scale*(.96f+.22f*district+.17f*air),a,bank.height};
 }
 const float line=1050.f+143.f*sin(3.11f*sin(angle)+.83f)+73*district;
 const float arc=.85f+.23f*noise(m*.0016f+V{13.2,16.8,12.4});
 const float shift=52*air+38*crest;
 const float middle=113.f+46.f*district+42.f*front+23.f*air;
 const float lift=34+64*rise(-.37f,.61f,district)+27*front;
 // Coarse mineral aerosol gathers in a shallow, ragged gust front.
 // Cold outflow catches warm air at its leading edge. Shear the
 // lower roll under the main anvil and let detached wisps survive
 // beyond its taper. All distances are in the sun-aligned plane.
 const float chord=x+348.f;
 const float reach=rise(-1190,-758,x)*(1.f-rise(-179,222,x+122*air+42*crest));
 const float frontZ=815+.217f*chord+.00028f*chord*chord+78*front+31*air+22*crest;
 const float baseY=195+.096f*chord-19*district+27*front+12*air;
 const float dry=.38f+.59f*rise(-.96f,.76f,front+.46f*air);
 const float gap=40.2f+21.6f*sin(x*.021f+1.17f)+23.f*front;
 float skylight=0;
 for(int j=H-1;j>=0;j--){
  const float y=base+(j+.5f)*dy;
  const int q=k*L+j*W+i;
  const V p={x+.19f*y,y*1.263f,z-.22f*y};
  const V d=p+V{135*district+27*front,39*air,67*front};
  const float b=noise(d*.00376f+V{.8f,4,8});
  const float roll=noise(p*.00833f+V{5.9f,2,9});
  const float twist=noise(p*.0148f+V{-.5f,3.2f,7});
  const float curl=noise(p*.0293f+V{7.3f,4,29});
  const V turn=d+V{roll*41+twist*16,18*b+roll*14,20*roll+9*twist};
  const float dome=billow(turn*.0057f);
  const float bulb=billow(turn*.0146f+V{29,88,3});
  const float detail=.45f*roll+.218f*twist+.145f*curl+.72f*bulb;
  float density=0;
  for(int a=0;a<n;a++){
    auto c=list[a];
    float rollY=23*roll+11*twist+57*dome+19*bulb;
    float scale=1.f-.63f*rise(83.f,311.f,c.t);
    float h=y+.23f*detail*28.f;
    float lower=h-c.h+rollY*.68f;
    float upper=c.top-h+rollY+27*roll+53*dome;
    float rim=(1.f-c.r)*166.f+67*dome+26*b+20*detail;
    float sdf=min(rim,min(upper,lower));
    float amount=rise(-12.f,27.f,sdf);
    float shape=sat(.91f+.27f*b+.356f*detail+.36f*dome);
    density=max(density,amount*shape*(1.f-.44f*scale));
  }
  if(reach>0&&z>340){
   const float down=y-baseY;
   const float cross=z-frontZ+.91f*down+39*b+18*roll+9*twist;
   const float z0=cross/(126+31*roll);
   const float y0=(down+15*roll+21*bulb+27*dome)/(36+15*front);
   const float arcus=1.f-sqrt(z0*z0+y0*y0);
   const float stratus=rise(-.41f,.38f,arcus+1.04f*detail+.284f*twist-.35f*curl);
   const float scrape=1.f-sqrt(sq((cross+4.f-68*air)/157.f)+sq((down+38-19*detail)/15.f));
   float fractus=rise(.02f,.86f,scrape+1.24f*detail+.24f*twist+.35f*b);
   density=max(density,reach*(.634f*stratus+.257f*fractus)*(.66f+.38f*roll+.56f*bulb));
  }
  const float ramp=y-.15076f*z;
  const float ellipse=sqrt(sq(x/198.f)+sq((ramp+12*roll+15*front)/87.f));
  if(z>0)density*=rise(.069f,.632f,ellipse+.12f*detail);
  float strip=1.f-fabs(y-middle-43.f*b-16.f*roll-18.f*detail)/(.48f*gap+6.f);
  float scud=rise(.196f,.92f,strip+.41f*detail)*rise(.27f,.72f,.34f*district+front+detail*.53f);
  if(z>0)scud*=rise(.23f,.86f,ellipse+.17f*roll);
   const float weight=rise(4.f,56.f,y)*(1.-rise(621,734,y));
  cloud[q]=weight*edge*sat(1.1f*density+.69f*scud)*(.73f+.27f*sat(.46f+.52f*detail));
  const float radius=220+48.f*front+91.f*b;
  const float wind=1.-abs(r-line-shift-53.f*roll+.79f*y)/max(52.f,radius);
  const float grad=rise(-31,38,lift-y+24*b+23*detail+31*wind);
  dust[q]=weight*edge*sat(.42f*grad*dry*(.21f+.79f*rise(-.34f,.92f,wind))*(.84f+.5f*detail))*arc;
  ceiling[q]=skylight;
  skylight+=dy*(.0196f*cloud[q]+.0068f*dust[q]);
 }
}
void trace(int i){
 // Ordered transport along the light axis. Integrate extinction before
 // quantizing. The angled ray intersects two rows in the next slice.
 constexpr float move=.15076f*dx/dy;
 const float length=dx*sqrt(1+move*move);
 for(int k=D-2;k>=0;k--){
  for(int j=0;j<H-1;j++){
   const int q=k*L+j*W+i;
   auto at=[&](int s){return shadow[s]+length*(.022f*cloud[s]+.0095f*dust[s]);};
   shadow[q]=mix(at(q+L),at(q+L+W),move);
  }
 }
}
inline uint8_t encode(float a){return (uint8_t)(255.f*sat(a)+.5f);}
void pack(int k){
 for(int j=0;j<H;j++)for(int i=0;i<W;i++){
  int q=k*L+j*W+i;
  float a=cloud[q],b=dust[q];
  // Empty space samples have a dark border on the transmittance terms.
  // Pad by one texel so linear filtering reaches the surface cleanly.
  if(a+b<.0002f&&i>0&&j>0&&k>0&&i+1<W&&j+1<H&&k+1<D){
    bool neighbor=false;
    for(int offset:{1,W,L})neighbor|=cloud[q-offset]+cloud[q+offset]+dust[q-offset]+dust[q+offset]>.001f;
    if(!neighbor)continue;
  }
  result[q]={encode(sqrt(a)),encode(1.f/(1.f+.51f*shadow[q])),
    encode(1.f/(1.f+.48f*ceiling[q])),encode(sqrt(b))};
 }
}
template<class F> void jobs(int n,F f){
 atomic<int> work{0};
 vector<thread> t;
 for(int j=0;j<min(16u,max(1u,thread::hardware_concurrency()));j++){
  t.emplace_back([&](){for(;;){int i=work++;if(i>=n)break;f(i);}});
 }
 for(auto &s:t)s.join();
}
}
int main(){
 jobs(D,[](int k){for(int i=0;i<W;i++)column(i,k);});
 jobs(W,trace);
 jobs(D,pack);
 uint32_t header[4]={W,H,D,8};
 fwrite(header,4,4,stdout);
 fwrite(result,sizeof(rgba),N,stdout);
}

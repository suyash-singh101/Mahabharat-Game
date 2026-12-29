// Offline APIC water cache. Q1 transfer on a MAC grid, solid-velocity
// Neumann conditions, atmospheric free surface, volume correction. In this
// file x is across the boot, y towards the toe and z is vertical.
// clang++ -O3 -std=c++17 -ffast-math akasha/splash.cpp -o work/akash/splash
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <cstdlib>
#include <vector>
using namespace std;

constexpr float h=.006f,dt=1.f/600.f,water=3*h;
constexpr int X=132,Y=158,Z=76,T=X*Y,N=T*Z;
constexpr int D[3]={1,X,T};
enum Tag : uint8_t { AIR,WATER,WALL,BOOT };
struct vec {
  float x=0,y=0,z=0;
  float& operator[](int d){return d==2?z:d?y:x;}
  vec operator+(vec a)const{return {x+a.x,y+a.y,z+a.z};}
  vec operator-(vec a)const{return {x-a.x,y-a.y,z-a.z};}
  vec operator*(float d)const{return {x*d,y*d,z*d};}
  float dot(vec a)const{return x*a.x+y*a.y+z*a.z;}
  float norm()const{return sqrtf(dot(*this));}
};
struct Particle{vec p,v,c[3];bool alive=true;};
struct Face{float mom=0,m=0,old=0;};
struct Equation{int k;float inv,delta;};
static Face field[3][N];
static uint8_t tag[N];
static float pressure[N],mass[N];
static vector<Particle> pts;
static vector<Equation> systemRows;
static vector<int> cells,wet;
static vector<int> used[3];
uint32_t seed=8343;
float rand1(){seed=1664525u*seed+1013904223u;return seed*(1.f/4294967296.f);}
float speed=1.23f,slide=.26f,affine=.94f;
int model=0;
float mixFLIP=.23f,rough=.65f,roll=.129f;
int id(int x,int y,int z){return x+X*y+T*z;}
float sq(float x){return x*x;}
vec solidVel;
struct Shape{
 float shift,base,lean,tilt;
 float underside(float x,float y)const{
   // A last with a narrow waist, rounded toe and a bevel at the welt.
   float a=y-shift;
   if(model==1){
     float r=hypotf(x/.142f,a/.197f);
     float fold=.0063f*sinf(66*x+43*a)+.003f*cosf(74*x-32*a);
     return base+1.28f*sq(max(0.f,r-.72f))+.004f*sq(r)+fold*.61f+tilt*x+lean*a;
   }
   if(model==2){
     float r=hypotf(x/.16f,a/.18f);
     return base+.78f*sq(max(0.f,r-.90f))-.0054f*r*r+.002f*cosf(83*x+23*a)+tilt*x+lean*a;
   }
   float v=a/.158f;
   float width=.072f+.006f*v-.011f*expf(-sq((a+.024f)*25.f));
   float u=(x-.009f*sinf(v*2.4f))/width;
   float r=sqrtf(u*u+v*v*v*v);
   if(r>1.13f)return 1.f;
   float tread=.0013f*sinf(95.f*a+65.f*x)+.0012f*sinf(129.f*x-39.f*a);
   return base+.034f*sq(max(0.f,r-.75f)*3.12f)+.0016f*r+lean*a+tilt*x+tread*(.54f+rough);
 }
} shoe;
void moveSolid(float t){
 float bottom=.0037f;
 float z=water+.004f-speed*t;
 shoe.base=max(bottom,z);
 float fade=clamp((z-bottom)/.004f,0.f,1.f);
 shoe.shift=slide*min(.042f,t)+(model==1?-.006f:-.005f);
 shoe.lean=(model==2?.082f:.049f)*(.52f+.48f*fade);
 shoe.tilt=roll*(.37f+.63f*fade);
 solidVel={0,slide*(t<.042f),-speed*fade};
 for(int j=2;j<Y-2;j++)for(int i=2;i<X-2;i++){
   float x=(i+.5f-X/2)*h,y=(j+.5f-Y/2)*h;
   int k=id(i,j,1);
   tag[k]=WALL;
   if(fabsf(x)>.214f||fabsf(y)>.252f)continue;
   float limit=shoe.underside(x,y);
   if(limit<.14f){
     int first=max(3,int(2.5f+limit/h));
     for(int n=first;n<25;n++)tag[k+(n-1)*T]=BOOT;
   }
 }
}
void init(){
 for(int j=-49;j<49;j++)for(int i=-40;i<40;i++){
   const float x=i*h,y=j*h;
   if(sq(x/.243f)+sq(y/.296f)>1.f)continue;
   for(int k=0;k<3;k++)for(int a=0;a<8;a++){
     auto s=[a](int d){return (((a>>d)&1)+.5f)*.5f+.25f*(rand1()-.5f);};
     vec p={i+X/2+s(0),j+Y/2+s(1),2+k+s(2)};
     float v=.23f*sinf(x*72+y*33)+.13f*sinf(x*116-y*109)+.11f*sinf(263*x-56*y);
     float d=1.01f*sinf(x*19.1f+y*18.6f)+.61f*sinf(19*y-31*x)+.32f*cosf(152.f*x+27.f*y);
     p.z+=(v*(.6f+rough)+rough*d)*(p.z-2.f)/3.f;
     p.z=max(2.07f,p.z);
     pts.push_back({p});
   }
 }
 fprintf(stderr,"%.2f mm cell, %zu markers, %.3f L total\n",1000*h,pts.size(),pts.size()*h*h*h*125);
}
const int jmp[8]={0,1,X,1+X,T,T+1,T+X,T+1+X};
template<bool P2G> inline void transfer(Particle &p,int d){
  // Face d has integral coordinate on axis d. Store particle gradients in
  // grid coordinates so the affine term has the same units as velocity.
  vec off={.5f,.5f,.5f};off[d]=0;
  vec r=p.p-off;
  int ix=int(r.x),iy=int(r.y),iz=int(r.z);
  int k=id(ix,iy,iz);
  float a=r.x-ix,b=r.y-iy,c=r.z-iz;
  Face *f=field[d];
  float value=0,change=0;
  vec grad;
  for(int i=0;i<8;i++){
    const int x=i&1,y=(i>>1)&1,z=(i>>2)&1;
    float l=x?a:1-a,m=y?b:1-b,n=z?c:1-c;
    float w=l*m*n;
    Face &u=f[k+jmp[i]];
    if constexpr(P2G){
      if(u.m==0)used[d].push_back(k+jmp[i]);
      u.m+=w;
      u.mom+=w*(p.v[d]+p.c[d].dot({x-a,y-b,z-c}));
    }else{
      float q=u.mom;
      value+=w*q;change+=w*(q-u.old);
      grad=grad+vec{(x?1.f:-1.f)*m*n,l*(y?1.f:-1.f)*n,l*m*(z?1.f:-1.f)}*q;
    }
  }
  if constexpr(!P2G){
    float velocity=p.v[d]+change;
    p.v[d]=value+mixFLIP*(velocity-value);
    p.c[d]=grad*affine;
    float mag=p.c[d].norm();
    if(mag>2.5f)p.c[d]=p.c[d]*(2.5f/mag);
  }
}
void mark(float t){
  fill(tag,tag+N,0);
  moveSolid(t);
  for(auto i:cells)mass[i]=0;
  cells.clear();wet.clear();
  for(int d=0;d<3;d++){
    for(auto i:used[d])field[d][i]={};
    used[d].clear();
  }
  for(auto &p:pts)if(p.alive){
    int i=id(int(p.p.x),int(p.p.y),int(p.p.z));
    if(mass[i]==0)cells.push_back(i);
    mass[i]++;
    for(int d=0;d<3;d++)transfer<true>(p,d);
  }
  for(int i:cells)if(tag[i]==AIR){
    tag[i]=WATER;wet.push_back(i);
  }
  for(int d=0;d<3;d++){
    const int di=D[d];
    const float grav=d==2?9.81f*dt:0;
    for(const auto i:used[d]){
      auto &f=field[d][i];
      int kind=max(tag[i],tag[i-di]);
      f.old=f.mom/max(.0000001f,f.m);
      f.mom=(kind>=WALL)?(kind==BOOT?solidVel[d]:0):f.old-grav;
    }
  }
}
void project(){
 systemRows.clear();
 for(int k:wet){
   float delta=0;
   int free=0;
   for(int d=0;d<3;d++){
     delta+=field[d][k].mom-field[d][k+D[d]].mom;
     free+=(tag[k+D[d]]<WALL)+(tag[k-D[d]]<WALL);
   }
   delta+=.019f*min(8.f,max(0.f,mass[k]-10.f));
   if(free)systemRows.push_back({k,1.f/free,delta});
 }
 // Symmetric SOR. Pressure is scaled by dt/(h*density).
 for(int it=0;it<39;it++){
   int e=systemRows.size();
   for(int j=0;j<e;j++){
     auto [k,inv,rhs]=systemRows[(it&1)?e-j-1:j];
     float total=(pressure[k+1]+pressure[k-1])+(pressure[k+X]+pressure[k-X])+(pressure[k+T]+pressure[k-T]);
     pressure[k]+=1.79f*((rhs+total)*inv-pressure[k]);
   }
 }
 for(int d=0;d<3;d++){
   for(auto i:used[d]){
     const int j=i-D[d];
     if(tag[i]<WALL&&tag[j]<WALL){
       auto &u=field[d][i];
       u.mom+=pressure[j]-pressure[i];
     }
   }
 }
 for(int i:wet)pressure[i]=0;
}
void advance(){
 for(auto &p:pts)if(p.alive){
   for(int d=0;d<3;d++)transfer<false>(p,d);
   float speed=p.v.norm();
   if(speed>5.15f)p.v=p.v*(5.15f/speed);
   p.p=p.p+p.v*(dt/h);
   if(p.p.x<2.01f||p.p.y<2.01f||p.p.z>Z-2.01f||p.p.x>X-2.01f||p.p.y>Y-2.01f){p.alive=false;continue;}
   if(p.p.z<2.11f)p.p.z=2.11f;
   const float x=(p.p.x-X/2)*h,y=(p.p.y-Y/2)*h;
   if(fabsf(x)<.22f&&fabsf(y)<.249f){
     float cap=shoe.underside(x,y);
     float top=2+max(.0015f,cap)/h;
     // A returning drop can strike the side of the boot well above its
     // sole. Retire that marker instead of teleporting it under the heel.
     if(p.p.z>top+2.1f){p.alive=false;continue;}
     if(p.p.z>top){
       p.p.z=top;
       if(p.v.z>solidVel.z)p.v.z=solidVel.z;
     }
   }
   float friction=1.f-.073f*clamp(3.02f-p.p.z,0.f,1.f);
   p.v.x*=friction;p.v.y*=friction;
 }
}
struct Sample{int16_t x,y,z;};
static vector<Sample> list;
void dump(int f){
 float maxH=0;int moving=0,high=0,distant=0;
 list.clear();
 for(const auto &p:pts){
   const float x=(p.p.x-X/2)*h,y=(p.p.y-Y/2)*h,z=(p.p.z-2)*h-water;
   if(!p.alive||z<-.00055f)continue;
   if(z>.001){moving++;maxH=max(z,maxH);}
   if(z>.02)high++;
   if(z>.08)distant++;
 }
 uint32_t count=pts.size();
 fwrite(&count,4,1,stdout);
 for(const auto &p:pts){
   auto pack=[](float x){return int16_t(roundf(x*32768.f));};
   const float x=(p.p.x-X/2)*h,y=(p.p.y-Y/2)*h,z=(p.p.z-2)*h-water;
   list.push_back({pack(x),pack(y),p.alive?pack(z):int16_t(-32000)});
 }
 fwrite(list.data(),sizeof(Sample),count,stdout);
 fprintf(stderr,"%d (%d ms): water %zu, %.1f mm peak, >1 %d >20 %d >80 %d\n",f,int(f/120.f*1000),wet.size(),maxH*1000,moving,high,distant);
}
int main(int argc,char** argv){
 if(argc>=2)speed=atof(argv[1]);
 if(argc>=3)slide=atof(argv[2]);
 if(argc>=4)model=atoi(argv[3]);
 if(argc>=5)affine=atof(argv[4]);
 int frames=argc>5?atoi(argv[5]):49;
 if(argc>=7)rough=atof(argv[6]);
 if(argc>=8)roll=atof(argv[7]);
 if(argc>=9)mixFLIP=atof(argv[8]);
 init();
 for(int i=0;i<frames*5;i++){
   float t=i*dt;
   mark(t);
   project();
   advance();
   if(i%5==0)dump(i/5);
 }
}

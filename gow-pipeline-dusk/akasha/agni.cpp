// Buoyant fire volume in metres. Offline only. Two quantities are retained
// per cell for the renderer: incandescent gas and suspended carbon.
// clang++ -O3 -std=c++17 -ffast-math agni.cpp -o /tmp/agni && /tmp/agni > flame.raw
#include <array>
#include <cmath>
#include <cstdlib>
#include <vector>
#include <algorithm>
#include <cstdio>
#include <cstdint>

using std::max; using std::min;
constexpr int X=48, Y=80, Z=48, PLANE=X*Y, SIZE=PLANE*Z;
constexpr float cell=.044f, dt=1.f/60;
constexpr int tile=8, cycle=tile*tile, fade=15;
struct V {
 float x{},y{},z{};
 V operator-()const{return {-x,-y,-z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator*(float b)const{return {x*b,y*b,z*b};}
 V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
 float norm()const{return sqrtf(x*x+y*y+z*z+1e-10f);}
};
struct Fluid{
 V velocity;
 float heat{},soot{};
 Fluid operator+(Fluid b)const{return {velocity+b.velocity,heat+b.heat,soot+b.soot};}
 Fluid operator-(Fluid b)const{return {velocity-b.velocity,heat-b.heat,soot-b.soot};}
 Fluid operator*(float k)const{return {velocity*k,heat*k,soot*k};}
};
using Field=std::vector<Fluid>;
static float amp[SIZE],pressure[SIZE],divergence[SIZE];
static V curl[SIZE];
int at(int i,int j,int k){return (k*Y+j)*X+i;}
float clamp(float x,float a,float b){return min(b,max(a,x));}
float sat(float x){return clamp(x,0.f,1.f);}
struct Sample {
 int a[8]; float s,t,u;
 Sample(V p){
  float x=clamp(p.x,0.f,X-1.001f),y=clamp(p.y,0.f,Y-1.001f),z=clamp(p.z,0.f,Z-1.001f);
  int idx=at((int)x,(int)y,(int)z);
  s=x-(int)x;t=y-(int)y;u=z-(int)z;
  for(int i=0;i<8;i++)a[i]=idx+(i&1)+X*((i>>1)&1)+PLANE*((i>>2)&1);
 }
 Fluid operator()(const Field& f)const{
  const auto x=[&](int i){return f[a[i]]*(1-s)+f[a[i+1]]*s;};
  return (x(0)*(1-t)+x(2)*t)*(1-u)+(x(4)*(1-t)+x(6)*t)*u;
 }
 void limit(Fluid& p,const Field& f)const{
  float lo=1,hi=0,c=1,d=0;
  for(int b:a){lo=min(lo,f[b].heat);hi=max(hi,f[b].heat);c=min(c,f[b].soot);d=max(d,f[b].soot);}
  p.heat=clamp(p.heat,lo,hi);p.soot=clamp(p.soot,c,d);
 }
};
#define FOR_CELL for(int k=1;k<Z-1;k++)for(int j=1;j<Y-1;j++)for(int i=1,h=at(1,j,k);i<X-1;i++,h++)
void step(Field& p,Field& q,float time){
 // Curl confinement counters diffusion in the high-speed tongues.
 FOR_CELL {
  auto dx=p[h+1].velocity-p[h-1].velocity,dy=p[h+X].velocity-p[h-X].velocity,dz=p[h+PLANE].velocity-p[h-PLANE].velocity;
  curl[h]=V{dy.z-dz.y,dz.x-dx.z,dx.y-dy.x}*(.5f/cell);
  amp[h]=curl[h].norm();
 }
 FOR_CELL {
  auto& f=p[h];
  V n={amp[h+1]-amp[h-1],amp[h+X]-amp[h-X],amp[h+PLANE]-amp[h-PLANE]};
  f.velocity=f.velocity+n.cross(curl[h])*(dt*cell*7.f/n.norm());
  f.velocity.y+=dt*(13.4f*f.heat+1.73f*f.soot);
  f.velocity.x+=dt*(-.64f+.38f*sinf(time*3.2f+h*.0001f));
  if(j<7){
   float a=(i-23.5f)*cell,b=(k-23.5f)*cell;
   float hot=0;
   for(int l=0;l<11;l++){
    float x=a-.423f*sinf(2.411f*l)-.031f*cosf(time*9.f+l);
    float z=b-.283f*cosf(3.802f*l)-.028f*sinf(time*5.f+l);
    float fuel=.746f+.236f*sinf(time*8.79f+l*1.7f)+.126f*sinf(time*21.6f+l);
    hot=max(hot,fuel*expf(-(x*x+z*z)*88.f));
   }
   float s=hot*sat((6.1f-j)*.42f);
   f.velocity.y+=s*.58f;
   f.velocity.x+=s*.49f*sinf(b*29+14*time+a*31);
   f.velocity.z+=s*.56f*cosf(a*24-17*time-b*21);
   f.heat=max(f.heat,s*1.46f);
   f.soot=max(f.soot,s*.94f);
  }
  const float speed=f.velocity.norm();
  f.velocity=f.velocity*min(.993f,5.8f/speed);
 }
 // Red-black pressure projection with a warm start and open roof.
 FOR_CELL {
  divergence[h]=-.5f*(p[h+1].velocity.x-p[h-1].velocity.x+p[h+X].velocity.y-p[h-X].velocity.y+
                p[h+PLANE].velocity.z-p[h-PLANE].velocity.z);
 }
 for(int it=0;it<12;it++) FOR_CELL {
  const float a=(pressure[h+1]+pressure[h-1]+pressure[h+X]+pressure[h-X]+pressure[h+PLANE]+pressure[h-PLANE]+divergence[h])/6;
  pressure[h]+=1.62f*(a-pressure[h]);
 }
 FOR_CELL {
  const V dp={pressure[h+1]-pressure[h-1],pressure[h+X]-pressure[h-X],pressure[h+PLANE]-pressure[h-PLANE]};
  p[h].velocity=p[h].velocity-dp*.5f;
 }
 // Forward semi-Lagrangian prediction with a limited reverse correction.
 FOR_CELL {
  const V pos={(float)i,(float)j,(float)k};
  q[h]=Sample(pos-p[h].velocity*(dt/cell))(p);
 }
 static Field next(SIZE);
 FOR_CELL {
  const V pos={(float)i,(float)j,(float)k};
  const V v=p[h].velocity*(dt/cell);
  auto revision=p[h]-Sample(pos+v)(q);
  auto f=q[h]+revision*.432f;
  Sample(pos-v).limit(f,p);
  f.heat=max(0.f,f.heat*(1-.99f*dt)-.344f*dt);
  f.soot=max(0.f,f.soot*(1-.68f*dt)-.078f*dt);
  next[h]=f;
 }
 p.swap(next);
}
int main(){
 Field p(SIZE),q(SIZE);
 std::vector<uint8_t> volume(SIZE*cycle*2);
 // Gather a longer burn and cross-dissolve the head on to the tail.
 for(int j=0;j<106+2*(cycle+fade);j++){
  step(p,q,j*dt);
  int tick=j-106;
  if(tick<0||tick%2)continue;
  int frame=tick/2,slot=frame%cycle;
  float w=frame<cycle?1.f:.5f+.5f*cosf(3.14159265f*(slot+.5f)/fade);
  int ox=(slot%tile)*X,oy=(slot/tile)*Y;
  for(int z=0;z<Z;z++)for(int y=0;y<Y;y++)for(int x=0;x<X;x++){
   int a=2*(ox+x+(oy+y+Y*tile*z)*X*tile);
   auto f=p[at(x,y,z)];
   auto byte=[&](float b,uint8_t old){return uint8_t(.5f+old*(1-w)+255*w*sat(b));};
   volume[a]=byte(f.heat*.89f,volume[a]);
   volume[a+1]=byte(f.soot,volume[a+1]);
  }
 }
 fwrite(volume.data(),1,volume.size(),stdout);
}

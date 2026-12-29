// Displaced air and resuspended soil around a heel strike, in metres.
// This is an offline bake. At run time each contact supplies the direction,
// speed, water coverage and wind shear for its own instance.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstdio>
#include <vector>
using std::min; using std::max;
namespace {
constexpr int X=80,Y=48,Z=88,P=X*Y,N=P*Z,frames=64,rate=36,substeps=3;
constexpr float dx=.022f,dt=1.f/(rate*substeps),rX=40.f,rZ=39.f,pi=3.1415926535898f;
struct V{
 float x{},y{},z{};
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator*(float t)const{return {x*t,y*t,z*t};}
 V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
 float norm()const{return sqrtf(x*x+y*y+z*z+1.e-10f);}
};
int at(int i,int j,int k){return i+X*j+P*k;}
float clamp(float t,float a,float b){return min(b,max(a,t));}
float sq(float v){return v*v;}
float uniform(){
 static uint32_t seed=181022u;
 seed=1664525u*seed+1013904223u;
 return (seed>>8)*(1.f/16777216);
}
struct Tap{
 int h;float wx,wy,wz;
 Tap(float x,float y,float z){
  x=clamp(x,.0f,X-1.001f);y=clamp(y,.0f,Y-1.001f);z=clamp(z,.0f,Z-1.001f);
  h=at(int(x),int(y),int(z));wx=x-int(x);wy=y-int(y);wz=z-int(z);
 }
 Tap(V p):Tap(p.x/dx+rX-.5f,p.y/dx+.5f,p.z/dx+rZ-.5f){}
 V sample(const V* f)const{
  auto row=[&](int q){return f[q]*(1-wx)+f[q+1]*wx;};
  auto plane=[&](int q){return row(q)*(1-wy)+row(q+X)*wy;};
  return plane(h)*(1-wz)+plane(h+P)*wz;
 }
 void scatter(float* out,float w)const{
  auto row=[&](int q,float k){out[q]+=(1-wx)*k;out[q+1]+=wx*k;};
  auto plane=[&](int q,float k){row(q,(1-wy)*k);row(q+X,wy*k);};
  plane(h,(1-wz)*w);plane(h+P,wz*w);
 }
};
float pressure[N],rhs[N],spin[N],rho[N],tmp[N];
V current[N],predicted[N],curl[N],aux[N];
#define CELLS for(int k=1;k<Z-1;k++)for(int j=1;j<Y-1;j++)for(int i=1,q=at(1,j,k);i<X-1;++i,++q)
void curlForce(float t){
 CELLS{
  V a=current[q+1]-current[q-1],b=current[q+X]-current[q-X],c=current[q+P]-current[q-P];
  curl[q]=V{b.z-c.y,c.x-a.z,a.y-b.x}*(.5f/dx);
  spin[q]=curl[q].norm();
 }
 CELLS{
  V a={spin[q+1]-spin[q-1],spin[q+X]-spin[q-X],spin[q+P]-spin[q-P]};
  V v=current[q]+a.cross(curl[q])*(dt*dx*8.51f/a.norm());
  // The heel squeezes air sideways first. As the sole rolls forward
  // the displacement travels to the forefoot. A short updraft follows.
  if(t<.362f&&j<19&&i>20&&i<61&&k>18&&k<68){
   const float x=(i+.5f-rX)*dx,y=(j-.5f)*dx,z=(k+.5f-rZ)*dx;
   const float h=x/.074f,d=z/.168f,r=sqrtf(.0001f+h*h+d*d);
   const float band=expf(-sq((r-1.21f)/.74f)-sq(y/.063f));
   const float contact=expf(-sq((t-.051f-.026f*d)/.038f));
   const float toe=.72f*expf(-sq((t-.218f)/.092f)-sq((z-.106f)/.212f)-sq(x/.138f)-sq((y-.077f)/.237f));
   const float kick=band*contact*(1+.274f*sinf(31*z+17*x-46*t)+.412f*cosf(61*x-56*z+29*t));
   V force={41*h/r*kick-5*toe*h,21*kick+18*toe,28*d/r*kick+8*kick+14*toe};
   v=v+force*dt;
  }
  current[q]=v*min(.9975f,5.4f/v.norm());
 }
 // Open sides, impermeable ground. Tangential flow is reduced by the soil.
 for(int k=1;k<Z-1;k++)for(int i=1;i<X-1;i++){
  int q=at(i,0,k);
  V v=current[q+X];current[q]={.62f*v.x,-v.y,.62f*v.z};
 }
}
void transport(){
 CELLS{
  V v=current[q]*(dt/dx);
  predicted[q]=Tap(i-v.x,j-v.y,k-v.z).sample(current);
 }
 CELLS{
  V v=current[q]*(dt/dx);
  V delta=current[q]-Tap(i+v.x,j+v.y,k+v.z).sample(predicted);
  V adv=predicted[q]+delta*.415f;
  // A bounded correction keeps the rim of the pressure wave intact.
  float limit=max(predicted[q].norm(),current[q].norm());
  aux[q]=adv*min(1.f,limit/adv.norm());
 }
 CELLS{
  rhs[q]=-.5f*(aux[q+1].x-aux[q-1].x+aux[q+X].y-(j==1?-aux[q].y:aux[q-X].y)+aux[q+P].z-aux[q-P].z);
 }
 for(int t=0;t<11;t++)CELLS{
  const float p=(pressure[q-1]+pressure[q+1]+pressure[q+X]+(j==1?pressure[q]:pressure[q-X])+pressure[q-P]+pressure[q+P]+rhs[q])/6.f;
  pressure[q]+=1.665f*(p-pressure[q]);
 }
 CELLS{
  V grad={pressure[q+1]-pressure[q-1],pressure[q+X]-(j==1?pressure[q]:pressure[q-X]),pressure[q+P]-pressure[q-P]};
  current[q]=aux[q]-grad*.5f;
 }
}
struct Grain{V p,v;float response,settle,weight,release;};
std::vector<Grain> grains;
void seed(){
 for(int i=0;i<176000;i++){
  const float a=uniform()*2*pi,r=.64f+.69f*uniform(),s=sin(a),c=cos(a);
  const float e=.48f+.73f*uniform()+.26f*cos(13*a+.45f)+.22f*cos(23*a-.97f);
  const float u=sq(uniform());
  float lift=.36f+1.67f*uniform();
  V v={1.46f*s*e,lift*e,.397f+1.17f*c*e};
  float release=max(0.f,.023f+.019f*c+.053f*uniform());
  if(uniform()<.156f){release+=.105f;v.y+=.2f;v.z+=.65f;}
  grains.push_back({{.068f*r*s,.009f+.026f*uniform(),.153f*r*c},v,
    1.f-expf(-dt/(.009f+.057f*u)),.009f+.41f*sq(u),(.51f+.67f*e)*(.82f+.69f*u),release});
 }
}
void advance(float t){
 for(auto& g:grains){
  if(g.release>t||!g.weight)continue;
  V v=Tap(g.p).sample(current);
  v.y-=g.settle;
  g.p=g.p+g.v*dt;
  g.v=g.v+(v-g.v)*g.response;
  if(g.p.y<.002f||fabsf(g.p.x)>.84f||g.p.y>.958f||g.p.z<-.81f||g.p.z>1.018f)g.weight=0;
 }
}
// The solver needs room on all sides for pressure projection. Preserve
// one empty interpolation voxel around every occupied cell in the cache.
constexpr int x0=24,z0=21,tx=32,ty=40,tz=56;
uint8_t tile[tx*ty*tz*frames];
void record(int f,float t){
 std::fill_n(rho,N,0.f);
 for(auto& g:grains)if(g.release<=t&&g.weight)Tap(g.p).scatter(rho,g.weight);
 for(int step:{1,X,P}){
  CELLS{tmp[q]=rho[q]*.546f+.227f*(rho[q-step]+rho[q+step]);}
  std::copy_n(tmp,N,rho);
 }
 float peak=0,mass=0,avgY=0,high=0;
 CELLS{
  const float amount=rho[q];
  peak=max(peak,amount);
  mass+=amount;avgY+=amount*(j-.5f)*dx;
  if(amount>.8f)high=max(high,(j-.5f)*dx);
  // Square-root encoding preserves the faint expanding vortices.
  const float a=1.f-expf(-.091f*amount);
  const auto code=uint8_t(sqrtf(a)*255.f+.5f);
  if(code){
   if(i<=x0||i>=x0+tx-1||k<=z0||k>=z0+tz-1||j>=ty-1){
    fprintf(stderr,"Silt escaped its tile. Increase the cache boundary.\n");
    std::abort();
   }
   const int addr=(i-x0+tx*(f%8))+8*tx*(j+ty*(f/8+8*(k-z0)));
   tile[addr]=code;
  }
 }
 if(f%8==1)fprintf(stderr,"%d • mass %.0f mean %.3f top %.3f peak %.2f\n",f,mass,avgY/max(1.f,mass),high,peak);
}
}
int main(){
 seed();
 for(int i=0;i<frames*substeps;i++){
  const float t=i*dt;
  curlForce(t);transport();advance(t);
  if(!(i%substeps))record(i/substeps,t);
 }
 fwrite(tile,1,sizeof tile,stdout);
}

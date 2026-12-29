// A tile of worked metal spanning 36 cm. A succession of elliptical blows,
// linear scoring, clusters of file marks and fine pitting. RG are gradients
// in the tangent plane, B stores tarnish, A stores polish or occluded pits.
// clang++ -O3 -std=c++17 akasha/hammer.cpp -o work/akash/hammer
// work/akash/hammer | magick -size 1024x1024 -depth 8 rgba:- -strip PNG32:assets/Akasha/Forge.png
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
using namespace std;
constexpr int N=1024;
const float pi=3.14159265f;
float height[N*N],mark[N*N],patina[N*N];
uint32_t state=81473;
float unit(){state^=state<<13;state^=state>>17;state^=state<<5;return state*(1.f/4294967296.f);}
float range(float a,float b){return a+(b-a)*unit();}
int wrap(int x,int y){return (x&(N-1))+((y&(N-1))*N);}
float sig(float t){return t*t*(3-2*t);}
float weight(float a,float b,float f){return a+(b-a)*sig(f);}
float grain(int i,int j,int n){
 uint32_t p=((i&(n-1))*7763u+(j&(n-1))*722053u)^18567223u;
 p=(p^(p>>13))*0x7feb352d;p=(p^(p>>16))*0x846ca68b;
 return float(p^(p>>16))*(2.f/4294967296.f)-1;
}
float noise(float u,float v,int n){
 u*=n;v*=n;int x=floorf(u),y=floorf(v);
 return weight(weight(grain(x,y,n),grain(x+1,y,n),u-x),
  weight(grain(x,y+1,n),grain(x+1,y+1,n),u-x),v-y);
}
void blow(float x,float y,float r,float aspect,float angle,float depth,float score){
 const float s=sinf(angle),c=cosf(angle);
 for(int j=int(y-r-1);j<=y+r+1;j++)for(int i=int(x-r-1);i<=x+r+1;i++){
  float a=((i-x)*s+(j-y)*c)/r,b=((i-x)*c-(j-y)*s)/(r*aspect),d=a*a+b*b;
  if(d>1)continue;
  int k=wrap(i,j);
  float edge=max(0.f,1-abs(d-.63f)*4);
  height[k]+=depth*(.16f*edge-max(0.f,1-1.58f*d));
  mark[k]+=score*((1-d)-.58f*edge);
 }
}
void cut(float x,float y,float angle,float length,float r,float depth){
 const float s=sinf(angle),c=cosf(angle),curve=range(-.028f,.078f);
 const float rough=range(.013f,.17f);
 const int steps=int(length*2.4f);
 for(int j=0;j<=steps;j++){
  float f=float(j)/steps,along=f*length,across=length*curve*f*(1-f)+sinf(along*.49f)*rough;
  float tip=min(1.f,min(f,1-f)*7.f),gain=tip*range(.78f,1);
  float xx=x+along*c-across*s,yy=y+along*s+across*c;
  for(int b=int(yy-r-1);b<=yy+r+1;b++)for(int a=int(xx-r-1);a<=xx+r+1;a++){
   float q=((a-xx)*(a-xx)+(b-yy)*(b-yy))/(r*r);
   if(q>1)continue;
   int k=wrap(a,b);
   float e=(1-q)*gain;
   height[k]+=(.25f-q<0?.11f:-.72f)*e*depth/r;
   mark[k]+=e*.26f*(.35f+depth)/r;
  }
 }
}
uint8_t toByte(float v){return int(clamp(v,.005f,.995f)*255+.5f);}
int main(){
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){
  const int k=wrap(x,y);
  float u=float(x)/N,v=float(y)/N;
  float a=noise(u,v,4),b=noise(u,v,16);
  u+=b*.011f;v+=a*.019f;
  float c=noise(u,v,32),d=noise(u,v,64),e=noise(u,v,128),f=noise(u,v,256),g=noise(u,v,512);
  height[k]=2.44f*a+1.24f*b+.60f*c+.34f*d+.24f*e+.171f*f+.10f*g+range(-.06f,.06f);
  patina[k]=.48f+.33f*a+.22f*b+.115f*c+.135f*d+.095f*e+.067f*f+.09f*g+range(-.084f,.084f);
  mark[k]=.46f+.08f*b+.10f*d+.13f*e+.135f*g;
 }
 for(int i=0;i<2350;i++){
  float r=range(8,36);
  blow(unit()*N,unit()*N,r,range(.56f,1),unit()*pi,r*range(.012f,.065f),range(-.16f,.04f));
 }
 for(int i=0;i<18500;i++){
  float r=.7f+powf(unit(),5)*4.8f;
  blow(unit()*N,unit()*N,r,range(.62f,1),unit()*pi,r*range(.08f,.46f),range(-1.13f,-.29f));
 }
 for(int i=0;i<280;i++){
  float x=unit()*N,y=unit()*N,ang=unit()*pi,l=range(17,168),sz=range(.72f,2.2f);
  cut(x,y,ang,l,sz,range(.4f,1.5f));
  for(int j=0;j<6;j++)cut(x+range(-9,9),y+range(-9,9),ang+range(-.13f,.13f),l*range(.26f,1),range(.6f,1.3f),range(.13f,.61f));
 }
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){
  int k=wrap(x,y);
  float dx=height[wrap(x+1,y)]-height[wrap(x-1,y)],dy=height[wrap(x,y+1)]-height[wrap(x,y-1)];
  uint8_t pixel[4]={toByte(.5f+.98f*dx),toByte(.5f+.98f*dy),toByte(patina[k]),toByte(mark[k])};
  fwrite(pixel,4,1,stdout);
 }
}

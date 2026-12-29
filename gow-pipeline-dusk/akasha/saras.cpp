// The seasonal watercourses of the outer plain. Build one orthophoto at
// 0.625 m/texel, and a list of the trees that cast shadows into that map.
// The foreground is still actual sub-centimetre, deformable ground in WebGL.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <vector>
using namespace std;
constexpr int N=2048;
constexpr float meter=.625f, table=2.79f;
constexpr int n=N*N;
using byte4=array<unsigned char,4>;
struct Field{float distance=1024,side=0,age=0,width=1,bend=0;};
struct V{float x,z;
 V operator+(V b) const{return {x+b.x,z+b.z};}
 V operator-(V b) const{return {x-b.x,z-b.z};}
 V operator*(float t) const{return {x*t,z*t};}
 float dot(V b)const{return x*b.x+z*b.z;}
 float det(V b)const{return x*b.z-z*b.x;}
};
static Field channel[n];
static float height[n],grass[n],mineral[n],beam[n];
static byte4 texels[n];
constexpr float sq(float x){return x*x;}
constexpr float sat(float x){return clamp(x,0.f,1.f);}
constexpr float mix(float a,float b,float t){return (1-t)*a+t*b;}
constexpr float S(float a,float b,float t){float f=sat((t-a)/(b-a));return f*f*(3-2*f);}
float rng(unsigned x,unsigned y){
 unsigned p=(x*0x1f123bb5u)^(y*0x5f356495u);
 p=(p^(p>>15))*0xb5ad4ecbu;p=(p^(p>>17))*0x45d9f3bu;return (p^(p>>16))/2147483648.f-1;
}
float noise(float x,float z){
 int i=floorf(x),j=floorf(z);float u=S(0,1,x-i),v=S(0,1,z-j);
 return mix(mix(rng(i,j),rng(i+1,j),u),mix(rng(i,j+1),rng(i+1,j+1),u),v);
}
float fbm(V p,int levels,float fall=.53f){
 float a=.67f,s=0;
 for(int i=0;i<levels;i++){
  s+=noise(p.x,p.z)*a;
  p=V{1.632f*p.x+1.243f*p.z-64.25f,1.632f*p.z-1.243f*p.x+89.6f};
  a*=fall;
 }
 return s;
}
float world(float x){return (x+.5f-.5f*N)*meter;}
int pixel(float x){return clamp(int(x/meter+N*.5f),0,N-1);}
struct Point{V pos;float radius;};
void meander(const vector<Point>& nodes,float age){
 // Project texel centres onto cubics flattened with a 3 m maximum chord.
 // Retain signed distance and bend so that point bars accumulate inside
 // bends, while the opposite scarp remains steep.
 vector<Point> line;
 for(int j=0;j+1<(int)nodes.size();++j){
  auto a=nodes[max(0,j-1)],b=nodes[j],c=nodes[j+1],d=nodes[min((int)nodes.size()-1,j+2)];
  int parts=4+int(hypotf(c.pos.x-b.pos.x,c.pos.z-b.pos.z)*.52f);
  for(int k=0;k<parts;k++){
   float t=k/(float)parts,u=1-t;
   V pos=b.pos*((1+2*t)*u*u)+c.pos*((1+2*u)*t*t)+(c.pos-a.pos)*(.5*t*u*u)+(b.pos-d.pos)*(.5*u*t*t);
   line.push_back({pos,mix(b.radius,c.radius,S(0,1,t))});
  }
 }
 line.push_back(nodes.back());
 for(int k=1;k<(int)line.size();++k){
  auto [a,ra]=line[k-1];auto [b,rb]=line[k];
  V v=b-a;
  V p=a-line[max(0,k-8)].pos,q=line[min((int)line.size()-1,k+7)].pos-b;
  float curl=clamp(3.9f*p.det(q)/sqrtf(.001f+p.dot(p)*q.dot(q)),-1.f,1.f);
  const float reach=ra+64.f,inv=1.f/max(.00001f,v.dot(v));
  for(int j=pixel(a.z-reach),J=pixel(a.z+reach);j<=J;j++)
   for(int i=pixel(a.x-reach),I=pixel(a.x+reach);i<=I;i++){
    V d={world(i)-a.x,world(j)-a.z};
    float t=sat(d.dot(v)*inv);V r=d-v*t;
    float radius=mix(ra,rb,t),ds=r.dot(r);
    auto& s=channel[j*N+i];
    if(ds>sq(max(.01f,s.distance+radius)))continue;
    const float l=sqrtf(ds);
    float sg=v.det(d)<0?-1.f:1.f;
    s={l-radius,sg*l,age,radius,sg*curl};
   }
 }
}
void river(){
 // The first thread turns away from the entrances to two of the roads.
 // A small distributary rejoins it on the east bank.
 meander({{{-722,-210},9},{{-501,-372},13},{{-399,-283},16},{{-299,-302},19},{{-282,-239},17},{{-199,-211},10},{{-125,-244},9},
 {{-102,-182},10},{{-55,-186},13},{{-27,-226},12},{{43,-259},16},{{114,-245},14},{{178,-135},9},{{267,-140},9},
 {{286,-54},11},{{223,-16},16},{{215,41},10},{{286,66},13},{{345,104},16},{{342,214},11},{{395,271},13},{{463,204},15},{{580,261},13},{{573,377},13},{{672,536},14}},0);
 meander({{{-57,-189},5},{{12,-186},3},{{31,-194},4},{{81,-172},4},{{134,-181},2},{{150,-183},5}},.13f);
 meander({{{291,73},2},{{234,83},4},{{155,111},3},{{166,156},6},{{276,222},4},{{344,207},3}},.35f);
 // An abandoned channel below the ridge. Silty pools and a cut-off loop.
 meander({{{-708,-126},19},{{-520,-173},26},{{-354,-110},14},{{-299,27},20},{{-221,-12},13},{{-192,7},7},{{-201,108},9},
 {{-124,170},13},{{-85,258},22},{{-26,281},13},{{70,217},17},{{123,279},12},{{152,411},12},{{217,469},19},{{213,693},19}},.78f);
 meander({{{-388,47},8},{{-429,104},14},{{-393,181},18},{{-321,167},12},{{-303,92},13},{{-358,71},9}},.18f);
}
void deposits(){
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
  V p{world(i),world(j)};int k=i+j*N;
  auto [dist,side,age,width,bend]=channel[k];
  float r=hypotf(p.x,p.z);
  float bank=fbm(p*.057f,5);
  float h=fbm(p*.011f,6),y=fbm(p*.0037f,4),a=fbm(p*.149f,4,.66f);
  float raw=6.68f+3.1f*h+2.7f*y+.68f*bank;
  float brush=fbm(V{p.x*.018f+.42f*h,p.z*.041f-.7f*bank},6,.66f);
  float lane=fbm(p*.008f,4);
  float fog=fbm(p*.27f,3);
  float d=dist+bank*(2.f+.066f*width)+.62f*a+brush*1.72f;
  float f=clamp(.5f+.47f*bend,.02f,.98f);
  float active=1.f-S(32,60,d);
  float scar=S(-5,12,d);
  float wash=sin((d*.522f+lane*3.f)/(.8f+f))*.242f*f;
  float point=S(-6,6,d)*f;
  float shelf=1.08f+.92f*age+.69f*bank+.31f*brush;
  float profile=.257f/(.51f+1.86f*f);
  float s=table+max(-1.53f,d*profile)+age*(1.8f+bank)+.113f*a+wash;
  float top=table+shelf+.71f*h+.32f*a+.42f*point+.37f*y;
  float elevation=mix(min(s,top),max(top,s*.24f),S(3,19,d));
  elevation=mix(elevation,raw,S(13,60,d));
  elevation=mix(raw,elevation,active*S(162,176,r));
  height[k]=clamp(elevation,1.f,13.5f);
  float margin=1-S(2,12,abs(elevation-table));
  float silt=(1-S(4,19,abs(d)))*(.56f+.4f*point);
  float dry=S(-.36f,.61f,lane+.44f*brush+.2f*fog+.19f*bank);
  float grassland=S(.003f,.68f,.75f*brush+.52f*lane+.5f*bank+.19f*a+.43f*margin-.73f*silt+.16f*y+.27f*fog);
  float moisture=S(table+.94f,table-.17f,elevation);
  float sand=.50f+.28f*h+.176f*lane-.115f*bank+.14f*a+.17f*fog+.48f*silt-.48f*moisture+.05f*scar+.15f*dry;
  mineral[k]=sat(sand);
  grass[k]=grassland*(1-S(.31f,.97f,moisture));
  beam[k]=1;
 }
}

// A tree's crown has the same dimensions in the WebGL mesh and in its
// long, filtered ground shadow. Sky darkening uses a shorter ellipse.
struct Placement{float x,y,z,scale,rotation,kind,shade;};
vector<Placement> scatter;
unsigned state=1847719;
float R(){state=state*1664525+1013904223;return (state>>8)/16777216.f;}
int key(float x,float z){return pixel(x)+N*pixel(z);}
void occlude(float x,float z,float radius,float rise,float depth,float opacity){
 constexpr float ux=-.2978f,uz=.9546f;
 const float extension=depth*6.51f;
 V centre{x+rise*6.51f*ux,z+rise*6.51f*uz};
 float u=radius+abs(ux)*extension,v=radius+abs(uz)*extension;
 for(int j=pixel(centre.z-v),J=pixel(centre.z+v);j<=J;j++)
  for(int i=pixel(centre.x-u),I=pixel(centre.x+u);i<=I;i++){
   float dx=world(i)-centre.x,dz=world(j)-centre.z;
   float a=(dx*ux+dz*uz)/(radius+extension),b=(dx*uz-dz*ux)/radius;
   float d=sq(a)+sq(b)+.18f*rng(i,j);
   beam[j*N+i]*=1-opacity*S(1,.46f,d);
  }
}
void grove(){
 for(float z=-620;z<620;z+=5.3f)for(float x=-620;x<620;x+=5.3f){
  float a=x+5.3f*R(),b=z+5.3f*R(),r=hypotf(a,b);
  if(r<172||r>645)continue;
  int k=key(a,b);
  float h=height[k],green=grass[k];
  if(h<table+.69f||min({height[k+1],height[k-1],height[k-N],height[k+N]})<table+.5f)continue;
  float rise=S(172,199,r)*(1-S(547,645,r));
  float belt=S(48,12,abs(channel[k].distance));
  float grove=S(-.09f,.54f,fbm({a*.026f,b*.026f},4)+belt*.26f);
  if(R()>rise*(.012f+.75f*grove*grove*(.18f+.68f*green+.39f*belt)))continue;
  float factor=R(),scale=(.21f+.96f*factor*factor+.27f*green+.32f*belt)*(.75f+.51f*R());
  int kind=int(R()*4);
  scatter.push_back({a,h-.61f,b,scale,6.283185f*R(),float(kind),R()});
  occlude(a,b,3.3f*scale,4.74f*scale-.48f,2.09f*scale,.856f);
  occlude(a,b,2.96f*scale,0,.39f*scale,.43f);
  occlude(a,b,.93f*scale,1.76f*scale,1.72f*scale,.39f);
 }
}
void penumbra(){
 // Height-field visibility with a finite solar disc and bent surface normals.
 for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){
  const int k=j*N+i;
  float obstruction=-.38f;
  for(int d=2;d<=78;d+=2+d/9){
   if(i+int(d*.311f)+1>=N||j-d<0)break;
   int a=k-d*N+int(d*.311f);
   float rise=mix(height[a],height[a+1],d*.311f-floorf(d*.311f))-height[k];
   obstruction=max(obstruction,rise/(d*meter));
  }
  beam[k]*=1-.97f*S(.116f,.213f,obstruction);
 }
}
unsigned char Q(float x){return (unsigned char)roundf(255*sat(x));}
int main(){
 river();deposits();grove();penumbra();
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
  int k=i+j*N;
  if(hypotf(world(i),world(j))<149)continue;
  texels[k]={Q(mineral[k]),Q(grass[k]),Q(beam[k]),Q((height[k]-1.f)/12.5f)};
 }
 unsigned int header[4]={N,static_cast<unsigned>(N*meter),static_cast<unsigned>(scatter.size()),7};
 fwrite(header,4,4,stdout);fwrite(texels,sizeof(byte4),n,stdout);
 fwrite(scatter.data(),sizeof(Placement),scatter.size(),stdout);
 fprintf(stderr,"Baked %u trees and shrubs\n",header[2]);
}


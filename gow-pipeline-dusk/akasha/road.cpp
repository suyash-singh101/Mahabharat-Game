// Build a periodic, cross-cut length of churned alluvium. Along the track
// each wheel removes a section of soil. Return part of that volume to
// its two shoulders and leave the rest as an increase in density.
// Lateral heave and loading history after Hambleton & Drescher (2009).
// Wheel gauge and inset are measured on the project's chariots.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
using namespace std;
constexpr int N=2048,M=N-1;
constexpr float width=14.4f,length=40.8f,dx=width/N,dz=length/N,pi=3.14159265359f;
static uint32_t word=0x174f9c;
float rnd(){word=word*1664525u+1013904223u;return (word>>8)*(1.f/16777216.f);}
float range(float a,float b){return a+(b-a)*rnd();}
float sat(float t){return clamp(t,0.f,1.f);}
float ease(float a,float b,float x){const float t=sat((x-a)/(b-a));return t*t*(3-2*t);}
inline float sq(float x){return x*x;}
float mixf(float a,float b,float t){return a+t*(b-a);}
float grain(int a,int b){
 uint32_t h=0x318f17u*a+0x7e9281eu*b;
 h=(h^(h>>13))*0xe3281bdu;h=(h^(h>>17))*0x63ad241u;
 return ((h^(h>>15))>>8)*(1.f/8388608.f)-1;
}
float noise(float u,float z,int turns){
 float t=z*turns/length;
 int x=floorf(u),y=floorf(t);
 float a=ease(0,1,u-x),b=ease(0,1,t-y);
 int m=y%turns,n=(y+1)%turns;
 return mixf(mixf(grain(x,m),grain(x+1,m),a),mixf(grain(x,n),grain(x+1,n),a),b);
}
struct Cell{
 float h=0,packed=0,crumb=0,soft=0;
 float compress(float fraction,float take){
   if(fraction<.0001f)return 0;
   float s=soft*(1-.55f*packed);
   float load=fraction*max(0.f,min(take*1.7f,h+take*(.53f+s*1.42f)));
   h-=load;
   packed+=fraction*(.35f+.48f*s)*(1-packed);
   crumb*=1-.923f*fraction;
   return load;
 }
 void shed(float amount){
   h+=amount;
   crumb+=(1-crumb)*sat(133*amount);
   packed*=1-sat(amount*96.f);
 }
};
static Cell field[N][N];
int at(float x){return clamp(int((x+.5f*width)/dx),0,N-1);}
float coord(int i){return (i+.5f)*dx-.5f*width;}
int stamps=0,passes=0;
double loss=0,piled=0;
void tread(float x,float z,float a,float r,float d,float force,int kind){
  int i0=at(x-.256f),i1=at(x+.256f),cy=int(floorf(z/dz));
  float ax=cosf(a),ay=sinf(a);
  for(int j=cy-13;j<=cy+13;j++)for(int i=i0;i<=i1;i++){
    float u=coord(i)-x,v=dz*(j+.5f)-z;
    float l=(u*ax-v*ay)/r,h=(v*ax+u*ay)/d;
    float shape=sqrtf(sq(l)+sq(h));
    if(kind){ // heel, arch and front load
      float front=sqrtf(l*l+sq((h-.394f)*1.61f));
      float heel=sqrtf(sq(l*1.23f)+sq((h+.685f)*2.96f));
      shape=min(front,heel);
    }
    auto &c=field[j&M][i];
    const float strength=1-ease(.673f,1.088f,shape);
    const float edge=(1-ease(.963f,1.496f,shape))*ease(.878f,1.18f,shape);
    const float gravel=.94f+.208f*grain(i,j&M);
    c.compress(sat(strength*gravel),force*(.94f+(kind?.193f:.084f)*h));
    c.shed(force*edge*(kind?.19f:.39f)*gravel);
  }
  stamps++;
}
struct Line{
 float x,bend,phase,f,s;
 float drift(float z)const{
   const float p=2*pi*z/length;
   return x+bend*(sinf(p+phase)+.45f*sinf(2*p+f)+.128f*sinf(4*p+s)+.034f*cosf(10*p+s+phase));
 }
 float turn(float z)const{return (drift(z+.045f)-drift(z-.045f))/.09f;}
};
void wheel(const Line &line,float side,float take,float w){
 float seating=range(0,3);
 for(int j=0;j<N;j++){
    const float z=(j+.5f)*dz,curvature=line.turn(z),inv=sqrtf(1+sq(curvature));
    const float x=line.drift(z)+.907f*side*inv+.004f*sinf(2*pi*9*z/length+seating);
    const float crown=.945f+.085f*sinf(2*pi*9*z/length+seating);
    const float width=w*inv;
    float volume=0,weights=0;
    const int start=at(x-.219f),end=at(x+.219f);
    float spill[80];
    const float slip=clamp(.28f*curvature-.12f,-.41f,.41f);
    for(int i=start;i<=end;i++){
       Cell &c=field[j][i];
       const float delta=coord(i)-x;
       const float f=abs(delta)/width;
       float surface=1.f-ease(.7f,1.37f,f);
       const float pressure=min(1.f,surface*(.92f+.084f*grain(i,j)+.117f*surface));
       const float out=c.compress(pressure,take*crown*(.76f+.28f*surface));
       volume+=out;
       const float rim=max(0.f,1.f-abs(f-1.53f)*1.054f);
       const float bias=1+(delta<0?-slip:slip);
       const float b=powf(rim,1.49f)*bias*(1+.32f*grain(i,j));
       spill[i-start]=b;weights+=b;
    }
    const float reclaim=volume*(.29f+.513f*field[j][at(x)].soft);
    loss+=volume*dx*dz;piled+=reclaim*dx*dz;
    for(int i=start;i<=end;i++)field[j][i].shed(reclaim*spill[i-start]/max(weights,.0001f));
 }
 passes++;
}
void relax(int iterations){
 // Transfer loose material down over-steep faces. Use alternating sweeps.
 for(int k=0;k<iterations;k++)for(int y=0;y<N;y++){
   int j=(k&1)?M-y:y;
   for(int x=1;x<N-1;x++){
     int i=(k&1)?M-x:x;
     auto settle=[](Cell& a,Cell& b,float ds){
       float h=a.h-b.h;
       float s=h>0?1:-1;
       float f=.43f*max(0.f,abs(h)-.623f*ds)+.028f*abs(h);
       if(f<=.000001f)return;
       a.h-=s*f;b.h+=s*f;
       auto &low=h>0?b:a;
       low.crumb+=(1-low.crumb)*sat(f*65);
     };
     settle(field[j][i],field[j][i+1],dx);
     settle(field[j][i],field[(j+1)&M][i],dz);
   }
 }
}
void feet(int count,float belt){
 for(int i=0;i<count;i++){
   float x=range(-6.57f,6.57f),z=range(0,length);
   float yaw=range(-pi,pi),l=range(.67f,.867f);
   if(abs(x)<belt)x+=x<0?-1.23f:1.23f;
   for(int j=0;j<19;j++){
     const float side=j%2?1:-1;
     yaw+=range(-.21f,.21f);
     tread(x+side*.096f*cosf(yaw),z-side*.096f*sinf(yaw),yaw+.132f*side,.062f,.143f,range(.006f,.019f),1);
     x+=l*sinf(yaw);z+=l*cosf(yaw);
     if(abs(x)>6.76f)break;
   }
 }
}
int main(){
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
   const float x=coord(i),z=(j+.5f)*dz;
   const float mud=noise(x*.45f,z,17)+.747f*noise(x*1.48f+37,z,53)+.39f*noise(x*6+63,z,210);
   const float grit=noise(x*17.9f,z,633)+.568f*grain(i,j);
   auto &p=field[j][i];
   p.h=.0028f*grit+.004f*mud;
   p.soft=sat(.463f+.355f*mud+.089f*grit);
 }
 feet(89,0);
 for(int n=0;n<14;n++){
    const Line trail={range(-2.78f,2.78f),range(.21f,1.069f),range(-pi,pi),range(0,6),range(0,6)};
    const int steps=9+(n%3);
    const float phase=range(0,2.8f);
    for(int gait=0;gait<steps;gait++)for(int team=0;team<2;team++)for(int foot=0;foot<4;foot++){
       const float z=phase+length*(gait+.236f*team)/steps+.252f*foot+range(-.078f,.078f);
       const float x=trail.drift(z)+.537f*(2*team-1)+.147f*(foot%2?1:-1)+range(-.067f,.067f);
       tread(x,z,trail.turn(z)+range(-.128f,.128f),.07f,.082f,range(.015f,.037f),0);
    }
    const float t=range(.012f,.033f),w=range(.048f,.076f);
    wheel(trail,-1,t,w);wheel(trail,1,t,w);
    if(n==6)feet(36,2.77f);
    if(n==8)relax(5);
 }
 feet(96,3.346f);
 relax(10);
 vector<uint8_t> data;
 data.reserve(N*N*3);
 float low=0,high=0;
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
    const auto& c=field[j][i];
    const float weight=1-ease(6.36f,7.15f,abs(coord(i)));
    const float h=c.h*weight;
    data.push_back((uint8_t)roundf(255*sat(.53f+8.17f*h)));
    data.push_back((uint8_t)roundf(255*sat(weight*c.packed)));
    data.push_back((uint8_t)roundf(255*sat(weight*c.crumb)));
    low=min(low,h);high=max(high,h);
 }
 fprintf(stderr,"%d tread contacts, %d wheel paths. Removed %.3f m3, returned %.3f m3. Height %.1f to %.1f mm.\n",stamps,passes,loss,piled,low*1000,high*1000);
 return fwrite(data.data(),1,data.size(),stdout)==data.size()?0:1;
}

// A 432 mm periodic patch of callused elephant skin. Stress lines have
// rounded banks and a narrow darker valley. RG stores the physical height
// gradient in the two directions, B the pigment islands, A the local shade.
#include <cmath>
#include <algorithm>
#include <cstdint>
#include <cstdio>
using namespace std;
constexpr int N=1536;
constexpr float d=432.f/N;
struct V{
 float x,y;
 V operator+(V p)const{return {x+p.x,y+p.y};}
 V operator-(V p)const{return {x-p.x,y-p.y};}
 V operator*(float f)const{return {x*f,y*f};}
 float sq()const{return x*x+y*y;}
};
float grainAt(int x,int y,int w,int h){
 uint32_t n=((x%w+w)%w)*0x25f602e1u+((y%h+h)%h)*0x81bde35bu;
 n=(n^(n>>16))*0x7feb352du;n=(n^(n>>15))*0x846ca68bu;n=n^(n>>16);
 return n*(2.f/4294967296.f)-1;
}
float ease(float x){return x*x*(3-2*x);}
float mix(float a,float b,float t){return a+(b-a)*t;}
float a(float x){return clamp(x,0.f,1.f);}
float noise(V p,int w,int h){
 p.x*=w;p.y*=h;
 int x=floorf(p.x),y=floorf(p.y);
 float u=ease(p.x-x),v=ease(p.y-y);
 return mix(mix(grainAt(x,y,w,h),grainAt(x+1,y,w,h),u),mix(grainAt(x,y+1,w,h),grainAt(x+1,y+1,w,h),u),v);
}
float cell(V p,int w,int h){
 p.x*=w;p.y*=h;
 int x=floorf(p.x),y=floorf(p.y);
 float first=5,last=6;
 for(int i=x-1;i<=x+1;i++)for(int j=y-1;j<=y+1;j++){
   V z={i+.5f+.476f*grainAt(i,j,w,h),j+.5f+.476f*grainAt(i-25,j-72,w,h)};
   float l=(z-p).sq();
   if(l<first){last=first;first=l;}else if(l<last)last=l;
 }
 return sqrtf(last)-sqrtf(first);
}
float H[N*N],A[N*N],B[N*N];
int key(int x,int y){return (x+N)%N+N*((y+N)%N);}
unsigned char out[N*N*4];
unsigned char ch(float u){return lroundf(255*a(u));}
int main(){
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){
  int i=key(x,y);V p={(x+.5f)/N,(y+.5f)/N};
  V t=p+V{.016f*noise(p,6,5)+.0029f*noise(p,37,31),.021f*noise(p,5,6)+.0024f*noise(p,48,48)};
  float n=noise(t,78,77),m=noise(t,23,25),s=noise(p,237,242),grain=noise(p,633,598);
  V u=t+V{.00084f*n+.00054f*s,.00085f*noise(t,84,89)+.0004f*noise(t,249,298)};
  float p1=cell(u,19,34),p2=cell(u,51,69),p3=cell(u,116,121);
  float c1=ease(a(1-p1*8))*(.69f+.31f*m),c2=ease(a(1-p2*4.4f))*(.79f+.21f*n);
  float c3=ease(a(1-p3*2.6f));
  float w=ease(a(.98f-abs(noise(u,7,24))*11))*(.6f+.33f*m);
  float pore=powf(a(.37f-.8f*grain),5);
  float age=cell(u,62,62);
  H[i]=1.38f*m+.46f*n+.148f*s+.079f*grain-.995f*c1-.353f*c2-.145f*c3-.104f*pore-1.25f*w;
  A[i]=.559f+.096f*m+.043f*n+.039f*s+.031f*grain-.207f*c1-.136f*c2-.109f*c3-.149f*w;
  B[i]=.43f+.216f*m+.234f*n+.299f*noise(u,37,52)+.074f*s+.048f*grain-.205f*age;
 }
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){
  int i=key(x,y);
  out[4*i]=ch(.5f+.595f*(H[key(x+1,y)]-H[key(x-1,y)])/(2*d));
  out[4*i+1]=ch(.5f+.595f*(H[key(x,y+1)]-H[key(x,y-1)])/(2*d));
  out[4*i+2]=ch(B[i]);out[4*i+3]=ch(A[i]);
 }
 fwrite(out,1,sizeof out,stdout);
}

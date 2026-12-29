// Offline, in metres and seconds. Connected warp/weft, bias and bending
// constraints, distributed gravity and orientation-dependent air loads.
// Each edge stores its XPBD multiplier for just one substep. Nothing
// outside this file needs to replay the warm-up before a fight.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
#include <future>
#include <cstdlib>
using std::vector;
using std::min;
using std::max;
using std::abs;
constexpr float TAU=6.28318530718f;
float option(const char* name,float base){
 const auto v=std::getenv(name);
 return v?std::atof(v):base;
}
struct V{
 float x=0,y=0,z=0;
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator*(float w)const{return {x*w,y*w,z*w};}
 V& operator+=(V u){return *this=*this+u;}
 V& operator-=(V u){return *this=*this-u;}
};
inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline float len(V v){return sqrtf(dot(v,v));}
inline V unit(V v){return v*(1.f/max(len(v),.000001f));}
float smooth(float t){t=std::clamp(t,0.f,1.f);return t*t*(3.f-2.f*t);}
struct Edge{
 int a,b;
 float r,alpha,p,q,inv,k;
};
struct Cloth{
 int id,nx,ny,tail,n,span,frames,start;
 vector<V> rest,x,previous,surface;
 vector<float> mass;
 vector<Edge> structural,flex;
 float duration,dt;
 int substeps,iters;
 float drag,air,roll,lift,shear,bend;
 int at(int i,int j){return j*span+i;}
 void normals(){
  std::fill(surface.begin(),surface.end(),V{});
  auto face=[this](int a,int b,int c){
   V u=cross(x[b]-x[a],x[c]-x[a]);
   surface[a]+=u;surface[b]+=u;surface[c]+=u;
  };
  for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){
   int a=at(i,j),b=a+1,c=b+span,d=a+span;
   if((i+j)&1){face(a,d,b);face(b,d,c);}
   else {face(a,d,c);face(a,c,b);}
  }
 }
 void edge(int i,int j,int k,int l,float soft,bool bending=false){
  if(k>nx||l>ny||l<0||(i==0&&k==0))return;
  int a=at(i,j),b=at(k,l);
  float r=len(rest[a]-rest[b]);
  float p=mass[a],q=mass[b];
  Edge e{a,b,r,soft,p,q,1.f/(p+q+soft),0.f};
  (bending?flex:structural).push_back(e);
 }
 void init(){
  n=(nx+1)*(ny+1);span=nx+1;
  x=rest;mass.resize(n);surface.resize(n);
  drag=option("DRAG",.0096f);air=option("FLOW",6.34f);
  roll=option("ROLL",.66f);lift=option("LIFT",1.f);
  shear=option("BIAS",.6f);bend=option("BEND",2.63f);
  iters=option("ITERS",10);substeps=option("SUBS",9);dt=duration/(frames*substeps);
  normals();
  float avg=0;
  for(auto s:surface)avg+=len(s);
  avg/=n;
  for(int k=0;k<n;k++){
   int i=k%span;
   float w=std::clamp(avg/max(.000001f,len(surface[k])),.72f,1.24f);
   mass[k]=i?w:0.f;
  }
  for(int j=0;j<=ny;j++)for(int i=0;i<=nx;i++){
   edge(i,j,i+1,j,.0011f);
   edge(i,j,i,j+1,.0041f);
   edge(i,j,i+1,j+1,shear);edge(i,j,i+1,j-1,shear);
   edge(i,j,i+2,j,bend,true);
   edge(i,j,i,j+2,bend*.682f,true);
   int k=at(i,j);
   x[k].z+=.019f*(float(i)/nx)*sinf(i*.9f+j*.5f);
   x[k].y-=.046f*(float(i)/nx);
  }
  previous=x;
 }
 void solve(Edge& e){
  V d=x[e.b]-x[e.a];
  float range=max(.0000001f,len(d));
  float u=(range-e.r-e.k*e.alpha)*e.inv;
  e.k+=u;
  d=d*(u/range);
  x[e.a]+=d*e.p;
  x[e.b]-=d*e.q;
 }
 void relax(int steps){
  for(auto& e:structural)e.k=0;
  for(auto& e:flex)e.k=0;
  for(int it=0;it<steps;it++){
   if(it<steps-1)for(auto& e:flex)solve(e);
   if(it%2==0)for(auto& e:structural)solve(e);
   else for(auto i=structural.rbegin();i!=structural.rend();i++)solve(*i);
  }
 }
 void step(float t){
  normals();
  const float ph=t*TAU/duration;
  const float seed=1.161f*id-.521f*tail;
  const float gust=.83f+.136f*sinf(ph+.51f*seed)+.112f*cosf(3*ph+.762f*seed)+.058f*sinf(7*ph-1.74f);
  const float launch=sinf(ph*4+seed)*1.43f+.61f*sinf(ph*9-seed);
  // A little less surface weight in the split tongues. The free
  // bodies have zero pressure in the limit of edge-on flow.
  const float mu=tail?.084f:.112f+.013f*sinf(seed*2.);
  const float intercept=.596f*dt/mu;
  for(int i=0;i<n;i++){
   if(i%span==0)continue;
   float s=-rest[i].x,y=x[i].y;
   V normal=unit(surface[i]);
   V velocity=(x[i]-previous[i])*(.9971f/dt);
   const float eddy=sinf(5*ph-2.98f*s+.782f*y+seed);
   const float core=sinf(11*ph-5.32f*s+1.96f*y-.526f*seed);
   const float fine=cosf(17*ph-10.21f*s-3.96f*y+seed);
   const float swirl=cosf(4*ph-1.9f*s+1.8f*y-.432f*seed);
   const float edgelift=tail?(tail==1?.51f:-.116f):.14f;
   const float cross=tail?(tail==1?-1.02f:1.08f):0.f;
   V wind{-air*(gust+.053f*swirl+.037f*core),edgelift+.84f*swirl+.49f*core,
          cross+roll*(launch+2.22f*eddy+.872f*core+.615f*fine)};
   velocity.y-=9.80665f*dt;
   V relative=wind-velocity;
   float speed=min(len(relative),24.f),along=dot(relative,normal);
   // Integrate the two components of the quadratic drag implicitly
   // to keep a light ribbon stable as it turns broadside to a gust.
   float a=lift*intercept*(.85f*speed+.47f*abs(along));
   float b=drag*intercept*speed;
   V dn=normal*along;
   velocity+=dn*(a/(1.f+a))+(relative-dn)*(b/(1.f+b));
   previous[i]=x[i];
   x[i]+=velocity*dt;
  }
  relax(iters);
 }
 vector<V> process(){
  init();
  int warm=frames*4/10,overlap=frames/4;
  vector<V> result(n*frames);
  for(int f=-warm;f<frames+overlap;f++){
   for(int k=0;k<substeps;k++)step((f*substeps+k)*dt);
   if(f<0)continue;
   V* p=result.data()+(f%frames)*n;
   if(f<frames)std::copy(x.begin(),x.end(),p);
   else{
    // Overlap a complete gust at both ends, then project the blended
    // surface back onto the constraints. The first derivatives match.
    const auto keep=x;
    float w=smooth(float(f-frames)/float(overlap-1));
    for(int j=0;j<n;j++)x[j]=x[j]*(1-w)+p[j]*w;
    relax(18);
    std::copy(x.begin(),x.end(),p);x=keep;
   }
  }
  return result;
 }
};
int main(){
 int count,nframes,rate,width;
 auto read=[](int& x){if(fread(&x,4,1,stdin)!=1)std::abort();};
 read(count);read(nframes);read(rate);read(width);
 vector<Cloth> models(count);
 for(auto& m:models){
  read(m.id);read(m.nx);read(m.ny);read(m.tail);read(m.start);
  m.frames=nframes;m.duration=float(nframes)/rate;
  const int n=(m.nx+1)*(m.ny+1);
  m.rest.resize(n);
  if(int(fread(m.rest.data(),sizeof(V),n,stdin))!=n)return 1;
 }
 vector<std::future<vector<V>>> jobs;
 for(auto& m:models)jobs.push_back(std::async(std::launch::async,[&m](){return m.process();}));
 vector<V> result(nframes*width);
 for(int i=0;i<count;i++){
  const auto piece=jobs[i].get();
  const auto& m=models[i];
  for(int f=0;f<nframes;f++){
    std::copy_n(piece.data()+m.n*f,m.n,result.data()+f*width+m.start);
  }
 }
 fwrite(result.data(),sizeof(V),result.size(),stdout);
}

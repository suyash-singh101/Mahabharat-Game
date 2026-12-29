// Offline, cosine-weighted visibility at two physical scales. Build one small
// BVH per bind space, preserve the glTF vertex order, and skip incident faces.
// Input  [u32 points, u32 triangles, f32 radius, u32 samples], xyz, n, indices.
// Output [contact, ambient, ridge] per vertex, UNORM8.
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
struct V {
 float x,y,z;
 float& operator[](int i){return i==0?x:i==1?y:z;}
 V operator+(V b) const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b) const{return {x-b.x,y-b.y,z-b.z};}
 V operator*(float r) const{return {x*r,y*r,z*r};}
 V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
 float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
 float norm()const{return sqrtf(dot(*this));}
 V unit()const{return *this*(1.f/max(norm(),1e-15f));}
};
struct Box {
 V lo{1e4,1e4,1e4},hi{-1e4,-1e4,-1e4};
 void add(V p){for(int d=0;d<3;d++){lo[d]=min(lo[d],p[d]);hi[d]=max(hi[d],p[d]);}}
 float entry(V p,V inv,float tmax)const{
   const float ax=(lo.x-p.x)*inv.x,bx=(hi.x-p.x)*inv.x;
   const float ay=(lo.y-p.y)*inv.y,by=(hi.y-p.y)*inv.y;
   const float az=(lo.z-p.z)*inv.z,bz=(hi.z-p.z)*inv.z;
   const float a=max(max(min(ax,bx),min(ay,by)),max(min(az,bz),0.f));
   const float b=min(min(max(ax,bx),max(ay,by)),min(max(az,bz),tmax));
   return b<a?1e5f:a;
 }
};
struct Tri {
 uint32_t i,j,k;
 V a,e,f,centroid;
};
struct Node {
 Box box;
 int begin=0,end=0,left=0,right=0;
};
vector<Tri> tris;
vector<Node> nodes;
vector<V> xyz,normals;
vector<float> bend,area;
int build(int begin,int end){
 const int idx=nodes.size();
 nodes.emplace_back();
 Box b,c;
 for(int u=begin;u<end;u++){
  auto &t=tris[u];
  b.add(xyz[t.i]);b.add(xyz[t.j]);b.add(xyz[t.k]);c.add(t.centroid);
 }
 nodes[idx].box=b;
 if(end-begin<7){
  nodes[idx].begin=begin;nodes[idx].end=end;
 }else{
  V span=c.hi-c.lo;
  int h=span.x>span.y?0:1;if(span.z>span[h])h=2;
  const int mid=(begin+end)/2;
  nth_element(tris.begin()+begin,tris.begin()+mid,tris.begin()+end,
    [=](Tri a,Tri b){return a.centroid[h]<b.centroid[h];});
  const int l=build(begin,mid),r=build(mid,end);
  nodes[idx].left=l;nodes[idx].right=r;
 }
 return idx;
}
struct Ray {
 V p,d,inv;uint32_t origin;
 float nearest;
 void trace(int index){
  const auto &node=nodes[index];
  if(node.left){
    float a=nodes[node.left].box.entry(p,inv,nearest);
    float b=nodes[node.right].box.entry(p,inv,nearest);
    if(a<b){
     if(a<nearest)trace(node.left);
     if(b<nearest)trace(node.right);
    }else{
     if(b<nearest)trace(node.right);
     if(a<nearest)trace(node.left);
    }
    return;
  }
  for(int i=node.begin;i<node.end;i++){
   const auto &t=tris[i];
   if(t.i==origin||t.j==origin||t.k==origin)continue;
   V h=d.cross(t.f);
   const float det=h.dot(t.e);
   if(fabsf(det)<1.e-14f)continue;
   V m=p-t.a;
   const float u=h.dot(m)/det;
   if(u<0||u>1)continue;
   V q=m.cross(t.e);
   const float v=q.dot(d)/det;
   if(v<0||u+v>1)continue;
   const float s=q.dot(t.f)/det;
   if(s>.00010f&&s<nearest)nearest=s;
  }
 }
};
float rcp(float x){return fabsf(x)<1e-15f?1e16f:1/x;}
uint8_t unorm(float x){return uint8_t(roundf(clamp(x,0.f,1.f)*255));}
using RGB=array<uint8_t,3>;
}
int main(){
 struct {uint32_t count,faces;float scale;uint32_t samples;} job;
 if(fread(&job,sizeof(job),1,stdin)!=1)return 1;
 const uint32_t count=job.count;
 if(count>5000000||job.faces>10000000||job.scale<=0||!job.samples)return 2;
 xyz.resize(count);normals.resize(count);bend.resize(count);area.resize(count);
 if(fread(xyz.data(),sizeof(V),count,stdin)!=count||fread(normals.data(),sizeof(V),count,stdin)!=count)return 3;
 for(auto &n:normals)n=n.unit();
 tris.reserve(job.faces);
 for(uint32_t t=0;t<job.faces;t++){
  uint32_t a[3];
  if(fread(a,4,3,stdin)!=3||*max_element(a,a+3)>=count)return 4;
  V A=xyz[a[0]],B=xyz[a[1]],C=xyz[a[2]];
  if((B-A).cross(C-A).norm()<1.e-12f)continue;
  tris.push_back({a[0],a[1],a[2],A,B-A,C-A,(A+B+C)*(1.f/3)});
  // Positive normal divergence over short edges marks worn raised details.
  for(int j=0;j<3;j++){
   uint32_t i=a[j],k=a[(j+1)%3];
   V v=xyz[k]-xyz[i];
   float len=v.norm();
   float curvature=clamp((normals[k]-normals[i]).dot(v.unit()),-.85f,.85f);
   float wt=.006f/(len+.006f);
   for(auto id:{i,k}){bend[id]+=curvature*wt*wt;area[id]+=wt;}
  }
 }
 build(0,tris.size());
 atomic<unsigned> cursor{0};
 vector<RGB> result(count);
 vector<thread> workers;
 for(unsigned w=0;w<max(1u,min(thread::hardware_concurrency(),16u));w++){
  workers.emplace_back([&]{
   for(;;){
    const unsigned start=cursor.fetch_add(64);
    if(start>=count)return;
    for(unsigned i=start;i<min(count,start+64);i++){
     const V n=normals[i];
     if(area[i]==0||n.dot(n)<.5f){result[i]={255,255,0};continue;}
     const V tx=n.cross(fabsf(n.y)>.9f?V{1,0,0}:V{0,1,0}).unit(),ty=n.cross(tx);
     const float rot=6.283185f*float((i*2654435761u)>>8)/16777216.f;
     float a=0,b=0;
     for(unsigned s=0;s<job.samples;s++){
       float z=(s+.5f)/job.samples,phi=rot+2.39996323f*s;
       V d=n*sqrtf(1-z)+(tx*cosf(phi)+ty*sinf(phi))*sqrtf(z);
       Ray ray{xyz[i]+n*.00026f,d,{rcp(d.x),rcp(d.y),rcp(d.z)},i,job.scale};
       ray.trace(0);
       float h=ray.nearest/job.scale;
       a+=max(0.f,1-5.5f*h);
       b+=(1-h)*(1-h);
     }
     result[i]={unorm(1-a/job.samples),unorm(1-b/job.samples),unorm(bend[i]/area[i]*2.85f)};
    }
   }
  });
 }
 for(auto &w:workers)w.join();
 return fwrite(result.data(),sizeof(RGB),count,stdout)==count?0:5;
}

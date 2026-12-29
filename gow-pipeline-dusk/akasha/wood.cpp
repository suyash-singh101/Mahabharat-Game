// Fuse fork collars, spreading roots and the trunk in tree space.
// Only blocks intersecting a branch are sampled. Surface nets put one
// vertex at the mean of the zero crossings of each active lattice cell.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <memory>
#include <vector>
using std::min;using std::max;
namespace{
struct V{
 float x,y,z;
 float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator*(float v)const{return {x*v,y*v,z*v};}
};
struct Frame{V p;float r;V side;float arc;V cross;float phase,base;};
struct Segment{Frame a,b;int id;};
float h;
constexpr int tile=12,count=tile*tile*tile,cols=128,origin=tile*cols/2;
struct Block{
 int x,y,z;
 std::vector<int> candidates;
 float d[count];
 int ids[count]={};
};
std::vector<Segment> paths;
std::vector<std::unique_ptr<Block>> active;
Block* map[cols*cols*cols];
int address(int i,int j,int k){return i+tile*(j+tile*k);}
Block* block(int i,int j,int k){return map[i+cols*(j+cols*k)];}
V world(int i,int j,int k){return {(i-origin)*h,(j-origin)*h,(k-origin)*h};}
void add(Segment s){
 int id=paths.size();paths.push_back(s);
 auto& a=s.a.p;auto& b=s.b.p;
 const float r=max(s.a.r,s.b.r)*1.59f+4*h;
 auto lower=[&](float a,float b){return int(origin+(min(a,b)-r)/h)/tile;};
 auto upper=[&](float a,float b){return int(origin+(max(a,b)+r)/h)/tile;};
 for(int i=lower(a.x,b.x);i<=upper(a.x,b.x);i++)
 for(int j=lower(a.y,b.y);j<=upper(a.y,b.y);j++)
 for(int k=lower(a.z,b.z);k<=upper(a.z,b.z);k++){
  if(min(i,min(j,k))<1||max(i,max(j,k))>=cols-1)std::abort();
  Block*& q=map[i+cols*(j+cols*k)];
  if(!q){
   active.emplace_back(new Block());q=active.back().get();
   q->x=i*tile;q->y=j*tile;q->z=k*tile;
  }
  q->candidates.push_back(id);
 }
}
float clamp(float x){return min(1.f,max(.0f,x));}
float unite(float a,float b,float k){
 if(!k)return min(a,b);
 float u=max(k-fabsf(a-b),0.f);
 return min(a,b)-.25f*u*u/k;
}
float sample(V p,const std::vector<int>& close){
 int id=-1;
 float d=10.f,part=10.f,blend=0;
 for(int i:close){
  const auto& seg=paths[i];
  if(id!=seg.id){
   d=unite(d,part,blend);id=seg.id;part=10.f;blend=0;
  }
  const Frame &a=seg.a,&b=seg.b;
  V axis=b.p-a.p;
  const float t=clamp((p-a.p).dot(axis)/max(1e-7f,axis.dot(axis)));
  V e=(p-a.p)-axis*t;
  const float rr=e.dot(e),r=a.r+(b.r-a.r)*t;
  const float run=1.49f*r+4*h;
  if(rr>run*run)continue;
  const float radius=sqrtf(rr);
  // Preserve the buttress folds up the trunk and reduce them at a
  // convex cap where the azimuth ceases to be defined.
  const V f=a.side*(1-t)+b.side*t,g=a.cross*(1-t)+b.cross*t;
  const float x=e.dot(f),y=e.dot(g),angle=atan2f(y,x);
  const float influence=clamp(1.71f*(x*x+y*y)/max(rr,.00001f)-.16f);
  const float walk=a.arc+(b.arc-a.arc)*t;
  const float root=a.base+(b.base-a.base)*t;
  const float folds=.12f*sinf(3*angle+walk*1.7f)+.077f*sinf(7*angle-a.phase-.93f*walk)+.037f*cosf(11*angle+walk*2.71f);
  const float ripples=.009f*cosf(21*angle+.734f*walk)+.007f*sinf(37*angle-2.13f*walk+cosf(11*angle+walk));
  const float dist=radius-r*(1.f+influence*((1.f+root)*folds+ripples));
  if(dist<part){part=dist;blend=min(.179f,.46f*r+.012f);}
 }
 return unite(d,part,blend);
}
void sample(Block& box){
 int q=0;
 for(int k=0;k<tile;k++)for(int j=0;j<tile;j++)for(int i=0;i<tile;i++){
  box.d[q++]=sample(world(box.x+i,box.y+j,box.z+k),box.candidates);
 }
}
float field(int x,int y,int z){
 Block* b=block(x/tile,y/tile,z/tile);
 return b?b->d[address(x%tile,y%tile,z%tile)]:10.f;
}
int cell(int x,int y,int z){
 Block* b=block(x/tile,y/tile,z/tile);
 const int idx=b?b->ids[address(x%tile,y%tile,z%tile)]:0;
 if(!idx)std::abort();
 return idx-1;
}
std::vector<V> vertices;
std::vector<uint32_t> indices;
struct Edge{int x,y,z,u;bool in;};
std::vector<Edge> faces;
// Four sign changes on one square give two sheets the same edge.
// Join the closest outside corner to the wood. Also resolve isolated
// diagonals in the volume. Only air can change to solid, so this converges.
int condition(Block& b){
 int changed=0;
 for(int k=0;k<tile;k++)for(int j=0;j<tile;j++)for(int i=0;i<tile;i++){
  const int x=b.x+i,y=b.y+j,z=b.z+k;
  if(fabsf(b.d[address(i,j,k)])>3*h)continue;
  float d[8];int mask=0;
  for(int a=0;a<8;a++){
   d[a]=field(x+(a&1),y+((a>>1)&1),z+(a>>2));
   if(d[a]<0)mask|=1<<a;
  }
  if(mask==0||mask==255)continue;
  int target=-1;
  for(int axes:{3,5,6}){
    int e=axes&-axes,f=axes-e;
    if((d[0]<0)==(d[axes]<0)&&(d[e]<0)==(d[f]<0)&&(d[0]<0)!=(d[e]<0)){
      target=d[0]<0?(d[e]<d[f]?e:f):(d[0]<d[axes]?0:axes);break;
    }
  }
  int small=min(mask,255-mask);
  if(small==126||small==66||small==36||small==24){
   for(int a=0;a<8;a++)if(d[a]>=0&&(target<0||d[a]<d[target]))target=a;
  }
  if(target<0)continue;
  const int u=x+(target&1),v=y+((target>>1)&1),w=z+(target>>2);
  auto ptr=block(u/tile,v/tile,w/tile);
  if(!ptr)std::abort();
  ptr->d[address(u%tile,v%tile,w%tile)]=-.09f*h;
  changed++;
 }
 return changed;
}
void nets(Block& b){
 for(int k=0;k<tile;k++)for(int j=0;j<tile;j++)for(int i=0;i<tile;i++){
  const int x=b.x+i,y=b.y+j,z=b.z+k;
  float d[8];
  int mask=0;
  for(int a=0;a<8;a++){
   d[a]=field(x+(a&1),y+((a>>1)&1),z+(a>>2));
   if(d[a]<0)mask|=1<<a;
  }
  if(mask==0||mask==255)continue;
  V p{};
  int n=0;
  for(int u:{1,2,4})for(int a=0;a<8;a++){
   if(a&u)continue;
   if((d[a]<0)==(d[a+u]<0))continue;
   const float t=d[a]/(d[a]-d[a+u]);
   p.x+=(a&1)+(u==1?t:0);
   p.y+=((a>>1)&1)+(u==2?t:0);
   p.z+=(a>>2)+(u==4?t:0);
   if(!a)faces.push_back({x,y,z,u,d[0]<0});
   n++;
  }
  vertices.push_back(world(x,y,z)+p*(h/n));
  b.ids[address(i,j,k)]=int(vertices.size());
 }
}
void triangulate(){
 for(auto e:faces){
  const int x=e.x,y=e.y,z=e.z;
  int a=cell(x,y,z);
  int b=cell(x-(e.u==4),y-(e.u==1),z-(e.u==2));
  int c=cell(x-(e.u!=1),y-(e.u!=2),z-(e.u!=4));
  int d=cell(x-(e.u==2),y-(e.u==4),z-(e.u==1));
  if(!e.in)std::swap(b,d);
  auto dist=[](int i,int j){V v=vertices[i]-vertices[j];return v.dot(v);};
  if(dist(a,c)>dist(b,d)){std::swap(a,b);std::swap(c,d);std::swap(b,d);}
  for(int i:{a,b,c,a,c,d})indices.push_back(i);
 }
}
void read(void* p,size_t n){if(fread(p,1,n,stdin)!=n)std::abort();}
}
int main(){
 int n;read(&n,4);read(&h,4);
 for(int i=0;i<n;i++){
  int len;read(&len,4);
  std::vector<Frame> path(len);
  read(path.data(),sizeof(Frame)*len);
  for(int j=1;j<len;j++)add({path[j-1],path[j],i});
 }
 for(auto& box:active)sample(*box);
 int edits=0;
 do{edits=0;for(auto& box:active)edits+=condition(*box);}while(edits);
 for(auto& box:active)nets(*box);
 triangulate();
 uint32_t sizes[]={uint32_t(vertices.size()),uint32_t(indices.size())};
 fprintf(stderr,"%d stems, %zu blocks, %d vertices, %d triangles\n",n,active.size(),sizes[0],sizes[1]/3);
 fwrite(sizes,4,2,stdout);
 fwrite(vertices.data(),sizeof(V),vertices.size(),stdout);
 fwrite(indices.data(),4,indices.size(),stdout);
}

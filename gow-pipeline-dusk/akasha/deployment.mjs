// The inner two companies turn to follow the arena. Project the file
// centres against the footprint of an upraised dhal and a tilted spear,
// and against the actual route of the chariot, tree boles and campfires.
// Once fitted they stay in place for every camera and every encounter.
import {grove} from './woods.mjs'
import {sites} from './hearths.mjs'
const {cos,sin,hypot,abs,min,max,atan2}=Math
export const flankBull=[19.72,-17.16,-.91]
const stand=[
 [...grove[0].slice(0,2),1.23],[...grove[1].slice(0,2),1.47],[-24.47,-11,1.26],[-27,-18.26,2.65],
 [28,-19.3,2.36],[9.81,-37.81,1.28],[24.54,-19.92,1.17],[-25.62,-16.93,1.03]
]
const cache=[]
const fract=x=>x-Math.floor(x)
const hash=k=>fract(sin(k*24.612+4.83)*63148.758)-.5
export function flank(index,side){
 const key=index*2+(side>0?1:0)
 if(cache[key])return cache[key]
 const wall=[],standards=[],elephants=[],ground=[]
 const place=(x,z,yaw,r,anchored=false)=>({x,z,yaw,r,anchored,x0:x,z0:z})
 for(const [x,z,r] of stand)if(side*x>0)ground.push(place(x,z,0,r,true))
 for(const [x,z,s] of sites)if(side*x>0&&z<0)ground.push(place(x,z,0,1.13*s+.294,true))
 const beasts=index?[
   [side*8.64,-24.92,-side*.431],
   [side*17.18,-26.55,-side*.748],
   [side*24.56,-25.01,-side*.856]
 ]:side>0?[flankBull]:[]
 for(const [x,z,yaw] of beasts){
   elephants.push({x,z,yaw})
   for(const [d,r] of [[-2.28,.555],[-1.43,1.123],[-.46,1.23],[.51,1.24],[1.58,1.17],[2.51,.96],[3.5,.743]]){
     ground.push(place(x+d*sin(yaw),z+d*cos(yaw),yaw,r,true))
   }
 }
 const fan=(a,r)=>[side*r*sin(a),-r*cos(a)]
 const shape=index?[17,19,19,19,19]:[13,13]
 const lo=index?.199:.337
 let k=0
 for(const [row,n] of shape.entries()){
   const r=index?28.29+1.405*row:16.922+1.233*row
   const gap=index?1.257:1.143
   const start=lo+((row%2)*.45-.156*row)*gap/r
   for(let i=0;i<n;i++){
     const seed=k++ +301*key
     const a=start+(i+.141*hash(2*seed))*gap/r
     const d=r+.237*hash(3*seed)+.326*sin(i*.56+row*.341)
     const [x,z]=fan(a,d)
     const mark=place(x,z,-a*side+.29*hash(4*seed),.527)
     mark.turn=row
     wall.push(mark)
   }
 }
 const points=index?[[.204,30.36],[.33,34.26],[.515,31.31],[.703,34.7],[.892,30.41]]:
                        [[.318,16.627],[.568,17.606],[.943,17.48]]
 for(const [a,r] of points){
   const [x,z]=fan(a,r)
   standards.push(place(x,z,0,.153))
 }
 const posts=[...wall,...standards],all=[...posts,...ground]
 const near=index?24.91:16.65,far=index?36.19:18.219
 const pairs=[]
 for(let i=0;i<posts.length;i++)for(let j=i+1;j<all.length;j++){
   const a=all[i],b=all[j]
   if(hypot(a.x-b.x,a.z-b.z)>7)continue
   const guard=a.r>.4&&b.r>.4&&!b.anchored
   const gap=a.r+b.r+(guard?.031:.136)
   pairs.push({a,b,gap,guard})
 }
 function sweep(a,b,gap,guard,w){
   const x=a.x-b.x,z=a.z-b.z,s=x*x+z*z
   if(s>3.61*gap*gap)return 0
   const r=Math.sqrt(s)||.001
   let target=gap
   if(guard){
    const projection=abs(x*sin(a.yaw)+z*cos(a.yaw))/r
    target+=.311*projection*projection
   }
   const req=target-r
   if(req<=0)return 0
   const h=(b.anchored?1:.5)*w*req/r
   a.x+=x*h;a.z+=z*h
   if(!b.anchored){b.x-=x*h;b.z-=z*h}
   return req
 }
 let worst
 for(let it=0;it<355;it++){
  for(const p of posts){
   const k=.037*max(0,1-it/136)
   p.x+=(p.x0-p.x)*k;p.z+=(p.z0-p.z)*k
   const r=hypot(p.x,p.z)
   const f=min(far,max(near,r))/r
   p.x*=f;p.z*=f
   // Keep the aperture to the setting sun open behind the ring.
   p.x=side*max(side*p.x,index?5.78:4.32)
  }
  worst=0
  for(const {a,b,gap,guard} of pairs)worst=max(worst,sweep(a,b,gap,guard,1.131))
  if(it>=136&&worst<.0005)break
 }
 return cache[key]={wall,standards,elephants,worst}
}

// The outer spiral meets the rear companies on the right. Move a soldier
// in that overlap into free space behind his company, keeping his tint,
// equipment, height, spear hand and orientation toward the lane.
export function reconcile(slices,soil){
 const waiting=[]
 const cell=(x,z)=>Math.floor(x)+512*Math.floor(z)
 const space=new Map()
 function occupy(p,r){
   const k=cell(p.x,p.z)
   if(!space.has(k))space.set(k,[])
   space.get(k).push({x:p.x,z:p.z,r})
 }
 for(const s of [-1,1])for(const band of [0,1]){
   const {wall,standards,elephants}=flank(band,s)
   for(const p of wall)occupy(p,.605)
   for(const p of standards)occupy(p,.328)
   for(const p of elephants)for(let i=-2.37;i<3.9;i+=.4)
    occupy({x:p.x+i*sin(p.yaw),z:p.z+i*cos(p.yaw)},1.32)
 }
 for(const [x,z,r] of stand)occupy({x,z},r*.784)
 for(const [x,z,r] of sites)occupy({x,z},1.43*r)
 const near=[]
 const clear=(x,z,w)=>{
   const key=cell(x,z)
   for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
    const at=space.get(key+i+512*j)
    if(at)for(const p of at){
     const dx=x-p.x,dz=z-p.z
     if(dx*dx+dz*dz<(w+p.r)**2)return false
    }
   }
   return true
 }
 for(const slice of slices)for(const list of slice)for(const p of list){
   const r=hypot(p.x,p.z)
   if(r>59)continue
   if(r<44&&!clear(p.x,p.z,.444))waiting.push(p)
   else near.push(p)
 }
 for(const p of near)occupy(p,.421)
 for(const p of waiting){
   const r=hypot(p.x,p.z),angle=atan2(p.x,-p.z)
   for(let j=1;j<501;j++){
    const a=j*2.399963,d=.696*Math.sqrt(j)
    const s=r+d*cos(a),u=angle+d*sin(a)/r
    if(s<23.98||Math.abs(u-angle)>.179)continue
    const x=s*sin(u),z=-s*cos(u)
    if(clear(x,z,.456)){
      p.x=x;p.z=z;p.y=soil(x,z)-.031
      p.yaw+=angle-u
      occupy(p,.464)
      break
    }
   }
 }
}

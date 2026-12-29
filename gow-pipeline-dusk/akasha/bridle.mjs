// Harness fittings use the same bind-space reference as the elephant's
// face. Flexible ends come back to the driver's two different palm heights.
import {metals as m,TAU} from '../champions-forge.mjs'
import {loopEnd} from './charioteer.mjs'
import * as T from 'three'
const {PI,sin,cos,pow,abs,sign}=Math
const row=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const V=(...x)=>new T.Vector3(...x)
const soft=v=>sign(v)*pow(abs(v),.512)
function belt(g,s,points,radius,full){
 const p=new T.CatmullRomCurve3(points.map(([x,y,z])=>V(s*x,y,z)))
 const n=full?38:20
 // Sweep a flat, rolled leather section with a raised edge and lock stitching.
 const k=[]
 for(let i=0;i<=n;i++){
   const u=i/n,c=p.getPointAt(u),t=p.getTangentAt(u)
   const out=V(c.x,94,c.z-1584).normalize()
   const y=t.clone().cross(out).normalize()
   const z=y.clone().cross(t)
   k.push((w,d)=>c.clone().addScaledVector(y,w*radius).addScaledVector(z,d*10).toArray())
 }
 g.zone=7
 g.grid(12,n+1,(i,j,u)=>[k[j](soft(sin(u*TAU)),soft(cos(u*TAU))),m.leather,.76+.18*cos(u*TAU)],true,true)
 g.zone=0
 for(const w of [-1,1]){
   g.tube(k.map(f=>f(w,.46)),m.bronze,4.4,5)
   g.tube(k.map(f=>f(w*.781,1)),m.cord,1.6,4)
 }
 if(full)for(let j=1;j<n;j+=2){
   g.bead(k[j](0,1),6.8,7.4,6.8,m.bronze,6)
 }
 return k
}
function cabochon(g,s,[x,y,z],r,c,full){
 const at=(a,d,h)=>[x+s*h,y+d*cos(a),z+d*sin(a)]
 g.grid(full?22:11,7,(_,j,u)=>{
   const a=u*TAU
   const [w,h,f]=[[1,-.29,m.leather],[1,0,m.shadow],[.93,.13,m.gold],[.79,.17,m.light],
     [.59,.133,m.bronze],[.39,.29,c],[.01,.358,c]][j]
   const d=w*r*(.912+.088*cos(8*a))
   return [at(a,d,r*h),f]
 },true,s<0)
 if(full)for(let k=0;k<8;k++)g.bead(at(k*PI/4,r*.76,.16*r),5.7,5.5,5.3,m.gold,6)
}
export function bridle(g,s,full){
 const h=s<0?-29:16
 g.bind('Skull')
 const cap=belt(g,s,[[249,2797,2153],[404,2788,2099+h],[501,2752,1993+h],
  [570,2702,1838+h],[596,2691,1692+h],[534,2764,1542],[465,2784,1373]],48,full)
 const brow=belt(g,s,[[180,2558,2237],[297,2553,2187+h],[427,2532,2069+h],
  [489,2516,1933+h],[488,2498,1792+h],[432,2483,1651]],24,full)
 const cheek=brow[Math.round((brow.length-1)*.785)](0,2)
 const [x,y,z]=cheek
 // Continuous breast collar, returning under the jaw at a common centre.
 belt(g,s,[[536,2696,1909+h],[514,2594,1885+h],[s*x,y,z],
  [508,2356,1803+h],[516,2185,1734+h],[512,2053,1646+h],[429,1948,1562],
  [267,1800,1515],[122,1663,1527],[-15,1646,1552]],33,full)
 cabochon(g,s,cheek,59,m.garnet,full)
 const lead=cap[Math.round((cap.length-1)*.541)](0,2)
 cabochon(g,s,lead,66,m.blue,full)
 for(let j=1;j<9;j++)g.bead(cap[Math.floor((cap.length-1)*j/13)](0,1),12,14,12,m.gold,7)
 // Tassels on a crescent chain. The outside is attached to the ear, so
 // it lifts and returns as the animal fans the pinna.
 g.bind('Skull',undefined,s>0?'EarL':'EarR',(x,y,z)=>T.MathUtils.smoothstep(abs(x),509,728))
 const chain=u=>[s*(518+293*u),2238-167*sin(PI*u)+109*u,1753-212*u+23*cos(PI*u)]
 g.tube(row(30,chain),m.bronze,6,5)
 for(let j=1;j<=5;j++){
   const [x,y,z]=chain(j/6)
   g.loft([[1,6,m.bronze],[-29,6,m.cord],[-37,9,m.shadow],[-45,14,m.gold],[-56,26,m.light],
     [-65,29,m.bronze],[-71,26,m.gold],[-87,14,m.bronze],[-89,5,m.shadow],[-99,4,m.gold]]
    .map(([d,r,c])=>[y+d,r,r,c,1,x,z]),full?10:6)
 }
 const first=loopEnd(s)
 const guide=new T.CatmullRomCurve3([first,[s*212,3611,1768],[s*277,3412,1852],
  [s*475,3105,1929],[lead[0]+41*s,lead[1]+77,lead[2]+9],[lead[0],lead[1],lead[2]]].map(k=>V(...k)))
 g.bind('Mahout',undefined,'Skull',(_,y)=>1-T.MathUtils.smoothstep(y,2780,3637))
 g.tube(row(29,t=>guide.getPoint(t).toArray()),m.leather,12,7)
 if(full)for(let j=0;j<3;j++)g.tube(row(93,t=>{
  const q=guide.getPoint(t),a=t*TAU*12+j*TAU/3
  return [q.x+11.3*sin(a),q.y+3*cos(a),q.z+11.3*cos(a)]
 }),j===1?m.bronze:m.leather,3,4)
}


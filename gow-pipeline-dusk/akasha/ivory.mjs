import * as T from 'three'
import {metals as m,TAU} from '../champions-forge.mjs'
const {sin,cos,pow}=Math
const hide={color:new T.Color(0x5c534b),mask:[0,0,0,0]}
const bar=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
export function ivory(s,raised){
 const rare=s>0?.968:1.012
 const curve=new T.CatmullRomCurve3([[326,1986,1819],[389,1776,2045],[478,1558,2294],
   [611,1428,2593],[724,1446,2871],[773,1597,3065],[784,1767,3177]].map(([x,y,z],i)=>
    new T.Vector3(x*s*(raised?1:.963),y+(s>0?-.95:1)*5.47*i,1819+(z-1819)*rare)))
 const rings=[[.132,.229],[.307,.408],[.655,.725]]
 const radius=t=>(raised?105:116)*pow(1-t,.795)+2.9
 return {curve,rings,radius}
}
export function carve(g,s,raised,full){
 const {curve,rings,radius}=ivory(s,raised)
 const width=full?32:16
 const band=(u,extra=0,c=m.ivory,l=.777+.308*u)=>{
   const r=radius(u)+extra
   return [...curve.getPoint(u).toArray(),r,r,c,l]
 }
 g.zone=15
 const k=g.points.length/3
 const n=full?72:36
 g.tube(bar(n,u=>band(u)),m.ivory,120,width)
 for(let j=0;j<=n;j++)for(let i=0;i<width;i++){
   const at=4*(k+j*width+i)
   g.frames[at]=cos(i/width*TAU)
   g.frames[at+1]=sin(i/width*TAU)
   g.frames[at+2]=j/n
 }
 // The tooth passes through a muscular socket, which closes its dark
 // margin under the cheek even as the head rotates into the charge.
 g.zone=13
 g.tube([[245*s,2074,1688,157,141,hide,.736],[264*s,2015,1777,165,161,hide,.956],
   band(.027,69,hide),band(.074,47,hide,1.06),band(.101,29,hide),band(.105,18,hide,.619),
   band(.114,25,hide),band(.129,14,hide,.627),band(.122,-6,hide,.24)],hide,140,width)
 g.zone=0
 for(const [a,b] of rings){
   const samples=[[0,1,m.shadow],[.024,11,m.bronze],[.058,14,m.light],[.097,14,m.gold],
    [.133,9,m.bronze],[.175,9,m.gold],[.211,6,m.shadow],[.244,7,m.bronze],
    [.501,8,m.bronze],[.744,7,m.bronze],[.791,6,m.shadow],[.843,9,m.gold],
    [.88,10,m.bronze],[.909,13,m.gold],[.952,12,m.light],[.984,8,m.bronze],[1,-.3,m.shadow]]
   g.zone=16
   const k=g.points.length/3
   g.tube(samples.map(([t,r,coat])=>band(a+(b-a)*t,r,coat,1)),m.bronze,10,width)
   for(let j=0;j<samples.length;j++)for(let i=0;i<width;i++){
    const l=(k+j*width+i)*4
    g.frames[l]=cos(i*TAU/width);g.frames[l+1]=sin(i*TAU/width);g.frames[l+2]=samples[j][0]-.5
   }
   g.zone=0
   if(full){
    const t=(a+b)*.5,ax=curve.getTangent(t),x=new T.Vector3(0,1,0).cross(ax).normalize()
    const y=ax.clone().cross(x)
    for(let i=0;i<14;i++){
     const a=TAU*i/14,r=radius(t)+8
     const p=curve.getPoint(t).addScaledVector(x,r*sin(a)).addScaledVector(y,r*cos(a))
     g.bead(p.toArray(),6.7,7.5,6.2,i%2?m.gold:m.light,6)
    }
   }
 }
}

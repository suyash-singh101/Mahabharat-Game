// Seven existing trunk joints, a muscular tube and a soft prehensile tip.
// Folds are closer together distally and deeper along the dorsal surface.
// Schulz et al., Royal Society Open Science 2024 (PMID 39386989).
import * as T from 'three'
import {metals as m,TAU} from '../champions-forge.mjs'

const {abs,cos,sin,pow,max,min,floor}=Math
const {smoothstep}=T.MathUtils
const skin={color:new T.Color(0x5a514b),mask:[0,0,0,0]}
const flesh={color:new T.Color(0x955945),mask:[0,0,0,0]}
const V=(...a)=>new T.Vector3(...a)

function centreline(raised){
 const lower=raised?[
  [4,1693,2171],[94,1187,2202],[282,876,2361],[528,831,2598],[683,1027,2806],[684,1232,2852]
 ]:[
  [-20,1662,2178],[-79,1148,2212],[-194,739,2319],[-388,545,2524],[-633,592,2685],[-728,749,2691]
 ]
 return new T.CatmullRomCurve3([[0,2288,1996],[0,2105,2103],...lower].map(p=>V(...p)))
}
function stamp(p,frame,x,y,z){
 return p.clone().addScaledVector(frame.x,x).addScaledVector(frame.y,y).addScaledVector(frame.t,z).toArray()
}
function opening(g,p,frame,end,contour,full){
 // Bridge both oval nares into the cap. Re-use the final outer ring and
 // the inner loops so the septum remains closed when the tip bends.
 const holes=[],ids=contour.map((_,i)=>end+i)
 const n=full?28:14
 g.bind('Trunk6')
 for(const s of [-1,1]){
   const rim=[]
   const start=g.points.length/3
   const steps=[[1,0,13,skin,.89],[.94,3.4,13,skin,.77],[.824,-1.5,13,flesh,.49],
                [.77,-13,13,flesh,.31],[.73,-26,14,m.ash,.096],[.002,-34,14,m.ash,.074]]
   g.grid(n,steps.length,(i,j,u)=>{
     const [r,d,zone,c,f]=steps[j]
     const a=TAU*u,X=sin(a),Y=cos(a)
     const x=s*32+21*r*X*(1-.137*Y),y=-6+30*r*Y+s*X*7.4
     if(!j){rim.push(new T.Vector2(x,y));ids.push(start+i)}
     g.zone=zone
     return [stamp(p,frame,x,y,d+10),c,f]
   },true,true)
   holes.push(rim)
 }
 g.zone=13
 const bridge=T.ShapeUtils.triangulateShape(contour,holes)
 for(const [i,j,k] of bridge)g.indices.push(ids[i],ids[j],ids[k])
}
function axes(curve,t,last){
 const dir=curve.getTangent(t)
 const y=dir.clone().cross(last).normalize()
 const x=y.clone().cross(dir).normalize()
 return {x,y,t:dir}
}
export function proboscis(g,raised,full){
 const curve=centreline(raised)
 curve.arcLengthDivisions=640;curve.updateArcLengths()
 const cols=full?44:21
 const n=full?640:172
 const end=g.points.length/3+n*cols
 const tip=[]
 let frame,point,t,v,radius,phase,ventral
 g.zone=13
 g.grid(cols,n+1,(i,j,u,w)=>{
   if(!i){
     // Allocate extra topology near the fingertip. Keep the folds fixed to
     // arc distance so changing the control points does not slide the skin.
     t=w*(1.272-.272*w)
     v=curve.getUtoTmapping(t)
     point=curve.getPoint(v)
     frame=axes(curve,v,frame?.x??V(1,0,0))
     radius=72+162*pow(1-t,1.66)-27*(1-smoothstep(t,0,.072))+11*pow(t,21)
     phase=TAU*(82*t+44*t*t+.091*sin(t*21)+.051*cos(t*89))
     ventral=TAU*(43*t+27*t*t+.08*sin(t*27))
     const f=v*7
     if(f<.56)g.bind('Skull',undefined,'Trunk0',smoothstep(f,0,.56))
     else{
        const a=min(6,floor(f))
        g.bind('Trunk'+a,undefined,'Trunk'+min(6,a+1),f-a)
     }
   }
   const a=TAU*u,l=sin(a),h=cos(a)
   const top=smoothstep(h,-.65,.285)
   const wrist=.81+.13*sin(t*51.23)+.094*cos(t*20.88)
   const bow=.64*sin(6*a+24*t)+.72*sin(2*a+13*t)+1.31*cos(3*a+8*t)
   const ridge=pow(.5+.5*cos(phase+bow),2.56)
   const pleat=pow(.5+.5*cos(ventral+3.12*sin(3*a-13*t)),3.91)
   const deep=(top*ridge+.63*(1-top)*pleat)*wrist
   const fade=smoothstep(t,.055,.146)*(1-smoothstep(t,.886,.998))
   const sine=sin(19*t+2.31*cos(a))+2*sin(3*a+t*15.86)
   const r=radius-(full?1:.337)*(3.67-1.77*t)*deep*fade+sine
   // Single dorsal finger opposed by a broad lip, unlike the paired
   // fingers of the African elephant. Leave the centre free for the nares.
   const finger=pow(max(0,h),19),lip=pow(max(0,-h),3)
   const grip=smoothstep(t,.92,1)
   const x=r*l*(1.01+.027*sin(19*t))
   const y=(r*h*(.957-.08*lip*grip)+grip*finger*(15-31*pow(t,98)))
   const z=grip*(finger*57+lip*13.4-6*abs(l))
   if(j===n)tip.push(new T.Vector2(x,y))
   return [stamp(point,frame,x,y,z),skin,.983-.249*deep*fade+.027*sin(a*7+t*13)]
 },true,true)
 opening(g,point,frame,end,tip,full)
 g.bind('Skull');g.zone=0
 return {cols,n,end}
}

import {vista} from './survey.mjs'
import {fightTime} from './combat.mjs'
import {MathUtils,Vector3} from 'three'
const {lerp,smoothstep}=MathUtils
const {exp,sin,max,min,abs}=Math
// Each cut has a start and end camera and point of interest. The fight
// clock holds the poses for impact while the dolly continues to move.
const cuts=[
 [0, [ .08,1.58,.21,-1.61,1.32,.05], [.26,1.49,.44,-.83,1.40,.05],33],
 [.89, [-2.19,1.41,2.99,.29,.99,0],[-.52,1.25,2.99,.28,1.02,0],42],
 [2.21, [.1,.87,2.69,.7,1,.07],[1.19,1.28,2.41,.82,1.03,.02],43],
 [3.68, [2.15,1.03,2.42,.82,.94,0],[.27,.79,3.04,1.03,1.01,0],45],
 [5.02, [-3.3,1.48,-5.33,-2.85,1.27,-7.03],[-3.72,1.6,-5.88,-2.92,1.35,-6.91],38],
 [5.64, [2.01,1.47,-2.24,.02,1.14,-.41],[2.48,1.4,-1.47,.03,1.10,-.27],39],
 [6.62, [-1.76,1.39,2.7,.19,2.05,-4.55], [-3.69,.98,4.53,-.89,2.05,-2.1],49],
 [8.38, [-5.65,.92,2.05,-1.14,1.13,-.16],[-4.62,.86,2.48,-1.59,1.18,-.02],47],
 [9.21, [-2.57,1.46,3.09,-3.4,1.06,.02],[-4.32,1.17,2.76,-3.49,1.06,-.04],43],
 [10.62, [-5.66,1.65,2.65,-3.83,1.1,-.08],[-3.81,1.06,2.26,-3.97,1.04,-.11],43],
 [12.13, [-2.11,1.47,2.29,-3.89,1.11,-.03],[-3.57,.64,3.12,-4.22,1.0,-.04],44],
 [13.73, [4.29,1.43,-4.17,4.12,1.19,-6.12],[4.7,1.53,-4.8,4.17,1.33,-6.16],39],
 [14.34, [-.73,1.52,.85,-2.98,1.17,-.35],[-.87,1.17,-1.46,-3.13,1.24,-.06],41],
 [15.43, [-2.82,1.62,-1.89,-3.23,1.36,-.19],[-2.82,1.51,-.87,-3.21,1.50,-.03],35],
]
export function shot(t,mode,aspect){
 if(mode==='Vista'){
  const m=vista(t),target=new Vector3(...m.target)
  const pos=new Vector3(...m.pos)
  // In portrait, frame the action at its actual distance. Scaling from a
  // distant focus point would pull the lens out through the back rank.
  const vertical=1.-smoothstep(aspect,.51,1.34)
  if(vertical>0){
   const centers=[
    [lerp(-.11,.36,smoothstep(t,0,1.94)),1.51,0,9.75],
    [.81,.88,0,6.9],[-7.25,2.36,-11.3,12.8],[9.17,2.1,-2.92,11.4],
    [lerp(-.12,-.83,smoothstep(t,7.03,8.05)),2.29,-.94,10.45],
    [-3.48,1.33,0,8.67],[-4,1.33,0,8.34],[-2.56,1.37,-.26,12.16]
   ]
   const [x,y,z,r]=centers[m.idx],aim=new Vector3(x,y,z)
   const ray=pos.clone().sub(aim)
   ray.y=0
   const place=ray.setLength(r*max(1,.459/aspect)).add(aim)
   place.y=pos.y+.39
   pos.lerp(place,vertical);target.lerp(aim,vertical)
  }
  return {idx:mode+m.idx,pos,target,fov:43}
 }
 const f=fightTime(t)
 const beat=[1.45,2.98,4.48,5.95,7.88,8.36,8.98,9.85,11.45,12.96,14.74].find(c=>t>=c&&t<c+.37)
 const sway=beat?(t-beat):0
 const recoil=beat?.055*sin(76*sway)*exp(-sway*11):0
 let idx=cuts.findLastIndex(k=>k[0]<=t),[a,p,q,fov]=cuts[idx]
 const b=cuts[idx+1]?.[0]||16.5,u=(t-a)/(b-a)
 let [x,y,z,i,j,k]=p.map((v,n)=>lerp(v,q[n],u*.69+.31*smoothstep(u,0,1)))
 if(mode==='Field'){
   idx=0
   const r=smoothstep(t,6.2,8.9)
   x=.1-3.44*r;y=2.15+.62*sin(t*.41);z=5.16;i=x;j=1.19+.35*sin(t*.39);k=-.6;fov=45
 }else if(mode==='Tactical'){
   idx=0;x=-.13-1.8*smoothstep(t,7,9);y=8.89;z=6.92;i=x;j=0;k=-2.3;fov=48
 }
 if(mode!=='Tactical'){
  y+=recoil+.013*sin(t*4.1)
  j+=recoil*1.33+.009*sin(t*3.8)
  x+=recoil*.42
 }
 const target=new Vector3(i,j,k)
 const pos=new Vector3(x,y,z).sub(target).multiplyScalar(max(1,(aspect<1?1.28:1.52)/aspect)).add(target)
 return {idx:mode+idx,pos,target,fov}
}


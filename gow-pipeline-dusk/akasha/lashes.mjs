import {yieldTask} from './loading.mjs'
import {orbitalShadows} from './socket.mjs'
import {filaments} from './filaments.mjs'
import {profile} from './tears.mjs'
const {sign,floor,sin,PI}=Math
const {pow}=Math

// Locate the follicles on the sloping part of each mobile lid. Neighbouring
// lashes tend to grow in small fans. Tips turn down when the lid closes.
export async function lashes(model,resources){
 orbitalShadows(model,resources)
 let old,face
 const eyes=[]
 model.traverse(o=>{
  const tag=o.userData.portraitPiece
  if(tag==='face')face=o
  if(tag==='eye')eyes.push(o)
  if(tag==='lashes')old=o
 })
 if(!face?.geometry||!face.geometry.morphTargetsRelative||eyes.length!==2)return
 const {strand,finish}=filaments('Abhimanyu • eyelashes',[.011,.0056,.0035],[.047,.028,.015],face)
 let seed=81783
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(const eye of eyes)for(const top of [true,false]){
  await yieldTask()
  const rows=profile(face,eye.position,top)
  if(rows.length<40)return
  const side=sign(eye.position.x),up=top?1:-1
  if(side<0)rows.reverse()
  const count=top?123:63
  for(let i=0;i<count;i++){
   const t=.04+.947*(i+.8*random())/count,x=t*(rows.length-1),j=floor(x),f=x-j
   const left=rows[j],right=rows[j+1]
   const morph=left.morph.map((d,k)=>d.clone().lerp(right.morph[k],f))
   const root=left.p.clone().lerp(right.p,f).add(eye.position)
   const arch=pow(sin(PI*t),.45)*(.63+.72*t)
   root.y+=up*((top?.00038:.00054)+random()*.00029)
   root.z+=top?.00041:.00042
   const len=(.41+.59*arch)*(.66+.48*random())*(top?.0064:.0037)
   const clump=sin(116*t+sin(40*t)*3.)
   const comb=side*(1.05*t-.42+.32*(random()-.5)+.143*clump)
   const curl=(top?.67:.13)+.30*(random()-.5)
   const bend=(top?-.55:.61)+.236*(random()-.5)
   const curve=[]
   for(let s=0;s<=6;s++){
    const u=s/6
    const p=root.clone()
    p.x+=u*len*(comb+u*clump*.073)
    p.y+=up*len*u*(bend+curl*u)
    p.z+=len*u*((top?1.:.91)-u*u*.236-.31*comb*comb)
    curve.push(p)
   }
   const blink=morph[face.morphTargetDictionary.Blink]
   const bow=top?-.45:.14
   const closed=curve.map((p,k)=>{
    const delta=blink.clone(),u=k/6
    delta.y+=len*u*bow*arch
    delta.z-=len*u*u*.29*arch
    return delta
   })
   const diameter=(.73+.44*random())*(top?.00014:.000134)
   strand(curve,diameter,top?.986:.91,random(),(s,k)=>k===face.morphTargetDictionary.Blink?closed[s]:morph[k])
  }
 }
 const hair=finish()
 if(old)old.visible=false
 hair.userData.portraitPiece='cilia'
 eyes[0].parent.add(hair)
 resources.remember(hair.material)
}

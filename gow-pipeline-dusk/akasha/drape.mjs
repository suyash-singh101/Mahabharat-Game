// Replace discontinuities in the transfer between the two rigs. Silk and
// zari use a common continuous field in native bind coordinates. The brooch
// follows the fabric it pins, with almost no pull from the moving arm.
import {MathUtils} from 'three'
const {smoothstep:ramp}=MathUtils

export function tailor(model){
 const metric={vertices:0}
 model.traverse(o=>{
  if(!o.isSkinnedMesh||!/^Kavacha_/.test(o.name))return
  const bones=new Map(o.skeleton.bones.map((b,i)=>[b.name,i]))
  const back=bones.get('JOBack3'),mid=bones.get('JOBack1')
  if(back==null||mid==null)return
  const {position:p,skinWeight:w,skinIndex:j}=o.geometry.attributes
  const sash=/kesari|zari/.test(o.name)
  const lClav=bones.get('JOLeftClavicle1'),lArm=bones.get('JOLeftUpperArm1')
  const rClav=bones.get('JORightClavicle1'),rArm=bones.get('JORightUpperArm1')
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const u=Math.abs(x)
   const brooch=z<-.164&&x<-.082&&x>-.188&&y>1.479&&y<1.588
   if(sash||brooch){
    const upper=ramp(y,1.372,1.687),left=1-ramp(x,-.132,.059)
    const clasp=ramp(y,1.441,1.576)*left*ramp(-z,.107,.176)*(1-ramp(y,1.578,1.651))
    const wrap=upper*left
    const clavicle=.526*wrap+.046*clasp
    const arm=.165*wrap*ramp(-x,.081,.21)*(1-.61*clasp)
    // Pull in the span over the keys of the shoulder guard. Leave room
    // for the jaw to turn over the inner return on a raised shield.
    const pull=ramp(y,1.519,1.739)*left
    p.setXYZ(i,x-.047*pull,y-.041*pull,z*(1-.052*pull))
    const waist=.339*(1-ramp(y,1.23,1.576))
    j.setXYZW(i,back,mid,lClav,lArm)
    w.setXYZW(i,1-clavicle-arm-waist,waist,clavicle,arm)
   }else{
    const shoulder=ramp(u,.091,.235)*ramp(z,-.201,-.126)
    const arm=ramp(u,.202,.395)*(.77+.21*(1-ramp(y,1.438,1.59)))
    const joint=shoulder*(1-arm)*.835
    const waist=(1-shoulder)*.154*(1-ramp(y,1.383,1.581))
    const pull=arm*shoulder
    j.setXYZW(i,back,mid,x<0?lClav:rClav,x<0?lArm:rArm)
    w.setXYZW(i,1-pull-joint-waist,waist,joint,pull)
   }
   metric.vertices++
  }
 })
 return metric
}

// A rolled indigo collar closes the unfinished neck opening inside the
// embroidered lining. The braid has its own silhouette and moves with it.
import * as T from 'three'
import {Forge,metals,TAU} from '../champions-forge.mjs'
export function collar(model){
 const lining=model.getObjectByName('Indigo_quilt')
 if(!lining?.skeleton?.bones.some(b=>b.name==='JONeck1'))return
 const g=new Forge(lining)
 const m=metals
 g.bind('JONeck1',undefined,'JOBack3',(x,y)=>.76*(1-ramp(y,1550,1680)))
 function rim(a,t,r=0){
  const {sin,cos}=Math
  const b=1-t
  const fold=3*sin(t*19+a*1.9)+2*cos(6*a+t*4)
  return [sin(a)*(75+b*19+fold+r),1578+82*t+9*sin(a-.42)+6*sin(2*a+.73)+3*cos(3*a+t*6),
    21-cos(a)*(71+b*18+fold+r)+4*b]
 }
 g.grid(64,18,(i,j,u,t)=>{
  const a=TAU*u
  const c=j===15||j===4?m.bronze:j===16?m.cord:m.indigo
  return [rim(a,t),c,.46+.22*Math.sin(t*18+a*1.9)+.17*t]
 },true,true)
 for(const s of [-1,1]){
  const ribbon=Array.from({length:145},(_,i)=>{
   const a=TAU*i/144
   return [...rim(a,.89+.012*s*Math.sin(a*42),1.6*s*Math.cos(a*42)+1.9),1.38]
  })
  g.tube(ribbon,s===1?m.cord:m.bronze,1.38,5)
 }
 const part=new T.MeshStandardMaterial({name:'MAT_Cloth_collar',vertexColors:true,roughness:.76,metalness:.12,side:T.DoubleSide})
 g.attach(lining.parent,{skeleton:lining.skeleton,bindMatrix:lining.bindMatrix,material:part},'Silk binding').set(false,false)
}

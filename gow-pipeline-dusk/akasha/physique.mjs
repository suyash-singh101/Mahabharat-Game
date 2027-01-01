// Abhimanyu's girth in the native bind pose. Height, joint spacing and
// weapon sockets all stay in the authored frame.
import {indexedNormals} from './cloth-grid.mjs'
import {Line3,MathUtils,Vector3} from 'three'
const {smoothstep,lerp}=MathUtils
export const girth=.8

export function fitPrince(model,rig){
 if(girth===1)return
 const joint=name=>{
   const i=rig.bones.findIndex(b=>b.name==='JORight'+name+'1')
   return new Vector3().setFromMatrixPosition(rig.boneInverses[i].clone().invert())
 }
 // Both sides have the same bind dimensions. Work on the positive side
 // and blend the two axes through the elbow or knee.
 function limb(a,b,c){
   const upper=new Line3(joint(a),joint(b)),lower=new Line3(upper.end,joint(c))
   const axis=lower.delta(new Vector3()).normalize(),tip=new Vector3()
   const start=axis.dot(lower.start),end=axis.dot(lower.end)
   return (p,center)=>{
     upper.closestPointToPoint(p,true,center)
     lower.closestPointToPoint(p,true,tip)
     const along=axis.dot(p)
     center.lerp(tip,smoothstep(along-start,-.066,.066))
     return end-along
   }
 }
 const arm=limb('UpperArm','LowerArm','Wrist')
 const leg=limb('UpperLeg','LowerLeg','Ankle')
 const p=new Vector3(),center=new Vector3(),spine=new Vector3()
 model.traverse(o=>{
   if(!o.isSkinnedMesh)return
   const name=o.name
   const g=o.geometry,xyz=g.attributes.position
   // Restrict the fit to the suit. Portrait morphs, boots and props keep
   // their authored geometry and normals.
   const shoulder=name==='Kavacha • articulated shoulders'||name.startsWith('Kavacha_')
   const trim=name.startsWith('Regalia_')&&name!=='Regalia_silk_brocade'&&name!=='Regalia_madder'
   if(!shoulder&&!trim&&!name.startsWith('heroa00_')&&name!=='Cuff • saddle stitch'){
     if(name==='Hastinapura • chasing and plates'||name==='Silk binding'||
        ['tailoring','kavacha','regalia'].includes(o.userData.portraitPiece))g.scale(girth,1,girth)
     return
   }
   const trousers=name==='heroa00_0_part267'
   const mail=name==='Regalia_riveted_mail'
   const buckle=name==='Regalia_gold_damascene'||name==='Regalia_tempered_steel'||name==='Regalia_cabochon'
   for(let i=0;i<xyz.count;i++){
     p.fromBufferAttribute(xyz,i)
     const sign=p.x<0?-1:1
     p.x*=sign
     center.set(0,p.y,0)
     let amount=1-girth
     if(shoulder){
       // Lower the crowns of the lames and the silk crossing them together.
       center.y=lerp(p.y,1.55,smoothstep(p.y,1.46,1.6))
     }else if(trousers||trim&&p.y<.51){
       leg(p,center)
       center.lerp(spine.set(0,p.y,0),smoothstep(p.y,.8,1.029))
       amount*=smoothstep(p.y,.152,.245)
     }else if(mail&&p.y<1.1){
       // Tuck the bottom row of links under the moving waistband.
       amount*=(1+.64*(1-smoothstep(p.y,1.02,1.1)))
     }else if(buckle&&p.y>1.01&&p.y<1.15&&p.x<.076&&p.z<-.207){
       center.y=1.077
     }else if(p.y>1.1&&p.x>.24){
       // Taper from the chest into the sleeve. Leave the palm and fingers
       // exactly where the grip animation puts them.
       const wrist=arm(p,center)
       center.x*=smoothstep(p.x,.244,.455)
       center.y=lerp(p.y,center.y,smoothstep(p.x,.24,.32))
       amount*=smoothstep(wrist,.005,.082)
     }
     if(!amount)continue
     p.lerp(center,amount)
     xyz.setXYZ(i,sign*p.x,p.y,p.z)
   }
   indexedNormals(g)
   g.computeBoundingBox()
   g.computeBoundingSphere()
 })
}

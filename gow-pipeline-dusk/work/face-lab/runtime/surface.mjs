import {Vector4} from 'three'
import {clamp} from './math.mjs'
import {aperture} from './aperture.mjs'
import {meniscus,lashes,brows} from './rims.mjs'
import {oral} from './oral.mjs'
import {cornea} from './cornea.mjs'
import {dermis} from './dermis.mjs'

const field=()=>({value:new Vector4()})
const age=[.32,.49,.64,.27,.65,.41,.12,.57,.48,.42]
function controls(u,p,a){
 if(u.flSpread)u.flSpread.value.x=p.softJaw ? .983 : 0
 u.flBattleWear.value=a.face.userData.battleWear??0
 u.flSim.value=p.simulated?1:0
 u.flUnfold.value=p.lidReport?.unfold??0
 if(p.lipContour)u.flLip.value.set(p.lipContour)
 const pressure=p.pressure??p.press??0,load=p.drive??p.load??p.furrow*.65
 const wet=p.film??.22+.41*load
 const pulse=p.flush??load
 const both=k=>.5*((p[k+'L']||0)+(p[k+'R']||0))
 const knit=clamp(.67*p.furrow+.57*p.knit+.134*load)
 const eyes=clamp(.36*(p.source?.Squint||0)+1.35*both('squeeze')+.19*p.blink)
 const pad=clamp(both('cheek')*1.34+.226*both('nose'))
 u.flDrive.value.set(knit,eyes,p.blink,pad)
 u.flTissue.value.set(pulse,wet,pressure,load)
 u.flMouth.value.set(p.jaw||0,p.contactLoad??pressure,p.round||0,p.liftLip||0)
 u.flEye.value.set(p.wet??.28,p.pitch||0,p.flinch||0,age[a.id]??.089)
 for(const d of ['L','R']){
   u['fl'+d].value.set((p['lower'+d]||0)+p.knit*.74,p['squeeze'+d]||0,
     (p['inside'+d]||0)+.51*(p['outside'+d]||0),
     (p['nose'+d]||0)+(p['cheek'+d]||0)+.38*(p['pull'+d]||0))
 }
}

// The sun pass records a mesh's original material once at scene creation.
// It writes that exact reference back on every frame, including frames in
// which the lab has switched material. Redirect this one identity on the
// private instance. All depth, motion and unrelated overrides pass through.
function beautySlot(mesh,old,replacement){
 const desc=Object.getOwnPropertyDescriptor(mesh,'material')
 if(!desc?.configurable||!desc.writable||desc.value!==old)return
 let current=old,active=false
 Object.defineProperty(mesh,'material',{
   configurable:true,enumerable:desc.enumerable,
   get(){return active&&current===old?replacement:current},
   set(next){current=next===replacement?old:next}
 })
 return {
   enable(value){active=value},
   release(){Object.defineProperty(mesh,'material',{...desc,value:current})}
 }
}

export function surface(actor){
 const patches=[]
 const iris=aperture(actor.face)
 const u={flBattleWear:{value:0},flLens:{value:new Vector4(.727,.942,.751,.862)},flFilmLine:{value:new Vector4(1.02,1.01,1.39,1.137)},flIrisId:{value:actor.id},flUnfold:{value:0},flLip:{value:new Float32Array(84)},flSim:{value:0},flRim:{value:iris.values},flDrive:field(),flTissue:field(),flMouth:field(),flEye:field(),flL:field(),flR:field()}
 if(actor.kind==='hero')u.flSpread={value:new Vector4(0,7.1,8,.71)}
 const fit=(mesh,key,patch)=>{
   const old=mesh.material
   const before=old.onBeforeCompile,cache=old.customProgramCacheKey()
   const m=old.clone()
   m.userData={...old.userData}
   if(old.defaultAttributeValues)m.defaultAttributeValues=old.defaultAttributeValues
   m.customProgramCacheKey=()=>cache+'|face-lab-2-'+key
   m.onBeforeCompile=function(s,r){before.call(this,s,r);patch(s,u,mesh)}
   patches.push({mesh,old,m,slot:beautySlot(mesh,old,m)})
   return m
 }
 // The cheaper morph-only path uses the original geometry. Its shader
 // still needs rest coordinates to place the pigment, lips and wrinkles.
 const g=actor.face.geometry
 if(!g.attributes.faceRest)g.setAttribute('faceRest',g.attributes.position)
 const skin=fit(actor.face,u.flSpread?'skin-hero':'skin',dermis)
 skin.defaultAttributeValues={...skin.defaultAttributeValues,faceStress:[0,0,0],faceLid:[0,0,0,0],facePad:[0,0,0,0]}
 for(const eye of actor.eyes){
   const m=fit(eye,'cornea',cornea)
   m.roughness=.151
   m.specularIntensity=.49
 }
 for(const mesh of actor.parts){
   const k=mesh.userData.portraitPiece
   const patch={contact:meniscus,cilia:lashes,eyebrows:brows}[k]
   if(patch&&mesh.material.isShaderMaterial){
     const m=fit(mesh,k,patch)
     m.uniforms={...mesh.material.uniforms}
     if(m.uniforms.shape){
       m.uniforms.shape={value:mesh.morphTargetInfluences}
       m.uniforms.height={value:m.uniforms.height.value}
       m.onBeforeRender=renderer=>{
         m.uniforms.height.value=renderer.getRenderTarget()?.height??renderer.domElement.height
         m.uniforms.shape.value=mesh.morphTargetInfluences
         m.uniformsNeedUpdate=true
       }
     }
   }else if(k==='oral'){
     const old=mesh.material,m=oral(mesh,u)
     patches.push({mesh,old,m,slot:beautySlot(mesh,old,m)})
   }
 }
 function restore(){
   for(const p of patches){if(p.slot)p.slot.enable(false);else if(p.mesh.material===p.m)p.mesh.material=p.old}
 }
 function pose(p,enabled){
   if(!enabled){restore();return}
   controls(u,p,actor)
   iris.update()
   for(const {mesh,m,slot} of patches){if(slot)slot.enable(true);else if(mesh.material!==m)mesh.material=m}
 }
 function dispose(){restore();for(const p of patches){p.slot?.release();p.m.dispose()}}
 return {pose,restore,dispose,iris,uniforms:u}
}

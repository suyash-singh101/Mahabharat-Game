import bank from './expression.json'
import * as T from 'three'
const ease=T.MathUtils.smoothstep, clamp=T.MathUtils.clamp
const beat=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d))
const strike=t=>beat(t,3.06,3.22,3.32,3.94)
export function perform(t,mode,morph,bone,eyes,turn,angles,restored=false){
 const time=t%9.8,live=mode==='Live'
 const values=new Float32Array(bank.keys.length)
 function play(clip,start,drive,rate=1,offset=0){
  if(drive<=0)return
  let data=bank.curves[clip],q=clamp(((time-start)*rate+offset)*30,0,data.length-1),a=Math.floor(q),b=Math.min(a+1,data.length-1)
  for(let i=0;i<values.length;i++)values[i]+=drive*T.MathUtils.lerp(data[a][i],data[b][i],q-a)
 }
 let hit=strike(time),call=beat(time,6.02,6.41,6.73,7.16),sight=beat(time,.92,1.63,2.56,3.07),follow=beat(time,4.35,4.92,5.77,6.26)
 if(live){
  // Original frame times within each Marius clip. Cross-fades avoid pose steps.
  play('form_idle_01',0,.31*(1-ease(time,.65,1.42)))
  play('hurt_breathing_01',.42,.46*beat(time,.67,1.38,2.06,2.64))
  play('block_r_01',1.93,.93*beat(time,1.96,2.46,2.94,3.28))
  play('com_hit_react01',2.92,.99*beat(time,2.94,3.13,3.88,4.32))
  play('hurt_breathing_01',3.51,.54*beat(time,3.7,4.21,5.21,5.92),1,.41)
  play('idle_battle',4.91,.59*beat(time,5.22,5.73,6.09,6.44))
  play('limb_pain',5.94,.81*beat(time,6,6.29,6.75,7.19))
  play('hurt_breathing_01',6.36,.78*beat(time,6.84,7.22,7.68,8.44),1,2.23)
  play('form_idle_01',7.53,.31*ease(time,7.73,8.4),1,2.73)
 } else if(bank.keys.includes(mode))values[bank.keys.indexOf(mode)]=1
 let total=values.reduce((a,b)=>a+b,0),factor=Math.min(1,1.04/(total||1))
 // Let the jaw come back to a closed rest. The brows and gaze carry
 // most of the idle performance. Preserve the reaction and battle call.
 const amplitude=[.23,.72,.90,.21,.56,.086,.46,.145,.34]
 const tension=beat(time,1.83,2.42,3.2,3.82)
 for(const [i,key] of bank.keys.entries()){
    let amount=values[i]*factor
    if(restored&&live)amount*=amplitude[i]+(key==='Breath'?.18*beat(time,6.82,7.04,7.61,8.16):0)
    morph(key,amount)
 }
 const lid=live?Math.max(beat(time,1.504,1.598,1.639,1.79),beat(time,3.07,3.139,3.238,3.53)*.97,
   beat(time,5.898,5.985,6.025,6.16),beat(time,8.058,8.139,8.18,8.335),.18*call+.22*hit+(restored?.026:.082)*sight):
   mode==='Blink'?1:mode==='Flinch'?.65:mode==='Cry'?.28:0
 morph('Blink',lid)
 const focus=.49+.115*Math.sin(time*1.282)+.04*Math.sin(time*2.565)+.16*tension+.095*call
 morph('BrowFurrow',restored?(live?focus:mode==='Neutral'?.10:.42):live?.16+.14*Math.sin(time*2.565)+.46*beat(time,1.85,2.48,3.32,4.04)+.29*call:mode==='Neutral'?0:.32)
 morph('BattleGrit',0)
 const yaw=live?.058*beat(time,1.36,1.55,2.6,2.88)-.107*beat(time,4.03,4.21,5.83,6.10)+.028*call+.005*Math.sin(time*6.41):0
 const pitch=(restored?-.012:-.026)+.046*lid+(live?.035*hit+.013*Math.sin(time*2.566):0)
 turn.setFromEuler(angles.set(pitch,yaw,0,'YXZ'))
 for(const e of eyes)e.o.quaternion.copy(turn).multiply(e.base)
 if(live){
  // The gaze leads the head. The torso's inherited ready pose is unchanged.
  bone.rotateY(.103*sight-.138*follow-.093*hit+.046*call)
  bone.rotateX(.044*sight-.09*hit+.061*beat(time,3.46,3.86,4.14,4.64)-.069*call+.026*follow)
  bone.rotateZ(-.068*hit+.02*follow+.015*sight)
 }
 // Positive wind coefficients allow identical playback in glTF and Blender.
 const air=.50+.252*Math.sin(time*2.565)+.114*Math.sin(time*5.77)+.14*Math.sin(time*1.282)
 morph('Breeze',clamp(air+.25*hit,0,1)*(restored?.86:1))
 morph('Lift',clamp(.46+.28*Math.sin(time*2.565-1.5)+.154*Math.sin(time*5.77-.8)+.19*call,0,1))
}



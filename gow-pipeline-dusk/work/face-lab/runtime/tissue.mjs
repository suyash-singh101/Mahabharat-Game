// Strain-limited transfer from the fitted game's 11 expression targets.
// The controls and gaze are measurements, never replacement keyframes.
// Inferior +Y, anterior +Z in socket space. Distances are millimetres.
import {clamp,ease,mix,oval,bell} from './math.mjs'
import {speak} from './speech.mjs'
const {cos,sin,exp,abs,max,min,sqrt}=Math
// Rotation about (y=46.86,z=13.80) fitted independently on the lower
// dentition for each supplied shape. Radians, including the tiny Brace arc.
const hinge={Guard:.03615388,Flinch:.08615388,Cry:.15923074,Breath:.05707691,
 Brace:.002154,Vigil:.05923091,Squint:.01692311,Release:.04307678,Settle:.01753839}
// Shares of each overlapping sculpt that survive at the chin, cheek pad
// and orbital rim. An action gets separate leverage on the three regions.
const share={
 Guard:  [.34,.51,.59], Flinch:[.57,.62,.72], Cry: [.96,.56,.33],
 Breath: [.54,.36,.23], Brace: [.49,.47,.63], Vigil:[.15,.25,.42],
 Squint: [.32,.54,.73], Release:[.57,.55,.41], Settle:[.56,.53,.48],
}
export const supported=Object.keys(share)
const name=Object.fromEntries(supported.map(k=>[k,'absorb'+k]))

export function transmission(a,emit){
 const {part,x,y,z,shout,source}=a
 if(part==='teeth'||part==='tongue'){
   // Reject the sum of individual rotation matrices. Rotate the whole
   // arch once, by the sum of its angles. Keep the upper arch immobile.
   if(part==='teeth'&&shout<.01)return
   const tongue=part==='tongue'
   for(const key of supported){
     const v=source(key)
     emit(name[key],-v.x,-v.y,-v.z)
   }
   const grip=tongue?.5+.28*ease(z,12,64):1
   const r=(y-46.86)*grip,q=(z-13.8)*grip
   emit('hingeSin',0,q,-r)
   emit('hingeCos',0,r,q)
   return
 }
 const u=abs(x)
 const jaw=ease(y,24,54)*ease(z,2,42)
 const orbital=1-ease(y,4,23)
 for(const key of supported){
   const [j,c,o]=share[key]
   const keep=mix(mix(c,j,jaw),o,orbital)
   const v=source(key)
   const d=keep-1
   emit(name[key],v.x*d,v.y*d,v.z*d)
 }
 // The supplied shut sculpt already crosses the other lid by ~1.3 mm.
 // Remove overlap at the centre but preserve the taper toward the canthi.
 if(y<19&&y> -16&&z>52&&u>11){
   const b=source('Blink')
   const taper=clamp(.098*bell(u-32,12.1)+.018)*ease(z,54,72)
   // Stop Blink below the fixed supraorbital ridge. At the lower
   // tarsal border keep the full shut shape, including canthal taper.
   const slip=part==='face'&&b.y>0?ease(y,-10.53,-5.23):1
   const d=1-(1-taper)*slip
   emit('tuckLid',-b.x*d,-b.y*d,-b.z*d)
 }
}
export function readPose(actor){
 const weights=actor.face.morphTargetInfluences
 const d=actor.face.morphTargetDictionary
 const result={}
 for(const key in d)result[key]=weights[d[key]]
 return result
}
function approach(a,b,dt,attack,release=attack){
 if(a==null||dt<0||dt>.27)return b
 if(dt===0)return a
 return b+(a-b)*exp(-dt/(a<b?attack:release))
}
export function follow(actor,state){
 const W=readPose(actor)
 const {Blink:B=0,BrowFurrow:F=0,Guard:G=0,Flinch:H=0,Cry:C=0,
   Breath:R=0,Brace:A=0,Vigil:V=0,Squint:S=0,Release:L=0,Settle:T=0}=W
 const t=state.elapsed??state.time
 let o=actor.tissue
 if(!o||o.scene!==state.id||t<o.at)o=actor.tissue={scene:state.id,at:t}
 const dt=t-o.at
 o.at=t
 const cheekDrive=.43*S+.29*A+.28*H+.082*V+.16*G+.089*C
 const opposed=.60*A+.44*G+.52*H+.33*S
 const strain=clamp(.21*F+.44*A+.31*C+.41*H+.21*G+.19*S)
 const hold=clamp(.28*F+.72*A+.47*G+.25*S)
 const effort=clamp(.39*A+.19*S+.51*C+.45*H+.18*G+.16*R)
 const contact=1-ease(C+.33*H+.06*R+.046*G,.163,.352)
 const pinch=contact*clamp(.139+.76*A+.24*V+.384*G+.16*S-.2*R)
 const release=1-contact
 // A soft pad arrives behind the underlying drive. An instantaneous part
 // keeps impact frames sharp. Pressure decays faster than flushing.
 o.pad=approach(o.pad,cheekDrive,dt,.042,.076)
 o.load=approach(o.load,strain,dt,.044,.175)
 o.pressure=approach(o.pressure,pinch,dt,.03,.14)
 o.heat=approach(o.heat,effort,dt,.55,2.83)
 o.film=approach(o.film,.092+.71*o.heat+.21*strain,dt,1.29,6.4)
 const p={source:W,rest:1,blink:B,tuckLid:B,furrow:F,breath:R,flinch:H,
   drive:strain,cheekDrive,effort,hold,contact,pressure:o.pressure,flush:o.heat,
   film:o.film,wet:.13+.3*o.load+.24*o.heat+.14*B,load:o.load}
 let theta=0
 for(const key of supported){
   const w=W[key]||0
   p[name[key]]=w
   theta+=w*share[key][0]*hinge[key]
 }
 // Soft stop at just above the reference full Cry travel. No extra
 // oscillation or temporal filter is applied to the speech input.
 theta=theta<.143?theta:.143+.045*(1-exp((.143-theta)/.045))
 p.hingeSin=sin(theta);p.hingeCos=cos(theta)-1;p.theta=theta
 p.jaw=theta/.15923074
 p.jawRoll=clamp(.95*C+.157*V+.132*H+.129*A)
 p.press=pinch*.506
 p.seal=contact*clamp(.038+2.16*p.jaw+.024*V+.013*hold-.28*pinch)
 p.rollIn=pinch*.142
 p.chin=pinch*.27+.19*G+.133*A
 p.exhale=.16*R+.082*C
 p.strap=effort*.49
 p.clench=clamp(opposed)*(1-C*.51)
 p.flare=.31*effort+.1*R
 p.knit=.13*F+.225*A+.182*H
 p.spread=release*(.12*V+.087*S+.108*H)
 p.liftLip=release*(.17*C+.241*H+.083*G)
 p.dropLip=release*.147*C
 p.tongue=.146*C+.06*R
 const crowd=ease(cheekDrive,.24,.99)
 const cheek=.39*cheekDrive+.51*o.pad-.18*crowd
 const pitch=actor.eyes.reduce((sum,e)=>{
   const {x,y,z,w}=e.quaternion
   return sum+.5*Math.asin(clamp(2*(w*x-y*z),-1,1))
 },0)
 p.pitch=pitch
 const awake=1-ease(B,.05,.909)
 for(const side of ['L','R']){
   const f=side==='L'?.985:1.015
   p['cheek'+side]=f*cheek
   p['nose'+side]=f*(.176*G+.244*H+.085*C+.069*A)
   p['wide'+side]=.096*V*awake
   p['squeeze'+side]=f*clamp(.52*S+.18*G+.276*H+.19*A)*(1-.93*B)
   p['lidFollow'+side]=clamp(3.44*pitch,-.748,.884)*awake
   p['sweep'+side]=4*B*(1-B)
   p['closed'+side]=B*(.07-.83*cheekDrive-.41*A-.64*S-.35*C)
   p['pull'+side]=release*(.113*A+.073*V+.133*H)*f
   p['dimple'+side]=pinch*.31+release*(.108*G+.118*A)
   p['down'+side]=.072*G+.05*H
 }
 // Preserve the phonetic Hindi bilabial closures and vowel articulation on
 // recorded speech takes while keeping upper-face acting from the host rig.
 if(actor.role&&state.line?.voice==='resolve'&&state.line.speaker===actor.role){
   if(speak(p,state,actor.role)){
     const speechTheta=clamp(p.jaw,0,1.08)*.15923074
     p.theta=speechTheta
     p.hingeSin=sin(speechTheta)
     p.hingeCos=cos(speechTheta)-1
     p.jawRoll=clamp(p.jaw,0,1)
   }
 }
 return p
}

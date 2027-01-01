import {strikingAge} from './rebound.mjs'
import {groundBeat} from './sun.mjs'
import {gadaMoves} from '../native-rig/gada-moves.mjs'
import {gadaFrame} from '../native-rig/gada-forms.mjs'
import {pairedStroke} from './close-in.mjs'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {turn,UP,FORWARD,RIGHT,rotate,rollForearms} from './hold.mjs'
import {guardStep} from '../native-rig/watch.mjs'
import {upperBody} from '../native-rig/poses.mjs'
import {clamp,smooth,mix} from './math.mjs'
import {maceHead,wheelRadius} from './weapons.mjs'

const {sin,cos,max,min,PI,abs}=Math
const V=vec,Q=turn
const planted=V(.041,.857,.631)
const groundAngle=hang=>Q(2.436-.021*hang,.116,-.064)
export const groundContact=planted.clone().add(rotate(V(0,maceHead,0),groundAngle(0)))
const gadaBody={...upperBody,joPelvis1:.65,JONeck1:.63,JoHead1:.5}
const spine={...upperBody,joPelvis1:.41,JOLeftWrist1:.34,JORightWrist1:.34,
 JOLeftUpperArm1:.42,JOLeftLowerArm1:.34,JONeck1:.26,JoHead1:.25}
// Meet an incoming forehand with the butt, an upward cut with the
// head, and a straight drive with the length between the hands.
function maceGuard(k,impact,sc){
 const give=impact*.104
 const shiftY=impact*.068
 if(k.incoming==='sword'){
   if(k.cover==='jab')return [V(.053,1.053-shiftY,.501-give),Q(.18,.064,1.211+.133*impact)]
   if(k.cover==='hook')return [V(-.089,1.284-shiftY,.468-give),Q(.083,.02,1.641+.122*impact)]
 }
 switch(k.cover){
   case 'drive':case 'fast':return [V(.329,1.332-shiftY,.411-give),Q(.052,.038,1.58+.18*impact)]
   case 'hook':return [V(-.081,1.248-shiftY,.419-give),Q(.18,.035,2.028+.134*impact)]
   case 'haft':return [V(.086,1.439-shiftY,.488-give),Q(.206,.195,1.522-.272*impact)]
   case 'high':return [V(.152,1.481+.089*impact,.353-.089*impact),Q(.057,-.022,1.616+.113*impact)]
   case 'left':case 'right':
     return [V(k.cover==='left'?-.086:.072,1.118-.066*impact,.414-.106*impact),Q(.164,.023,k.cover==='left'?1.919:1.349)]
   default:return [V(.034,1.384*sc-.108*impact,.47-.13*impact),Q(.23,.118,1.47)]
 }
}
// The 16 spokes are 22.5 degrees apart. Close both hands just inside
// the ferrules. The offset fits the asymmetric web of the thumb around
// 46 mm of teak. A palm at the centre of the tyre cuts through the wood.
export const rimAxes=[-1,1].map(side=>V(-side*sin(PI/8),cos(PI/8),0))
export const rimGrips=rimAxes.map((dir,i)=>dir.clone().multiplyScalar(-.488)
  .add(V(i?.0068:-.0068,.0028,-.0024)))
export const spokeCentre=rimGrips[0].clone().lerp(rimGrips[1],.5)
export const hiltGrips=[V(0,.14,0),V(0,-.153,0)]
const outer=[V(.434,-.15,1),V(-.434,-.15,1)]

// In the turn the axle can catch his forehead even if every spoke
// clears it. Keep the leading plane beyond his face and shoulder caps.
function clearance(q,b){
 const normal=rotate(FORWARD,q)
 const head=b.at(b.head).add(rotate(V(0,.085,-.019),b.angle(b.head)))
 return max(normal.dot(head)+.394,normal.dot(b.at(b.back))+.237,
   normal.dot(b.at(b.left.a))+.225,normal.dot(b.at(b.right.a))+.225)
}
// Load over the trailing leg. Plant before accelerating the head, and
// let the hip lead the hands, which in turn lead the end of the haft.
function gadaSwing(k,u){
 const {pre,release,dt,chop,side,rising,heavy}=u
 const load=smooth(pre,0,chop?.53:.42)
 const unwind=smooth(pre,.4,.95)
 const coast=smooth(dt,0,heavy?.224:.164)
 const recover=smooth(release,.43,1)
 u.draw=load*(1-unwind)
 u.leg=smooth(pre,.17,.68)*(1-recover)
 u.shoulder=smooth(pre,.47,.96)*(1-recover)
 u.live=smooth(pre,.57,1)*(1-smooth(release,.11,.84))
 u.through=coast*(1-recover)
 u.coil=side*((chop?-.43:-.813)*u.draw+(chop?.22:.37)*u.shoulder+.23*u.through)
 const wind=chop?.55:.43
 const angle=dt<0?-cos(PI*.5*smoothDrive(pre,wind)):sin(PI*.5*clamp(dt/(heavy?.264:.187)))
 const lag=dt<0?1-smooth(pre,wind-.083,1):0
 const over=k.missed?1.18:1
 // Keep the grip outside the temple on the way up. Both hands travel
 // forward before the weight comes over the shoulder.
 const x=chop?-.32*lag+.136*coast-.049:side*(-.453*lag+.352*coast)-.045
 const y=chop?1.14+.687*lag-.423*coast:rising?.978-.305*lag+.397*coast:(u.cross?.978:1.091)+.152*lag-.211*coast
 // Bring the hands out past the face before tipping the head forward.
 const z=.743-(chop?.412:.499)*lag-.236*coast+(chop?.186:.065)*sin(PI*lag)
 u.handle=V(x,y,z)
 const pitch=chop?1.50+angle*(angle<0?2.427:.821*over):
   rising?1.33-.76*angle:1.435+.267*angle
 const yaw=chop?-.062+.254*angle:side*angle*(angle<0?1.86:1.69*over)
 u.rotation=Q(pitch,yaw,chop?.026:-.117*side)
 u.rest=load*(1-recover)
}
// Zero speed at the change of direction, full speed through contact.
function smoothDrive(pre,wind){
 const f=clamp((pre-wind)/(1-wind))
 return f*f*(2-f)
}
function motion(k){
 const {age=0,hit=1,end=2,move,guard=0,stagger=0}=k
 const dt=age-hit
 const pre=clamp(age/hit),release=clamp(dt/max(.1,end-hit))
 const chop=['cleave','crush','finish','breaker','slam','burst'].includes(move)
 const cross=['return','dash','flank','backhand','hook'].includes(move)
 const rising=['rise','punish','thrust','pursue'].includes(move)
 const heavy=k.heavy||chop
 const short=move==='haft'||move==='ram'
 const side=cross?-1:1
 const gate=move?1-smooth(release,.38,1):0
 const draw=gate*smooth(pre,0,.64)*(1-smooth(pre,.617,1))
 const start=heavy?.262:short?.111:.172
 const live=gate*smooth(dt,-min(start,hit*.61),-.002)*(1-smooth(dt,.085,.45))
 const shoulder=gate*smooth(pre,.26,.941)
 const leg=gate*smooth(pre,.17,.837)
 const through=gate*smooth(dt,0,short?.109:.198)
 const rest=gate*smooth(pre,0,min(.5,.159/hit))
 const impulse=guard*(1-smooth(k.blockTime??10,.039,.295))
 return {dt,pre,release,chop,cross,rising,heavy,short,side,gate,draw,live,shoulder,leg,through,rest,impulse}
}

// The hip winds first. On a committed blow the back heel peels up, the
// leading foot plants, then the weight at the end of the lever overtakes
// the hands. Staggers, steps and evasions keep their own base footwork.
function plant(kit,k,u,wheel){
 const {body:b,take}=kit
 const {move,guard=0,stagger=0,dodge=0,walking=false,enemy=false}=k
 const {pre,release,chop,cross,rising,side,draw,live,shoulder,leg,through,gate,impulse}=u
 const sc=enemy?.855:1,t=k.t
 const ankleA=b.angle(b.rear.c),ankleB=b.angle(b.lead.c)
 const moving=walking||dodge||stagger
 const amount=gate*(1-smooth(release,.48,1))
 const arch=sin(PI*leg)*.102
 if(u.handle){
   // The native flurry chop, haymaker and rising heavy have different
   // contact frames. Travel comes from the fight step, so keep only
   // their vertical hip motion and fit both feet to the ground below.
   const [tag,start,hit,end]=chop?[17,38,54.85,65]:rising?[506,17,29.6,34]:
     cross?[47,35,23.35,16]:[47,13,23.35,35]
   const frame=u.dt<0?mix(start,hit,pre):mix(hit,end,smooth(release,0,.79))
   const weight=.84*smooth(pre,0,.42)*(1-smooth(release,.11,1))*
     (1-(chop?.4:.34)*smooth(u.dt,-.123,.025))
   u.weight=weight
   const hips=take(tag,frame,weight,gadaBody)
   u.lift=(hips.y-.93)*weight*.52
   u.coil*=1-weight
   Object.assign(b.group.userData,{performance:tag,frame})
 }else if(move&&!wheel){
   const tag=chop?198:rising?201:197
   const [a,hit,out]=chop?[28,40,46]:rising?[16,24,29]:cross?[50,61,67]:[28,33,37]
   const phase=u.dt<0?mix(a,hit,pre**1.84):mix(hit,out,smooth(release,0,.39))
   take(tag,phase,.41*amount*smooth(pre,0,.24),spine)
   Object.assign(b.group.userData,{performance:tag,frame:phase})
 }
 const wind=side*(-.731*draw+.48*shoulder+.129*through)
 const sun=move==='burst'
 const plant=sun&&!wheel?smooth(u.dt,-.129,.091)*(1-smooth(u.dt,.196,.521)):0
 const coil=u.coil??(wheel?wind*(sun?1.39:1):wind*(sun?.882:.593))
 if(!moving){
   const lean=(wheel?.044:.064)+.019*sin(t*2.32)+guard*(k.cover==='high'?-.072:.11)
   const drop=(chop?.131:.078)*live+.074*draw+.108*guard+.04*impulse+.086*through
   const x=side*(-.092*draw+.05*through)
   const height=(enemy?.794:.931)-drop*sc-.096*plant+(u.lift??0)
   b.hip(x,height+.014*sin(t*3.08),-.023-.089*draw+.151*shoulder+.051*leg-.173*plant-.098*impulse)
   b.turn(b.pelvis,.032*live,coil*.344,0)
   // The take already contains the chest fold at contact.
   const bend=1-(u.weight??0)
   b.turn(b.low,(lean+.15*live-.186*draw*chop)*bend+.042*plant,coil*.31,.128*draw*side)
   b.turn(b.mid,.081*through*bend-.09*impulse,coil*.326,side*draw*.071)
   const brace=guard*(k.cover==='drive'||k.cover==='fast'?.248:k.cover==='hook'?-.236:0)
   b.turn(b.back,.109*live*bend+.071*plant,coil*.196+brace,.042*through-.47*brace)
   const lift=.082*shoulder+.032*through
   b.rear.to(V(-.229*sc,.1*sc+lift,(-.25+.095*shoulder)*sc),V(-.46,0,1),1,
     ankleA.premultiply(Q(lift*6.1,-.115*draw,0)))
   b.lead.to(V(.22*sc+(sun?.102*leg:0),.098*sc+arch,(.286+.223*leg)*sc),V(.55,0,1),1,
     ankleB.premultiply(Q(-.113*arch,.08*leg+(sun?.21*leg:0),0)))
   b.face(.014*side,-.048-.126*through+.325*plant,.93)
 }else if(walking&&guard){
   guardStep(b,{walk:k.stepAngle,travel:k.travel,clock:t,give:impulse,weight:1})
   b.turn(b.low,.071+.064*impulse,-.14,0)
   b.turn(b.back,.057,-.094,.014)
   b.face(-.021,.036,.864)
 }else if(walking)b.turn(b.back,.11,-.13,.04)
 // The injured fighter braces his ribs between exchanges. Leave his
 // wrists free for a full-strength block or a committed two-handed blow.
 if(k.weary){
   const load=k.weary*(1-u.rest)*(1-guard)*(1-dodge)*(1-stagger)
   const breath=sin(t*4.76)+.32*sin(t*7.14)
   b.turn(b.low,(.136+.036*breath)*load,-.063*load,-.078*load)
   b.turn(b.back,(.073-.025*breath)*load,.028*load,0)
   b.face(-.055,-.14-.089*breath,.68*load)
 }
 // When his balance breaks, land on the rear knee and recover over
 // the front thigh. Repeated hits do not restart the descent.
 const sink=k.buckle
 if(sink>0){
   const base=b.at(b.pelvis)
   b.hip(mix(base.x,-.111,sink),mix(base.y,.527,sink),mix(base.z,-.064,sink))
   b.turn(b.pelvis,.057*sink,.107*sink,-.092*sink)
   b.turn(b.low,.238*sink,.07*sink,0)
   b.turn(b.mid,.139*sink,-.158*sink,.052*sink)
   b.turn(b.back,.102*sink,-.088*sink,.085*sink)
   b.rear.to(V(-.223,.121,-.439),V(-.337,-.6,1),sink,ankleA.premultiply(Q(1.067,-.09,.035)))
   b.lead.to(V(.23,.081,.326),V(.673,0,1),sink,ankleB)
   if(enemy)b.face(-.088,-.234,.85*sink)
   else{
     b.turn(b.low,.154*sink,0,-.091*sink)
     b.face(-.146+.23*k.resolve,-.719+1.061*k.resolve,sink)
   }
 }
 if(k.rise){
   b.turn(b.low,-.18*k.rise,-.51*k.rise,.089*k.rise)
   b.turn(b.back,-.07*k.rise,-.264*k.rise,0)
   b.face(.039,-.087,k.rise)
 }
}
function heft(pose,data){
 if(!pose)return data
 const {p,q}=data
 if(pose.position)p.copy(pose.position)
 if(pose.rotation)q.copy(pose.rotation)
 return data
}

// A move can start on either foot of the run, or at the end of a
// different strike. Blend the planted body before solving the grip.
// A prop blend by itself leaves both feet and the shoulders snapping
// on the first frame of the next blow.
function balance(body){
 const {pelvis,back,low,mid,neck,head,lead,rear,left,right}=body
 const joints=[pelvis,low,mid,back,neck,head,left.clavicle,right.clavicle,
   lead.a,lead.b,lead.c,rear.a,rear.b,rear.c]
 const slots=joints.map(o=>({o,last:quat(),from:quat()}))
 const last=vec(),from=vec()
 let key,at=-1,then=-1
 function reset(){key=undefined}
 function settle(k,pose){
   const tag=k.key+(k.walking?'/stride':'')
   if(k.t<then)reset()
   if(key!==tag){
     at=key==null?-1:k.t
     key=tag
     from.copy(last)
     for(const slot of slots)slot.from.copy(slot.last)
   }
   then=k.t
   const length=k.guard?.082:k.walking?.114:k.move?min(k.hit*.417,.149):.131
   const u=pose?.body||pose?.lock?1:smooth(k.t-at,0,length)
   const p=body.at(pelvis)
   if(u<1){
     p.lerp(from,1-u)
     body.hip(p.x,p.y,p.z)
     for(const {o,from} of slots)o.quaternion.slerp(from,1-u)
   }
   last.copy(p)
   for(const slot of slots)slot.last.copy(slot.o.quaternion)
 }
 return {reset,settle}
}

export function heavyGrip(kit,prop,wheel=false){
 const {body}=kit
 const previous=vec(),last=quat(),start=vec(),from=quat()
 const carryBody=balance(body)
 let key=null,began=0,before=-1,feed=0,prior=0
 function reset(){key=null;before=-1;feed=prior=0;stance=from2=null;state='';clock=-1;carryBody.reset()}
 // The hero's strokes replace the whole stance. Ease between the last
 // displayed stance and the new one on entry, on a cancel and on the way out.
 const moves=wheel?null:gadaMoves(kit,prop)
 let stance=null,from2=null,state='',since=0,clock=-1
 function sample(k,pose){
   if(!moves||k.enemy)return carry(k,pose)
   const t=k.t,own=!!k.form&&!k.bind&&!pose
   if(own){
     body.frame()
     moves.pose({form:k.form,frame:k.frame,struck:k.struck,span:k.span,travel:k.step})
     previous.copy(prop.position);last.copy(prop.quaternion)
     key=null;before=t
     body.group.userData.technique='gada'
   }else carry(k,pose)
   if(pose||k.bind||t<clock||t-clock>.12){from2=null;state=own?k.key:'';}
   else{
     const next=own?k.key:''
     if(next!==state){state=next;from2=stance;since=clock}
     const span=own?.19:.24
     if(from2&&t-since<span)moves.blend(from2,smooth(t-since,0,span))
     else from2=null
   }
   clock=t;stance=moves.capture()
   prop.userData.gripError=max(...prop.userData.pads.map((c,i)=>kit.grip(i).distanceTo(rotate(c,prop.quaternion).add(prop.position))))
   if(own){previous.copy(prop.position);last.copy(prop.quaternion)}
 }
 function carry(k,pose){
   const {move,guard=0,dodge=0,stagger=0,walking=false,enemy=false,t}=k
   const u=motion(k)
   if(move&&!enemy&&!wheel&&!k.bind&&!pose&&move!=='burst')gadaSwing(k,u)
   const {live,pre,release,draw,shoulder,leg,through,rest,dt,chop,cross,rising,side,short,heavy,impulse}=u
   body.frame()
   if(!pose?.body)plant(kit,k,u,wheel)
   carryBody.settle(k,pose)
   const shift=body.at(body.pelvis)
   const sc=enemy?.855:1
   const idle=sin(t*2.031)
   const center=body.at(body.right.a).lerp(body.at(body.left.a),.5)
   const inMotion=stagger||dodge||walking&&!guard
   const miss=move&&k.missed?1:0
   const arc=clamp(dt/(dt<0?min((k.hit??1)*.738,heavy?.274:.177):heavy?.311:.194),-1,1)
   const curve=sin(PI*.5*arc)
   const p=V(),q=quat()
   if(move==='burst'&&wheel){
     // Heave the wheel up the right flank, then turn the axle flat
     // through the formation. The rim outruns the hips and the hands.
     const u=clamp(dt/(dt<0?.236:.234),-1,1)
     const arc=sin(.5*PI*u)
     const load=smooth(pre,0,.589)*(1-smooth(release,.361,.989))
     const through=Q(1.521+.338*arc,1.295*arc,-.105-.109*arc)
     q.copy(Q(.254,-.381,-.173)).slerp(through,load)
     const hands=V(-.13,.883,.486).lerp(V(
       -.046+.522*arc,1.148-.247*arc-.087*leg,
       .391+.617*cos(1.48*arc)),load)
     p.copy(hands).add(rotate(V(0,.654,.02),q))
   }else if(move==='burst'){
     // A gada swing ends in the soil. Hold the dent for a beat, then
     // rock back and drag the weight up with the recovering leg.
     const over=smooth(pre,0,.558)
     const drive=clamp((dt+.271)/(.271+groundBeat))
     const slam=drive*drive*(2-drive)
     const hang=smooth(dt,.142,.278)
     const lift=smooth(dt,.227,.553)
     p.set(-.192,1.093,.359).lerp(V(-.348,1.87,.365),over)
     const bounce=dt>groundBeat?.034*sin(51*(dt-groundBeat))*Math.exp(-24*(dt-groundBeat)):0
     p.lerp(V(planted.x,planted.y+bounce+(k.ground??0),planted.z-.011*hang),slam)
     p.z+=.36*sin(slam*PI)
     p.lerp(V(-.192,1.093,.359),lift)
     const roll=Q(.102,.052,.63)
     const high=Q(-.496,.062,.101)
     q.copy(roll).slerp(high,over)
     q.slerp(groundAngle(hang),slam)
     q.slerp(roll,lift)
   }else if(wheel){
     // Drive the wheel along the lower arc. The fitted spokes carry the
     // load and the far rim reaches well beyond either hand.
     const bash=short||move==='thrust'||move==='pursue'
     const lift=chop?draw:0
     const curl=chop?.09:bash?.273:.728
     const wind=side*(curve*curl-.061*draw)
     const roll=side*(.149-.318*through)
     const tilt=k.bind&&bash?1.272+.213*live+.141*through:chop?1.608-.952*draw+.239*through:
       bash?.669+.72*live:1.357+(rising?-.134:.083)*curve+.221*through
     q.copy(Q(mix(.254-.188*guard,tilt,rest),
       mix(-.381*(1-guard),wind,rest),mix(-.173+.172*guard,roll,rest)))
     const hands=V(-.13+.038*idle,.883+.031*idle,.486)
     hands.lerp(V(.022,1.014-.079*impulse,.612-.083*impulse),guard)
     const point=V((chop||bash?.07:.267)*side*curve-.042,
       1.092+.767*lift+.269*through*rising-.19*through-.124*draw*rising-.037*heavy-.122*bash,
       .577+.352*live+.006*through-.114*lift+.034*bash)
     point.addScaledVector(shift,.12)
     if(k.bind&&bash){point.y+=.113*live;point.z-=.189*(1-live)}
     hands.lerp(point,rest)
     if(inMotion&&!move){
       hands.copy(center).add(V(-.115,-.346,.531))
       q.copy(Q(.297+.328*dodge,-.258-.143*stagger,-.13-.32*dodge))
     }
     p.copy(hands).add(rotate(V(0,.654,.02),q))
     if(k.slide)p.y-=.121*k.slide
   }else if(u.handle){
     p.set(-.192,1.093+.031*idle,.359).lerp(u.handle,rest)
     q.copy(Q(.102+.058*idle,.052,.63)).slerp(u.rotation,rest)
   }else{
     // Wind opposite the attack. The shaft follows the wrists through the
     // last quadrant, with a longer carry if the head met no resistance.
     const peak=chop?1.27:rising?1.018:1.21
     const height=peak+.787*draw*chop-.418*through*chop-.31*draw*rising+.26*through*rising
     p.set(-.192*sc,sc*(1.093+.031*idle),.359*sc)
     const [shield,high]=maceGuard(k,impulse,sc)
     p.lerp(shield,guard)
     let target=V((chop?.066:.411-.138*through)*side*curve-.047,
       height-.127*live-.071*draw-.091*through*chop, .338+.41*live+(enemy?.311:.246)*through-.016*draw-.062*through*miss)
     // Keep the overhead wind-up ahead of the duellist's face as he
     // steps in. The hands lead the head until the final downswing.
     if(enemy&&chop){
       target.z+=.137*(1-live)+.183*smooth(dt,-.52,-.233)*(1-smooth(dt,-.151,-.043))
     }
     if(short)target.set(-.051,1.06,.271+.463*live)
     target.multiplyScalar(sc)
     p.lerp(target,rest)
     const carry=Q(.102+.058*idle,.052,.63)
     q.copy(carry).slerp(high,guard)
     // Angle the shaft in its own attack plane, including the retreat.
     let drive
     if(chop){
       drive=Q(1.492+(curve<0?1.86:.858+.226*miss)*curve,-.087+.232*curve,.048)
     }else if(short){
       drive=Q(.892+.578*live,.033,.08-.21*through)
     }else{
       const yaw=side*curve*(1.53+.183*miss)
       const pitch=rising?1.32-.91*curve:1.429+.217*curve+.144*heavy
       drive=Q(pitch,yaw,-.14*side)
     }
     q.slerp(drive,rest)
     if(inMotion&&!move){
       p.copy(center).add(V(-.157,-.235,.375))
       q.copy(Q(.186+.77*dodge,-.34,.682+.487*stagger))
     }
     if(k.weary&&!inMotion){
       const sag=k.weary*(1-guard)*(1-rest)
       p.y-=.159*sag;p.z+=.055*sag
       q.slerp(Q(.169,-.27,1.314+.045*sin(t*4.76)),sag)
     }
     if(k.buckle>0){
       p.lerp(V(.043,.674,.466),k.buckle)
       q.slerp(Q(.127,.13,2.194),k.buckle)
     }
     if(k.rise){
       p.lerp(V(-.236,1.688,.309),k.rise)
       q.slerp(Q(-.531,.118,1.106),k.rise)
     }
   }
   heft(pose,{p,q})
   if(before>t)key=null
   const tag=k.key+(walking?'/stride':'')
   if(key!==tag){
     began=key===null?-1:t
     start.copy(previous);from.copy(last);prior=feed;key=tag
   }
   const liftTime=enemy?.096:k.cover==='hook'||k.cover==='drive'?.049:.066
   const fade=pose?.lock?1:smooth(t-began,0,move?min(k.hit*.38,.124):guard?liftTime:.139)
   if(fade<1){p.lerp(start,1-fade);q.slerp(from,1-fade)}
   before=t
   // The pommel needs room in front of the cuirass when the fighter
   // folds over a heavy strike. A thrust already presents the pommel.
   const thrust=enemy&&move==='drive'
   if(!wheel&&!pose&&!guard&&!thrust){
     const dir=rotate(UP,q)
     const spine=body.at(body.back)
     const y=clamp(dir.dot(spine.clone().sub(p)),-.229,.582)
     const shaft=p.clone().addScaledVector(dir,y)
     const factor=(1-smooth(abs(shaft.x-spine.x),.094,.311))*(1-smooth(abs(shaft.y-spine.y),.225,.47))
     p.z+=max(0,spine.z+(enemy?.321:.269)-shaft.z)*factor
   }
   // Slide the upper hand to meet the grip at the bottom of the arc.
   // Capture the slide on a cancel just as we capture the shaft itself.
   const forward=wheel?0:rotate(UP,q).z
   const slide=pose||wheel?0:(enemy&&!thrust?.918:1)*rest*smooth(forward,-.24,.675)
   feed=mix(prior,enemy&&chop?max(slide,1.046*through):slide,fade)
   const grip=pose?.grip
   const offset=grip?.spread??(-.157*feed)
   const contacts=wheel?rimGrips:offset?[V(0,.14+offset,0),hiltGrips[1]]:hiltGrips
   const axis=wheel?rimAxes:[UP,UP]
   const roll=clamp(forward)
   let palms=wheel?outer:[V(.58,0,.93-(enemy&&!pose?1.083:1.286)*roll),V(-.76,0,.95-1.337*roll)]
   const poles=wheel?[rotate(V(-.73,-.29,-1),q),rotate(V(.73,-.29,-1),q)]:[V(-1,-.7+.923*draw*chop-.136*guard,-.45),V(1,-.78+.938*draw*chop,-.31)]
   if(!wheel){
     // Each elbow stays on the same side of the wood as its wrist.
     for(let i=0;i<2;i++)poles[i].addScaledVector(rotate(palms[i],q).normalize(),-1.438)
   }
   if(grip?.weight){
     // Blend the pickup or clash into the regular combat grip.
     palms=palms.map((p,i)=>p.clone().lerp(grip.palms[i],grip.weight))
     for(let i=0;i<2;i++)poles[i].lerp(grip.poles[i],grip.weight)
   }
   const surface=wheel&&!pose?.grounded?clearance(q,body):null
   kit.pair(prop,p,q,contacts,axis,palms,poles,pose?.approach,pose?.grounded,surface)
   rollForearms(body,grip?.forearmRoll)
   if(wheel){kit.open('Right',.226);kit.open('Left',.226)}
   previous.copy(prop.position);last.copy(prop.quaternion)
   body.group.userData.technique=wheel?'wheel':'gada'
   prop.userData.gripError=max(...contacts.map((c,i)=>kit.grip(i).distanceTo(rotate(c,last).add(previous))))
 }
 function edge(){
   if(!wheel)return prop.localToWorld(V(0,maceHead,0))
   const normal=body.group.getWorldDirection(vec())
   const v=normal.applyQuaternion(prop.getWorldQuaternion(quat()).invert())
   v.z=0
   return prop.localToWorld(v.setLength(wheelRadius))
 }
 return {sample,reset,edge}
}

export function loadProfile(s){
 const a=pairedStroke(s.action,s.time),age=a?strikingAge(a,s.time):0
 const active=a?.stroke&&age>=a.run
 const t=s.time
 const cover=a?.id==='guard'?a.cover:null
 const brace=cover?(a.incoming??'')+cover:''
 const end=s.stand?.ending,left=end?end.length-end.age:0
 const buckle=end?smooth(end.age,.016,.582)*smooth(left,.46,1.098):0
 const rise=end?1-smooth(left,0,.727):0
 // He straightens as the blow arrives. Keep the contact volume at
 // the stance used for the attacker's aim through the impact frame.
 const braceUp=s.foe?.attack?smooth(s.foe.attack.at-t,.133,.512):smooth(t-(s.foe?.recover??0),-.128,.174)
 const weary=s.stand?(.38+.62*s.stand.wear)*(1-buckle)*(1-rise)*(end?1:braceUp):0
 return {t,cover,weary,buckle,rise,resolve:end?1-smooth(left,1.091,1.624):0,incoming:a?.incoming,key:(a?.serial??0)+'-'+(active?a.id:a?.id||'rest')+brace,age:active?age-a.run:age,
   form:active&&!a.pair&&a.form?.gada?a.form:null,frame:active&&a.form?.gada?gadaFrame(a,age):0,
   struck:a?.connected?smooth(t-a.impact,0,.07):0,span:max(0,(a?.goal??0)-(a?.base??0)),step:max(0,(a?.travel??0)-(a?.base??0)),
   bind:!!s.action?.pair,move:active?a.id:null,hit:active?a.hit-a.run:1,end:active?a.span-a.run:2,
   heavy:a?.heavy,walking:a?.stroke&&!active||s.hero.walk!=null,
   dodge:a?.id==='dodge'?1:0,stagger:a?.id==='hurt'?1:0,guard:a?.id==='guard'?1:0,
   travel:s.hero.travel,stepAngle:s.hero.walk==null?null:s.hero.walk-s.hero.yaw,
   blockTime:t-s.defensive,missed:a?.landed&&!a.connected}
}

import {vec,quat} from '../native-rig/anatomy.mjs'
import {turn} from './hold.mjs'
import {clamp,mix,smooth} from './math.mjs'

const {abs,exp,sin,cos,atan2,asin,max,min}=Math
const pulse=(x,width=.131)=>exp(-((x/width)**2))
const window=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))

// 30 Hz amplitude of the original Hindi resolve take, centred in
// 735-sample windows. Lead vowels slightly with the jaw, ease the
// mouth closed for bilabials and let the eyes anticipate the next line.
const vowels='3972036996444445666678830035541347941000056777457632100000000000024899854444679875234376456531674333321000'
const value=i=>+(vowels[i]??0)/9
function resolveVoice(time){
 const u=30*(time+.026)
 const i=Math.floor(u)
 const at=i=>.244*value(i-1)+.549*value(i)+.207*value(i+1)
 const close=max(pulse(time-.476,.049),pulse(time-2.208,.063),pulse(time-2.646,.047))
 return mix(at(i),at(i+1),u-i)*(1-.83*close)
}

// One expression must reach the cheeks, rims, teeth, tongue and whiskers.
// Work from the finished face rigs, including the veteran variants.
function performer(group){
 const keys=new Map(),eyes=[]
 group.traverse(o=>{
   if(o.userData.portraitPiece==='eye')eyes.push({o,base:o.quaternion.clone()})
   if(o.morphTargetInfluences)for(const [name,i] of Object.entries(o.morphTargetDictionary)){
     if(!keys.has(name))keys.set(name,[])
     keys.get(name).push({o,i})
   }
 })
 const set=(name,value,w=1)=>{
   for(const {o,i} of keys.get(name)||[]){
     const dst=o.morphTargetInfluences
     dst[i]=mix(dst[i],clamp(value),w)
   }
 }
 const eye=()=>{
   if(eyes.length<2)return null
   return eyes[0].o.getWorldPosition(vec()).lerp(eyes[1].o.getWorldPosition(vec()),.5)
 }
 function watch(target,w=1){
   if(!target)return
   for(const {o,base} of eyes){
     const dir=o.parent.worldToLocal(target.clone()).sub(o.position).normalize()
     const yaw=clamp(atan2(dir.x,dir.z),-.352,.352),pitch=clamp(-asin(clamp(dir.y,-1,1)),-.163,.204)
     o.quaternion.slerp(turn(pitch,yaw).multiply(base),w)
   }
 }
 return {eye,set,watch}
}

export function troupe(cast){
 const hero=performer(cast.actor.model)
 const rivals=cast.unit.map(f=>performer(f.group))
 const archers=cast.archers.map(f=>performer(f.group))
 const captain=rivals[2]
 function wrestle(s){
   const q=cast.raid.targets.contest.q
   const {t,d,heave,contact,effort,crush,cut,shove,hurt,flinch,won,loose}=q
   const a=s.elapsed
   const drive=clamp(.11+shove*.827+.332*effort+.25*crush)
   const strain=clamp(.174+.311*sin(a*6.1+.27)+.093*cos(a*11.65)+.527*effort+.71*crush)
   const hit=pulse(d-.104,.126)
   const shock=won?pulse(contact-.067,.112):pulse(contact,.258)
   const kick=won?pulse(contact+.035,.257):0
   const shoulder=clamp(.85*flinch+.72*hurt)
   const release=smooth(contact,.179,.957)
   const lead=window(t,.07,.38,1.01,1.46)
   const tension=window(t,.68,1.43,5.428,6.168)*(1-release)
   const w=smooth(t,0,.293)*(1-smooth(contact,.991,1.948))
   const breathe=sin(a*6.82)*.5+.5
   const blink=max(pulse(d-.102,.048)*.83,pulse(heave+.672,.057)*.82,
     shoulder*.76,kick*.27,pulse(contact+.073,.074)*.573,pulse(contact+.99,.076))
   for(const [name,v]of Object.entries({
     BrowFurrow:.51+.32*tension+.181*drive+.131*effort,
     Blink:blink,Guard:.112+.327*drive+.158*effort,
     Squint:.18+.226*tension+.193*strain+.179*shoulder,
     BattleGrit:.131+.509*tension+.27*effort,
     Flinch:.051+.142*strain+.322*shoulder+.144*kick,
     Cry:.064+.109*lead+.322*tension+.177*strain+.289*effort+.63*kick+.294*shoulder+.148*breathe*release,
     Breath:.104+.133*drive+.112*breathe+.344*release*breathe,Brace:.184+.366*drive+.295*strain,
     Vigil:.144*lead,Release:release*.24
   }))hero.set(name,v,w)
   const offset=.5+.5*sin(a*4.6+.273)
   const pull=clamp(.71*drive+.36*strain+.513*hit+.314*crush)
   for(const [name,v]of Object.entries({
     Blink:max(.796*shock,.325*hit,pulse(t-2.441,.047)),BrowFurrow:.681+.263*pull,
     Cry:.179+.32*pull+.146*offset+.63*shock+.33*lead,
     Flinch:.134*pull+.47*shock,Squint:.184+.197*drive+.182*strain,
     BattleGrit:.382+.27*drive,Guard:.131+.181*crush,Brace:.304+.27*drive,
     Breath:.084+.241*offset
   }))captain.set(name,v,w)
   const match=hero.eye()
   const mark=captain.eye()
   const seen=cast.raid.targets.contest
   if(match&&mark){
     const glance=window(d,-.372,-.105,.008,.22)*.782+window(t,2.82,3.014,3.146,3.494)*.419
     hero.watch(mark.lerp(seen.clasp,glance),w)
     captain.watch(match,w*(1-loose))
   }
 }
 function charge(s){
   const t=s.age-.24
   const cry=resolveVoice(t)
   const shout=window(t,.008,.466,1.608,1.874)+window(t,2.1,2.274,3.318,3.537)
   const blink=max(pulse(t-1.911,.051),pulse(t-3.627,.048))
   const hold=window(t,1.271,2.247,3.613,3.812)
   const w=1-smooth(t,3.48,4.077)
   for(const [name,v] of Object.entries({
     BrowFurrow:.529+.261*shout+.144*hold,Cry:.034+.93*cry,
     Blink:blink,Guard:.078+.203*hold,Brace:.443*shout+.228*hold,
     Breath:.032+.241*pulse(t-2.003,.21),Vigil:.45+.47*shout,
     BattleGrit:.083+.184*shout+.444*hold,Squint:.128+.221*hold+.153*shout
   }))hero.set(name,v,w)
 }
 function wreck(s){
   const t=s.age
   const w=window(t,4.982,5.541,12.327,12.75)
   const hit=pulse(t-5.668,.15)
   const breath=window(t,5.769,6.103,6.312,6.461)
   const call=window(t,6.941,7.142,7.588,7.913)
   const launch=s.taken.leap?pulse(t-s.taken.leap.age-.203,.317):0
   const land=pulse(t-10.721,.168)*(s.advantage?.67:1)
   const rise=window(t,10.767,11.244,11.756,12.127)
   const strain=hit+.642*launch+.717*rise+.897*land
   const shock=breath+call
   for(const [name,v]of Object.entries({
     BrowFurrow:.514+.417*strain+.326*call,
     Blink:max(.938*pulse(t-5.65,.066),pulse(t-6.963,.053),land),
     Cry:.048+.387*hit+.32*breath+.843*call+.202*launch+.249*rise+.347*land,
     Squint:.121+.135*strain+.212*call,Flinch:.487*hit+.434*land,
     Guard:.174+.248*strain,BattleGrit:.242+.348*strain,Brace:.261+.513*launch+.431*land,
     Breath:.113+.127*shock+.173*rise,Vigil:.127+.654*shock
   }))hero.set(name,v,w)
 }
 function disarm(s){
   const t=s.age
   const rim=s.id==='disarm'
   const u=s.blocking.pull
   const first=rim?pulse(t-2.068,.18):pulse(t-2.412,.172)
   const brace=rim?window(t,3.715,4.122,4.237,4.671):window(t,.76,1.638,3.347,3.653)
   const hurt=s.taken[rim?'cover':'brace']?.good===false
   const w=window(t,.306,1.131,s.scene.duration-.636,s.scene.duration)
   const shock=pulse(t-(rim?4.315:3.44),.224)
   const stun=pulse(t-(rim?2.504:3.841),.289)
   const effort=window(u,-.366,.35,1.337,1.978)
   const heave=pulse(u-.686,.321)
   const breath=.518+.413*sin(s.elapsed*5.63)
   const hold=window(u,-.864,-.36,-.051,.381)
   // The scene clock stops at the wheel prompt. Keep blinks on live
   // time and relax the squint until he puts his weight into the lift.
   const grip=rim?window(u,-.92,-.33,.04,.548):0
   const blinkOnLift=rim?grip*pulse(s.elapsed%3.637-1.572,.063):.793*pulse(u-.045,.055)
   const blink=max(.846*first,.923*shock,.747*pulse(t-1.728,.041),blinkOnLift)
   const strain=.341*brace+.24*first+.261*shock+.551*effort
   for(const [name,v]of Object.entries({
     BrowFurrow:.473+.473*strain+.266*hold,Guard:.184+.211*brace+.104*shock,
     Cry:.096+.083*breath-.109*grip+.217*first+.316*shock+.136*stun+.214*brace+.183*effort+.417*heave,
     Blink:blink,Flinch:.346*first+(hurt?.627:.337)*shock,
     BattleGrit:.291+.683*strain+.22*hold,Squint:.132-.084*grip+.221*strain+.176*heave,
     Breath:.188+breath*.257+.189*effort,Brace:.293+.837*strain,Vigil:stun*.41
   }))hero.set(name,v,w)
 }
 function lastStand(s){
   const t=s.age,a=s.elapsed
   const son=captain
   const breath=.5+.5*sin(5.164*a+.441)
   if(s.id==='silence'){
     const weight=window(t,.014,.667,5.562,6.392)
     const lift=window(t,2.685,3.673,4.121,4.876)
     const lock=window(t,3.428,4.363,4.961,6.147)
     const drag=.5+.5*cos(4.909*a+.17)
     for(const [name,v]of Object.entries({
       Blink:max(pulse(t-3.264,.073),.732*pulse(t-4.677,.049)),
       BrowFurrow:.647+.281*lift+.189*lock,Cry:.137+.179*breath+.369*lift-.116*lock,
       Flinch:.125*drag,BattleGrit:.24+.389*lift+.511*lock,Guard:.22+.114*lock,
       Breath:.229+.236*breath,Squint:.122+.133*drag+.228*lock
     }))son.set(name,v,weight)
     for(const [name,v]of Object.entries({
       Blink:max(pulse(t-1.072,.076),pulse(t-4.887,.049)),
       BrowFurrow:.41+.226*lock,Cry:.117+.264*breath,
       BattleGrit:.214+.37*lock,Breath:.34+.273*breath,Squint:.111+.237*lock
     }))hero.set(name,v,weight)
     hero.watch(son.eye(),weight)
     son.watch(hero.eye(),weight)
     return
   }
   const effort=s.prompt?.effect==='rise'?s.prompt.holdTime/s.prompt.hold:
     s.taken.rise?.good?1-smooth(t,4.637,5.657):0
   const back=window(t,.113,.174,.281,.658)
   const slam=pulse(t-1.386,.23)
   const slow=window(t,1.623,2.914,3.537,4.114)
   const blink=max(.913*back,slam,window(t,1.421,1.71,2.279,3.913),
      pulse(t-4.048,.076),.423*pulse(effort-.789,.146)*effort,pulse(t-5.11,.117),
      pulse(t-7.471,.061),window(t,7.586,7.653,8.473,9.151),smooth(t,10.823,11.961))
   const lift=window(t,4.711,5.938,6.238,6.931)*(s.blocking.standing?1:.518)
   const reach=window(t,6.224,6.779,7.481,7.676)
   const blow=pulse(t-7.694,.193)
   const last=pulse(t-9.877,.478)
   const strain=clamp(.791*back+.624*slam+.189*slow+.723*effort+.667*lift+.524*reach+.9*blow)
   const active=1-smooth(t,7.673,10.438)
   for(const [name,v]of Object.entries({
     Blink:blink,BrowFurrow:(.309+.548*strain+.162*slow)*active+.049,
     BattleGrit:(.201+.494*strain)*active,Guard:(.142+.251*strain)*active,
     Cry:(.097+.114*breath+.442*back+.293*slam+.329*effort+.316*lift+.464*reach+.368*blow)*active+.186*last+.021,
     Breath:(.217+.369*breath+.154*slow)*active+.18*last,
     Brace:.413*strain,Flinch:.517*slam+.391*back+.497*blow,
     Squint:.139*active+.263*strain,Vigil:.521*reach,Release:.62*smooth(t,8.773,10.353),Settle:.677*smooth(t,10.013,12.246)
   }))hero.set(name,v)
   const up=window(t,3.097,4.104,5.219,5.731)
   const iron=window(t,6.33,6.952,7.594,8.011)
   for(const [name,v]of Object.entries({
     Blink:max(.74*back,pulse(t-1.039,.256),pulse(t-5.659,.076),pulse(t-7.636,.076)),
     BrowFurrow:.494+.217*up+.291*iron,Guard:.132+.245*up,
     BattleGrit:.254+.328*iron+.319*up,Squint:.163+.167*up+.19*iron,
     Cry:.168+.209*breath+.319*back+.238*up+.393*iron+.288*blow,Breath:.329*breath
   }))son.set(name,v)
   const focus=cast.raid.last.marks
   hero.watch(son.eye(),window(t,4.759,6.167,7.62,7.977))
   son.watch(focus.head.clone().lerp(focus.iron,up),smooth(t,2.483,3.639))
 }
 function finish(s){
   const a=s.action,b=a.pair,foe=rivals[a.target.i],t=s.time
   const helm=cast.guards[a.target.i].points[0]
   const step=window(t,b.from,b.at-.026,b.at+.047,b.swap+.027)
   const push=window(t,b.swap-.122,b.release-.108,b.release+.044,b.release+.261)
   const stagger=b.stop==null?0:pulse(t-b.stop-.057,.084)
   const shock=a.impact==null?0:smooth(t,a.impact,a.impact+.139)
   const w=window(t,b.from,b.from+.122,b.release+.131,a.start+a.span)
   hero.watch(foe.eye()||helm,.935*w*(1-shock))
   foe.watch(hero.eye()||cast.face(),.811*w*(1-stagger)*(1-shock))
   for(const [key,value] of Object.entries({
     BrowFurrow:.511+.379*step+.478*push,
     BattleGrit:.217+.467*step+.635*push,
     Brace:.224+.582*step+.653*push,
     Cry:.11+.182*step+.68*push,
     Squint:.258+.219*step+.31*push,
     Blink:.281*stagger+.632*shock*(1-smooth(t,b.release+.067,b.release+.194)),
     Breath:.149+.311*step+.229*push
   }))hero.set(key,value,w)
   for(const [key,value] of Object.entries({
     BrowFurrow:.646+.294*step-.415*shock,
     BattleGrit:.289+.419*step-.285*shock,
     Brace:.36+.382*step-.338*shock,
     Blink:max(.961*stagger,shock),Flinch:.521*stagger+.42*shock,
     Cry:.089+.643*stagger+.346*push+.226*shock,
     Squint:.231+.46*stagger+.34*shock
   }))foe.set(key,value,w)
 }
 function exchange(s){
   const q=s.challenge,t=q.age
   const rival=archers[1]
   const hurt=q.injury?s.time-q.injury:9
   const miss=q.miss?s.time-q.miss:-2
   const wound=window(hurt,-.018,.087,.155,.689)
   const braced=smooth(s.ward)
   const draw=smooth(q.draw)
   const breathe=.5+.5*sin(4.81*s.elapsed)
   const shock=pulse(t-1.969,.126)
   const pressure=window(t,.33,1.3,1.839,2.42)
   const look=q.shoot?1-smooth(s.time-q.shoot,-.046,.115):1
   const amount=smooth(t,0,.219)*(1-smooth(miss,.694,1.214))
   const target=rival.eye()||q.r.crown
   hero.watch(target,.936*amount)
   rival.watch(hero.eye()||cast.face(),.93*amount)
   for(const [key,v] of Object.entries({
     BrowFurrow:.427+.323*pressure+.499*draw+.165*braced,
     Breath:.118+.161*breathe+.33*wound,Brace:.232+.504*braced+.377*draw,
     Cry:.146+.093*breathe+.162*pressure+.22*shock+.526*wound-.163*draw,
     Squint:.157+.267*pressure+.236*braced+.416*draw,
     Blink:max(pulse(t-2.231,.072)*.78,.698*shock,pulse(hurt-.096,.087)),
     Flinch:.143*shock+.711*wound,BattleGrit:.317+.251*pressure+.381*braced+.519*draw
   }))hero.set(key,v,amount)
   const take=window(t,.047,.732,1.274,1.68)
   const release=pulse(t-1.36,.143)
   for(const [key,v] of Object.entries({
     BrowFurrow:.435+.213*take+.11*draw+.208*release,
     Blink:.63*pulse(t-1.501,.053)+.94*pulse(t-2.312,.071),
     Squint:.112+.301*take+.201*look,Brace:.286+.348*take+.24*look,
     Cry:.129+.063*breathe+.317*release+.128*(1-look),
     Breath:.149+.109*breathe,BattleGrit:.271+.46*take+.265*look
   }))rival.set(key,v,amount)
 }
 function update(s){
   if(s.challenge)exchange(s)
   else if(s.clinch)cast.clasp.faces(s)
   else if(s.stand){
     const q=s.stand,end=q.ending,left=end?end.length-end.age:10
     const flinch=end?pulse(end.age-.46,.27):pulse(s.time-s.hurtAt-.094,.149)
     const rise=1-smooth(left,.21,1.39)
     const pain=.28+.48*q.wear
     const gasp=(.5+.5*sin(s.time*4.76))*(1-rise)
     hero.set('Blink',max(flinch,.87*pulse(left-1.78,.184)),.95)
     hero.set('Flinch',.7*flinch+.16*pain,.79)
     hero.set('Cry',.143+.25*gasp+.41*rise,.94)
     hero.set('Breath',.21+.32*gasp,.84)
     hero.set('BrowFurrow',.39+.31*pain+.25*rise,.94)
     hero.set('BattleGrit',.27+.44*rise+.23*flinch,.91)
   }
   else if(s.action?.pair)finish(s)
   else if(s.id==='boarding'&&cast.raid?.targets.contest?.q)wrestle(s)
   else if(s.id==='fall'||s.id==='silence')lastStand(s)
   else if(s.id==='charge'&&!s.prologue)charge(s)
   else if(s.id==='wreck')wreck(s)
   else if(s.id==='disarm'||s.id==='splinter')disarm(s)
   else if(s.id==='bull'){
     const flinch=s.taken.swerve?.good===false?pulse(s.age-s.taken.swerve.age-.817,.172):0
     const strain=window(s.age,.421,1.269,2.553,3.423)
     const w=window(s.age,0,.456,4.433,5.226)
     hero.set('Blink',max(pulse(s.age-2.289,.062),flinch),w)
     hero.set('Cry',.133+.322*strain+.313*flinch,w)
     hero.set('BattleGrit',.139+.63*strain,w)
     hero.set('BrowFurrow',.523+.247*strain,w)
     hero.set('Brace',.152+.437*strain,w)
   }
 }
 return {update,hero,rivals,archers}
}

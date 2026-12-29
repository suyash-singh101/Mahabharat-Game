import {arc,bell,blink,clamp,ease,curve,step,mix,seed} from './math.mjs'
import {gate} from './gate.mjs'
import {speak,lineTime} from './speech.mjs'
const {abs,max,min,sin,cos,PI}=Math
// Schedules are sampled analytically. A pause, reverse seek or dropped frame
// never advances these movements by accident. Small saccades are steps
// between held targets. Avoid rotating the sockets with a pair of sine waves.
export function temperament(index){
 const rand=seed(8117+index*201916)
 const period=28+rand()*11,glances=[],blinks=[]
 for(let t=.41+rand()*.82;t<period-.4;t+=.37+rand()*1.44){
   const x=(rand()-.5)*.043,y=(rand()-.5)*.026
   glances.push([t,x,y,.028+rand()*.039])
 }
 for(let t=1.58+rand()*2.03;t<period-.62;t+=2.06+rand()*3.82){
   blinks.push([t,rand()<.22?.37+.28*rand():.986,.063+rand()*.041,.014+rand()*.045,.132+rand()*.085])
   if(rand()<.14)blinks.push([t+.318,.76,.069,.01,.132])
 }
 return {period,glances,blinks,phase:rand()*5.3,rate:1.72+rand()*.64,lead:rand()<.5?1:-1,rest:.5-rand(),profile:index}
}
function quiet(actor,t){
 const {period,glances,blinks}=actor
 const u=t%period
 let x=0,y=0,w=0
 for(const [when,dx,dy,travel] of glances){
   if(u<=when)break
   const v=step(u,when,when+travel)
   x=mix(x,dx,v);y=mix(y,dy,v)
 }
 for(const b of blinks)w=max(w,blink(u,...b))
 const restore=1-ease(u,period-.255,period-.165)
 return [x*restore,y*restore,w]
}
function charge(p,s){
 const t=s.age,line=s.line
 const v=line?.speaker==='Abhimanyu'?lineTime(line,s):t-.24
 const address=arc(t,0,.204,1.176,1.851)
 const turn=arc(t,1.16,1.834,3.47,3.88)
 const promise=arc(v,1.978,2.443,3.301,3.728)
 p.focus=1-ease(t,2.346,3.149)
 p.gaze=[curve(t,[0,-.139,.073,-.133,.147,-.054,.759,-.059,.827,-.026,1.21,-.023,1.301,.263,1.521,.275,2.23,.064,2.294,.034]),curve(t,[0,.04,.106,.032,.164,-.016,.82,-.01,.898,-.052,1.29,-.041,1.402,.084,1.92,.04])]
 p.blink=max(blink(t,1.32,.82,.077,.017,.15),blink(v,1.889,.98,.084,.04,.16),blink(t,3.895),t>4.6?p.blink:0)
 p.strap=.2*turn+.11*promise
 p.furrow=.278+.107*address+.211*promise+.261*turn
 p.insideL=.111+.419*arc(t,.026,.227,.643,1.143)+.134*promise
 p.insideR=.091+.299*arc(t,.077,.251,.473,.87)
 p.outsideL=.268*address
 p.outsideR=.09*address
 p.cheek=.132+.11*address+.207*turn
 p.lower=.11+.259*turn
 p.tight=.124+.115*turn+.116*promise
 p.wide=.028+.164*address
 p.knit=.15+.328*turn
 p.pullL=.134*address
 p.pullR=.077*address
 p.clench=.25*turn
 p.jaw=.194+.113*arc(t,.013,.146,.219,.39)+.137*arc(t,3.766,4.1,4.23,4.744)
 p.flare=.225+.213*address+.22*promise
 p.wet=.108
}
function fight(p,s,a,events){
 const action=s.action||{},age=s.time-(action.start??-12)
 const beat=age-(action.hit??.181)
 const swing=action.hit!=null||['loose','burst','pierce','finish'].includes(action.id)
 const power=action.heavy||action.id==='burst'||s.weapon==='mace'?1:.61
 const defence=action.id==='guard'?ease(age,0,.084):0
 const avoid=action.id==='dodge'?arc(age,-.043,.081,.31,.59):0
 const wind=swing?arc(beat,-.468,-.093,.011,.215)*power:0
 const release=swing?arc(beat,-.091,.052,.16,.413):0
 const hit=events.pulse('out',.07,.148,.379)
 const swingTension=max(wind,.84*hit)
 const danger=s.danger
 const threat=danger?1-ease(danger.left??.19,.023,.481):0
 const effort=clamp(.5*defence+.6*avoid+.9*swingTension+.314*threat)
 const parry=events.pulse('guard',.036,.11,.38)
 const stagger=events.pulse('hurt',.057,.211,.622)
 const brace=events.pulse('hurt',.026,.092,.202)
 const hurt=max(stagger,arc(s.time-s.hurtAt,-.009,.076,.184,.612))
 const braceBefore=swing?arc(beat,-.14,-.037,.026,.202):0
 const attackLeft=action.serial%2===1
 const exhaustion=clamp((100-s.hp)/116+(s.ring-1)*.093)
 const vigilance=clamp(.521+.45*threat-.28*hurt)
 p.blink=max(p.blink*(1-effort),blink(events.since('guard'),.01,.76,.051,.018,.132),
   blink(events.since('hurt'),.006,.99,.053,.052,.201),.71*brace,.31*braceBefore)
 p.furrow=.347+.177*vigilance+.243*effort+.19*parry+.163*hurt
 p.knit=.251+.299*effort+.357*parry+.434*hurt
 p.lower=.073+.36*effort+.24*parry+.127*vigilance
 p.inner=.05+.19*hurt+.073*exhaustion
 p.tight=.127+.318*effort+.25*parry+.178*avoid+.251*hurt
 p.wide=.047+.234*threat+.082*wind
 p.cheek=.113+.28*effort+.273*parry+.387*hurt
 p.nose=.108+.371*effort+.39*parry+.596*hurt
 p.flare+=.227*effort+.257*parry+.44*hurt+.24*release
 p.clench=.208+.42*wind+.319*defence+.334*avoid+.38*parry
 p.press=.287*wind+.392*defence+.539*parry+.291*avoid
 p.chin=.202*effort+.281*parry+.178*avoid+.171*hurt
 p.exhale=.421*release+.208*parry
 p.jaw=clamp(p.jaw*(1-.73*effort)+.431*release*power+.157*hit+.122*exhaustion+.565*hurt+.129*events.pulse('guard',.143,.31,.531))
 p.jawSide=(attackLeft?1:-1)*(.132*wind+.146*release)-.213*hurt
 p.spread=.136*release+.231*hurt
 p.liftLip=.279*release+.262*hurt
 p.dropLip=.108*release+.178*hurt
 p.downL=.079+.142*effort+.17*hurt;p.downR=.095+.096*effort+.32*hurt
 p.dimpleL=.176*defence+.134*parry;p.dimpleR=.207*wind
 p.strap=.457*effort+.37*hurt
 p.flush+=.18*release+.24*hurt
 p.pupil+=.17*threat+.26*hurt
 p.still=.64*wind
 if(s.clearAt){
   const off=arc(s.time-s.cleared,.036,.38,.82,1.29)
   p.jaw+=.182*off;p.tight*=1-.47*off;p.inner+=.103*off;p.clench*=1-off
 }
}
function struggle(p,s,q,hero){
 const {t,d,heave,contact,shove,effort,crush,hurt,flinch,won,cut,loose,gather,root,brace}=q
 const catchIt=arc(d,-.25,-.023,.113,.35)
 const hold=clamp(brace*(1-loose))
 const catchPain=max(hurt,flinch)
 const strain=clamp(.153*hold+.38*shove+.31*gather+.634*effort+.587*crush)
 const release=arc(contact,-.122,.092,.181,.844)
 const full=clamp(.89*strain+.73*catchIt+.78*release)
 const hit=hero?max(catchPain,won?0:release):won?release:.17*catchIt
 const crushJaw=hero?gather*(1-effort):.7*shove
 const grip=hero?max(.61*catchIt,.77*strain):.54*full
 const work=sin(s.elapsed*6.628+1.7*Number(hero))*.5+.5
 const gasp=hero?arc(t,.426,.722,1.026,1.42):arc(t,.042,.439,1.089,1.792)
 p.blink=max(blink(d,.004,cut?.993:.878,.051,.031,.138),blink(heave,-.633,.591),hit*.677,
   blink(contact,.008,hero?.731:.981,.055,.019,.136),blink(contact,1.071,.887),hero?0:blink(t,2.415,.75))
 p.tight=.149+.482*strain+.227*full+.33*hit
 p.wide=.171*gasp+.051*hold
 p.knit=.246+.358*strain+.236*hit
 p.lower=.097+.317*full+.27*hold
 p.inner=.054+.16*gasp+.143*hit
 p.furrow=.392+.187*hold+.161*full+.179*hit
 p.nose=.161+.627*full+.211*hit
 p.cheek=.127+.224*strain+.259*hold+.32*hit
 p.jaw=clamp(p.jaw+.303*gasp+.171*hold+.191*work*hold+.21*effort+.43*release+.316*hit-.21*crushJaw)
 p.press=.52*crushJaw+.252*catchIt
 p.clench=.59*grip+.213*crushJaw+.241*hold
 p.spread=.251*full+.131*hold
 p.liftLip=.302*hold+.382*hit+.203*full
 p.dropLip=.184*hold+.201*hit
 p.flare+=.283*hold+.464*full
 p.downR=(hero?.22:.11)*full+.284*hit
 p.downL=(hero?.13:.25)*full
 p.chin=.23*strain+.19*catchIt
 p.jawSide=(hero?-1:1)*(.084*strain+.265*hit+.109*effort)
 p.quiver=hold*(.089+.326*strain)*sin(s.elapsed*57.1)
 p.flush+=.207*hold+.19*full
 p.wet+=.113*strain
 p.strap=full*.71+.18*hold
 p.still=.6*hold
}
function supporting(p,s,actor,state,e){
 const profile=actor.profile,role=actor.role
 const {id,seed,lead}=actor
 const i=actor.i
 const ride=actor.kind==='archer'
 const slot=state??{}
 const elapsed=s.time-(slot.at??-4)
 const impact=ride?s.time-(slot.hitAt??-20):['Hit','Fall','Hurt'].includes(slot.clip)?elapsed:20
 const fall=(slot.fallen||slot.hp===0)?(s.time-(slot.fallen||slot.at||0)):0
 const shock=max(arc(impact,-.002,.068,.144,.472),e.pulse('struck'+actor.kind+i,.057,.116,.544))
 const attack=slot.attack
 const contact=attack?(attack.at??(slot.at+(slot.wind||.61)))-s.time:slot.clip==='Attack'?(slot.wind||.62)-elapsed:6
 const wind=arc(-contact,-.615,-.217,.028,.426),strike=arc(-contact,-.136,.013,.122,.487)
 const grip=slot.clip==='Guard'?.26:.1
 const driver=actor.kind==='driver'
 const profileWeight=actor.id===0?.82:actor.id===1?.48:.31
 p.furrow=driver?.21:.26+profileWeight*.21+.182*wind+.351*shock
 p.lower=.104+.105*profileWeight+.279*wind+.177*shock
 p.knit=.143+.112*profileWeight+.28*wind+.21*shock
 p.cheek=.12+.391*shock+.154*wind
 p.tight=.101+profileWeight*.132+.229*wind+.34*shock
 p.wide=.054+.12*strike+.11*wind
 p.blink=max(p.blink*(1-wind),shock*(id===1?.51:.95),blink(impact,.011,.851,.044,.039,.152))
 p.jaw+=.04*(1+actor.rest)+(.53-.31*profileWeight)*strike+(.51-.23*profileWeight)*shock+.049*wind
 p.chin=.04+.218*shock+.14*wind
 p.press=.203*wind+.617*grip*profileWeight
 p.flare+=.226*wind+.251*shock
 p.clench=grip+.412*wind+.129*shock
 p.liftLip=.279*strike+.32*shock
 p.downL=.132*wind+.196*shock+.073*lead
 p.downR=.084*wind+.232*shock-.073*lead
 p.spread=.142*strike+.172*shock
 p.jawSide=.107*lead+.296*shock*lead
 p.nose=.09+.385*wind+shock*profileWeight
 p.strap=.26*wind+.44*strike+.39*shock
 p.pupil+=.12*wind+.214*shock
 p.wet+=.17*shock
 if(id===0){p.squeezeR=p.tight+.131+.32*shock;p.noseR=p.nose+.26*strike;p.dimpleL=.19}
 if(id===1){p.outsideL=.204+.27*wind;p.insideL=.079+.285*shock;p.dropLip=.105+.262*strike;p.pullR=.106}
 if(id===2){p.lowerR=p.lower+.176;p.clench+=.212+.159*shock;p.press+=.113;p.jaw*=.72;p.dimpleR=.181*wind+.192}
 if(ride){p.squeezeL=.153+.251*wind+.12*shock;p.squeezeR=.068+.073*wind+.36*shock;p.dimpleR=.126*wind}
 if(driver){
   const wreck=s.id==='wreck'?arc(s.age,5.296,6.63,7.027,8.82):0
   const check=s.id==='gate'?arc(s.age,5.927,7.635,9.31,10.28):s.id==='boarding'?arc(s.age,.386,1.111,5.126,6.829):0
   p.gaze=[-.047+.302*check,.053-.096*check]
   p.focus=1;p.depth=check?2:8
   p.inner=.133+.367*check+.209*wreck;p.outer=.179*check
   p.knit+=.34*check;p.chin+=.34*check
   p.wide+=.363*wreck+.137*check;p.jaw+=.397*wreck
   p.downL+=.212*check;p.downR+=.25*check
   p.blink=max(p.blink,.91*wreck*ease(s.age,6.4,6.91))
 }
 if(fall>0){
   const fade=ease(fall,.065,.58)
   p.blink=mix(p.blink,.996,fade);p.jaw=mix(p.jaw,.259,fade)
   p.tight*=1-fade;p.nose*=1-fade;p.clench*=1-fade;p.furrow*=1-fade
   p.still=fade;p.breath=1-fade
 }
}
function story(p,s){
 const t=s.age
 if(s.id==='crossfire'){
   const open=arc(t,-.31,.01,1.819,4.476)
   p.inner+=.482*open;p.knit+=.257*open;p.downR+=.193*open
   p.wet+=.51*open;p.chin+=.162*open
   p.gaze=[-.183,.094];p.focus=1-step(t,.989,1.671)
   p.blink=max(p.blink,blink(t,1.505,.912,.098,.033,.172))
 }else if(s.id==='wreck'){
   const snap=arc(t,5.551,5.741,6.096,6.834)
   const driver=arc(t,5.879,6.429,7.692,8.635)
   const cry=arc(t,6.92,7.246,7.916,8.479)
   p.inner+=.47*driver+.17*snap;p.outer+=.194*driver
   p.wide+=.412*driver+.238*snap;p.liftLip+=.21*snap
   p.furrow+=.38*cry;p.flare+=.47*driver
   p.jaw+=.347*snap+.286*driver;p.tight+=.41*cry
   p.wet+=.49*driver;p.downL+=.322*driver
   p.blink=max(blink(t,5.574,.99,.051,.039,.119),blink(t,7.199,.84,.055,.032,.121),blink(t,8.233,.64))
 }else if(s.id==='bull'){
   const timed=s.taken.swerve,turn=timed?t-timed.age:-10
   const strain=arc(turn,-.23,.42,1.23,1.98)
   p.blink=max(p.blink,blink(turn,.191,.873),blink(t,3.282,.611))
   p.tight+=.42*strain;p.jaw+=.231*strain;p.knit+=.226*strain
 }else if(s.id==='disarm'||s.id==='splinter'){
   const moment=s.id==='disarm'?1.97:3.31
   const loss=arc(t,moment+.02,moment+.17,moment+.65,moment+1.553)
   const brace=arc(t,moment+1.19,moment+1.86,moment+2.496,moment+3.94)
   p.wide+=.398*loss;p.inner+=.35*loss;p.jaw+=.23*loss
   p.press+=.682*brace;p.knit+=.241*brace;p.flare+=.38*brace
   p.blink=max(p.blink,blink(t,moment+.015,.897,.045,.03,.146))
   if(s.id==='disarm')p.blink=max(p.blink,blink(t,4.201))
 }else if(s.id==='silence'){
   p.blink=blink(t,2.029,.982,.139,.086,.227)
   p.inner+=.481*arc(t,.34,1.241,2.704,4.524)
   p.jaw+=.124+.143*arc(t,4.491,4.888,5.442,6.03)
   p.tight+=.22*ease(t,3.39,5.451)
   p.wet=.715;p.flush=.433;p.breath=1.49
   p.press+=.283*arc(t,1.327,1.945,2.392,2.753)
   p.throat=arc(t,1.911,2.122,2.357,2.666)
 }else if(s.id==='fall'){
   const effort=arc(t,1.513,2.762,4.716,5.964)
   const stop=ease(t,7.61,8.438)
   p.gaze=[-.104+.192*effort,-.105-.141*effort]
   p.focus=.84;p.wide=.031;p.inner=.247+.369*effort
   p.jaw=.21+.312*effort+.145*bell(t-1.261,.249)+.123*stop
   p.knit=.28+.46*effort;p.furrow=.247+.364*effort
   p.blink=max(blink(t,.171,1,.04,.231,.238),blink(t,1.142,.94,.067,.277,.38),
     blink(t,3.712,.67,.133,.094,.201),.59*arc(t,4.54,5.247,5.638,6.744),
     blink(t,7.61,.99,.056,.16,.518),.28*stop)
   p.tight=.12+.31*effort
   p.still=stop;p.breath=1+.48*effort-stop;p.wet=.793;p.pupil=.72+.24*stop
   p.downL=.23*(1-stop);p.downR=.14*(1-stop);p.flush=.27*(1-stop)
 }
}

export function direct(actor,s,events,{contest,sampler,probe}={}){
 const hero=actor.kind==='hero',t=s.elapsed
 const [mx,my,w]=quiet(actor,t)
 const hp=clamp((100-s.hp)*.01),stress=clamp((s.ring-1)*.099+.37*hp)
 const p={jaw:.11,inner:.06,outer:.031,wide:.031,knit:.072,lower:.09,furrow:.291,tight:.099,
    nose:.016,flare:.126,cheek:.06,chin:.047,downL:0,downR:0,pupil:.341+.152*stress,
    wet:.09+.381*stress,flush:.041+stress*.282,blink:w,focus:0,depth:6,breath:1,still:0}
 const slot=actor.kind==='archer'?s.riders?.[actor.i]:s.men?.find(o=>o.i===actor.i)
 if(hero){
   if(s.id==='gate')gate(p,s)
   else if(s.id==='charge')charge(p,s)
   else if(s.id==='boarding'&&contest)struggle(p,s,contest,true)
   else {
     fight(p,s,actor,events)
     story(p,s)
   }
 }else if(actor.kind==='guard'&&actor.i===2&&s.id==='boarding'&&contest)struggle(p,s,contest,false)
 else supporting(p,s,actor,slot,events)
 const rate=actor.rate+.163*(s.ring-1)+.54*hp
 const phase=rate*s.time+actor.phase+.091*sin(.621*t+actor.phase)
 const inhale=clamp(.467+.531*sin(phase)+.143*sin(2*phase+.26))
 const effort=clamp((p.clench||0)+.64*(p.strap||0))
 const air=(hero?.83:1.02)*(1+.31*stress)*(1-.69*effort)*p.breath
 p.flare+=air*.136*inhale
 p.jaw+=air*(.034+.062*(1-inhale))
 p.strap=(p.strap||0)+.238*inhale*air
 p.throat=(p.throat||0)+.104*air*inhale
 p.insideL??=p.inner+actor.rest*.068;p.insideR??=p.inner-actor.rest*.048
 p.outsideL??=p.outer+.041*actor.lead;p.outsideR??=p.outer-.021*actor.lead
 p.lowerL??=p.lower;p.lowerR??=p.lower+.034*actor.lead
 p.cheekL??=p.cheek*(1+.097*actor.lead);p.cheekR??=p.cheek*(1-.071*actor.lead)
 p.noseL??=p.nose*(1+.137*actor.lead);p.noseR??=p.nose*(1-.117*actor.lead)
 p.squeezeL??=p.tight*(1+.069*actor.lead);p.squeezeR??=p.tight*(1-.117*actor.lead)
 p.wideL??=p.wide;p.wideR??=p.wide
 speak(p,s,actor.role,sampler)
 p.microX=mx*(1-p.still);p.microY=my*(1-p.still)
 if(probe&&hero)Object.assign(p,probe)
 return p
}

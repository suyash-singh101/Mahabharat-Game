import {conch} from '../../charge/conch.mjs'
import {arms} from './arms.mjs'
import {offsets,soundNames,fileFor} from '../../combat-sounds.mjs'
import {clamp,random,smooth} from './math.mjs'
const {min,max,abs,sin,cos,PI}=Math
export const atlas=Object.fromEntries(soundNames.map(name=>[name,'/combat/'+fileFor(name)]))
Object.assign(atlas,{
  score:'/journey/abhimanyu-score.mp3',
  arms:'/journey/arms.mp3',
  field:'/journey/field.mp3',wood:'/journey/charge.mp3',kit:'/journey/foley.mp3',
  cart:'/charge/wheels.mp3',gallop:'/charge/hooves.mp3',splinter:'/charge/splinter.mp3',
  resolve:'/opening/resolve-02d0f39d2a.wav',promise:'/opening/gate-01313de9c3.wav',
})
// Original field recordings. Trims locate individual transients so the
// impact needn't be started speculatively before the collision solver.
const trims={
  drum:['wood',.761,1.116],door:['wood',2.431,1.592],cry:['wood',1.813,.581],
  shunt:['wood',6.212,.309],wreck:['wood',7.451,3.236],snort:['wood',5.258,.72],
  chime:['kit',3.463,.904],catch:['kit',6.415,.456],draw:['kit',4.817,.961],
  latch:['kit',7.803,.311],steel:['kit',9.563,1.306],bright:['kit',11.204,1.018],
  dust:['kit',12.431,1.89],walk:['kit',1.998,.286],thunk:['kit',15.901,.278],
  tip:['kit',16.267,.228],arrows:['kit',15.903,1.429],shaft:['kit',18.71,.426],
}
// The two tempi in Abhimanyu's recording are 132 and 160 BPM. Each
// return covers whole bars. Cross the seam ahead of the downbeat so
// the next drum attack plays once, always at full level.
const beds={
  charge:['score',.37,7.224,32.684,.092],
  battle:['score',41.77,48.043,78.043,.087],
  ranks:['ranks',.36,1.067,10.21,.351],
  field:['field',6.51,9.33,20.687,.953],
  gallop:['gallop',.03,1.17,12.645,.24],
  cart:['cart',.082,.267,1.581,.087],
}
function seam(ctx,source,[,at,repeat,end,blend]){
  const hz=source.sampleRate
  const start=Math.round(at*hz),b=Math.round(repeat*hz),n=min(source.length,Math.round(end*hz))
  const count=Math.round(blend*hz),length=n-start
  const buffer=ctx.createBuffer(source.numberOfChannels,length,hz)
  for(let ch=0;ch<source.numberOfChannels;ch++){
    const original=source.getChannelData(ch),a=buffer.getChannelData(ch)
    a.set(original.subarray(start,n))
    for(let i=0;i<count;i++){
      const u=(i+1)/count*PI*.5
      a[length-count+i]=a[length-count+i]*cos(u)+original[b-count+i]*sin(u)
    }
  }
  return {buffer,repeat:(b-start)/hz}
}
const ease=(p,amount,now,t=.02)=>{
  if(abs(amount-(p._goal??-100))<.002)return
  p._goal=amount
  p.setTargetAtTime(amount,now,t)
}
export function battleSound(flags){
  if(!window.AudioContext||!window.OfflineAudioContext)return {}
  const decoder=new OfflineAudioContext(2,1,48000)
  const clips={},loops={},ambient={},live=new Set(),rng=random(238)
  let ctx,master,compressor,effects,music,speech,wind,armies,far,score,theme='',voice
  let paused=false,oldTime=-1,quiet=-3,nextStep=0,lastStage='',stamp=-1
  // Print the same conch used on the original ride once. It can then
  // move across the sound field like any other voice and stop on a cut.
  async function signal(){
    const air=new OfflineAudioContext(1,78000,48000)
    conch(air,air.destination)
    clips.conch=await air.startRendering()
  }
  let loading
  const load=()=>loading??=Promise.all([signal().catch(()=>{}),...Object.entries(atlas).map(async([id,file])=>{
    try{
      const r=await fetch(file)
      if(!r.ok)throw Error(r.status)
      const audio=clips[id]=await decoder.decodeAudioData(await r.arrayBuffer())
      for(const [name,spec] of Object.entries(beds))if(id===spec[0])loops[name]=seam(decoder,audio,spec)
    }catch(error){console.warn('Audio unavailable',id,error.message)}
  })])
  const bus=(output,v=1)=>{
    const strip=ctx.createGain();strip.gain.value=v
    strip.connect(output)
    return strip
  }
  function unlock(){
    if(ctx){
      if(!paused&&ctx.state==='suspended')ctx.resume().catch(()=>{})
      return
    }
    prepare()
    if(ctx&&!paused)ctx.resume().catch(()=>{})
  }
  // Some browsers enumerate the hardware synchronously in the constructor.
  // Build at the clips' native rate, then open the default output asynchronously.
  function prepare(asyncOutput=true){
    if(ctx)return
    const defer=asyncOutput&&typeof AudioContext.prototype.setSinkId==='function'
    try{
      ctx=new AudioContext(defer?{latencyHint:'interactive',sampleRate:48000,sinkId:{type:'none'}}
                                :{latencyHint:'interactive'})
    }catch{
      if(defer)prepare(false)
      return
    }
    if(defer&&ctx.sinkId?.type==='none'){
      const silent=ctx
      silent.setSinkId('').catch(()=>{
        // A permissions policy can block sink selection. The ordinary
        // constructor still plays through the browser's default output.
        const resume=silent.state==='running'&&!paused
        hush()
        silent.close().catch(()=>{})
        ctx=null
        prepare(false)
        if(resume)unlock()
      })
    }
    master=bus(ctx.destination,0)
    compressor=ctx.createDynamicsCompressor()
    for(const [name,v] of Object.entries({threshold:-9,knee:6,ratio:14,attack:.0028,release:.126}))compressor[name].value=v
    compressor.connect(master)
    effects=bus(compressor);music=bus(compressor);speech=bus(compressor)
    wind=ctx.createBiquadFilter();wind.type='lowpass';wind.Q.value=.2
    wind.frequency.value=18000
    wind.connect(effects)
    armies=bus(wind)
    // A short reflection off the ranks. Only send the ringing and wooden
    // impacts. Keeping the dry edge in the centre preserves the contact.
    const space=ctx.createBiquadFilter()
    space.type='lowpass';space.frequency.value=3250
    space.connect(effects)
    far=bus(space,.146)
    for(const [delay,p] of [[.073,-.79],[.157,.81]]){
      const line=ctx.createDelay(.3),pan=ctx.createStereoPanner()
      line.delayTime.value=delay;pan.pan.value=p
      far.connect(line).connect(pan).connect(space)
    }
    settings()
    if(ctx.state==='running')ctx.suspend().catch(()=>{})
  }
  function settings(){
    if(!ctx)return
    const now=ctx.currentTime
    ease(master.gain,flags.muted?0:flags.volume,now)
    ease(effects.gain,flags.effects,now)
    if(score)ease(music.gain,flags.music,now)
  }
  function pause(on){
    paused=on
    if(!ctx)return
    if(on)ctx.suspend().catch(()=>{})
    else ctx.resume().catch(()=>{})
  }
  function clip(id,gain=1,rate=1,pan=0,delay=0,output=effects,wet=false,part=null){
    if(!ctx||paused||!gain)return
    const [key,offset,length]=part??trims[id]??[id,offsets[id]??0]
    const buffer=clips[key]
    if(!buffer)return
    const src=ctx.createBufferSource()
    src.buffer=buffer;src.playbackRate.value=rate
    const t=ctx.currentTime+max(0,delay),duration=min(length??buffer.duration,buffer.duration-offset)
    const strip=bus(output,gain)
    if(wet)strip.connect(far)
    if(abs(pan)>.026){
      const p=ctx.createStereoPanner()
      p.pan.value=clamp(pan,-.91,.91);src.connect(p).connect(strip)
    }else src.connect(strip)
    const end=t+duration/rate
    strip.gain.setValueAtTime(0,t)
    strip.gain.linearRampToValueAtTime(gain,t+.0021)
    strip.gain.setValueAtTime(gain,end-min(.031,duration*.27))
    strip.gain.linearRampToValueAtTime(0,end)
    const handle={src,strip,t,end}
    live.add(handle)
    src.onended=()=>{live.delete(handle);strip.disconnect()}
    src.start(t,offset,duration)
    return handle
  }
  // Keep consecutive strikes distinct, even within one fast combo.
  const lastTake=new Map()
  function foley(id,level,rate=1,x=0,delay=0,wet=false,fallback=null){
    if(!clips.arms)return fallback?clip(fallback,level,rate,x,delay,effects,wet):null
    const takes=arms[id],count=takes.length
    const last=lastTake.get(id)
    const i=last==null?Math.floor(rng()*count):(last+1+Math.floor(rng()*(count-1)))%count
    lastTake.set(id,i)
    return clip('arms',level,rate,x,delay,effects,wet,['arms',...takes[i]])
  }
  function stop(sound,t=.04){
    if(!sound)return
    const now=ctx.currentTime
    const p=sound.strip.gain
    p.cancelScheduledValues(now)
    p.setTargetAtTime(0,now,t)
    try{sound.src.stop(now+t*5+.026)}catch{}
  }
  function loop(id,dest){
    const asset=loops[id]
    if(!asset)return
    const src=ctx.createBufferSource(),strip=bus(dest,0)
    src.buffer=asset.buffer
    src.loop=true;src.loopStart=asset.repeat
    src.loopEnd=asset.buffer.duration
    src.connect(strip)
    src.start()
    return {src,strip}
  }
  function layer(id,goal,rate=1){
    const tone=ambient[id]??(goal>0?ambient[id]=loop(id,armies):null)
    if(!tone)return
    ease(tone.strip.gain,goal,ctx.currentTime,goal?.147:.068)
    ease(tone.src.playbackRate,rate,ctx.currentTime,.09)
  }
  function arrange(next,weight,duck=1){
    const now=ctx.currentTime
    if(next!==theme){
      if(next&&next!=='last'&&!loops[next]||next==='last'&&!clips.score)return
      stop(score,next==='last'?.44:next===''?.24:.581)
      theme=next;score=null
      if(next==='last'){
        trims.lament=['score',86.76,25.24]
        score=clip('lament',1.46,1,0,0,music)
      }else if(next)score=loop(next,music)
    }
    if(score&&next!=='last')ease(score.strip.gain,weight,now,.551)
    ease(music.gain,flags.music*duck,now,duck<.6?.043:.26)
  }
  const vary=()=>.938+.125*rng()
  function accent(power=1,x=0,iron=false){
    clip('drum',power*.81,.704*vary(),x,.001,effects,true)
    if(iron)clip('steel',power*.419,.829*vary(),-x,.013,effects,true)
  }
  function woodCrash(m=1,x=0){
    clip('splinter',.89*m,.857*vary(),x,0,effects,true)
    foley('debris',.66*m,.962*vary(),x,.019,true,'door')
    clip('chime',.419*m,.673*vary(),-x,.12)
  }
  function cue(id){
    switch(id){
      case 'conch':clip('conch',.438,.939,.33,0,effects,true);clip('door',.412,.54);break
      case 'answer':clip('conch',.473,.886,-.59,0,effects,true);clip('conch',.329,.921,.67,.335,effects,true);break
      case 'draw':clip('draw',4.416,.82);clip('catch',.69,.78,0,.118);break
      case 'warning':case 'war':clip('conch',.601,.787,.417,0,effects,true);clip('windup',.625,.771,.24);break
      case 'trumpet':clip('cry',2.47,.753,.38,0,effects,true);clip('snort',1.71,.631,-.131,.243);break
      case 'thunder':accent(.756,-.43);clip('roll',.74,.49);break
      case 'crash':clip('wreck',.572,.831,-.23);woodCrash();break
      case 'collision':accent(.839,-.47);foley('rim',.746,.938,-.498);clip('chime',.536,.67,-.414);break
      case 'strain':case 'drag':foley(id==='strain'?'weight':'lift',.731,.723,.108);clip('draw',3.64,.584,.13);clip('guard',.833,.618);break
      case 'rain':foley('pass',.581,1.13,.531,0,true,'swing');clip('arrows',1.14,.917,-.267,.337);break
      case 'arrowClose':foley('whizz',.702,1.37,.416,0,false,'swing');clip('tip',.653,1.14,-.437);break
      case 'shieldBreak':clip('steel',.649,.624,.314);woodCrash(.896,.576);break
      case 'steelBreak':clip('bright',1.12,.724,-.314,0,effects,true);clip('parry',.97,1.133);accent(.78);break
      case 'snap':case 'wheelBreak':woodCrash(id==='snap'?.947:1.287);break
      case 'steel':clip('steel',.932,.941,.21,0,effects,true);break
      case 'ground':case 'land':foley(id==='ground'?'drop':'stride',.92,.86,-.186,0,false,'door');clip('roll',.756,.76);break
      case 'ring':clip('bright',.477,.612,.38,0,effects,true);break
      case 'wood':clip('shaft',2.22,.662);clip('shunt',1.64,.77,.2,.041);break
      case 'mutual':case 'lastBlow':accent(.829,0,true);foley('club',1.126,id==='mutual'?1:.841,-.12,0,true,'hit');clip('hit',.68,.694,0,0,effects,true);break
      case 'breath':clip('roll',.71,.796);break
      case 'step':clip('walk',3.23,.689);clip('thunk',.26,.76);break
    }
  }
  function direction(s,i){
    if(i==null||i<0)return 0
    if(s.mounted)return clamp(((s.riders[i]?.offset||0)-s.lane)*.19,-.85,.85)
    const foe=s.men.find(o=>o.i===i)??s.cart
    return !foe?0:sin(s.cameraYaw-Math.atan2(foe.x-s.hero.x,foe.z-s.hero.z))*.845
  }
  let shiftGrip
  function event(s,e){
    const rate=vary(),x=direction(s,e.i)
    switch(e.type){
      case 'line':{
        if(!atlas[e.line.voice])break
        stop(voice)
        voice=clip(e.line.voice,e.line.voice==='resolve'?.846:.712,1,0,0,speech)
        break
      }
      case 'cue':cue(e.sound);break
      case 'prompt':clip('latch',1.041,1.232);clip('bright',.311,1.268);break
      case 'haul':
        stop(shiftGrip,.014)
        shiftGrip=foley(e.effect==='lift'?'turn':'lift',.741,.967*rate,.07)
        clip('shunt',.653,.679,-.147)
        clip(e.effect==='lift'?'shaft':'latch',.913,.814,.156,.061)
        break
      case 'settle':
        stop(shiftGrip,.019)
        foley(e.effect==='lift'?'rim':'rest',.421,.931*rate,-.114)
        clip('thunk',.403,.698,-.124)
        clip(e.effect==='lift'?'shunt':'guard',.764,.693,.103,.036)
        break
      case 'beat':
        if(e.good)clip('tip',.932,1.33)
        if(e.effect==='pennant'||e.effect==='mahout')foley('twang',.653,1.06,.086,.033,false,'swing')
        break
      case 'beatContact':
        if(e.effect==='rise')break
        if(e.effect==='swerve'){clip('roll',1.153,.834,-.61);break}
        if(e.effect==='leap'){clip('swing',.822,.617,.415);break}
        if(e.effect==='cover'&&!e.good)break
        if(e.effect==='bind'||e.effect==='cover'){
          foley(e.effect==='bind'?'shaft':'shield',.874,.862,-.191)
          clip(e.good?'parry':'guard',.791,.92,-.116,0,effects,true);accent(.501);break
        }
        if(e.effect==='lift'||e.effect==='take'){clip('shaft',1.57,.683);clip('draw',2.429,.64);break}
        if(e.effect==='pennant'&&e.good){woodCrash(.741,-.28);break}
        if(e.good){
          if(e.effect==='throw')foley('wound',.903,.894,.117,0,true,'hit')
          else if(e.effect==='brace')foley('embed',.863,.928,.128,0,true,'hit')
          else foley('pierce',.761,.937,.088,0,true,'hit')
          accent(.683)
        }
        break
      case 'step':foley('stride',.51,rate,.09);clip('walk',2.53,rate,.107);break
      case 'reinforce':clip('catch',.633,rate*.79,x);clip('shaft',.84,rate*.571,x,.064);break
      case 'advanceStep':{
        const distance=Math.hypot(s.hero.x-e.x,s.hero.z-e.z)
        foley('stride',.46/(1+.194*distance),rate*(.85+.059*e.i),x,0,false,'walk')
        if(distance<5.37)clip('thunk',.147,rate*.817,x,.023)
        break
      }
      case 'bodyDrop':{
        const d=Math.hypot(s.hero.x-e.x,s.hero.z-e.z)
        foley('drop',.82/(1+d*.192),rate,x,0,false,'door')
        break
      }
      case 'gripSpear':foley('shaft',.84,rate,-.149);clip('catch',.73,.88);break
      case 'draw':clip('latch',.7,e.heavy?.79:1.413,-.102);if(e.heavy)clip('draw',2.313,1.046);break
      case 'loose':
        if(e.serial!==stamp||e.serial==null){
          foley('twang',e.charged?.629:.493,rate*(e.charged?.896:1.086),-.128,0,true)
          clip('catch',.93,1.119*rate,-.198)
          clip('swing',e.charged?.68:.457,(e.charged?1.113:1.632)*rate,x)
          if(e.charged)clip('thunk',.914,1.41)
          stamp=e.serial
        }
        break
      case 'pierced':
        foley(e.blocked||e.broke?'embed':'pierce',e.blocked?.713:e.charged?.833:.629,rate,x)
        clip(e.blocked?'guard':'thunk',e.blocked?.911:1.076,rate,x)
        if(!e.blocked)clip('strike',e.fallen?.629:e.charged?.46:.323,1.291*rate,x,.008)
        if(e.fallen||e.broke)clip('chime',.351,.746,x,.05)
        break
      case 'swing':
        foley('weight',e.heavy?.501:.289,rate*(e.heavy?.84:1.143),-.121)
        if(e.heavy)clip('latch',.59,.76)
        break
      case 'pass':{
        const foe=e.i!=null
        const swift=e.weapon==='spear'||e.weapon==='sword'&&['thrust','pursue'].includes(e.action)
        const id=swift?'jab':e.weapon==='wheel'?'arc':e.weapon==='mace'?'rush':'cut'
        const side=foe?x:e.action==='return'?.21:-.169
        foley(id,(foe?.44:.582)*(e.heavy?1.25:1),rate*(e.heavy?.927:1.061),side,0,false,'swing')
        break
      }
      case 'contact':{
        const iron=e.weapon==='mace',rim=e.weapon==='wheel'
        const full=e.kind==='finish'||e.kind==='solar',heavy=e.kind==='heavy'||full
        const w=(e.primary?1:e.wave?.4:.553)*(heavy?1.06:.841)
        const pitch=rate*(full?.932:heavy?.964:1.036)
        const clash=e.kind==='block'
        const surface=e.weapon==='spear'?(clash?'embed':'pierce'):clash?e.club?'clash':'shield':iron?'club':rim||e.cart?'rim':e.action==='ram'?'shield':'blade'
        foley(surface,w*.913,pitch,x,0,true,clash?'guard':iron?'hit':'strike')
        if(e.primary){
          if(heavy||iron)accent(full?.664:.437,x,false)
          if(!clash)clip('hit',full?.67:.493,rate*(iron?.624:rim?.764:.957),x,.006)
        }
        if(e.kind==='finish')clip('chime',.293,.726*rate,-x,.113)
        break
      }
      case 'parry':case 'blocked':{
        const perfect=e.type==='parry'
        const block=e.blades?'clash':e.catches?'embed':s.mounted?'clash':s.weapon==='wheel'?'rim':s.weapon==='mace'?'shaft':'shield'
        foley(block,perfect?.752:.811,rate*(perfect?1.039:.962),x)
        if(perfect){
          if(e.blades)clip('steel',.632,rate*1.101,x,.024)
          else foley('clash',.728,rate*1.07,x,.009,true,'parry')
          clip('bright',.567,1.032*rate,-x,.034,effects,true);accent(.467,x)
        }else clip('guard',1.029,rate,x)
        break
      }
      case 'lastEffort':
        foley('wound',.63,.746,-.09)
        foley('drop',.71,.81,-.24,.421,true,'door')
        foley('shaft',.53,.719,-.361,.544,false,'guard')
        quiet=ctx.currentTime+.79
        break
      case 'clinch':clip('windup',1.1,.634,.283);clip('swing',.739,.386,.419,.421);break
      case 'lockImpact':foley('clash',.92,.736,.323,0,true,'parry');foley('shaft',.739,.854,-.293);accent(.706,0,true);break
      case 'lockBreak':clip('steel',.943,.678,.098);clip('swing',.617,.783,-.403,.628);break
      case 'lockHit':foley('club',1.042,.893,.176,0,true,'hit');accent(.842,.233,true);break
      case 'lockHurt':clip('shaft',1.413,.567,-.194);break
      case 'prise':
        accent(.71,x,e.weapon==='sword')
        clip(e.weapon==='wheel'?'shaft':e.weapon==='sword'?'guard':'thunk',1.161,.836*rate,x)
        foley(e.weapon==='wheel'?'rim':e.weapon==='sword'?'shield':'club',.734,1.155*rate,x)
        break
      case 'crumple':clip('bright',.646,.859,.19);break
      case 'guard':clip('catch',.52,.94);break
      case 'drawn':clip('steel',.553,1.456);clip('tip',.407,.87);break
      case 'shatter':case 'wrecked':woodCrash(e.type==='wrecked'?1.24:.89,x);break
      case 'burst':clip('windup',1.937,.578);clip('steel',.743,.774,.172);break
      case 'sunGuard':clip('parry',.97,.822*rate,x);break
      case 'quake':
        clip('door',.79,.734);clip('drum',.83,.692,-.06)
        clip('dust',1.19,.812,.03,.014)
        break
      case 'releaseSun':{
        if(e.weapon==='mace'){
          clip('door',.882,.718)
          clip('drum',1.022,.714,-.072)
        }else if(e.weapon==='wheel'){
          clip('shaft',1.451,.557,.16)
          clip('shunt',.912,.824,-.146)
        }else clip('steel',.722,.856,-.254)
        clip('dust',1.328,.796,.03,.017)
        break
      }
      case 'bodyCheck':case 'trampled':accent(.834,x);break
      case 'hurt':foley('wound',.921,.849*rate);clip('hit',.632,.817*rate);accent(.416);quiet=ctx.currentTime+.24;break
      case 'dodge':clip('roll',1.43,rate,x);break
      case 'evaded':if(s.mounted)foley('whizz',.393,rate*1.239,.682);break
      case 'warning':case 'wind':
        if(e.kind==='elephant'||e.kind==='bull'){
          clip('cry',1.95,.785,x,0,effects,true)
          clip('snort',1.168,.613,x,.074)
        }else{
          foley('weight',e.red?.586:.467,rate*(e.red?.759:1.183),x)
          clip('windup',e.red?1.024:.432,(e.red?.668:1.071)*rate,x)
          if(e.red)clip('drum',.242,rate*.694,x)
        }
        break
      case 'glint':clip('steel',e.red?.311:.348,e.red?.721:1.237,x);break
      case 'incoming':
        if(e.kind==='volley'){
          foley('pass',.383,rate*1.291,x,.04)
          clip('shaft',.618,.955*rate,x)
          clip('arrows',e.i<0?1.063:.637,(e.i<0?1.085:1.328)*rate,x,.057)
        }else if(e.kind!=='bull'&&e.kind!=='elephant')foley('whizz',.349,1.207*rate,x,max(0,(e.flight||.26)-.208),false,'swing')
        break
      case 'fieldHit':if(e.kind==='rain')clip('arrows',1.06,1.142);break
      case 'loss':accent(1.011);break
    }
  }
  function hush(){
    for(const handle of live)stop(handle)
    stop(score,.066)
    shiftGrip=score=voice=null;lastTake.clear();theme='';stamp=quiet=nextStep=-1
    for(const tone of Object.values(ambient))stop(tone)
    for(const key of Object.keys(ambient))delete ambient[key]
  }
  function update(s,events,film=null){
    if(!ctx||paused)return
    const now=ctx.currentTime
    const inFilm=s.mode==='film'||!!film?.theatre
    const ending=s.mode==='end'
    if(s.mode==='title'){
      if(lastStage!=='title'||inFilm)hush()
      lastStage='title'
      return
    }
    if(events.some(e=>e.type==='start')||s.time<oldTime)hush()
    oldTime=s.time;lastStage=s.id
    const cut=inFilm||s.mode==='end'
    const lost=s.mode==='loss'
    const silent=cut||lost
    for(const e of events)event(s,e)
    if(cut&&voice){stop(voice);voice=null}
    const speechOn=voice&&voice.end>now
    const hushOn=quiet>now||s.prompt
    const riding=s.mounted&&s.scene.kind!=='fight'
    const moving=riding?(s.id==='wreck'?1-smooth(s.age,7.09,8.39):1):0
    const struggle=s.id==='boarding'?.581:s.id==='wreck'?.67:1
    const last=s.id==='duel'||s.id==='fall'
    const fade=last?(s.id==='fall'?.072:.289):1
    const low=s.focus&&s.scene.kind==='ride'
    const action=s.prompt?.wait?.22:s.prompt?.65:low?.72:1
    const shift=clamp(s.speed/12.19,.61,1.28)
    // Use the film clock until the final frame. During shader restoration
    // hold the last gain, even if returning to the field takes longer.
    const lead=s.mode==='film'&&film?.film===s.film&&film?.mod?.battleStart!=null&&
      film.at>=film.mod.battleStart&&!film.card
    const rise=lead?smooth(film.at,film.mod.battleRise,film.duration-.08):0
    const power=lead?.12+.68*rise:silent?0:speechOn?.58:hushOn?.8:1
    const fieldMuted=silent&&!lead
    // Leave room for a line when the player is still shooting through it.
    ease(effects.gain,flags.effects*(speechOn?.675:1),now,speechOn?.044:.148)
    ease(wind.frequency,action<1?1200+3250*action:15900,now,.131)
    ease(armies.gain,power,now,.104)
    layer('field',fieldMuted?0:1.95*fade,.894)
    layer('ranks',fieldMuted?0:(riding?.719:1.046)*fade,.95+.064*sin(s.time*.25))
    layer('gallop',fieldMuted?0:.699*moving*struggle,shift*action)
    layer('cart',fieldMuted?0:.267*moving*struggle,shift*max(.61,action))
    const charging=s.id==='charge'||s.id==='road'||s.id==='boarding'||s.id==='pursuit'||s.id==='vanguard'||s.id==='chargeLane'
    let next=charging?'charge':'battle'
    // A campaign cut can start the next scene's drums before input is live.
    // Keep this same loop through the black frame and GPU warm-up. A skip
    // before the cue simply takes the ordinary gameplay path.
    if(cut&&!lead)next=ending?'last':''
    else if(s.id==='fall')next='last'
    const duck=lost?.11:speechOn?.354:hushOn?.46:last&&s.id==='duel'?.127:1
    const weight=(charging?.83:1.118)*(low?.64:1)
    const level=lead ? .32+.68*rise : 1
    arrange(next,weight*level,duck)
    if(!silent&&now>nextStep&&s.hp<26){
      nextStep=now+.862
      clip('thunk',.69,.487)
      clip('thunk',.431,.532,0,.166)
    }
  }
  function tick(){if(!paused)clip('tip',.278,1.441)}
  addEventListener('pointerdown',unlock,true)
  addEventListener('keydown',unlock,true)
  return {load,get ready(){return load()},prepare,unlock,pause,update,settings,tick,hush,
    get ctx(){return ctx},get output(){return master},get theme(){return theme},
    get active(){return live.size},get clips(){return Object.keys(clips)},get reduction(){return compressor?.reduction}}
}

import {clamp,mix,smooth,decay} from './math.mjs'
const {min,max,atan2}=Math
const grip=1.901,point=1.49,nock=2.991,fullDraw=.658

// The exchange belongs to the last part of the fight. Never pull the
// archer out of an airborne shot or cancel a hazard the player can answer.
export function closePass(ctx){
  const {s,emit,consume}=ctx
  const r=s.riders[1]
  if(!r?.hp||!r.active||r.hp>204||r.defied||s.shots.length||s.clearAt)return
  if(s.hazards.some(p=>!p.done)||r.attack?.fired||s.time<s.dodgeUntil-.164)return
  if(s.action?.hit&&!s.action.released)return
  r.defied=true
  r.guard=0;r.loweredAt=s.time;r.seekCover=false
  const t=s.time
  const p={start:t,at:t+grip,wind:grip,from:1,kind:'triple',mark:s.lane,radius:.55,
    red:false,flight:.563,royal:true}
  r.attack=p
  s.challenge={start:t,r,attack:p,guardAt:t+point,drawAt:t+nock,age:0,lane:s.lane,speed:s.speed,
    offset:r.offset,ahead:r.ahead,lead:s.aim,draw:0,brace:s.ward,initial:s.action}
  s.locked=false;s.action=null;s.rider=r;s.danger=null;s.message=null;s.braceShot=null
  s.targetUntil=t+6;s.counter=0;s.early=null;s.taken={};s.beatIndex=0
  consume()
  emit('warning',{i:1,kind:p.kind,red:false})
}

export function challengeRate(s){
  const q=s.challenge
  if(s.prompt)return s.prompt.release?.169:.111
  if(q.shoot){
    const near=s.time-q.shoot
    return mix(.646,.106,smooth(near,-.095,.005))
  }
  if(q.miss)return .568+.432*smooth(s.time-q.miss,.638,1.221)
  const hit=s.time-q.attack.at
  return 1-.613*smooth(hit,-.497,-.284)*(1-smooth(hit,.074,.334))
}

// The prince cuts inside. The two carts separate again as the string
// comes back to Abhimanyu's cheek. Keep both on the same moving road.
export function passSpacing(s,r,age,normal){
  const q=s.challenge
  if(!q){
    const entry=smooth(age,-1.051,1.352)
    r.ahead=mix(-2.618,normal,entry)
    r.offset=mix(-3.828,r.offset,smooth(age,.593,2.39))
    return
  }
  const t=q.age
  const near=smooth(t,0,1.249)
  const away=smooth(t,1.716,3.514)
  r.ahead=mix(q.ahead,3.312,near)+3.452*away
  r.offset=mix(q.offset,-3.612,near)+.765*away
  if(q.miss){
    const back=smooth(s.time-q.miss,.298,1.214)
    r.ahead=mix(r.ahead,normal,back)
    r.offset=mix(r.offset,-2.632,back)
  }
}

function launch(ctx,p){
  const {s,emit}=ctx
  const r=s.challenge.r
  p.fired=true;r.lastShot=s.time;p.mark=s.lane
  emit('incoming',{i:r.i,kind:p.kind,mark:p.mark,flight:p.at-s.time,event:p,seats:[{i:r.i,pose:r.pose}]})
}

function contact(ctx,p,guard){
  const {s,emit,hurt,shock,meter}=ctx
  p.done=true
  if(guard){
    p.outcome='parry'
    s.bowBlock={t:s.time,from:1,perfect:true};s.ward=1
    s.stats.parries++;meter(25)
    shock(1.13,.081,-1)
    emit('parry',{i:1})
  }else{
    p.outcome=hurt(p.kind==='triple'?17:16,p.kind,true)?'hit':'immune'
    s.challenge.injury=s.time
  }
}

export function makePass(ctx,dt){
  const {s}=ctx
  const q=s.challenge,t=q.age=s.time-q.start
  const lane=mix(q.lane,.621,smooth(t,0,.894))
  s.speed=mix(q.speed,11.84,smooth(t,0,.91))
  s.lean=mix(s.lean,clamp((lane-s.lane)/dt*.23,-.72,.72),decay(dt,8.3))
  s.lane=lane;s.flow+=dt;s.meters+=s.speed*dt
  s.focus=false;s.advance=0
  s.drawFocus*=Math.exp(-dt*5)
}

export function exchange(ctx,dt,loose,hits){
  const {s,openBeat,advanceBeat,emit,consume}=ctx
  const q=s.challenge,p=q.attack,r=q.r,t=q.age,now=s.time
  const yaw=atan2(r.offset-s.lane+.21,max(2,r.ahead))
  s.aim=mix(q.lead,yaw,smooth(t,0,.418))
  s.sight=mix(s.sight,s.aim*.776,decay(dt,19.64))
  if(!p.fired&&p.at-now<=p.flight)launch(ctx,p)
  if(!q.cue&&now>=q.guardAt){
    q.cue=true
    openBeat({key:'guard',effect:'split',duration:2.134,label:'Turn the shafts'})
  }
  if(!q.pull&&now>=q.drawAt){
    q.pull=true
    openBeat({key:'light',effect:'broadhead',duration:3.17,hold:fullDraw,release:true,label:'Draw the broadhead'})
    emit('draw',{heavy:true})
  }
  advanceBeat()
  const check=s.taken.split,answer=s.taken.broadhead
  const held=check?s.age-check.age:0
  const brace=check?.good?smooth(held,0,min(.184,p.at-now+held)):0
  s.ward=max(q.brace*(1-smooth(t,0,.159)),brace*(1-smooth(t,grip+.123,grip+.544)))
  if(!p.done&&now>=p.at){
    contact(ctx,p,check?.good)
    r.attack=null
    if(s.mode!=='play')return
  }
  if(t>=grip+.351&&!q.next){
    const start=q.start+grip+.351
    q.next=r.attack={start,from:1,mark:s.lane,at:start+2.487,wind:2.487,kind:'arrow',
      royal:true,radius:.7,flight:.428}
  }
  if(q.pull){
    q.draw=answer?.good?1:clamp((s.prompt?.holdTime??0)/fullDraw)
    if(answer&&!q.shoot&&!q.miss){
      if(answer.good){
        // The player has released. Keep the nock on the string through
        // the accelerating part of its travel before committing the shot.
        q.shoot=now+.113
        q.handoff=s.elapsed
        s.action={id:'pierce',target:r,start:now-.641,hit:.787,serial:++s.serial,
          broadhead:true,perfect:true,counter:true}
        s.releaseAt=q.shoot
      }else{
        q.miss=now
        q.next.at=now+q.next.flight
        launch(ctx,q.next)
      }
    }
  }
  if(q.shoot&&s.action&&!s.action.released&&now-q.shoot>=1/30-1e-5){
    s.stats.perfect++
    loose(ctx,s.action)
    q.arrow=s.shots[0]
  }
  if(q.miss){
    if(!q.next.done&&now>=q.next.at){
      contact(ctx,q.next,false)
      r.attack=null
      if(s.mode!=='play')return
    }
    if(now>=q.miss+1.262){
      s.challenge=null;s.action=null;s.ward=0;s.counter=0
      r.until=now+1.036;s.nextField=s.age+2.846
      s.targetUntil=now+1.8
      consume()
      return
    }
  }
  s.bow=.46+q.draw*.54
  if(q.arrow)hits(ctx)
}

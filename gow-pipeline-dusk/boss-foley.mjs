import {strokes} from './boss-moves.mjs'

// The live mix and frame-by-frame video export use the same sound cues.
export function foley(play,e){
  switch(e.type){
    case 'guard':play('guard',1.13,.67);break
    case 'guardHit':play('parry',.74,.76);break
    case 'parry':play('parry',1.04,1.17);play('strike',.78,.45,.011);break
    case 'dodge':play('roll',1.13,.95);break
    case 'step':play('roll',e.enemy?.71:.86,.14);break
    case 'glint':play(e.red?'windup':'guard',e.red?1.37:1.7,.64);break
    case 'wind':play('windup',e.id==='elephant'?.59:.87,.95);break
    case 'loose':
      play('swing',1.74,.62)
      play('guard',1.81,.86)
      if(e.id==='volley')play('windup',1.2,.98,.52)
      break
    case 'swing':{
      const m=strokes[e.id]
      play('swing',m.heavy?.82:1.26,.86,Math.max(0,e.hit-(m.heavy?.23:.16)))
      if(e.id==='burst')play('windup',1.28,.84)
      if(e.id==='finish')play('windup',.64,.96)
      break
    }
    case 'hurt':play('hit',.83);break
    case 'break':
      play('parry',.68,.85)
      play('hit',.6,.7,.063)
      play('guard',.82,.38,.26)
      play('guard',1.42,.29,.59)
      break
    case 'pad':play('hit',.53+.04*e.foot,.62*Math.exp(-((e.distance/5.4)**2)));break
    case 'slam':play('hit',.54,1.16);play('guard',.67,.95,.074);break
    case 'contact':
      if(e.id==='burst')play('parry',1.38,.44,.045)
      if(e.blocked)play('parry',.86,.78)
      else if(e.kind==='slash')play('strike',e.id==='return'?1.26:1.04,.95)
      else {play('strike',.82,.95);play('hit',.7,.72,.03)}
      break
    case 'won':play('hit',.62,.6,.77);play('roll',.64,.74,.81);break
  }
}

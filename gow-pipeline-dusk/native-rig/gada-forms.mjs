// The gada has three strokes: a wide swing, an overhead that ends in the
// soil, and the whirlwind bought with the Sun. Each one is slow, commits the
// whole body with both hands on the haft, and lands on everyone nearby.
import {scores} from './gada-scores.mjs'
const {max,min,PI,sin}=Math
const smooth=(x,a,b)=>{const u=max(0,min(1,(x-a)/(b-a)));return u*u*(3-2*u)}

// Clock times are seconds in the campaign. Everything on the authored clock
// comes from the score. `reach` is the spacing of the two roots at contact,
// `lift` and `land` the leading step, `splash` the area hit around the blow.
const form=(id,index,hit,link,end,reach,lift,land,splash)=>{
  const [miss,struck]=scores[index]
  const first=miss.passes?.[0]??miss.contact
  return {id,index,gada:true,clip:'0569',time:{hit,link,end},reach,lift,land,first,
    contact:miss.contact,end:miss.end,struck:struck.end,ground:miss.ground??0,
    passes:miss.passes??[],splash}
}
export const gadaForms={
  swing:form('swing',0,.58,1.02,1.42,1.50,.18,.386,{radius:1.35,weight:.35}),
  slam:form('slam',1,.78,1.30,1.66,1.63,.388,.697,{radius:2.35,weight:.55}),
  whirl:form('whirl',2,1.66,2.08,2.46,1.50,.22,.444,{radius:0,weight:.62}),
}
// Damage and pressure before the weapon's own multiplier. The costs keep
// repeated swings from winning a fight that asks for a guard or a dodge.
export const gadaPower={cut:64,cleave:110,burst:134}
export const gadaStrokes={
  cut:{label:'Gada swing',pressure:40,cost:24,heavy:false,endChain:true},
  cleave:{label:'Earth splitter',pressure:80,cost:34,heavy:true,endChain:true},
}
export const gadaMove=key=>key==='heavy'?'cleave':key==='light'?'cut':key
export function gadaForm(id){
  return id==='burst'?gadaForms.whirl:id==='cleave'?gadaForms.slam:id==='cut'?gadaForms.swing:null
}
export function gadaTiming(form,stroke,run){
  const {hit,link,end}=form.time
  return {form,from:null,reach:form.reach,run,
    stroke:{...stroke,hit:run+hit,link:run+link,end:run+end,speed:1,buffer:hit}}
}
// Campaign age to authored time. A tired swing stretches its own clock.
export function gadaFrame(a,age){
  const {run,stroke,form}=a,wind=stroke.hit-run,t=max(0,age-run)
  if(t<=wind)return form.contact*t/wind
  return form.contact+(form.end-form.contact)*min(1,(t-wind)/(stroke.end-stroke.hit))
}
// Age at which an authored event happens in this action.
export function gadaAge(a,time){
  const {run,stroke,form}=a
  return time<=form.contact?run+(stroke.hit-run)*time/form.contact:
    stroke.hit+(stroke.end-stroke.hit)*(time-form.contact)/(form.end-form.contact)
}
// Travel of the hips. The rear boot gathers, the lead boot steps, and all
// of the ground is covered before the head comes round.
export function gadaTravel(a,age,goal){
  const ran=min(goal,5.5*min(a.run,max(0,age)))
  const u=gadaFrame(a,age)/a.form.first
  return ran+(goal-min(goal,5.5*a.run))*(age>a.run?smooth(u,.08,.78):0)
}
// How far each boot has advanced along the ground, less the hips' travel.
export function gadaFeet(form,t,span,travel){
  const {first,lift,land,end}=form
  const gather=max(0,span-.24)
  const f=smooth(t,.05*first,min(lift+.02,.34*first))
  const settle=smooth(t,end-.62,end-.2)
  const rear=gather*f+(travel-gather*f)*settle
  const lead=span*smooth(t,lift,land)
  return {rear:rear-travel,lead:(lead-travel)*(1-settle),
    air:.11*sin(PI*f)*min(1,gather/.3)+.05*sin(PI*settle)*min(1,travel/.2),
    peel:.42*sin(PI*settle)*min(1,travel/.2)}
}

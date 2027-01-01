import {swordForm,swordTiming,sourceFrame} from './native-rig/sword-forms.mjs'
import {gadaTiming,gadaFrame} from './native-rig/gada-forms.mjs'
import {decode64} from './akasha/bytes.mjs'
import bank from './motion/boss-native.json' with {type:'json'}

// Times here are native 30 Hz source frames. The middle key is the instant
// the talwar (or the dhal in the ram) passes through the line of the target.
// The last column is the spacing of the two roots at the committed stroke.
export const swings = {
  cut:     ['0662', 4.5, 12.48, 22, 1.64],
  return:  ['0041', 19, 28.38, 39, 1.69],
  thrust:  ['0047', 15, 22.92, 34, 1.62],
  low:     ['0018',  0,  8.97, 15, 1.09],
  ram:     ['0051',  5, 14.74, 26, 1.38],
  rise:    ['0018', 48, 58.53, 68, 1.68],
  pursue:  ['0904', 22, 27.32, 37, 1.67],
  crush:   ['0017', 15, 28.50, 43, 1.63],
  cleave:  ['0035',  0, 16.26, 49, 1.76],
  riposte: ['0040', 37, 43.76, 52, 1.48],
  punish:  ['0723',  8, 18.92, 32, 1.53],
  flank:   ['0018', 97,112.52,132, 1.13],
  dash:    ['0899', 13, 20.58, 32, 1.49],
  burst:   ['0687',  1, 16.82, 32, 1.51],
  finish:  ['0035',  0, 16.25, 49, 1.78],
}

export function unpack(samples) {
  return new Float32Array(decode64(samples).buffer)
}
export {bank}
const paths = Object.fromEntries(Object.entries(bank).map(([id,c])=>[id,unpack(c.root)]))
const clamp=x=>Math.max(0,Math.min(1,x))
const mix=(x,y,u)=>x+(y-x)*clamp(u)

// Sample the original ZeroJoint keys linearly, as in the GLB. A difference of
// samples also removes the arbitrary initial offset of a partial clip.
function sample(path,frame,axis) {
  const f=Math.max(0,Math.min(path.length/2-1,frame))
  const i=Math.min(Math.floor(f),path.length/2-2)
  return mix(path[i*2+axis],path[i*2+2+axis],f-i)
}
export function rootStep(id,start,end) {
  const p=paths[id]
  return {x:sample(p,end,0)-sample(p,start,0),z:sample(p,end,1)-sample(p,start,1)}
}

export function strikeFrame(a,age) {
  if(a.form)return a.form.gada?gadaFrame(a,age):sourceFrame(a,age)
  const [,start,hit,end]=swings[a.id]
  const {stroke,run}=a
  if(age<=stroke.hit)return mix(start,hit,(age-run)/(stroke.hit-run))
  // Keep the fast steel crossing legible on either side of the hit pause.
  // Compress the longer release of the overhead strike after it clears.
  const u=clamp((age-stroke.hit)/(stroke.end-stroke.hit))
  const t=end-hit>22 ? u*(.47+.53*u) : u
  return mix(hit,end,t)
}

// Let the stumble run quickly, then slow to the original pace as the back
// hits the sand. Both render and simulation use this same clock.
export const fallFrame=age=>Math.min(129,Math.max(0,age<.64?age*63:40.32+(age-.64)*39))

// A stationary opening cut can be thrown off the back foot. Let the
// last fraction of a retreat carry through the plant instead of instantly
// reversing it into a lunge. Both fights still sweep the full blade.
export function backFoot(hero,yaw){
  const reverse=-hero.vx*Math.sin(yaw)-hero.vz*Math.cos(yaw)
  return Number.isFinite(reverse)&&reverse>.08?Math.min(3,reverse):0
}
export function retreatStep(speed,age,dt){
  return speed*(Math.exp(-9*Math.max(0,age-dt))-Math.exp(-9*age))/9
}
export function forwardWeight(speed=0){
  const x=clamp(speed/1.62)
  return 1-x*x*(3-2*x)
}

export function commit(id,stroke,gap,chase,reply,retreat=0,previous=undefined,age=0,heavy=null) {
  // An explicit previous action (or null at rest) selects sword timing.
  // The wheel, mace and paired takedowns have separate reach and clocks.
  const form=heavy??(previous!==undefined&&swordForm(id,gap,previous?.form))
  if(form){
    const approach=Math.min(chase?3.75:reply?2.12:1.74,Math.max(0,gap-form.reach))
    const run=gap>2.90?Math.max(0,approach-1.1)*forwardWeight(retreat)/5.5:0
    return {...(heavy?gadaTiming(form,stroke,run):swordTiming(form,stroke,previous,run,age)),clip:form.clip,measure:approach,distance:approach,retreat}
  }
  const [clip,start,hit,,reach]=swings[id]
  const distance=rootStep(clip,start,hit).z
  // A long counter starts with a real running stride. Reserve the attack's
  // own advance for its wind-up. Normal cuts can miss out of measure.
  const limit=chase?3.75:reply||id==='finish'?2.12:id==='burst'?1.74:1.09
  const approach=Math.max(0,Math.min(gap-reach,limit)-distance)
  const run=approach>.22?approach*forwardWeight(retreat)/5.5:0
  const m=run?{...stroke,hit:stroke.hit+run,link:stroke.link+run,end:stroke.end+run}:stroke
  // Light cuts plant at the original target. A committed heavy keeps its
  // authored momentum as a defender steps back, up to physical collision.
  const measure=Math.max(gap-reach,stroke.heavy?distance:0)
  return {stroke:m,clip,reach,run,measure,retreat}
}

export function stride(a,from,to) {
  if(a.form){
    // Scale only the floor travel to the committed distance. Keep the
    // complete upper-body and pelvis keys independent of target motion.
    const progress=t=>{
      const u=clamp(t/(a.stroke.hit*.91))
      return u*u*(3-2*u)
    }
    const length=a.distance??a.advance??0
    return {x:0,z:length*(progress(to)-progress(from))}
  }
  const step=rootStep(a.clip,strikeFrame(a,from),strikeFrame(a,to))
  if(a.run>0 && from<a.run) {
    const run=n=>Math.max(0,Math.min(n,a.run))*55
    const jog=rootStep('1199',run(from),run(to))
    step.z+=jog.z
  }
  return step
}

// Map an evade to the direction selected at takeoff. Use the whole authored
// acceleration curve at the shorter combat distance, including its slow plant.
export function evadePose(a,age) {
  const dir=a.yaw-a.facing,x=Math.sin(dir),z=Math.cos(dir)
  const clip=Math.abs(z)>.707 ? (z>0?'0758':'0760') : (x>0?'0761':'0763')
  const span=a.charge?.30:.405
  const axis=Math.abs(z)>.707?'z':'x'
  const travel=clamp(age/span)*12
  const frame=travel+clamp((age-span)/(.51-span))*5
  const u=rootStep(clip,0,travel)[axis]/rootStep(clip,0,12)[axis]
  const facing=axis==='z'?(z>0?0:Math.PI):x>0?Math.PI/2:-Math.PI/2
  const drift=Math.atan2(Math.sin(dir-facing),Math.cos(dir-facing))
  return {clip,frame,progress:u,drift}
}

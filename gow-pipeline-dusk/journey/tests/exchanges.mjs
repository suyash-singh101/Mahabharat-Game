// Check presentation and combat together, against the posed GLB joints.
import assert from 'node:assert/strict'
import {start,step,press,isolate,s,cast,camera,v} from './field.mjs'
import {piercedAt} from '../wounds.mjs'

function swordParry(pattern,hz){
 const p=isolate('vanguard',1,2.38,{pattern})
 s.nextAttack=0
 let sent=false
 for(let i=0;i<hz*3;i++){
   if(!sent&&p.attack&&p.attack.at-s.time<=.19){
     press('guard');sent=true
   }
   const hit=step(1/hz).find(e=>e.type==='parry'||e.type==='hurt'||e.type==='blocked')
   if(!hit)continue
   assert.equal(hit.type,'parry')
   assert.equal(hit.blades,pattern!==3,'A jab should meet the buckler')
   if(hit.blades){
     assert(hit.point.y>.88&&hit.gap<=.048,'Edge parry did not touch')
     assert(hit.lever>.12&&hit.lever<.81,'Caught the sword on a hilt or tip')
   }
   return
 }
 assert.fail('The incoming stroke missed its guard')
}

function volley(){
 const {arrows,impact,update}=cast.wear
 const {index,drawRange}=arrows.geometry
 start('vanguard')
 const pose={id:'splinter',age:0}
 let prev=0
 for(const [i,t] of piercedAt.entries()){
   pose.age=t-.001;update(pose)
   assert.equal(drawRange.count,prev)
   pose.age=t;update(pose)
   assert(drawRange.count>prev)
   // Compare the flight target to the actual skin at the centre of
   // the second ring, where the reed emerges from the breastplate.
   const root=index.getX(prev),at=v(),out=v(),point=v()
   impact(i,at,out)
   // The headless rig has no renderer to refresh the inverse bind.
   arrows.updateWorldMatrix(true,false);arrows.updateMatrixWorld(true)
   function centre(n){
     const sum=v()
     for(let j=root+n*9;j<root+(n+1)*9;j++)sum.add(arrows.getVertexPosition(j,point))
     return arrows.localToWorld(sum.multiplyScalar(1/9))
   }
   const surface=centre(1)
   assert(at.distanceTo(surface)<.001,'Arrow landed off the animated armour')
   assert(out.dot(centre(5).sub(surface).normalize())>.9999)
   prev=drawRange.count
 }
}

function finalPose(lens){
 const {arrows}=cast.wear
 const plate=cast.actor.model.getObjectByName('Hastinapura • chasing and plates')
 let last=0
 for(const id of ['gada','kalikeya','duel']){
   start(id)
   assert(arrows.visible&&arrows.geometry.drawRange.count>last,'Missing damage after '+id)
   last=arrows.geometry.drawRange.count
 }
 assert.equal(last,arrows.geometry.index.count)
 assert.equal(plate.material.userData.battleWear.value,1)
 lens.reset();lens.update(s,1/45,true)
 s.hp=0
 let low=Infinity
 for(let i=0;i<118;i++){
   step(1/45)
   lens.update(s,1/45)
   assert.equal(s.state,'lastEffort')
   assert.equal(s.stamina,0)
   const head=cast.face().clone()
   low=Math.min(low,head.y)
   const p=head.project(camera)
   assert(Math.abs(p.x)<.8&&Math.abs(p.y)<.8&&p.z<1,'Lost the last rise')
   assert(cast.mace.userData.gripError<.001)
 }
 assert(low<1.13&&cast.face().y>1.49,'The knee drop or final rise was lost')
 start('vanguard')
 assert(!arrows.visible&&arrows.geometry.drawRange.count===0)
 assert.equal(plate.material.userData.battleWear.value,0)
}

// Same input opportunities, starting charge and difficulty. The deliberate
// player reads the threat, breaks shields and leaves time to recover.
function exchange(id,style,hz=45,wallInterval=0){
 start(id,{charge:0})
 let next=0,prior=null
 const read=style==='read',begin=s.elapsed
 while(!s.clearAt&&s.mode==='play'&&s.elapsed-begin<40){
   const d=s.danger
   if(read&&d&&d!==prior&&d.at-s.time<.176&&d.at>s.time){
     press(d.red?'dodge':'guard')
     prior=d
   }else if((wallInterval?s.elapsed-begin:s.time)+1e-6>=next){
     const close=!s.foe?.entering||Math.hypot(s.hero.x-s.foe.x,s.hero.z-s.foe.z)<3.72
     const ready=(!d||d.at-s.time>.544)&&close&&s.stamina>17
     if(!read||ready||s.counter>s.time||s.canFinish||s.charge>=100){
       const heavy=s.stamina>=20&&(s.foe?.guard||s.chain%3===2)
       press(!read?style:s.canFinish?'finish':s.charge>=100?'burst':heavy?'heavy':'light')
       next=wallInterval?next+wallInterval:s.time+.121
     }
   }
   step(1/hz)
 }
 if(read)assert(s.clearAt&&s.hp>0,'Deliberate play failed in '+id)
 else assert.equal(s.mode,'loss',style+' defeated '+id+' on repeat')
}

// Both openings use the public input queue and the actual Vanguard GLBs.
// Winning the chariot exchange buys enough time for the advancing chain.
// With no head start, receive the thrust before using the close chain.
function swordExchange(advantage){
 start('vanguard',{time:69.21736,elapsed:81.01667,meters:834.9,lane:.621,charge:100,
   hero:{x:-.64,z:2.06,yaw:2.840367},heading:2.840367,advantage})
 const follow=new Set(),cuts=[],hits=[]
 let raised=false,parried=false,replied=false
 for(let i=0;i<760;i++){
   const a=s.action,d=s.danger
   if(advantage&&i===30)press('light')
   if(!raised&&d&&d.at-s.time<.137){press('guard');raised=true}
   if(parried&&!replied&&s.time-s.lastPerfect>=.236){press('heavy');replied=true}
   if(a?.stroke&&!follow.has(a)&&s.time-a.start>=a.link-.072){
     follow.add(a)
     if(a.id==='cut'||a.id==='return'||a.form?.shield)press('light')
   }
   for(const e of step(1/120,false)){
     if(e.type==='parry'){
       assert.equal(cast.player.pose.id,'0053')
       assert(Math.abs(cast.player.pose.frame-3.75)<.25)
       parried=true
     }
     if(e.type==='swing')cuts.push(s.action.form.clip)
     if(e.type==='contact'&&e.primary){
       assert(e.damage>0)
       hits.push(e.action)
     }
   }
   if(hits.length===4)break
 }
 assert(raised&&parried&&replied)
 assert.deepEqual(cuts,advantage?[5922,5379,5391,'0054']:['0054',5775,5766,5767])
 assert.deepEqual(hits,advantage?['cut','return','thrust','ram']:['ram','cut','return','thrust'])
}

export function checkExchanges(lens){
 swordExchange(true)
 swordExchange(false)
 for(const hz of [24,45,60,120])for(const pattern of [0,1,3])swordParry(pattern,hz)
 volley()
 finalPose(lens)
 for(const id of ['vanguard','chargeLane','rain','gada','kalikeya'])
   for(const style of ['light','heavy','read'])exchange(id,style)
 // A human keeps tapping through hit-stop. In particular a 210 ms
 // cadence used to let repeated overheads stagger both chariot guards.
 for(const hz of [30,45,60])exchange('gada','heavy',hz,.21)
 console.log('Blade and buckler intercepts, wounds, last rise and eighteen melee runs passed.')
}

// Frame numbers in the supplied takes. The hit is the centre of a sweep,
// never a damage event. Link at the authored transfer of weight. Without
// another input the current take plays its own follow-through.
const advance = [
  {clip:5922,hit:15,link:23,end:39,reach:1.59},
  {clip:5379,hit:15,link:23,end:37,reach:1.51},
  {clip:5391,hit:16,link:33,end:45,reach:1.42},
]
const close = [
  {clip:5775,hit:11,link:20,end:36,reach:1.48},
  {clip:5766,hit:11,link:17,end:29,reach:1.34},
  {clip:5767,hit:12,link:41,end:56,reach:1.44},
]
export const counter={clip:'0054',hit:21,link:31,end:66,reach:1.35,shield:true}
export const forms=[...advance,...close,counter]
export function swordForm(id,distance,last){
  if(id==='punish'||id==='riposte')return counter
  const index=id==='cut'?0:id==='return'?1:id==='thrust'||id==='low'?2:-1
  if(index<0)return null
  // Keep a combination in the same stance through recoil and target changes.
  const planted=index&&last&&!last.shield?close.includes(last):last?.shield||distance<2.38
  return (planted?close:advance)[index]
}
export function swordTiming(form,stroke,previous,run,age){
  const source=previous?.form
  // A late follow-up starts from the current recovery pose. Replaying the
  // authored overlap then would rewind the sword to the link key.
  const link=source&&!previous.stopped&&!run&&Math.abs(age-previous.stroke.link)<.037&&(
    advance.indexOf(form)>0&&advance.indexOf(form)===advance.indexOf(source)+1||
    close.indexOf(form)>0&&close.indexOf(form)===close.indexOf(source)+1)
  const rate=form.shield?30:close.includes(form)?29:28
  const hit=run+form.hit/rate
  return {form,from:link?source:null,reach:form.reach,run,
    stroke:{...stroke,hit,link:run+form.link/rate,end:run+form.end/rate,
      speed:1,buffer:hit-run,motion:form.shield?'ram':stroke.motion}}
}
export function sourceFrame(a,age){
  const {run,stroke,form}=a
  return Math.max(0,(age-run)*form.hit/(stroke.hit-run))
}

// Lift on the button press. Meet the incoming point on the outward sweep
// even if the player pressed early, then let the full deflection play.
// An ordinary held block settles into the locomotion guard instead.
export function parryFrame(age,lead,deflected){
  const meet=Math.max(.048,Math.min(.28,lead??.125))
  // Ease into the contact key. A linear sweep moves the shield sideways
  // faster than the spear grip can follow on the last two simulation ticks.
  if(age<=meet){
    const u=age/meet
    return 3.75*(u+.69*u*u*(1-u))
  }
  const dt=age-meet
  return 3.75+(deflected?30*dt*(.4+.6*Math.min(1,dt/.066)):0)
}

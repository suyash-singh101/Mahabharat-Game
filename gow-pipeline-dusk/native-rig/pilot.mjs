// Real button presses for the full fight. Each entry is a separate tap.
// The scene and the player both run at the viewer's fixed 60 Hz capture rate.
export const replayInputs=[[50,"j"],[82,"j"],[127,"l"],[262,"k"],[282,"j"],[321,"j"],[376,"j"],[518," "],[550,"l"],[716,"k"],[741,"l"],[783,"j"]]
export function pilot(keys){
 const g=window.__GOW__
 function tap(key){
  for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}))
 }
 tap('b');tap('4')
 g.bossFrame(0)
 let i=0,done=0
 const schedule=new Map(keys)
 window.fightStep=()=>{
  const s=g.boss()
  if(s.index!==3)throw Error('Wrong encounter '+JSON.stringify(s))
  if((s.state==='won'||s.state==='lost')&&++done>100)return null
  if(i>keys.at(-1)[0]+320)throw Error('Fight did not resolve')
  const input=schedule.get(i++)
  if(input)tap(input)
  return {events:g.bossFrame(1/60),s:g.boss(),input}
 }
}

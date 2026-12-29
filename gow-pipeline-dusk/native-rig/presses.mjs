// Baseline and current viewer receive these exact keydowns, in display frames.
export const examples=[
 {name:'Single light',frames:273,presses:[[24,'j']]},
 {name:'Single heavy',frames:144,presses:[[24,'l']]},
 {name:'Three lights',frames:174,presses:[[24,'j'],[48,'j'],[72,'j']]},
 {name:'Heavy finish',frames:186,presses:[[24,'j'],[48,'j'],[72,'l']]}
]

export const heavyExamples=[
 {name:'Heavy cleave',frames:150,presses:[[24,'l']]},
 {name:'Two heavies',frames:198,presses:[[24,'l'],[60,'l']]}
]

export function compareInputs(examples){
 const g=window.__GOW__
 function tap(key){
   for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}))
 }
 let t=0,take=0
 window.fightStep=()=>{
   if(take===examples.length)return null
   const {frames,presses}=examples[take]
   if(!t){
     if(take)tap('b')
     tap('b');tap('4')
     g.bossFrame(0)
     if(g.boss().index!==3||g.boss().life!==348)throw Error('Vanguard round not reset')
   }
   const input=presses.find(([i])=>i===t)?.[1]
   if(input)tap(input)
   const events=g.bossFrame(1/60)
   if(++t===frames){t=0;take++}
   return {events,input,s:g.boss()}
 }
}

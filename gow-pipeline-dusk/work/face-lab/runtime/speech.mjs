import {articulation} from '../../../../cinema/dialogue.mjs'
import {clamp,arc,ease,mix,bell} from './math.mjs'

// The original performance is in the full opening's edited-mix timebase.
// Keep its phonetic spacing. Anchors below are seconds into the separate
// 22.05 kHz Hindi take, not phonemes inferred from the English subtitles.
const offset=49.55391666666666
export const resolveClosures=[
  [.357,.472], // मेरे
  [.785,.855], // पीछे
  [2.136,2.218], // मैं
  [2.375,2.484], // मार्ग
  [2.782,2.839], // बनाता
]
const sealAt=(t,marks)=>marks.reduce((v,[a,b])=>Math.max(v,arc(t,a-.052,a,b,b+.047)),0)

export function resolve(t){
 const a=articulation('Abhimanyu',offset+t)
 const contact=Math.max(a.press,sealAt(t,resolveClosures))
 const key=1-ease(contact,.32,.92)
 // Keep the jaw travelling through /m/ while the lips briefly meet. The
 // second vowel opens into the longer space after the first sentence.
 const stress=.092*bell(t-1.448,.163)+.058*bell(t-2.565,.148)
 const pause=arc(t,1.768,1.872,2.056,2.154)
 const open=(a.open+stress)*key
 const jaw=clamp((.092+.37*a.jaw+.342*open+.058*pause)*(1-.728*contact))
 const round=clamp((a.round+.294*bell(t-.065,.049))*(1-.64*contact))
 return {jaw,open,round,tongue:a.tongue,tuck:a.tuck,teeth:a.teeth,
   spread:clamp(7.15*(a.width-1)),contact,pause,back:bell(t-2.753,.041)+bell(t-1.247,.05)}
}

// For the lines without recordings in story.mjs, these are silent staging
// tracks. A contact has two knots, so the hold survives a 24 Hz exposure.
// Never mouth an off-screen voiceover on whoever happens to be on screen.
const silent={
 'Sumitra. No one answered.':[
   '0 _ .12 S .24 U .34 M .44 M .52 I .58 T .68 R .79 A 1.02 _',
   '1.47 _ 1.60 N 1.77 O 1.94 W 2.08 a 2.19 N 2.43 A 2.56 N 2.72 S 2.96 E 3.16 D 3.31 _'],
 'Sumitra!':['0 _ .071 S .147 U .21 M .303 M .39 I .46 T .6 R .71 A 1.02 A 1.32 a 1.62 _'],
 'Come on, then. Bring them all.':[
   '0 _ .072 K .167 a .261 M .346 M .425 O .549 N .72 T .85 E .969 N 1.107 _',
   '1.42 _ 1.49 M 1.563 M 1.609 R 1.707 I 1.801 N 1.933 T 2.03 a 2.14 M 2.215 M 2.51 A 2.657 L 2.817 _'],
 'The ford is clear! Sound the conch again.':[
   '0 _ .063 T .129 a .224 F .337 O .444 R .541 D .629 I .722 S .84 K .95 L 1.061 I 1.194 R 1.267 _',
   '1.426 S 1.593 A 1.724 U 1.826 N 1.891 D 1.968 T 2.033 a 2.102 K 2.213 O 2.304 N 2.398 S 2.514 a 2.626 K 2.79 E 2.91 N 3.067 _'],
 'The white crest. Duryodhana’s son.':[
   '0 _ .105 T .19 a .34 W .463 A .557 I .661 T .788 K .87 R 1.023 E 1.135 S 1.261 T 1.41 _',
   '1.79 _ 1.93 D 2.02 U 2.16 R 2.265 I 2.42 O 2.607 D 2.712 a 2.809 N 2.936 a 3.127 S 3.34 a 3.487 N 3.6 _'],
 'My son! Close the ranks. All of you!':[
   '0 _ .05 M .142 M .287 A .42 I .532 S .691 A .932 N 1.156 _',
   '1.503 K 1.568 L 1.661 O 1.785 S 1.896 T 2.013 a 2.12 R 2.263 A 2.457 N 2.565 K 2.68 S 2.781 _',
   '2.93 A 3.046 L 3.189 a 3.301 F 3.39 I 3.632 U 3.823 _'],
 'While he holds that bow, none of us can touch him.':[
   '0 _ .097 W .202 A .295 L .39 I .51 H .63 O .742 L .843 D .919 S .99 T 1.086 a 1.163 T 1.231 M 1.315 M 1.447 O 1.646 _',
   '1.75 N 1.816 a 1.946 N 2.015 a 2.067 F 2.162 a 2.217 S 2.278 K 2.368 a 2.444 N 2.513 T 2.638 a 2.726 S 2.832 H 2.942 I 3.003 M 3.089 M 3.19 _'],
 'Karna. The bow.':['0 _ .12 K .24 A .397 R .521 N .617 a .752 _ 1.059 _ 1.179 T 1.301 a 1.45 M 1.547 M 1.718 O 1.906 U 2.033 _'],
}
// Corresponding to jaw aperture, funnel, spread, teeth, tongue, closure,
// labiodental contact and tongue retraction. No synthetic speech is played.
const shapes={
  _:[.052],A:[1,0,.09,.29],a:[.593,0,.08,.33],I:[.257,0,.82,.81],E:[.482,0,.62,.63],
  M:[.012,0,0,0,0,1],F:[.139,0,0,.88,0,0,.89],K:[.27,.05,0,.24,0,0,0,.84],
  T:[.158,0,.14,.71,.89],N:[.157,0,.12,.52,.75],R:[.29,.226,0,.23,.55],
  S:[.15,.028,.41,.96,.24],D:[.143,0,.12,.64,.86],L:[.296,0,.077,.48,.92],
  W:[.224,.86],O:[.58,.823,0,.15],U:[.267,1],H:[.417,0,0,.27]
}
const tracks=new Map(Object.entries(silent).map(([line,parts])=>{
 const words=parts.join(' ').split(/\s+/)
 const out=[]
 for(let i=0;i<words.length;i+=2)out.push([Number(words[i]),shapes[words[i+1]]])
 return [line,out]
}))
function phoneme(track,t,i){
 let k=0
 while(k<track.length-1&&t>track[k+1][0])k++
 const [a,v]=track[k]
 if(k===track.length-1)return v[i]||0
 const [b,w]=track[k+1]
 return mix(v[i]||0,w[i]||0,ease(t,a,b))
}
function poseTrack(track,t){
 const q=(i,l=0)=>phoneme(track,t+.023+l,i)
 const jaw=.41*q(0,-.047)+.39*q(0)+.20*q(0,.045)
 const contact=q(5)
 return {jaw:.076+.792*jaw,open:q(0),round:.19*q(1,-.039)+.51*q(1)+.30*q(1,.053),
   spread:q(2),teeth:q(3),tongue:q(4),contact,tuck:q(6),back:q(7)}
}
export function lineTime(line,s){
 // The event can be delayed or removed. Its lifetime wins over a scene clock.
 return Number.isFinite(line.until)?s.time-(line.until-line.duration):s.age-line.at
}
export function speak(p,s,role,sampler){
 const line=s.line
 if(!line||line.speaker!==role)return false
 const t=lineTime(line,s)
 if(t<0||t>line.duration)return false
 const take=line.voice==='resolve'
 const track=tracks.get(line.text)
 const sample=sampler?.(line,t,s)
 const a=sample??(take?resolve(t):track?poseTrack(track,t):null)
 if(!a)return false
 const shout=/!/.test(line.text)&&role!=='Sumitra'
 const contact=a.contact||0,loose=1-contact
 const gain=shout?1.1:role==='Sumitra'?.94:1
 const w=arc(t,-.008,.055,line.duration-.16,line.duration)
 // Blending is done in action space once. The seal can win over a breath,
 // an held guard or a jaw opening without freezing the upper face.
 const q={
   jaw:clamp(gain*a.jaw),press:.46*contact,seal:contact*.71,spread:a.spread*loose,
   round:.914*a.round,rollIn:.18*contact,liftLip:(.487*a.teeth+.097*a.open)*loose,
   dropLip:.37*a.open*loose,tuck:.927*a.tuck,tongue:a.tongue,tongueBack:a.back||0,
   forward:.53*a.round,jawSide:.057*Math.sin(t*6.12)+.028*a.open,
   exhale:.17*a.round+.14*contact,chin:.147*contact+.19*(a.pause||0),
   downL:(p.downL||0)*.37,downR:(p.downR||0)*.37,
 }
 for(const [k,v] of Object.entries(q))p[k]=mix(p[k]||0,v,w)
 p.speaking=w;p.contact=contact*w
 return true
}

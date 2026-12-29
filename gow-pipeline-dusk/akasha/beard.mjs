// Comb direction, length, curl and salt differ by rank. Roots follow the
// mouth, cheeks and jaw even when a man shouts, winces or closes his eyes.
import {MathUtils} from 'three'
import {filaments} from './filaments.mjs'
import {follicles} from './surface.mjs'
import {veterans} from './mould.mjs'
const {smoothstep}=MathUtils
const {abs,sin,cos,sqrt,max,PI}=Math
export function beard(face,socket,resources,id){
 const style=veterans[id][10],leader=style===3,full=style===2
 const {strand,finish}=filaments('Dressed beard',[.018,.0109,.008],[.116,.076,.046],face,true)
 const sample=follicles(face)
 let seed=211013+7907*id
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const vary=()=>random()-.5
 const scatter=()=>vary()+vary()+vary()
 const gray=[.022,.183,.089,.064,.123,.003,.031,.287,.107,.016,.217][id]
 const hue=(chance=1)=>random()<gray*chance?1.13+random()*.71:random()*.93
 const at=(x,y)=>sample(.001*x,1.65571-.001*y,.02)
 // Centre parting, a broad bridge of hair beneath the nose, and the
 // distinctive curves of the two wings. Tips rise on the spear captain.
 const count=style?(leader?1060:763):353
 for(const side of [-1,1])for(let i=0;i<count;i++){
  const t=random(),u=random()
  const x=-.93+t*22.9+.79*scatter()
  const y=43.38+5.43*t*t+u*(8.71+3.7*t)-1.07*t+1.25*scatter()
  const root=at(side*x,y)
  if(!root)continue
  const curve=[],phase=random()*PI*2
  const a=(.67+.41*random())*(style?1:.68)
  const sweep=(leader?28:full?15:12)*a*(.24+1.18*t)
  const drop=(8.35+11.1*t+4.3*scatter())*a
  const fly=(1+2.7*random())*(.52+.62*t)
  const cross=sin(phase+t*7.)*1.43
  for(let k=0;k<=9;k++){
   const s=k/9,p=root.p.clone(),roll=sin(s*PI*.9)
   const straggle=s*sin(phase+4.*s)*fly
   p.x+=side*.001*(s*sweep+cross*roll+straggle)
   p.y-=.001*(s*(drop+roll*2.5)+(leader?-21.:full?-2.5:1.75)*t*s**3+.68*straggle)
   p.z+=.001*(-.32+roll*(3.72+2.44*(1-u))+cross*s+3.1*s-s*s*t*(leader?13.:5.2))
   curve.push(p)
  }
  strand(curve,.00014*(1.+.55*random()),.92,hue(.59),(_,k)=>root.morph[k])
 }
 // Stubble, jaw, cheeks and chin. Density tapers towards the cheek bone.
 const coverage=style?13381:4010
 for(let i=0;i<coverage;i++){
  const side=random()>.5?1:-1
  const x=72*random(),y=14+93*random()
  const lower=smoothstep(y,56.,96.),point=1-smoothstep(x,4.,39.)
  const threshold=78.-max(0.,x-17.)*(full?1.12:1.02)+5.3*sin(x*.088)-4.67*point
  const mask=y-threshold+scatter()*5.
  if(mask<0||y<74.6&&x<21.||y<71.&&x<24.5||y<54.&&x<32.)continue
  const root=at(side*x,y)
  if(!root)continue
  const strength=.29+.71*smoothstep(mask,0,12)
  const length=(.68+.59*random())*strength*(style===0?1.64:style===1?5.94+7.48*lower:
    full?14.+12.*lower+16.*point:4.+9.*lower+5.*point)
  const kink=(.018+.11*random())*length
  const wave=5.66+random()*6.13
  const phase=random()*PI*2
  const outward=.19+.38*random()
  const rake=(full?.25:.11)*side*smoothstep(x,11,55)
  const bend=scatter()*.23-rake
  const n=full?8:style===0?3:5
  const curve=[]
  for(let k=0;k<=n;k++){
   const u=k/n,p=root.p.clone(),swirl=u*wave+phase,s=sin(PI*u*.76)
   p.addScaledVector(root.normal,.001*(-.29+outward*s*length+u*kink*sin(swirl)))
   p.y-=.001*(length*u+.45*kink*u*cos(swirl))
   p.x+=.001*(bend*length*u+u*kink*cos(swirl))
   p.z+=.001*length*u*(.08+.11*point)
   curve.push(p)
  }
  strand(curve,(style?.000214:.000122)*(.7+.72*random()),.93,hue(1.+.75*point),(_,k)=>root.morph[k])
 }
 const whiskers=finish()
 whiskers.userData.portraitPiece='beard'
 socket.add(whiskers);resources.remember(whiskers.material)
}

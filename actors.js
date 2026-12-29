import {portrait,lock} from './portraits.js'
import {paint} from './pigment.js'
import * as T from 'three'
import envelope from './speech.json'
const {sin,cos,PI}=Math,V=T.Vector3
const sphere=new T.SphereGeometry(1,24,16), cylinder=new T.CylinderGeometry(1,1,1,20)
const night=0x21182b,brass=0xca8133,cream=0xe4ac5d,red=0xc43320
const colors=new Map()
function solid(p,geo,color,x,y,z,w,h,d=w){
 if(!colors.has(color))colors.set(color,paint(color))
 const m=new T.Mesh(geo,colors.get(color));p.add(m);m.position.set(x,y,z);m.scale.set(w,h,d);return m
}
function oval(p,...args){return solid(p,sphere,...args)}
function pipe(p,color,r,...points){
 return solid(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>new V(...a))),20,r,7),color,0,0,0,1,1)
}
function profile(p,rows,color,z){
 const geo=new T.LatheGeometry(rows.map(([x,y])=>new T.Vector2(x,y)),32)
 return solid(p,geo,color,0,0,0,1,1,z)
}
const up=new V(0,1,0)
function limb(root,color,width){
 const joint=oval(root,color,0,0,0,width,width,width)
 const shaft=profile(root,[[.83,-.5],[1,-.37],[1.12,-.15],[1.06,.075],[.91,.34],[.83,.5]],color,1)
 shaft.scale.x=shaft.scale.z=width
 return (a,b)=>{
  const vec=b.clone().sub(a)
  joint.position.copy(a)
  shaft.position.lerpVectors(a,b,.5)
  shaft.scale.y=vec.length()
  shaft.quaternion.setFromUnitVectors(up,vec.normalize())
  return shaft
 }
}
// Closed bronze helm for the soldiers guarding each successive ring.
function helmet(head,oval,profile,solid){
 oval(head,night,0,0,0,.264,.339,.256)
 profile(head,[[.29,.025],[.308,.054],[.28,.078],[.251,.222],[.11,.34],[0,.451]],brass,1)
 for(let i=-4;i<=4;i++){
  const a=i*.26
  oval(head,cream,.281*sin(a),.141,.281*cos(a),.016,.026,.018)
 }
 for(const side of [-1,1]){
  oval(head,0xffc864,side*.106,-.028,.243,.062,.009,.015).rotation.z=side*.18
  oval(head,brass,side*.226,-.139,.105,.068,.207,.125).rotation.y=side*.5
 }
 oval(head,cream,0,-.022,.257,.038,.147,.04)
 oval(head,0x8b4426,0,-.207,.179,.18,.134,.066)
 for(let i=-2;i<3;i++)oval(head,night,i*.044,-.202,.242-.006*i*i,.007,.064,.007)
 lock(head,red,.081,[[0,.376,.01],[0,.5,-.052],[0,.456,-.224],[0,.311,-.335]])
 return ()=>{}
}
export function actor({group},scene,id){
 const king=id==='Dhritarashtra',sage=id==='Sanjaya',boy=id==='Abhimanyu',strong=id==='Bhima',guard=id==='Guardian'
 const skin=king?0xc27650:sage?0x9b5139:boy?0xba603e:0x9e4d30
 const cloth=king?red:sage?0x36416b:boy?0x1d3055:0x652337
 const root=group(scene),waist=group(root,0,1,0),chest=group(waist),neck=group(chest,0,.69,0),head=group(neck,0,.26,0)
 const breadth=strong?.51:.39
 profile(chest,[[.24,-.08],[.29,.1],[breadth+.04,.47],[breadth,.56],[.13,.67],[0,.68]],strong?skin:cloth,.66)
 solid(chest,cylinder,skin,0,.69,0,.146,.3)
 if(!king)profile(waist,[[.4,-.66],[.34,-.18],[.29,.08],[0,.1]],cloth,.87)
 for(const y of (king?[.04,.1]:[-.57,.04,.1]))solid(waist,cylinder,brass,0,y,0,y<0?.397:.305,.03).scale.z*=y<0?.87:.72
 if(king)for(let i=0;i<17;i++){
  const a=i*PI/16
  oval(chest,i%2?brass:cream,.265*cos(a),.59-.27*sin(a),.2+.082*sin(a),.028,.031)
 }
 // The drape wraps around the shoulder with offset raised seams.
 if(!boy){
  const facing=strong?-1:1
  const fabric=king?0xd43918:sage?0x343456:0x622732
  for(let i=0;i<7;i++){
   const a=i*.032
   const color=i===5?(king?cream:sage?0xb79989:0xa24d38):i%3?fabric:cloth
   lock(chest,color,.072,[
    [facing*(breadth-.20+a),.46,-.215],[facing*(breadth-.227+a),.617,-.036],
    [facing*(breadth-.267+a),.538,.191],[facing*(-.105+a),.325-a,strong?.376:.299],
    [facing*(-.266+a),.113-a*.52,strong?.25:.17],[-facing*.251,.04,-.056]
   ])
  }
  if(strong){
   for(let i=0;i<5;i++){
    const a=i*.03
    lock(chest,i===4?0xae553c:i%2?0x712438:0x561b30,.073,[
     [-.2-a,.44,-.294],[-.235-a,.62,-.166],[-.212-a,.66,.039],
     [-.182-a,.578,.234],[-.016-a,.36,.361],[.281-a,.19,.246],[.342-a,.031,.086]
    ])
   }
  }
  if(sage||king){
   for(let i=0;i<7;i++){
    const y=.61-i*.058
    lock(chest,i===2?(sage?0xa39a89:cream):cloth,.076,[[-.427,y-.054,-.057],[-.274,y,-.231],[.05,y-.091,-.309],[.285,y-.148,-.209],[.46,y-.213,-.082]])
   }
  }
  if(sage||king)for(const s of [-1,1]){
   oval(chest,cloth,s*.358,.474,-.015,.202,.17,.231)
   lock(chest,cloth,.135,[[s*.168,.51,.063],[s*.38,.558,.029],[s*.48,.411,-.012],[s*.502,.232,-.016]])
  }
 }

 const expression=guard?helmet(head,oval,profile,solid):portrait(head,id,oval)
 if(king){
  // A single pleated robe runs over the king's knees and pools at his feet.
  const robe=new T.PlaneGeometry(1,1,56,28)
  const folds=robe.attributes.position
  const line=new T.CatmullRomCurve3([[0,1.1,.16],[0,1.142,.48],[0,1.052,.738],[0,.816,.808],[0,.38,.85],[0,.262,.93]].map(v=>new V(...v)))
  for(let i=0;i<folds.count;i++){
   const u=i%57/28-1,v=Math.floor(i/57)/28
   const point=line.getPointAt(v)
   const pleat=.029*sin(u*13+v*2)+.014*cos(u*22-v*4)
   folds.setXYZ(i,u*(.408+.066*v)-v*.045,point.y+(1-v)*pleat+.071*u*u*v,point.z+pleat-.127*u**6)
  }
  robe.computeVertexNormals()
  solid(root,robe,0xb12317,0,0,0,1,1)
  const piping=[]
  for(let i=0;i<29;i+=2)piping.push(new V().fromBufferAttribute(folds,57*i+51).toArray())
  pipe(root,cream,.023,...piping)
  profile(head,[[.263,.155],[.27,.205],[.245,.226],[.267,.29],[.239,.336],[.21,.35],[.167,.39],[.11,.409],[.05,.436],[0,.463]],brass,1)
  for(const [y,r] of [[.174,.268],[.213,.257],[.303,.263],[.355,.203]]){
   solid(head,new T.TorusGeometry(r,.008,6,40),cream,0,y,0,1,1).rotation.x=PI/2
  }
  for(let i=0;i<20;i++){
   const a=i*PI/10
   const gem=oval(head,0xdf9e49,.257*sin(a),.257,.257*cos(a),.03,.044,.014)
   gem.rotation.y=a
  }
  oval(head,cream,0,.266,.266,.053,.078,.031)
  oval(head,red,0,.266,.288,.035,.055,.023)
  oval(head,brass,0,.463,0,.045,.055)
 }
 if(boy){
  const quiver=group(chest,.257,.37,-.246)
  quiver.rotation.z=-.44
  solid(quiver,cylinder,0x572823,0,0,0,.111,.833)
  for(const h of [.33,.41])solid(quiver,cylinder,cream,0,h,0,.114,.022)
  for(let i=0;i<5;i++){
   const shaft=group(quiver,.037*(i-2),0,(i%2)*.03)
   shaft.rotation.z=.025*(2-i)
   shaft.position.y=.048*sin(i*4.31)
   solid(shaft,cylinder,0x593931,0,.53,0,.01,.68)
   for(const side of [-1,1])oval(shaft,0xffdfa5,side*.014,.792,0,.016,.095,.009).rotation.z=-side*.11
  }
 }
 const arms=[],legs=[]
 for(const sign of [-1,1]){
  const shoulder=new V(sign*breadth,.515,0)
  const upper=limb(chest,skin,strong?.151:.104),lower=limb(chest,skin,strong?.107:.086)
  const cuff=group(chest)
  const band=strong?.122:.098
  solid(cuff,cylinder,brass,0,0,0,band,.111)
  for(const h of [-.061,-.04,.04,.061])solid(cuff,cylinder,cream,0,h,0,band+.004,.009)
  const armlet=group(chest)
  if(strong){
   solid(armlet,cylinder,brass,0,0,0,.174,.09)
   for(const h of [-.043,.043])solid(armlet,cylinder,cream,0,h,0,.178,.011)
   oval(armlet,cream,0,0,.173,.045,.044,.019)
  }
  if(boy||guard){
   const armour=group(chest,sign*.404,.56,0)
   armour.rotation.z=-sign*.26
   for(let i=0;i<3;i++){
    const y=.038-i*.074,rad=.184+.018*i
    const plate=profile(armour,[[rad,-.068],[rad,-.042],[rad*.89,.017],[rad*.59,.063],[0,.074]],i?0xae682b:brass,1.1)
    plate.position.set(sign*i*.021,y,0)
    const hem=profile(armour,[[rad+.002,-.069],[rad+.003,-.052],[rad,-.048]],cream,1.1)
    hem.position.copy(plate.position)
    for(let j=0;j<3;j++)oval(armour,0x8b4b22,sign*i*.021+(j-1)*.075,y-.021,rad*1.034-Math.abs(j-1)*.015,.009,.01)
   }
  }
  const hand=group(chest)
  oval(hand,skin,0,0,0,.078,.099,.059)
  if(strong)hand.scale.set(1.2,1.35,1.1)
  for(let j=0;j<4;j++)oval(hand,skin,(j-1.5)*.033,.077,.012,.02,.067-.009*Math.abs(j-1),.024)
  oval(hand,skin,-sign*.06,.019,.042,.026,.059,.03).rotation.z=.35*sign
  arms.push({hand,reach(target,bend,roll=0){
   const dir=target.clone().sub(shoulder),distance=Math.min(.821,dir.length())
   dir.normalize()
   const end=shoulder.clone().addScaledVector(dir,distance)
   const elbow=shoulder.clone().lerp(end,.5).addScaledVector(bend.addScaledVector(dir,-bend.dot(dir)).normalize(),Math.sqrt(.411**2-distance**2/4))
   const armBone=upper(shoulder,elbow)
   armlet.quaternion.copy(armBone.quaternion)
   armlet.position.lerpVectors(shoulder,elbow,.39)
   cuff.quaternion.copy(lower(elbow,end).quaternion)
   cuff.position.lerpVectors(elbow,end,strong?.599:.724)
   hand.position.copy(end);hand.rotation.z=roll
  }})
  if(king){
   oval(root,cloth,.213*sign,.916,.252,.214,.196,.478)
   solid(root,cylinder,0xeab477,.223*sign,.598,.617,.155,.578)
   oval(root,0x54212c,.23*sign,.3,.737,.136,.094,.241)
   continue
  }
  const leg=group(root,.17*sign,.92,0)
  oval(leg,cloth,0,-.25,0,.16,.32,.19)
  solid(leg,cylinder,skin,0,-.669,0,.096,.46)
  oval(leg,night,0,-.86,.051,.12,.08,.19)
  legs.push(leg)
 }
 const bow=group(arms[1].hand)
 bow.visible=boy
 if(boy){
  pipe(bow,0x6d381b,.027,[0,-.99,-.286],[0,-.53,-.008],[0,0,.046],[0,.53,-.008],[0,.99,-.286])
  solid(bow,cylinder,0xbc834c,0,0,.046,.038,.29)
  for(let j=-5;j<=5;j++)solid(bow,cylinder,j%2?brass:cream,0,j*.026,.046,.039,.011)
  for(const sign of [-1,1]){
   solid(bow,cylinder,cream,0,sign*.44,.012,.031,.052).rotation.x=-sign*.246
   oval(bow,cream,0,sign*.99,-.286,.035,.047,.038)
  }
  
 }
 const silk=new T.PlaneGeometry(1,1,48,5),points=silk.attributes.position
 if(boy){
  const weave=paint(0xff7a19)
  chest.add(new T.Mesh(silk,weave))
  oval(chest,0xf36312,.126,.588,-.14,.143,.062,.144)
  for(let i=0;i<4;i++)lock(chest,i%2?0x28335a:0x202444,.044,[
   [-.28,.547,-.093],[-.215,.615,.087],[.019,.502-i*.03,.282],[.29,.341-i*.04,.182],[.337,.246,-.12]
  ])
 }
 function pose(t,cue){
  const k=Math.floor(t*25),amp=cue?.role===id?(envelope[k]+envelope[k+1])*.005:0
  const breath=sin(t*2.55)*.012
  chest.rotation.x=breath
  neck.rotation.set(.04+.04*sin(t*1.74)+amp*.058,.064*sin(t*1.24),.038*sin(t*1.75))
  expression(t,amp)
  for(let i=0;i<2;i++){
   const sign=i*2-1
   arms[i].reach(new V(sign*(breadth+.1),-.19,.245),new V(sign,-1,-1))
  }
  if(boy){
   for(let i=0;i<points.count;i++){
    const a=i%49/48,b=Math.floor(i/49)/5
    points.setXYZ(i,.091+a*(1.52+.14*sin(t*4-a*6))-.124*a*b,.65-.232*b+.351*a+a*.208*sin(t*4-a*7+b*.61),-.236-a*1.072+.116*sin(t*5-a*10+b*.78)+.044*sin(b*8+a*4))
   }
   points.needsUpdate=true;silk.computeVertexNormals()
  }
 }
 return {root,arms,legs,chest,neck,pose,bow,silk}
}

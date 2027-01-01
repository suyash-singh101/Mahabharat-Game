import * as T from 'three'
import {Forge,frame,metals as m} from './champions-forge.mjs'
import {pigment,lames,crest,etchCrown,shoulder} from './akasha/wardrobe.mjs'
import {fittedHelm} from './akasha/helm.mjs'
import {sang} from './akasha/sang.mjs'
import {dhal} from './champions-dhal.mjs'

const {sin,cos,abs}=Math

export function dressEnemy(name,scene,rank=-1){
 if(!/^(Spearman|Archer)-/.test(name))return {setBoss(){},setBroken(){},update(){}}
 const body=scene.getObjectByProperty('isSkinnedMesh',true)
 const bow=name.startsWith('Archer'),heavy=name.endsWith('B')
 const kit=new Forge(body)
 kit.tracked=rank>=0
 if(!bow)pigment(kit,rank<0?(heavy?1:0):rank)
 if(!kit.tracked)tailor(kit,heavy,bow)
 let cover,lance
 if(bow){
  archer(kit,heavy)
  if(!heavy)royalArcher(kit)
 }
 else {
  cover=dhal(kit,body,heavy)
  lames(kit,heavy)
  crown(kit,heavy,body.userData.fittedHelmet)
  const tip=new Forge(body)
  pigment(tip,kit.rank)
  const pole=scene.getObjectByName('LanceGrip')
  sang(tip,pole)
  lance=tip.attach(pole,body,'Forged pike',false)
 }
 const suit=kit.attach(body.parent,body,'Kaurava regalia')
 let elite=false
 function setBroken(on){
  const damage=!!on&&elite&&!heavy
  suit.set(elite,damage)
  lance?.set(elite,false)
  if(cover)cover.geo.setDrawRange(0,elite?cover.hardwareCount:cover.fullCount)
 }
 function setBoss(on){elite=!!on;setBroken(false)}
 setBoss(false)
 return {setBoss,setBroken,fragments:cover?.fragments,update(time){suit.update(time);lance?.update(time)}}
}

function archer(g,alt){
 // Kalgi anchored on the turban brooch and individual feather vanes.
 const yaw=alt?.41:.24
 g.bind('Head',(x,y,z)=>[x*cos(yaw)+z*sin(yaw),y+.035*x,z*cos(yaw)-x*sin(yaw)+12])
 for(const s of [-1,0,1]){
  g.tube([[8,1646,125,4],[s*15,1710,134,13,8],[s*27,1780,107,20,8,alt?m.silk:m.teal,1,3],[s*40,1835-abs(s)*18,63,1,1,m.ivory,1,7]],m.gold)
 }
 g.bind('Chest')
 for(let i=0;i<8;i++){
  const a=2.399*i,x=cos(a),z=sin(a),y=1610+24*sin(15*i)
  const p=t=>[-188+43*x+t*(-131+20*x),1409+t*(y-1409),-151+43*z+t*(-17+26*z)]
  for(const s of [-1,1])g.grid(2,5,(j,k,u,v)=>{
   const q=p(.54+v*.47)
   q[2]+=s*u*(4+17*sin(v*2.62));q[0]+=u*s*9;q[1]-=u*10
   return [q,k===3?m.silk:i%3?m.ivory:m.cord]
  })
 }
 for(const s of [-1,1]){
  g.tube([[118,965,-177,3],[-26+51*s,1190,-205,5],[-172+50*s,1404,-217,4]],m.bronze)
 }
}

function royalArcher(g){
 g.indices=g.groups.boss
 // A fan of peacock vanes above the turban. Each eye has an enamel centre
 // and a lining of gold. The tips flutter in the same pass as the sash.
 g.bind('Head',frame(0,1650,41,.14,-.17,-.08))
 for(let j=-3;j<=3;j++){
  const h=1-.07*abs(j),x=46*j
  g.tube([[0,11,83,6],[j*16,h*72,74,10],[j*32,h*146,30,16,8,m.teal],
    [x,h*211,-40,24,7,m.blue],[x*1.06,h*255,-91,1,1,m.teal,1,7]],m.teal,7,8)
  g.bead([x,h*204,-20],18,21,5,m.gold,8)
  g.bead([x,h*203,-14],13,16,4,m.indigo,8)
  g.bead([x-2,h*209,-10],6,7,3,m.teal,7)
 }
 g.bead([0,23,87],34,41,16,m.gold,13)
 g.bead([0,24,99],22,30,12,m.garnet,12)
 for(const s of [-1,1]){
  // One wide shoulder guard protects the bow arm. Leave the draw side low
  // so neither the nock nor the string passes through a raised pauldron.
  const size=s>0?142:109
  g.bind('Chest',frame(s*211,1334,0,0,0,-s*.265),'UpperArm'+(s>0?'L':'R'),.27)
  g.loft([[3,size,size,m.bronze],[14,size+1,size+2,m.light],[28,size,size,m.teal],
   [65,size-13,size-9,m.teal],[77,size-19,size-14,m.gold],[91,size-35,size-33,m.blue],
   [110,4,4,m.gold]],26,(p,a,k)=>{p[1]+=k<5?8*cos(a*10):0;return .82+.18*cos(a*10)})
  for(let j=-2;j<=2;j++){
   const a=j*.615
   g.bead([s*(size-4)*cos(a),32,size*sin(a)],8,11,9,m.gold)
  }
  g.bind('Chest')
  g.tube([[s*181,1402,48,12],[s*138,1359,157,23],[s*66,1299,192,27],[0,1251,197,16]],m.teal,8,9)
  g.tube([[s*178,1394,56],[s*132,1341,174],[s*61,1287,211],[0,1233,211]],m.light,5,6)
  g.bind('Hips')
  g.tube([[s*167,959,-34,23],[s*203,887,-93,31],[s*249,709,-169,35,18,m.teal,1,9],
   [s*267,522,-226,24,12,m.gold,1,18],[s*282,487,-242,1,1,m.silk,1,27]],m.teal,13,8)
 }
 g.bind('Chest')
 g.bead([0,1247,213],43,55,14,m.gold,12)
 g.bead([0,1247,224],30,40,11,m.garnet,12)
 // Gold-backed recurves follow the exact riser and limb axes of the bow.
 g.bind('HandL')
 const grip=new T.Vector3(270,1174,469),axis=new T.Vector3(.15,.982,-.108).normalize()
 const front=grip.clone().addScaledVector(axis,72).sub(new T.Vector3(-96,1267,226)).normalize()
 for(const s of [-1,1]){
  const curve=(y,z,r,c)=>[...grip.clone().addScaledVector(axis,y*s).addScaledVector(front,z).toArray(),r,r,c]
  g.tube([curve(116,13,5,m.gold),curve(175,52,12,m.light),curve(273,81,15,m.teal),
    curve(383,62,11,m.gold),curve(491,16,8,m.light),curve(604,-55,6,m.bronze),
    curve(722,-202,5,m.gold),curve(770,-219,11,m.light),curve(839,-174,2,m.gold)],m.gold,8,9)
  g.bead(curve(273,80).slice(0,3),17,21,16,m.gold,8)
 }
}

function tailor(g,heavy,bow){
 const cloth=heavy?m.silk:bow?m.wine:m.azure
 g.bind('Chest')
 g.loft([[1368,123,124,m.bronze],[1377,133,127,m.gold],[1386,132,126,cloth],[1415,116,113,cloth],[1426,95,95,m.wine]],24,(p,a)=>{p[1]+=14*sin(a+.3)+10*cos(3*a);return .82+.16*cos(8*a)})
 for(const s of [-1,1]){
  const side=s<0?'R':'L',z=bow?0:s*(heavy?22:-22)
  const pad=frame(s*(bow?211:202),bow?1334:1329,z,0,0,-s*.265)
  g.bind('Chest',pad,'UpperArm'+side,.27)
  // Overlapping shoulder lames share the exact skin weights of the cap.
  const r=bow?109:121
  g.loft([[-68,r-19,r-4,m.leather],[-53,r-4,r+9,m.bronze],[-45,r,r+12,m.gold],[-38,r,r+12,m.iron],[-13,r+2,r+13,m.blue],[5,r,r+12,m.bronze],[13,r-4,r+7,m.black]],18)
  for(let j=-2;j<=2;j++)g.bead([s*r*cos(j*.55),-22,(r+13)*sin(j*.55)],6,7,6,m.light,6)
  // A padded liner follows the arm beneath the rigid plate during a draw.
  g.bind('UpperArm'+side)
  const a=pad(0,0,0)
  const elbow=bow?(s>0?[331,1105,173]:[-341,1122,-8]):(s>0?[296,1065,98]:[-301,heavy?1030:1052,heavy?-24:24])
  const sleeve=(t,r,c)=>[...a.map((v,i)=>v+t*(elbow[i]-v)),r,r,c]
  g.tube([sleeve(.42,68,m.shadow),sleeve(.40,77,m.gold),sleeve(.37,77,m.bronze),sleeve(.35,78,cloth),sleeve(.18,88,cloth),sleeve(.01,90,m.iron),sleeve(-.11,68,m.iron)],cloth,14,13)
  g.bind('Hips',undefined,'Thigh'+side,(x,y)=>Math.max(0,Math.min(.79,(840-y)*.003)))
  for(let j=0;j<3;j++)g.grid(7,7,(i,k,u,v)=>{
   const a=s*(.394+.441*j+.457*u)
   const y=((bow?666:629)+j*19+26*abs(u-.5))*(1-v)+v*(bow?915:877)
   const rib=10*sin(u*Math.PI),tuck=v**3
   return [[sin(a)*(244-34*v-64*tuck+rib),y,(bow?13:29)*(1-v)+cos(a)*((bow?209:173)-(bow?79:57)*tuck+rib)],k===1||i===0?m.bronze:k===0?m.gold:j===1?m.iron:m.leather,.67+.42*sin(u*Math.PI)]
  },false,s<0)
  if(bow)continue
  g.bind('Shin'+side)
  const x=s*(heavy?136:143),knee=s*(heavy?92:-125)*.49+50
  g.bead([x,439,knee+65],70,66,35,m.iron,13)
  g.bead([x,439,knee+88],41,48,15,m.bronze,10)
  g.bead([x,439,knee+101],23,29,9,m.gold,9)
 }
}

function crown(g,heavy,fitted){
 const plate=heavy?m.black:m.blue,trim=heavy?m.steel:m.gold,cloth=heavy?m.silk:m.azure
 if(!g.tracked)for(const s of [-1,1]){
  const pad=frame(s*202,1329,s*(heavy?22:-22),0,0,-s*.265)
  g.bind('Chest',pad,'UpperArm'+(s<0?'R':'L'),.27)
  const w=heavy?151:132
  g.loft([[6,116,119,m.shadow],[13,w,142,m.bronze],[21,w+1,142,trim],[30,w,140,plate],[68,w-10,135,plate],[95,w-28,115,trim],[102,w-29,114,m.gold],[117,80,83,plate],[128,1,1,m.bronze]],24,(p,a,k)=>{p[1]+=k<6?13*cos(6*a):0;return .87+.16*cos(6*a)})
  for(let j=-2;j<=2;j++){
   const a=j*.51
   g.tube([[s*(w-3)*cos(a),36,140*sin(a),3],[s*(w-10)*cos(a),68,136*sin(a),6],[s*(w-23)*cos(a),97,116*sin(a),4],[s*70*cos(a),119,71*sin(a),1]],m.gold)
  }
  shoulder(g,s,w,heavy)
  if(heavy)g.tube([[s*123,39,19,27],[s*156,58,31,30,30,m.bronze],[s*177,103,34,23],[s*186,156,22,14],[s*178,199,4,1]],m.ivory,14,10)
  g.bind('Chest')
  g.tube([[s*173,1392,83,18],[s*123,1375,148,21,15],[s*69,1322,183,19,13],[0,1282,180,23,14]],cloth,14,9)
  g.tube([[s*177,1378,92],[s*130,1357,149],[s*75,1308,188],[0,1261,192]],m.gold,5,6)
 }
 if(!g.tracked)g.bead([0,1274,195],48,55,17,m.gold,12)
 if(!g.tracked)g.bead([0,1274,207],29,37,14,heavy?m.garnet:m.teal,10)
 g.bind('Head',frame(heavy?8:-11,1530,38,heavy?.09:.062,heavy?.198:-.132,heavy?.023:-.048))
 if(fitted){
  g.indices=g.groups.common
  fittedHelm(g,heavy)
  crest(g,heavy)
  return
 }
 g.zone=19
 g.loft([[59,96,120,m.shadow],[68,110,129,m.gold],[79,115,133,plate],[99,115,131,plate],[108,106,123,trim],[129,85,105,m.bronze]],48)
 g.zone=0
 for(const s of [-1,1]){
  g.tube([[s*78,-61,67,2],[s*86,-31,61,16,25,trim],[s*95,13,49,19,32,plate],[s*93,71,36,20,34]],m.bronze,9,9)
  g.bead([s*105,37,58],13,24,20,m.gold)
  g.tube([[s*84,70,36,10],[s*113,105,29,18,28,trim],[s*129,154,3,12,19,plate],[s*121,203,-55,1]],m.gold)
 }
 g.bead([0,88,135],27,37,9,m.gold)
 g.bead([0,89,143],15,25,6,heavy?m.garnet:m.teal)
 if(heavy){
  g.tube([[0,102,126,14],[0,160,93,20,16],[0,201,30,11,9],[0,220,-17,4]],m.steel)
 }
 etchCrown(g,heavy)
 crest(g,heavy)
}

import {sin,cos,PI,cel,path,panel,glow,mix,ease,curve,ridge,shot} from '../engine/cinema/tools.js'
import {onTheGround} from './impact.mjs'
import {sheet,individual} from './assets.mjs'
import {performer,voice} from './performance.mjs'
import {pursuit} from './pursuit.mjs'

// Each region is attached to a joint in the painting's local coordinate
// system. Off-axis motion uses the registration camera of the opening.
const sockets={
 echo0:[[304,130,140,126]],echo3:[[276,132,115,122]],
 overturn0:[[426,125,136,119]],intercept1:[[344,134,147,174]],
 disarm0:[[461,86,130,117]],
 earth0:[[185,263,176,112],[671,154,89,62]],duel0:[[476,158,214,195]],duel1:[[462,141,103,128]],
 turn0:[[379,97,103,84]],turn1:[[213,176,167,148],[650,89,92,87]],turn2:[[581,96,132,145]],turn3:[[674,186,165,135]],
 road0:[[276,180,161,136],[568,105,123,146]],road1:[[466,159,256,208]],
 road3:[[308,137,174,145],[614,141,151,117]],bhima0:[[442,129,109,111],[513,245,262,153]],
 bhima2:[[399,128,165,159]],listen0:[[395,163,192,162]],
 listen1:[[430,190,269,207]],listen2:[[454,143,139,165]],listen3:[[458,133,215,175]],
 sons0:[[351,137,138,155]],sons1:[[496,138,181,164]],sons2:[[467,108,181,143],[600,203,107,107]],
 sons3:[[467,174,208,199]],bow0:[[221,178,131,161],[610,104,123,136]],bow1:[[548,155,172,204]],bow3:[[730,271,34,32]],
 debt0:[[395,201,184,179]],debt1:[[425,160,204,192]],debt3:[[411,266,206,221]],
 wheel2:[[430,146,64,63]],wheel3:[[473,132,147,158]],dust0:[[421,242,109,112]],dust2:[[411,66,69,80]],
 ash0:[[455,257,236,99]],ash1:[[333,229,267,192]],ash2:[[214,190,108,203]],
 home2:[[343,113,138,130]],home3:[[307,227,204,96]],yesterday0:[[264,143,148,136],[562,197,134,138]]
}
// Directed centreline, half width and free edge of each moving fold.
// End the motion before a quiver, bridle or hand. Keep the panel edges pinned.
const folds={
 blockade2:[509,767,36,509,63,680,54,765,35],
 echo0:[579,811,34,579,229,703,267,806,256],
 road0:[729,839,49,729,206,830,173],
 road1:[691,842,48,691,380,835,312],
 turn0:[239,121,30,121,118,165,113,230,91],
 pair0:[104,-4,36,-4,97,104,95],
 bhima2:[662,842,41,662,366,739,343,836,294],
 listen2:[677,839,45,677,279,733,265,836,195],
 wheel2:[570,755,24,570,230,653,179,752,195],
 dust0:[657,838,28,657,345,741,318,831,273],
 dust3:[176,117,11,117,262,142,258,176,263],
 debt2:[529,738,29,529,143,602,120,697,81,738,81],
 ash3:[316,690,10,316,408,408,414,493,421,591,417,690,427]
}
const sat=x=>Math.min(1,Math.max(x,0))
export function cloth(id,x,y){
 if(id==='bhima1'){
  // Below the painted hem the quiver begins at (344,167) and hair at
  // (451,104). The outer pennant stops to the left of the bowstring.
  const hem=curve(x,80,204,175,184,265,163,338,148,384,146,413,103,450,64,499,48,534,68,557,90,613,106)
  const free=ease(x,98,546)*(1-ease(x,603,622))
  return free*ease(y,1,28)*(1-ease(y,hem-25,hem+1))
 }
 if(!folds[id])return 0
 const [a,b,r,...path]=folds[id]
 const l=sat((x-a)/(b-a))
 const d=Math.abs(y-curve(x,...path))
 const margin=b>=836||b<=0?1:ease((b-x)*Math.sign(b-a),0,Math.min(27,.28*Math.abs(b-a)))
 return margin*ease(l,0,.82)*(1-ease(d,r*.29,r))*ease(Math.min(x,836-x,y,470-y),1,23)
}
const strikes=['break','hit','burst','ground','land','wreck','shout','cry','loose','stun']
const frac=x=>x-Math.floor(x)
function skeleton(id,action){
 const anchors=sockets[id]||[]

 const face=anchors.map(p=>ridge(...p))
 const focus=(x,y)=>Math.max(0,...face.map(f=>f(x,y)))
 function depth(x,y){
  const forehead=focus(x,y)
  const near=id==='earth0'?192*ridge(384,371,179,111)(x,y)-113*ease(x,405,697):id==='home3'?110*ease(x,540,645):id==='sons0'?139*ridge(555,254,109,220)(x,y):
   id==='bhima0'?173*ridge(511,246,193,131)(x,y):id==='debt2'?256*ease(x,526,744):
   id==='bow1'?114*ridge(719,308,162,132)(x,y):0
  return 58*forehead+near+55*ease(y,254,477)-61*(1-forehead)*(1-ease(y,46,360))
 }
 const binding=(points,base)=>{
  const weights=[]
  for(let i=0;i<points.count;i++){
   const j=i*3,z=base[j+2],x=(base[j]-418)/(1-z/2710)+418,y=(base[j+1]-235)/(1-z/2710)+235
   let w=0,bone=0
   for(let k=0;k<face.length;k++){
    const amount=ease(face[k](x,y),.07,.55)
    if(amount>w){w=amount;bone=k}
   }
   // A vertex used by the actor cannot also receive a wind impulse.
   const ribbon=w>0?0:cloth(id,x,y)*(1-ease(focus(x,y),.012,.07))
   const l=id==='bhima1'?(x-70)/490:folds[id]?(x-folds[id][0])/(folds[id][1]-folds[id][0]):0
   const side=id==='echo0'?(1-ease(x,26,198))*ridge(86,207,124,75)(x,y)*ease(x,2,49):
    id==='overturn0'?ridge(382,335,253,88)(x,y):
    id==='disarm0'?ridge(529,237,151,83)(x,y):
    id==='home3'?ease(x,84,186)*(1-ease(x,542,589))*ease(y,22,79)*(1-ease(y,341,412)):id==='earth0'?ridge(407,365,137,57)(x,y):
    id==='dust1'?(1-ease(x,253,381))*(1-ease(y,275,318))*ease(x,0,110):
    id==='ash0'?ridge(213,328,167,90)(x,y):0
   if(w+ribbon+side>.0001)weights.push([j,w,bone,x,y,ribbon,l,side])
  }
  return (t,u)=>{
   // Each move has a motivation in the scene. Only the head assigned
   // to the line responds. The second joint may belong to a still child.
   const settle=
    action==='crawl'?curve(t,0,0,.57,.92,.98,1,1.74,.83,2.37,.41):
    action==='wreck'?curve(t,0,0,.22,.18,.78,1,1.34,.8,2.51,.41):
    action==='grief'?.62*ease(u,.08,.86):action==='cradle'?.62+.38*ease(u,.16,.93):
    action==='breathe'?curve(t,0,0,.29,1,1.67,-.31,2.8,-.42):
    action==='stun'?curve(t,0,0,.25,1,.66,.5,1.95,.7):
    action==='shout'?curve(t,0,0,.28,.65,.57,1,1.41,.78,1.71,.63):
    action==='call'?curve(t,0,0,.56,.15,1.46,1,2.75,.96):
    action==='quiet'?curve(t,0,0,.78,.07,1.21,.55,1.76,.67,2.44,.57,3.3,1):
    action==='hear'?ease(u,.26,.73):ease(u,.08,.86)
   const [lean,rise,roll]=({
    lunge:[7,-4,.024],crawl:[-6,-4,-.022],haul:[4,-2,.01],kneel:[-2,-5,-.02],
    wreck:[-1,-.95,-.039],strain:[-2,-7,-.018],rise:[-3,-9,-.02],reach:[5,-4,.012],
    cradle:[1,4,.013],grief:[1,4,.013],quiet:[1,3,.009],choice:[0,3,.002],step:[-2,5,-.012],
    wait:[-3,1,0],call:[-2,.8,-.009],hear:[-1.5,1,-.009],plead:[2,-1,-.01],
    listen:[-2,1,.006],pride:[1,-1,.007],return:[-2,1,.008],dread:[.5,1,.012],
    stun:[-2,-1,-.016],breathe:[1,-2.5,.006],shout:[1,-3,.011]
   })[action]||[0,0,0]
   const poses=anchors.map((p,i)=>{
    const still=id==='sons2'&&i===1
    if(id==='earth0'){
     // He can just lift his cheek. The other man's full weight goes onto the mace.
     const heave=curve(t,0,0,.35,-.23,.77,.08,1.74,.63,2.15,.37,3.67,.94,4.32,.7,5.32,.74)
     const brace=ease(t,.52,3.58)
     return i?[5*brace,-13*brace,-.041*brace,651,227]:[3*heave,-8*heave,-.031*heave,151,319]
    }
    if(id==='listen1'&&action==='hear'){
     // He accepts Sumitra's answer, then looks back up on राह.
     const dip=curve(t,0,0,1.27,.18,1.87,1,2.82,.89,3.7,.49,4.46,.45,5.32,-.18,6.9,0)
     return [-2.5*settle,4.1*dip,-.018*dip,430,317]
    }
    if(action==='ride'&&id==='road0'&&i===1){
     const turn=ease(t,.78,1.5)
     return [-1.7*turn,0,-.011*turn,568,175]
    }
    if(action==='ride'&&id==='road3'&&i===0)return [2*settle,-1.3*settle,.008*settle,316,213]
    const weight=still||id==='home3'?0:settle
    return [lean*weight,rise*weight,roll*weight,p[0],p[1]+p[3]*.65]
   })
   const v=points.array,swirl=(action==='after'?.85:3.65)*t
   for(const [j,w,k,x,y,r,l,side] of weights){
    if(w){
     const [dx,dy,roll,px,py]=poses[k]
     v[j]+=w*(dx-(y-py)*roll)
     v[j+1]+=w*(dy+(x-px)*roll)
    }
    if(r){
     const a=swirl-6.4*l+.005*y
     v[j+1]+=r*(id==='ash3'?.9:id==='bhima1'?5.4:3.4)*sin(a)
     v[j+2]+=r*4*cos(a)
     v[j]+=r*1.25*sin(a*.83)
    }
    if(side){
     if(id==='echo0'){v[j]-=6*side*ease(u,0,.49);v[j+1]+=9*side*ease(u,.2,.86)}
     if(id==='overturn0'){v[j]+=7*side*ease(u,0,.7);v[j+1]-=10*side*ease(u,.03,.69)}
     if(id==='disarm0'){v[j]+=13*side*ease(u,.05,.87);v[j+1]-=7*side*ease(u,.05,.87)}
     if(id==='home3'){
      // The hand yields at the wrist as one unit, fingers still extended.
      const roll=.028*ease(u,.37,.96)*side
      v[j]-=(y-224)*roll
      v[j+1]+=(x-118)*roll
     }
     if(id==='earth0'){
      const grip=curve(t,0,0,.26,.35,.62,.25,1.65,.66,2.21,.44,3.73,1,5.3,.71)
      v[j]+=(409-x)*.042*side*grip
      v[j+1]+=(y-375)*.055*side*grip
     }
     if(id==='dust1'){v[j]+=5*side*ease(u,.16,.95);v[j+1]+=9*side*ease(u,.03,.85)}
     if(id==='ash0')v[j]+=5*side*ease(u,.08,.94)
    }
   }
  }
 }
 return {depth,binding}
}
function atmosphere(world,id,action,art){
 const effects=[]
 const near=panel(world,790)
 if(id==='ash1'&&action==='rise'){
  // As he looks up, the mace passes between his face and the setting sun.
  // Cut away before contact. The sound finishes on black.
  const eclipse=cel(near,56,[-490,-265,870,533],c=>{
   c.save()
   c.filter='blur(15px)';c.fillStyle='#150e27b8'
   c.beginPath();c.ellipse(0,0,204,184,-.42,0,PI*2);c.fill()
   c.fillRect(-490,-25,324,46)
   c.restore()
  },{density:.82})
  effects.push((t,u)=>{
   const strike=ease(u,.72,1.06)
   eclipse.mesh.rotation.z=.4-.72*strike
   eclipse.mesh.position.set(990-725*strike,-193+516*strike,0)
   eclipse.mesh.scale.setScalar(.62+1.51*strike)
   eclipse.material.opacity=.89*ease(u,.7,.97)
  })
 }
 if(action==='shut'){
  const shields=[-1,1].map((sign,i)=>{
   const plate=cel(near,20+i,[-329,-329,658,658],c=>{
    const img=art.arms,w=img.width/440
    c.drawImage(img,2*w,184*w,217*w,221*w,-329,-329,658,658)
    c.globalCompositeOperation='source-atop';c.fillStyle='#24162e98';c.fillRect(-330,-330,660,660)
   },{density:1,segments:[20,20]})
   return u=>{
    plate.mesh.position.set(418+sign*(286+539*(1-ease(u,.07+.11*i,.76))),236+sign*11,0)
    plate.mesh.rotation.set(.04,-sign*.08,sign*(1-u)*.37)
   }
  })
  effects.push((t,u)=>shields.forEach(fn=>fn(u)))
 }
 if(action==='incoming'){
  // One full-size arrow crosses between the camera and the prince.
  // Bake a short shutter exposure into the cel at this shot's speed.
  const shaft=cel(near,22,[-75,-28,946,56],c=>{
   c.globalAlpha=.14
   for(let i=-8;i<=8;i++){
    c.save();c.translate(i*7,0)
    path(c,'M0 0L68 -14L58 -5H804V5H58L68 14Z','#2d1820')
    path(c,'M0 0L68 -14L52 -4Z M62 -5H804V-3H62Z','#f8bb70')
    path(c,'M682 0L743 -18H799L786 0L799 18H743Z','#572231')
    path(c,'M702 -3L746 -14H785L735 -3Z','#fcd28c')
    c.restore()
   }
  },{density:1})
  shaft.mesh.rotation.z=.075
  effects.push(t=>{
   // Midpoint passes the lens with the whistle at 50.13 seconds.
   const dx=(t-.26)*7400
   shaft.mesh.visible=Math.abs(dx)<1120
   shaft.mesh.position.set(24-dx,302-.075*dx,0)
  })
 }
 if(['gallop','arrows','volley','hit','break','burst'].includes(action)){
  // Each shaft occupies its own depth plane and crosses in firing order.
  const fracture=['break','burst'].includes(action)
  const count=fracture?36:action==='volley'?15:id==='bhima1'?5:action==='gallop'?3:1
  // Keep the flight in the free space beyond the bow. For incoming shots
  // use the sky above the silhouette or terminate on the rim of the wheel.
  const routes={
   bhima1:i=>[.51+.16*i,1010,32+9*i,-3490,43,.33],
   turn0:i=>[.19+.2*i,611,125-11*i,3020,-164,.16],
   pair0:i=>[.23+.26*i,542,119-14*i,3130,-178,.18],
   debt2:()=>[.2,277,169,-2910,-166,.16],
   sons0:()=>[0,-88,290,3480,66,.11],
   wheel2:(i,r)=>[.061*i,i%2?990:-154,44+r*92,i%2?-2850:2850,-219,.132]
  }
  for(let i=0;i<count;i++){
   const seed=frac(Math.sin(923.52*i+.46)*1437),angle=seed*PI*2
   const root=panel(world,-610+seed*1740),size=.41+1.25*seed
   const lane=fracture?null:routes[id](i,seed)
   const {mesh,material}=cel(root,11,fracture?[-23,-8,48,16]:[-137,-6,138,12],c=>{
    if(fracture){
     path(c,'M-21 2 L1 -6 21 -3 -10 5Z',i%2?'#602c1b':'#8f482a')
     path(c,'M-15 0 L5 -5 21 -3 -1 -3Z','#ffc677')
    }else{
     path(c,'M-127 -1L-13 -1L-20 -4L0 0L-20 4L-15 1L-127 1Z','#321e27')
     path(c,'M-137 -5L-113 -4L-104 0L-130 0Z M-16 -3L0 0L-16 0Z','#efc384')
    }
   },{density:1.5})
   effects.push((t,u)=>{
    const k=fracture?t-.11*seed:t-lane[0]
    mesh.visible=k>=0&&k<(fracture?1.7:lane[5])
    if(!mesh.visible)return
    if(fracture){
     const v=(84+295*frac(seed*35))*k
     const [x0,y0]=id==='dust0'?[421,46]:id==='turn2'?[198,141]:[446,141]
     const x=x0+v*cos(angle),y=y0+v*sin(angle)+221*k*k
     mesh.position.set(x,y,0)
     mesh.rotation.set(k*7,angle+k*3.2,k*12+angle)
     mesh.scale.setScalar(size*.62)
     const face=id==='dust0'?ease(y,87,133)*(1-ease(Math.abs(x-420),136,189)):id==='turn2'?ease(x,384,441):0
     material.opacity=(1-ease(k,.44,1.1))*(1-face)
    }else{
     const [,x,y,vx,vy,duration]=lane,dir=Math.sign(vx)
     mesh.position.set(x+vx*k,y+vy*k,0)
     mesh.scale.set(.78*size*dir,.78*size,1)
     mesh.rotation.z=Math.atan(vy/vx)
     material.opacity=ease(k,0,.021)*(1-ease(k,duration-.025,duration))
    }
   })
  }
 }
 if(action==='lamps'||action==='wait'){
  const flames=action==='lamps'?[[119,328,54],[749,352,72],[293,266,31],[655,288,31],[390,241,12],[573,251,14]]:[[576,195,47],[766,315,28],[216,384,34]]
  flames.forEach(([x,y,r],i)=>{
   const f=glow(panel(world,10),7,x,y,r*1.62,'#ffab4188')
   effects.push(t=>{f.material.opacity=.62+.25*sin(10*t+i)+.13*sin(t*24+i);f.mesh.scale.y=1+.1*sin(17*t+i)})
  })
 }
 if(['ride','run','gallop','six','volley','charge','arrows','ground','step','answer','pursuit','land','shut','burst','wreck','many','after','still','haul','locked','loss','crawl','lunge','kneel'].includes(action)){
  const quiet=['after','still'].includes(action)
  for(let i=0;i<8;i++){
   const cloud=glow(panel(world,-60+i*133),8,0,0,121+i*11,quiet?'#e6b4ad2b':'#ffbf755b')
   effects.push((t,u)=>{
    const f=frac(.189*i+t*(quiet?.055:.22)),w=i%2?1:-1
    cloud.mesh.position.set(418+w*(f*741-185),439-89*f+19*sin(3*t+i),0)
    cloud.mesh.scale.set(.83+f*1.25,.48+f*.44,1)
    cloud.material.opacity=Math.sin(f*PI)*(action==='ground'?1.2-ease(t,0,2.3):quiet?.46:.77)
   })
  }
 }
 const shade=cel(panel(world,0),80,[-10,-8,856,486],c=>{
  const g=c.createRadialGradient(418,180,125,418,190,513)
  g.addColorStop(0,'#10091500');g.addColorStop(.65,'#160b1d0f');g.addColorStop(1,'#11092266')
  c.fillStyle=g;c.fillRect(-10,-8,856,486)
 },{density:.42})
 if(action==='memory'){
  const sun=glow(panel(world,420),19,533,14,458,'#ffbf695e')
  effects.push((t,u)=>{sun.material.opacity=.34+.33*cos(PI*2*u)})
 }
 return (t,u)=>{for(const fx of effects)fx(t,u)}
}
export function tableau(art,cut,duration,takes){
 const [start,id,z0,x0,y0,z1,x1,y1,action]=cut
 return shot(world=>{
  const group=panel(world,0),{depth,binding}=skeleton(id,action)
  const image=art[sheet(id)],full=individual(id)||id==='yesterday0'||id==='earth0',index=full?0:Number(id.at(-1))
  const draw=c=>{
   const w=image.width/(full?1:2),h=image.height/(full?1:2)
   c.drawImage(image,w*(index%2),h*Math.floor(index/2),w,h,0,0,836,470)
  }
  const team=id==='road2'?pursuit(world,art.pursuit,action):null
  const act=performer(group,id,draw,depth,binding,cut[9]),air=atmosphere(world,id,action,art)
  const focus=id==='earth0'?onTheGround(world,group.children[0].material,action==='recall'):null
  return t=>{
   focus?.(t)
   const u=sat(t/duration)
   const k=action==='grief'||action==='drag'?u*u*(1.74-.74*u):
    action==='cradle'||action==='dread'?1-(1-u)**2*(1+.74*u):.37*u+.63*ease(u,0,1)
   act(t,u,voice(takes,t+start));team?.(t,u);air(t,u)
   let z=mix(z0,z1,k),x=mix(x0,x1,k),y=mix(y0,y1,k)
   if(strikes.includes(action)){
    const m=Math.exp(-8*t)
    x+=m*4*sin(23*t);y+=m*3*sin(21*t);z+=m*.037
   }
   if(action==='lift'){y+=15*sin(PI*u);z+=.1*ease(u,.69,1)}
   if(action==='reach')z+=.087*ease(u,0,.65)
   if(action==='drag')y+=4*sin(PI*u)
   const clip=(q,d)=>Math.sign(q)*Math.min(Math.abs(q),d*(1-1/z)-6)
   return [z,clip(x,418)*2,clip(y,235)*2]
  }
 },!['after','grief','cradle','drag','dread'].includes(action))
}

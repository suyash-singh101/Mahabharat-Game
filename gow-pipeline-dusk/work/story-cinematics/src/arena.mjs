// At the second conch the team has stopped. The camera keeps moving.
// All coordinates below are in the continuous 1672 x 941 rear illustration.
import {cel,shot,panel,joint,glow,ridge,curve,ease,mix,sin,cos} from '../engine/cinema/tools.js'

const size=[0,0,1672,941]
const fraction=x=>x-Math.floor(x)
const noise=i=>fraction(sin(i*79.39)*33171.7)
const nearWheel=[951,940],farWheel=[333,923]
const feet=[[1131,839],[1198,854],[1284,825],[1360,847],[1438,870],[1534,828]]

// Tracks, shadow and team all occupy the same plane. Moving the camera
// cannot make the wheels leave the ground or slide along the tracks.
function ground(parent,img){
 cel(parent,1,[-1230,735,3160,1260],c=>{
  for(const [x,y] of [farWheel,nearWheel]){
   // Old ruts widen and fade towards camera, interrupted by loose grit.
   for(let j=0;j<42;j++){
    const off=51*(noise(j)-.5)
    c.lineWidth=1.5+noise(j+.4)*4
    const paint=c.createLinearGradient(x,y,x-395,y+610)
    paint.addColorStop(0,j%6===0?'#f9c27b45':'#7f423030')
    paint.addColorStop(.45,j%6===0?'#ffc87b0e':'#6f35321f')
    paint.addColorStop(1,'#68363000')
    c.strokeStyle=paint;c.beginPath()
    c.moveTo(x+off,y)
    c.bezierCurveTo(x-145+off,y+81,x-585+off*1.4,y+369,x-803+off*1.9,y+785)
    c.stroke()
   }
  }
  // Flatten the actual silhouette away from the low sun.
  c.save()
  c.translate(0,941);c.transform(1,0,.72,-.39,0,0)
  c.globalAlpha=.3;c.filter='blur(15px)'
  c.drawImage(img,0,-941);c.globalCompositeOperation='source-atop'
  c.globalAlpha=1;c.fillStyle='#482536';c.fillRect(-1000,-1000,2850,1110)
  c.restore()
 },{density:.49})
 cel(parent,2,[42,694,1660,380],c=>{
  function shade(x,y,w,h,dark){
   c.save();c.translate(x,y);c.scale(w,h)
   const g=c.createRadialGradient(0,0,0,0,0,1)
   g.addColorStop(0,dark);g.addColorStop(1,'#37172800')
   c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }
  shade(682,894,614,157,'#472034bc')
  shade(1335,829,400,94,'#471c30a8')
  for(const [x,y] of [farWheel,nearWheel])shade(x,y-4,158,33,'#2f1328e3')
  for(const [x,y] of feet)shade(x,y-2,75,18,'#291223d8')
 },{density:.8})
}
function actors(group,img,wait){
 // A shared mesh keeps skin, reins, scarf, armour and axles connected.
 // Move only vertices with a joint influence. Ground contacts stay fixed.
 const {points:v,mesh}=cel(group,5,size,c=>c.drawImage(img,...size),{density:1,segments:[209,134]})
 const rows=[]
 const driver=ridge(839,256,63,66),head=ridge(626,76,88,73)
 const torso=ridge(632,191,94,93)
 const eyes=ridge(646,83,20,10),jaw=ridge(658,123,14,8)
 const horses=[ridge(1326,258,76,95),ridge(1556,258,78,98)]
 for(let j=0;j<v.count;j++){
  const x=v.getX(j),y=v.getY(j)
  if(y>747)continue
  const a=ease(head(x,y),.045,.51)
  const shoulder=torso(x,y)*(1-a)
  const turn=ease(driver(x,y),.05,.58)*(1-ease(x,881,910))
  // End the painted fabric's motion before it reaches the quiver.
  const cloth=(1-ease(x,54,452))*ease(y,110,156)*(1-ease(y,378,404))
  const tails=[0,1].map(i=>{
   const mid=curve(y,415,1167,524,1130,622,1127,710,1100)+i*225
   return (1-ease(Math.abs(x-mid),15,58))*ease(y,539,713)*(1-ease(y,697,752))
  })
  const neck=horses.map((weight,i)=>ease(weight(x,y),.02,.41)*ease(x,1194+i*226,1241+i*226)*(1-ease(x,1417+i*226,1446+i*226)))
  if(a+shoulder+turn+cloth+tails[0]+tails[1]+neck[0]+neck[1]<.002)continue
  rows.push([j,x,y,a,shoulder,turn,cloth,tails,neck,eyes(x,y),jaw(x,y)])
 }
 mesh.userData.team=true
 return (t,word)=>{
  const glance=wait?curve(t,0,0,.5,.26,1.13,.94,1.72,1,2.95,.85):ease(t,.43,2.84)
  const brace=wait?curve(t,0,0,.54,.09,1.02,.97,1.99,.32,2.92,.19):ease(t,.05,1.92)*.32
  const answer=wait?ease(t,1.48,2.58):ease(t,.18,1.59)*.52
  const blink=wait?curve(t,0,0,.49,0,.58,.84,.69,0):0
  const flick=wait?curve(t,0,0,.16,0,.63,-.76,1.36,.17,2.52,0):curve(t,0,0,1.22,0,1.53,-.9,2.18,.41,2.97,0)
  const nose=[curve(t,0,0,.77,1,1.92,.29,2.79,.43),curve(t,0,0,1.03,.09,1.8,.83,2.31,.64,3.22,.18)]
  for(const [j,x,y,a,shoulder,turn,cloth,tails,neck,eye,mouth] of rows){
   const tilt=-.077*glance
   let dx=a*(9*glance-(y-132)*tilt)+shoulder*5*brace
   let dy=a*(-6*glance+(x-605)*tilt)-shoulder*5*brace
   dy+=(82-y)*eye*blink+mouth*word*5.4
   dx-=turn*(9+(y-279)*.084)*answer
   dy+=turn*(3+(x-840)*.08)*answer
   for(let i=0;i<2;i++){
    const amount=neck[i]*nose[i]
    dx+=(y-398)*.066*amount+tails[i]*flick*(i===0?7:15)
    dy+=(12-(x-1317-i*225)*.064)*amount
   }
   const phase=t*4.28+x*.011-.001*y
   const gust=cloth*(wait?1-.51*ease(t,.44,2.86):1.08)
   dx+=gust*(6.4*cos(phase)+8)
   dy+=gust*(22*sin(phase)+8*sin(phase*1.62))+cloth*17*ease(t,.6,2.83)
   v.setXYZ(j,x+dx,y+dy,gust*21*cos(phase))
  }
  v.needsUpdate=true
 }
}
function air(world,wait){
 const dust=Array.from({length:24},(_,i)=>{
  const k=noise(i),near=i%3!==0
  const layer=panel(world,near?109+i*13:-135)
  const p=glow(layer,near?7:3,0,0,69+k*100,i%2?'#ffbd78':'#efad6a')
  return (t,u)=>{
   // The trail continues past the cart and thins. Leave the tops of both
   // wheels visible. The second appearance opens inside a passing cloud.
   const x=188+noise(i+54)*470-(25+68*k)*t
   const y=(wait?311:294)+noise(i+5)*75-(12+16*k)*t
   p.mesh.position.set(x,y,0)
   p.mesh.scale.set(1.08+.25*t,.31+.25*k+.04*t,1)
   p.material.opacity=(wait?.105:.22)*(.28+k*.72)*(1-.93*ease(u,0,.94))
  }
 })
 return (t,u)=>dust.forEach(f=>f(t,u))
}
export function emptyRing({homeward,arena},cut,length,takes){
 const [start,,z0,x0,y0,z1,x1,y1,action]=cut
 const wait=action==='wait',word=takes.find(k=>k.id==='listen')
 return shot(world=>{
  // Ground and cart register at the same camera distance. The packed
  // ranks sit farther back, revealed as the frame opens up around them.
  cel(panel(world,-538),0,[0,0,836,470.5],c=>c.drawImage(arena,0,0,836,470.5),{density:2})
  const mount=joint(panel(world,0),836,941)
  mount.pivot.position.set(wait?427:416,wait?323:306,0)
  mount.pivot.scale.setScalar(wait?.139:.093)
  ground(mount.content,homeward)
  const pose=actors(mount.content,homeward,wait),drift=air(world,wait)
  const haze=glow(panel(world,111),6,471,269,210,'#ffbe751e')
  return t=>{
   const u=t/length
   const k=wait?(.16*u+.84*ease(u,.01,1.02)):(.48*u+.52*ease(u,0,.98))
   const voice=word?start+t-word.at:-1
   // His quiet call of Sumitra's name is less than a second long.
   const amp=word?.bands[0][Math.round(50*voice)]||0
   const open=curve(voice,0,0,.21,.3,.33,0,.38,0,.44,.45,.52,0,.68,.9,.84,0)
   pose(t,open*amp*.01);drift(t,u)
   haze.material.opacity=wait?.68:1-.65*k
   return [mix(z0,z1,k),2*mix(x0,x1,k),2*mix(y0,y1,k)]
  }
 })
}

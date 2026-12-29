// The virtual stage uses 1672 x 941 for hero art and 310 x 174.5 for insert shots.
import {createCanvas,loadImage,GlobalFonts,Path2D} from '@napi-rs/canvas'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFileSync,writeFileSync} from 'node:fs'
import score from './opening-cues.json' with {type:'json'}
const {duration,cues}=score; const W=1440,H=810,F=24,canvas=createCanvas(W,H),g=canvas.getContext('2d')
const raw=readFileSync('.render/voice.raw'),voice=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
const art={}
for(const name of ['abhimanyu','promise','sanjaya','hastinapura','chakravyuha','court-shots','hero-shots','battle-shots'])art[name]=await loadImage('art/'+name+'.png')
GlobalFonts.registerFromPath('node_modules/@fontsource/cinzel/files/cinzel-latin-600-normal.woff2','Title')
const {sin,cos,PI,pow,exp}=Math,clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x))
const rand=i=>Math.abs(sin(18.317*i+2)*4857)%1
function path(d,color){g.fillStyle=color;g.fill(new Path2D(d))}
function ellipse(x,y,a,b,color,angle=0){
 g.fillStyle=color;g.beginPath();g.ellipse(x,y,a,b,angle,0,2*PI);g.fill()
}
function glow(x,y,r,color){
 const grad=g.createRadialGradient(x,y,0,x,y,r)
 grad.addColorStop(0,color);grad.addColorStop(1,'rgba(255,162,76,0)')
 g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2)
}
// Each exposure is a camera cut. Start and end values are scale and focus.
const shots=[
 [0,'c0',1.19,1.07,.56,.55,.53,.52],
 [2.26,'c1',1.28,1.1,.52,.44,.48,.5],
 [4.03,'hastinapura',1.09,1.015,.53,.49,.50,.5],
 [7.14,'c2',1.08,1.33,.53,.5,.61,.42],
 [10,'sanjaya',1.04,1.24,.5,.5,.455,.444],
 [13.75,'sanjaya',2.18,2.41,.462,.329,.455,.323],
 [15.1,'chakravyuha',1.72,1.013,.51,.58,.5,.5],
 [18.84,'b0',1.22,1.06,.54,.535,.51,.514],
 [19.93,'b1',1.1,1.15,.46,.48,.55,.51],
 [21.46,'b2',1.08,1.18,.48,.5,.55,.51],
 [22.34,'chakravyuha',1.62,1.91,.50,.63,.49,.725],
 [24.8,'c3',1.05,1.21,.51,.5,.49,.457],
 [28.35,'h0',1.25,1.09,.42,.55,.47,.51],
 [29.71,'h1',1.16,1.045,.56,.52,.52,.5],
 [31.12,'abhimanyu',1.03,1.18,.51,.5,.57,.455],
 [35.64,'h1',1.55,1.26,.376,.593,.42,.525],
 [37.43,'h2',1.08,1.29,.48,.51,.423,.54],
 [40.44,'abhimanyu',1.67,1.88,.604,.36,.62,.327],
 [43.76,'promise',2.26,1.84,.544,.736,.546,.69],
 [45.54,'promise',1.18,1.013,.477,.531,.5,.5],
 [49.24,'h0',1.11,1.35,.484,.49,.39,.479],
 [50.42,'h3',1.31,1.045,.575,.47,.515,.5],
 [53.26,'b2',1.19,1.06,.45,.47,.493,.503],
 [53.98,'b3',1.04,1.28,.5,.5,.492,.51],
 [56.08,'chakravyuha',1.34,2.29,.50,.61,.486,.758],
 [57.44,'title'],[duration,'end']
]
function mouth(x,y,w,angle,e){
 g.save();g.translate(x,y);g.rotate(angle);g.scale(w,w)
 const h=.039+.29*e
 path('M-0.51 0 Q-.08 -.13 .51 0 Q-.03 '+h*1.85+' -.51 0','#431d23')
 if(e>.25)path('M-.35 -.015 Q-.11 -.099 .32 -.015 Q0 .045 -.35 -.015','#e9b091')
 if(e>.55)ellipse(.01,h*.65,.185,h*.19,'#a94e4b')
 g.restore()
}
function blink(x,y,w,angle,skin,t,at){
 let d=clamp(1-Math.abs(t-at)*7.2)
 if(!d)return
 g.save();g.translate(x,y);g.rotate(angle);g.scale(w,w)
 const h=-.20+.355*d
 path('M-.57 0 Q-.12 -.52 .56 .01 Q0 '+(h*2)+' -.57 0',skin)
 path('M-.56 0 Q0 '+(h*2)+' .56 .01 Q0 '+(h*2+.068)+' -.56 0','#321923')
 g.restore()
}
// Wind-driven ribbons, animated on twos. Build the hems from travelling waves.
function silk(x,y,width,height,t,flip=1){
 g.save();g.translate(x,y);g.scale(flip,1)
 const point=(a,b)=>[a*width,height*(b*(1-.42*a)+a*(.31*sin(a*8-t*5)+.16*cos(a*12-t*8))-.48*a)]
 for(const [top,bottom,color] of [[0,1,'#bf4215'],[0,.57,'#eb6615'],[0,.13,'#ffa232'],[.84,.91,'#ff9221']]){
  g.beginPath()
  for(let i=0;i<=28;i++)g.lineTo(...point(i/28,top))
  for(let i=28;i>=0;i--)g.lineTo(...point(i/28,bottom))
  g.closePath();g.fillStyle=color;g.fill()
 }
 g.restore()
}
function spear(x,y,angle,size){
 g.save();g.translate(x,y);g.scale(size,size);g.rotate(angle)
 path('M-2 20 L-1 -115 L1 -115 L2 20Z','#352033')
 path('M-1 -105 L-1 -115 L1 -115 L1 -105Z','#bb7846')
 path('M-1 -115 L-5 -121 L0 -142 L5 -121 L1 -115Z','#413042')
 path('M-1 -115 L-5 -121 L0 -142Z','#f3bb68')
 g.restore()
}
function animation(id,t,v,u,e){
 if(id==='c0'){
  glow(240,116,46+5*sin(22*t),'#ff9e2580')
  g.save();g.translate(240.5,118);g.rotate(.16*sin(t*9));g.scale(.85,1+.18*sin(t*12))
  path('M0 0Q-5 -3 0 -17 Q5 -4 0 0','#ffbb3b')
  path('M0 0Q-3 -2 0 -10 Q3 -3 0 0','#fff9ce')
  g.restore()
 }
 if(id==='c1')glow(151,34,12,'rgba(255,239,162,'+(.8*exp(-((v-.65)**2)/.04))+')')
 if(id==='c2')mouth(224,57.2,14,.25,e)
 if(id==='c3')mouth(165,116,40,-.2,e)
 if(id==='sanjaya'){
  mouth(808,476,122,.08,e)
  for(const [x,y,w,a] of [[750,282,133,.01],[890,295,83,.09]]){
   blink(x,y,w,a,'#9f5032',t,11.45)
   blink(x,y,w,a,'#9f5032',t,13.43)
  }
  const y=295+smooth((t-12.6)/2.5)*125
  ellipse(708,y,5,9,'#ffc47760');ellipse(706,y+3,2,3,'#ffe8ac')
 }
 if(id==='abhimanyu'){
  for(const at of [32.01,35.17,41.46,43.23]){
   blink(912,283,86,-.12,'#b35a37',t,at)
   blink(1077,250,119,-.12,'#b65d38',t,at)
  }
  mouth(1021,413,117,-.18,e)
  silk(1490,644,410,54,t)
 }
 if(id==='promise'){
  blink(1094,395,67,-.11,'#be6743',t,47.77)
  blink(1222,364,100,-.11,'#b9613f',t,47.77)
  blink(728,270,70,.58,'#844325',t,46.61)
  silk(1496,701,400,42,t)
 }
 if(id==='h3')mouth(181,99.5,21,0,e)
 if(id==='h1')silk(259,141,111,21,t)
 if(id==='h0')silk(17,80,114,23,t,-1)
 if(id==='b1'){
  for(let i=0;i<14;i++)spear(i*26-10,174,.04+1.01*smooth((v-i*.05)/.55),.73+rand(i)*.6)
 }
 if(id==='b3'){
  silk(142,66,56,7,t*1.6,-1)
  for(let i=0;i<8;i++){
   const side=i%2?1:-1,f=(i*.24+v*.91)%1
   spear(155+side*(92+f*92),110+f*95,-side*(.1+.26*f),.36+f*1.4)
  }
 }
 if(id==='b2'){
  g.save();g.translate(119,61);g.scale(.53,1);g.rotate(-t*8)
  for(let i=0;i<12;i++){
   g.rotate(PI/6)
   path('M-8 -32 L-5 -93 L6 -98 L10 -29Z','#522621')
   path('M-8 -32 L-5 -93 L-1 -93 L-3 -32Z','#b76528')
  }
  ellipse(0,0,32,33,'#a35a22');ellipse(0,0,27,27,'#de8938');ellipse(0,0,19,20,'#793316')
  ellipse(0,0,10,10,'#ffbb60')
  for(let i=0;i<8;i++){g.rotate(PI/4);ellipse(0,23,2,2,'#fbd296')}
  g.restore()
 }
 if(id==='chakravyuha'){
  // Cavalry running in opposing lanes between the ranks.
  for(let i=0;i<44;i++){
   const lane=i%4,a=rand(i+49)*6.28+(lane%2?1:-1)*v*.14
   const x=823+(208+lane*134)*cos(a),y=391+(111+lane*72)*sin(a)
   g.save();g.translate(x,y);g.scale((lane%2?1:-1)*Math.sign(-sin(a)),1)
   ellipse(6,5,12,2,'#50273850',.32)
   for(let k=0;k<4;k++)ellipse(k%2?4:-4,2,1,4,'#4a2832',.7*sin(21*t+k*3.7+i))
   ellipse(0,-2,7,3,'#633336');ellipse(6,-5,2,4,'#502a32',.51)
   ellipse(0,-7,2,4,'#322438');ellipse(0,-11,2,2,'#db9235')
   g.restore()
  }
  silk(817,827,45,9,t)
  for(let i=0;i<12;i++)glow(150+rand(i)*1380+v*26,160+rand(i+45)*540,130,'#ffd8a135')
 }
}
function render(t){
 const index=shots.findLastIndex(([start])=>start<=t)
 const [start,id,za,zb,ax,ay,bx,by]=shots[index],len=shots[index+1][0]-start
 const v=t-start,u=v/len,blend=.53*u+.47*smooth(u)
 g.fillStyle='#0f0c15';g.fillRect(0,0,W,H)
 if(id==='title'){
  g.save();g.textAlign='center'
  g.globalAlpha=smooth(v/.63)*smooth((duration-t)/.7)
  g.fillStyle='#fce1ad';g.font='86px Title,Georgia';g.fillText('CHAKRAVYUHA',720,391)
  g.fillStyle='#e19855';g.font='25px Georgia';g.fillText('T H E    T H I R T E E N T H    D A Y',720,465)
  g.restore();return
 }
 const insert=id.length===2,wide=insert?310:1672,tall=insert?174.5:941
 const img=insert?art[({b:'battle',h:'hero',c:'court'})[id[0]]+'-shots']:art[id]
 const z=(za+(zb-za)*blend)*1.022
 const x=clamp(ax+(bx-ax)*blend),y=clamp(ay+(by-ay)*blend)
 const front=id==='b3'||id==='b2'
 const shake=front?3:id==='b0'?12*exp(-v*4):0
 g.save()
 g.translate(W/2+shake*sin(55*t),H/2+shake*sin(t*43))
 g.scale(W*z/wide,H*z/tall)
 g.translate(-wide*Math.max(.505/z,Math.min(1-.505/z,x)),-tall*Math.max(.505/z,Math.min(1-.505/z,y)))
 if(insert){
  const q=Number(id[1])
  g.drawImage(img,q%2*836,Math.floor(q/2)*470,836,470,0,0,wide,tall)
 }else g.drawImage(img,0,0)
 const cel=Math.floor(t*12)/12
 let amp=0
 for(let j=0;j<1800;j++)amp+=voice[Math.floor(cel*24000)+j]**2
 animation(id,cel,v,u,clamp(Math.sqrt(amp/1800)*6))
 g.restore()
 const interior=id[0]==='c'&&id!=='chakravyuha'||id==='sanjaya'||id==='hastinapura'
 const dirt=id[0]==='b'
 for(let i=0;i<(dirt?230:76);i++){
  const layer=rand(301+i),speed=1+layer*2
  let px=(rand(i)*1840+t*speed*(interior?6:72))%1840-200
  let py=(rand(i+500)*1100+1100-(t*speed*(interior?8:22))%1100)%1100-100+sin(t*2+i)*10
  if(dirt){py=H-((t*speed*122+i*101)%370);px=(px+v*185*speed)%W}
  const radius=.5+layer**5*(dirt?5:2.1)
  ellipse(px,py,radius,radius*.76,i%4===0?'#ffecb786':'#ffce893f')
 }
 if(dirt)for(let i=0;i<8;i++)glow(((i*187+v*230)%1800)-170,757+77*sin(i+t),330,'#ffb75e47')
 const vignette=g.createRadialGradient(720,390,240,720,390,879)
 vignette.addColorStop(0,'#1c0d2100');vignette.addColorStop(1,'#12091885')
 g.fillStyle=vignette;g.fillRect(0,0,W,H)
 const caption=cues.find(c=>t>=c.start-.06&&t<c.end+.18)
 if(caption){
  const shadow=g.createLinearGradient(0,575,0,H)
  shadow.addColorStop(0,'#0b071000');shadow.addColorStop(1,'#09050cef')
  g.fillStyle=shadow;g.fillRect(0,575,W,235)
  g.save();g.textAlign='center';g.shadowBlur=6;g.shadowColor='#100617'
  g.font='bold 19px Georgia';g.fillStyle='#ffcf86'
  g.fillText(caption.role.toUpperCase().split('').join(' '),720,684)
  g.font='33px Georgia';g.fillStyle='#fff6e4';g.fillText(caption.line,720,734,1300)
  g.restore()
 }
 const flash=exp(-(((t-15.1)/.17)**2))
 if(flash>.01){g.fillStyle='rgba(255,197,120,'+flash*.87+')';g.fillRect(0,0,W,H)}
 const fade=1-smooth(t/.85)*smooth((57.44-t)/.26)
 g.fillStyle='rgba(12,7,16,'+fade+')';g.fillRect(0,0,W,H)
}
if(process.argv.includes('--proof')){
 const proof=createCanvas(5*352,5*198),c=proof.getContext('2d')
 for(let i=0;i<shots.length-1;i++){
  render(shots[i][0]*.5+shots[i+1][0]*.5)
  c.drawImage(canvas,i%5*352,Math.floor(i/5)*198,352,198)
 }
 writeFileSync('.render/proof.jpg',proof.toBuffer('image/jpeg',95))
}else{
 const encoder=spawn('ffmpeg',['-y','-v','error','-f','rawvideo','-pixel_format','rgba','-video_size',W+'x'+H,'-framerate',String(F),'-i','pipe:0','-f','f32le','-ar','24000','-ac','1','-i','.render/mix.raw','-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-preset','veryfast','-c:a','aac','-b:a','96k','-movflags','+faststart','.render/Chakravyuha.mp4'],{stdio:['pipe','inherit','inherit']})
 for(let frame=0;frame<duration*F;frame++){
  render(frame/F)
  if(!encoder.stdin.write(Buffer.from(canvas.data())))await once(encoder.stdin,'drain')
  if(frame%240===0)console.log(frame/F)
 }
 encoder.stdin.end()
 const [code]=await once(encoder,'exit')
 if(code)throw Error('Opening render failed')
}

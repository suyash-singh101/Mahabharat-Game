import {mix,ease,cel} from '../engine/promise/stage.js'
import {skinMesh} from '../engine/cinema/face.js'

export {voice} from './readings.mjs'

// x, y and radii in one 836x470 panel. Mouth edges use the same split
// topology as the prologue so a consonant can fully seal over painted teeth.
const marks={
 echo0:['Abhimanyu',[239,275,184,186,195,188,18],[[263,130,11,6,-.2]]],
 rider:['Abhimanyu',[541,573,153,143,153,143,10],[[523,116,8,4],[556,96,12,5]]],
 teaching:['Drona',[238,282,236,239,236,239,12],[[248,165,17,5],[294,185,9,4]]],
 road0:['Sumitra',[284,322,220,225,220,225,12],[[292,158,19,8],[334,174,10,7]]],
 road1:['Abhimanyu',[402,480,238,218,238,218,20],[[367,150,27,11],[466,111,35,14]]],
 road3:['Bhima',[351,415,152,148,152,148,19],[]],
 bhima0:['Bhima',[395,456,167,184,188,212,38],[[436,119,11,7,.4],[482,143,9,5,.3]]],
 bhima2:['Abhimanyu',[374,417,181,173,191,181,16],[[343,125,15,9,-.33],[416,101,20,10,-.31]]],
 listen0:['Sumitra',[391,479,249,256,258,273,23],[[404,129,33,12,.08],[500,160,13,11,.46]]],
 listen1:['Abhimanyu',[409,501,272,251,272,251,26],[[349,142,37,17,-.33],[495,102,43,16,-.24]]],
 listen3:['Abhimanyu',[410,497,171,169,194,186,41],[[379,114,29,10,-.2],[489,103,26,9,.11]]],
 sons0:['Lakshmana',[365,410,226,214,226,214,13],[[331,166,19,7,-.03],[407,142,16,9,-.46]]],
 sons1:['Duryodhana',[469,538,177,178,181,196,28],[[474,88,18,8,0],[556,111,16,8,.39]]],
 intercept1:['Duryodhana',[342.5,414.5,162,178,191,210,44],[[370,98,17,8,.23],[430,126,10,7,.55]]],
 sons3:['Duryodhana',[414,545,180,184,233,239,72],[[414,76,31,9,-.12],[547,88,30,8,.18]]],
 bow0:['Karna',[557,586,161,156,169,158,10],[[573,92,17,6,-.35]]],
 bow3:['Abhimanyu',[717.7,725,280.9,283,280.9,283,4.25],[[721,267,2,1],[732,271,3,1]]],
 bow1:[null,null,[[554,88,32,10,-.52]]],
 debt0:['Drona',[418,501,268,277,268,277,22],[[428,159,26,8,.34],[510,190,12,7,.57]]],
 debt1:['Karna',[336,422,256,234,281,245,30],[[382,112,33,10,-.54],[282,185,13,7,-.74]]],
 debt3:[null,null,[[196,210,108,23,.16],[641,221,106,23,-.11]]],
 wheel3:[null,null,[[422,119,14,8,-.22],[497,117,19,8,.02]]],
 dust2:[null,null,[[395,36,10,5,.2],[428,41,10,5,.3]]],
 ash1:[null,null,[[249,295,23,12,-.8],[332,212,31,14,-.83]]],
 home2:['Arjuna',[359,409,163,174,163,174,14],[[358,99,18,6],[417,114,14,5]]]
}
const closed={
 bow3:[280.9,280.6,280.5,280.6,280.8,281,281.3,281.7,282.1,282.6,283],
 teaching:[236,233,230,229,228,228,228,229,231,234,239],
 debt0:[268,264,262,261,260,260,260,262,265,269,277],
 listen1:[272,264,259,255,252,249,247,246,246,247,251],
 sons0:[226,224,221,219,218,216,215,214,214,213,213],
 rider:[154,151,149,147,146,145,144,144,144,144,143],
 road0:[220,219,219,219,219,219,219,220,221,222,225],
 road1:[238,231,227,224,222,220,219,218,218,218,218],
 road3:[155,152,149,146,144,143,142,142,143,145,150],
 home2:[164,163,163,162,162,163,164,165,166,169,174]
}
const traces={
 echo0:[[186,182,180,178,177,176,176,177,179,182,188],[186,195,198,196,195,193,192,191,190,189,188]],
 bhima0:[[188,177,171,167,165,166,169,172,175,179,184],[188,194,196,198,201,205,209,212,207,198,184]],
 bhima2:[[186,181,178,176,175,174,174,175,176,178,182],[186,194,191,189,187,186,185,184,183,182,182]],
 listen0:[[257,253,249,246,244,242,242,244,246,250,256],[257,259,258,258,259,260,262,264,267,271,275]],
 listen3:[[194,170,165,163,161,160,160,161,164,169,186],[194,190,186,183,181,180,179,180,182,184,186]],
 sons1:[[180,173,168,164,162,160,161,163,165,173,197],[180,180,179,179,180,181,183,185,188,192,197]],
 bow0:[[167,164,161,159,157,156,156,156,156,157,158],[167,171,169,167,165,163,162,161,160,159,158]],
 debt1:[[268,258,253,247,242,238,235,234,235,238,245],[268,275,269,263,258,254,250,248,247,246,245]]
}
const arch=(a,b,lift)=>Array.from({length:11},(_,i)=>mix(a,b,i/10)-lift*Math.sin(i*.314159))
function modelFor(id,m,actor,eyes){
 const [left,right,ta,tb,ba,bb,height]=m
 const base=ta===ba&&tb===bb
 const rest=closed[id]?.slice()||arch(ta,tb,height*.26)
 const top=base?rest.slice():arch(ta,tb,height*.31)
 const bottom=base?rest.slice():arch(ba,bb,height*.09)
 // Trace the source paint at ten equal intervals. Closing the lips moves
 // the original teeth out of view while preserving the expression at the corners.
 const trace=traces[id]
 if(trace){
  top.splice(0,11,...trace[0])
  bottom.splice(0,11,...trace[1])
  rest.splice(0,11,...top.map((a,i)=>.59*a+.41*bottom[i]))
 }
 // The right corner falls steeply away in this three-quarter view.
 if(id==='intercept1')rest.splice(0,11,185,181,178,176,175,175,176,178,181,186,189)
 if(id==='bhima0')rest.splice(0,11,188,181,178,177,177,178,180,182,185,189,193)
 if(id==='listen3')rest.splice(0,11,190,183,179,176,174,173,173,174,176,180,185)
 // Extra samples at the sharp corners of Duryodhana's
 // open mouth. The nearly vertical far lip would otherwise leave a
 // sliver of the painted tooth and beard attached to the lower lip.
 if(id==='intercept1'){
  top.splice(0,11,187,179,175,172,169,167,165,164,163,162,162,162,163,164,165,166,168,170,171,173,182)
  bottom.splice(0,11,187,192,192,192,192,192,192,192,193,193,194,195,196,198,199,201,204,209,212,207,182)
 }
 // Seal the two boundary columns outside the mouth on the same vertex.
 // Without this a split extends across the entire cheek to the film edge.
 if(id==='sons3'){
  top.splice(0,11,229,193,166,151,146,145,147,150,161,191,232)
  bottom.splice(0,11,229,235,235,234,235,235,236,238,240,239,232)
  rest.splice(0,11,200,192,183,178,174,172,173,174,179,190,201)
 }
 for(const i of [0,top.length-1]){
  const y=(top[i]+bottom[i])*.5
  top[i]=bottom[i]=y
 }
 return {actor,step:id==='bow3'?3:undefined,left,right,height,rest,top,bottom,cx:418,cy:235,distance:2710,turn:0,chin:(ba+bb)/2+height*2,controls:(x,y)=>{
  for(const [a,b,w,h] of eyes){
   if(Math.abs(x-a)>2.5*w||Math.abs(y-b)>5*h)continue
   const pt=(dx,dy,r)=>Math.exp(-(((x-a+dx*w)/w)**2+((y-b+dy*h)/(r*h))**2))
   const side=a<eyes[0][0]+1?-1:1
   return [pt(side*.45,2.42,1.57),pt(-side,2,1.22),side,pt(0,0,1.04),pt(0,-2,1.8)]
  }
 }}
}
// A strip of tissue between the two rows of the original *moving* skin.
// Both edges are copied in 3D after all posing. The strip has no transform,
// screen-space anchor, or face selection of its own.
function bindInterior(group,model,mesh,first,stride,n){
 const face=mesh.geometry.attributes.position
 const {points,material}=cel(group,3.1,[0,0,180,64],c=>{
  const g=c.createLinearGradient(0,0,0,64)
  g.addColorStop(0,'#35191a');g.addColorStop(.5,'#2a131b')
  g.addColorStop(.88,'#672a26');g.addColorStop(1,'#3c1b1b')
  c.fillStyle=g;c.fillRect(0,0,180,64)
  c.fillStyle='#84352f';c.beginPath();c.ellipse(89,57,51,13,0,0,Math.PI*2);c.fill()
 },{segments:[n,1],density:1})
 // In a closed or rounded syllable, enamel falls into shadow.
 const opening=material.uniforms.gap={value:0}
 const light=material.uniforms.enamel={value:0}
 material.fragmentShader=`
  varying vec2 q;
  uniform sampler2D sheet;
  uniform float gap,enamel,alpha;
  void main(){
   vec4 paint=texture2D(sheet,q);
   // Measure from the upper gum in units of maximum jaw travel. A row
   // painted in UV space stretches down as a character opens their mouth.
   float side=abs(q.x-.5)*2.;
   float height=(1.-q.y)*gap;
   float tooth=(1.-smoothstep(.088,.123,height))*(1.-smoothstep(.61,.81,side));
   vec3 ivory=mix(vec3(.94,.76,.61),vec3(.36,.17,.15),min(1.,side*1.28));
   paint.rgb=mix(paint.rgb,ivory,tooth*enamel*smoothstep(.055,.16,q.y));
   gl_FragColor=paint*alpha;
  }`
 const v=face.array,m=points.array
 // Reject contours sampled from someone else's face before a shot can play.
 const [,,a,b,c,d,h]=marks[group.userData.portrait][1]
 mesh.userData.seam={first,stride,n,actor:model.actor,left:model.left,right:model.right,y:model.rest[5],height:h}
 const y=model.rest[5]
 if(y<Math.min(a,b)-h || y>Math.max(c,d)+h)throw Error('Mismatched contour for '+model.actor)
 return sound=>{
  opening.value=sound.open
  light.value=ease(sound.open,.075,.32)*(.47+.92*sound.teeth)*(1-.86*sound.round)
  for(let i=0;i<=n;i++){
   const a=(first+i)*3,b=a+stride*3,j=i*3,k=j+(n+1)*3
   for(let q=0;q<3;q++){
    m[j+q]=v[a+q]
    m[k+q]=v[b+q]
   }
   // A tiny ink edge covers the seam at rest on open-mouthed paintings.
   if(model.top[5]!==model.bottom[5]){
    const edge=(group.userData.portrait==='intercept1'?.012:.006)*(model.right-model.left)*Math.sin(i*Math.PI/n)
    m[j+1]-=edge;m[k+1]+=edge
   }
  }
  points.needsUpdate=true
 }
}
const paired={road0:{Sumitra:'road0',Abhimanyu:'rider'},bow0:{Karna:'bow0',Drona:'teaching'}}
export function performer(group,id,paint,depth,block,role){
 const portrait=paired[id]?.[role]??id
 if(paired[id]&&!paired[id][role])throw Error('Missing portrait for '+id+' '+role)
 group.userData.portrait=portrait
 const [actor,lip,eyes]=marks[portrait]||[null,null,[]]
 let skin,interior,mesh
 if(lip){
  const model=modelFor(portrait,lip,actor,eyes)
  model.bindSeam=(surface,...args)=>{
   mesh=surface
   interior=bindInterior(group,model,surface,...args)
  }
  skin=skinMesh(group,3,[0,0,836,470],paint,depth,model,portrait)
 }else{
  mesh=cel(group,3,[0,0,836,470],paint,{segments:[144,90],density:id==='yesterday0'||id==='earth0'||id==='sons2'?2:1.16}).mesh
  const p=mesh.geometry.attributes.position
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=depth(x,y)
   p.setXYZ(i,x-(x-418)*z/2710,y-(y-235)*z/2710,z)
  }
 }
 const v=mesh.geometry.attributes.position,base=v.array.slice()
 // Both the actor weights and eyelids must be bound to the UVs of the
 // actual face. A regular plane has the wrong row and column spacing.
 if(lip){
  const uv=mesh.geometry.attributes.uv
  for(let i=0;i<v.count;i++){
   const s=1-base[i*3+2]/2710
   const dx=base[i*3]-418-(836*uv.getX(i)-418)*s
   const dy=base[i*3+1]-235-(235-470*uv.getY(i))*s
   if(Math.abs(dx)+Math.abs(dy)>.001)throw Error('Unregistered face '+portrait)
  }
 }
 const motion=block(v,base)
 // Brief eye narrowing uses the existing painted lids, with no projected
 // patches. Time it to a reaction and leave the listening holds still.
 const narrow={debt3:[.48,.26],road0:[.32,.18],road1:[.37,.17],listen0:[.61,.21],bhima2:[.31,.18],listen1:[.62,.23],home2:[.72,.19],debt1:[.33,.17],sons1:[.16,.16],ash1:[.48,.21]}[portrait]
 const eyelids=[]
 if(narrow)for(let i=0;i<v.count;i++){
  const z=base[i*3+2],x=(base[i*3]-418)/(1-z/2710)+418,y=(base[i*3+1]-235)/(1-z/2710)+235
  for(const [a,b,w,h,r=0] of eyes){
   const dx=x-a,dy=y-b,l=dx*Math.cos(r)+dy*Math.sin(r),d=dy*Math.cos(r)-dx*Math.sin(r)
   const weight=(1-ease(Math.abs(l),w*.52,w*1.21))*(1-ease(Math.abs(d),h*.92,h*2.7))
   if(weight>0)eyelids.push([3*i,weight*(h*.15-d)*.24,r])
  }
 }
 return (t,u,take)=>{
  const sound={...take.speech(actor)}
  const beat=ease(u,.16,.73)
  if(skin){
   // Keep a complete seal through each voiced bilabial, including shouts.
   const surprise=id==='bhima2'||id==='sons1'||id==='intercept1'
   const lower=id==='home2'||id==='listen0'
   const glance=ease(u,.26,.34)-.23*ease(u,.36,.51)
   const inward=id==='listen1'?-.34:id==='debt1'?.21:surprise?-.36:0
   // The eyes leave the field during “I know” and lead the chin back
   // towards the entrance before he finishes asking Sumitra to wait.
   const search=id==='listen1'?ease(t,1.14,1.38)-ease(t,4.62,4.86):0
   skin({frown:0,skew:0,lookX:inward*glance+.29*search,lookY:lower?.26*glance:.44*search,
    knit:beat*(lower?.36:.19),raise:(surprise?.36:-.13)*beat,asym:.05,arch:.08*beat,squint:beat*(surprise?.07:.27)},sound,[])
  }else v.array.set(base)
  if(narrow&&u>0){
   const moment=(u-narrow[0])*(t/u),k=ease(moment,-narrow[1],0)*(1-ease(moment,.026,narrow[1]*1.55))
   for(const [j,d,r] of eyelids){
    v.array[j]-=k*d*Math.sin(r);v.array[j+1]+=k*d*Math.cos(r)
   }
  }
  motion(t,u)
  interior?.(sound)
  v.needsUpdate=true
 }
}

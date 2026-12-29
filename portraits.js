import * as T from 'three'
import {paint} from './pigment.js'

const {sin,cos,PI,abs,exp,pow}=Math
const feather=(x,w)=>exp(-((x/w)**2))
// Orthographic landmarks in the four 400-unit cells of the character sheet.
// Cross sections specify height, cheek width, forward projection and nape depth.
const profiles={
 Abhimanyu:{eyes:[209,150,65,38],mouth:[214,274,42,2],nose:[211,226,30],scale:.00158,
  rows:[[4,58,55,110],[30,115,112,155],[85,145,146,177],[126,143,158,181],[150,137,156,178],[182,133,159,167],[215,124,154,148],[255,119,148,117],[295,105,143,52],[321,83,131,3],[347,46,126,-65],[357,26,118,-87],[360,2,110,-109]]},
 Bhima:{eyes:[602,141,66,39],mouth:[603,264,51,2],nose:[604,212,40],scale:.00155,
  rows:[[3,83,78,115],[40,132,129,169],[96,150,154,172],[141,143,153,180],[174,140,161,169],[226,132,166,130],[263,131,155,81],[298,127,145,44],[330,92,128,-12],[360,48,126,-73],[366,6,104,-97]]},
 Sanjaya:{eyes:[217,538,61,36],mouth:[220,669,54,6],nose:[220,617,38],scale:.00154,
  rows:[[404,87,99,126],[440,131,128,172],[501,139,165,174],[538,136,154,169],[575,138,164,161],[618,133,157,139],[669,133,163,84],[713,121,154,30],[765,70,140,-52],[784,32,130,-82],[789,5,119,-108]]},
 Dhritarashtra:{eyes:[605,537,62,0],mouth:[606,660,44,5],nose:[604,605,41],scale:.00162,
  rows:[[402,133,136,130],[458,147,147,170],[505,142,168,172],[537,138,155,169],[585,143,165,163],[617,151,169,130],[660,150,177,82],[707,145,181,13],[747,122,186,-42],[798,79,183,-89]]}
}
function dimensions(rows,y){
 let i=1
 while(i<rows.length-1&&rows[i][0]<y)i++
 const a=rows[i-1],b=rows[i]
 return a.map((v,k)=>T.MathUtils.lerp(v,b[k],(y-a[0])/(b[0]-a[0])))
}
function volume(parent,geo,material){
 const m=new T.Mesh(geo,material)
 parent.add(m)
 return m
}
// Tapered locks follow curved centre lines with flattened sections and pointed tips.
export function lock(parent,color,w,pts,depth=.72){
 const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)))
 const geo=new T.TubeGeometry(curve,16,1,9)
 const attr=geo.attributes.position
 const v=new T.Vector3()
 for(let i=0;i<=16;i++){
  const u=i/16,mid=curve.getPointAt(u),r=w*pow(sin(.42+u*2.719),.7)
  for(let j=0;j<10;j++){
   const idx=i*10+j
   v.fromBufferAttribute(attr,idx).sub(mid).multiplyScalar(r)
   v.z*=depth
   v.add(mid)
   attr.setXYZ(idx,v.x,v.y,v.z)
  }
 }
 geo.computeVertexNormals()
 return volume(parent,geo,paint(color))
}
export function portrait(head,id,oval){
 const spec=profiles[id],{rows,scale,eyes:[cx,cy],nose:[nx,ny,nw],mouth:[mx,my,mw,curve]}=spec
 const mat=paint(0xffffff,spec),king=id==='Dhritarashtra',boy=id==='Abhimanyu',sage=id==='Sanjaya'
 const dark=king?0xf4d9b5:0x281d29
 const pos=[],uv=[],indices=[],hinge=[]
 const p=112, first=rows[0][0],last=rows.at(-1)[0]
 // Use two independent lip margins. Both attach to the same continuous cheeks.
 const heights=[...Array.from({length:81},(_,j)=>first+(my-first)*j/80),...Array.from({length:37},(_,j)=>my+(last-my)*j/36)]
 heights.forEach((height,j)=>{
  const [_,rx,front,back]=dimensions(rows,height)
  for(let i=0;i<=p;i++){
   const a=(i/p-.5)*PI,dx=rx*sin(a)
   const u=cx+dx+(mx-cx)*feather(height-my,59)
   const x=u-mx
   const y=height+curve*Math.min(1,(x/mw)**2)*feather(height-my,18)
   const arch=pow(Math.max(0,cos(a)),.75)
   let z=(front-back)*.5+(front+back)*.5*arch
   // Sculpt the cheekbones, eye sockets, nasal bridge, tip and nostrils.
   z+=arch*(6*feather(abs(dx)-75,36)*feather(y-cy-35,26)
     -6*feather(abs(dx)-65,36)*feather(y-cy,22)
     +21*feather(u-nx,18)*feather(y-ny+36,47)
     +34*feather(u-nx,nw*.58)*feather(y-ny+8,15)
     +12*feather(abs(u-nx)-nw*.65,11)*feather(y-ny,9)
     +7*feather(x,51)*feather(y-my,19))
   const amount=j>80?Math.max(0,1-(x/mw)**2)*feather(height-my,47):0
   pos.push(dx*scale,(cy-y)*scale,z*scale)
   // The outer cheek curves away from the projection. Keep ear and earring
   // details on the ear geometry instead of sampling them onto the jaw.
   const edge=T.MathUtils.smoothstep(abs(dx),94,127)
   uv.push(u-(boy?Math.sign(dx)*edge*feather(y-234,97)*(dx>0?16:8):0),y)
   hinge.push(0,-.031*amount,-.004*amount)
   const k=j*(p+1)+i
   if(i&&j&&j!==81)indices.push(k-p-2,k-1,k,k-p-2,k,k-p-1)
  }
 })
 const geo=new T.BufferGeometry()
 for(const [name,arr,size] of [['position',pos,3],['uv',uv,2],['hinge',hinge,3]])geo.setAttribute(name,new T.Float32BufferAttribute(arr,size))
 geo.setIndex(indices);geo.computeVertexNormals()
 volume(head,geo,mat)
 // Join the two margins inside the mouth. Keeping the lip seam and the
 // interior on the very same vertices prevents holes when viewed side-on.
 const [,,f]=dimensions(rows,my)
 const y=(cy-my)*scale
 const inside=[],bones=[],faces=[],rgb=[]
 for(let row=0;row<5;row++){
  const a=[0,.135,.23,.75,1][row]
  const tint=new T.Color([0xf6b286,0xeecbb2,0x300f1a,0x3a1424,0x702b32][row])
  for(let i=0;i<=p;i++){
   const idx=(80*(p+1)+i)*3
   const k=row*(p+1)+i
   inside.push(...pos.slice(idx,idx+3))
   const src=idx+(p+1)*3
   bones.push(0,hinge[src+1]*a,hinge[src+2]*a)
   rgb.push(tint.r,tint.g,tint.b)
   if(i&&row)faces.push(k-p-2,k-1,k,k-p-2,k,k-p-1)
  }
 }
 const lining=new T.BufferGeometry()
 lining.setIndex(faces)
 lining.setAttribute('position',new T.Float32BufferAttribute(inside,3))
 lining.setAttribute('hinge',new T.Float32BufferAttribute(bones,3))
 lining.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 volume(head,lining,new T.ShaderMaterial({
  uniforms:{jaw:mat.uniforms.jaw},side:T.DoubleSide,vertexColors:true,
  vertexShader:'varying vec3 v;uniform float jaw;attribute vec3 hinge;void main(){v=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position+jaw*hinge,1.);}',
  fragmentShader:`varying vec3 v;void main(){gl_FragColor=vec4(v,1.);
   #include <colorspace_fragment>
  }`
 }))
 // Rear cranium, ear cartilage, earrings, sideburns.
 oval(head,dark,0,.078,-.073,.226,.238,.203)
 oval(head,boy?0xb35b39:sage?0x50313a:king?0xe1bb92:0xa35735,0,-.061,-.004,.194,.172,.134)
 for(const s of [-1,1]){
  oval(head,0xb46140,s*.23,-.051,.007,.051,.088,.043).rotation.z=-s*.19
  oval(head,0x71362c,s*.246,-.052,.041,.021,.05,.012)
  lock(head,0xce794b,.008,[[s*.229,-.075,.051],[s*.253,-.046,.06],[s*.25,-.018,.056],[s*.23,-.032,.052]])
  if(boy||king)oval(head,0xe69d3c,s*.236,-.129,.041,.032,.034,.026)
  const side=king?0xf6e1bf:sage?0x55434c:dark
  lock(head,side,sage?.026:.036,[[s*.174,.192,.103],[s*.209,.075,.092],[s*.216,-.018,.078],[s*.19,-.097,.112]])
  if(king||sage){
   const beard=king?0xf4d8ad:0x47343a
   for(let i=0;i<5;i++){
    const x=.04*i
    lock(head,beard,.062,[[s*.185,-.1,.025],[s*(.186-x*.33),-.2,.065],[s*(.17-x*.44),-.291,.131],[s*(.15-x*.73),king?-.45-i*.029:-.32-i*.012,.204]])
   }
  }
  if(!boy&&!sage){
   const col=king?0xffdfb4:dark
   const z0=f*scale
   lock(head,col,king?.021:.012,[[.002*s,y+.043,z0+.007],[s*.059,y+.036,z0+.006],[s*.115,y-.003,z0-.014],[s*.157,y+(king?.01:.048),z0-.066]])
  }
 }
 if(king){
  for(let i=-5;i<=5;i++){
   const edge=abs(i)/5
   lock(head,i%2?0xe3b998:0xf7dab7,.045,[[i*.029,-.27,.238],[i*.03,-.378+.077*edge,.317-.043*edge],[i*.027-.024,-.48+.096*edge,.344],[i*.019-.064,-.642+.124*edge,.385]])
  }
 }else{
  const hairBase=new T.Group();head.add(hairBase)
  oval(hairBase,dark,0,.183,-.04,.264,.148,.259)
  if(boy){
   // Swept curls split into a crown, temples and softer locks at the nape.
   oval(hairBase,dark,0,.056,-.183,.264,.249,.161)
   for(let i=0;i<17;i++){
    const a=(i/17)*PI*2,h=.139+.092*cos(a)+sin(7*a)*.022
    const point=(off,r,y)=>[sin(a+off)*r,y,cos(a+off)*r-.036]
    lock(hairBase,i%3?dark:0x352530,.079,[point(-.38,.126,.28),point(-.08,.209,h+.063),point(.14,.284,h-.008),point(.312,.305+.016*sin(i),h+.039)])
   }
   for(const s of [-1,1])for(let i=0;i<5;i++){
    const h=.09-i*.048
    lock(hairBase,i%2?0x332331:dark,.076,[[s*.139,h+.098,-.193],[s*.226,h,-.141],[s*.281,h-.043,-.135],[s*(.291-i*.012),h-.016,-.072]])
   }
   for(const s of [-1,1]){
    for(let i=0;i<5;i++){
     const y=.26-i*.061
     lock(hairBase,i%2?0x291e28:0x3a262d,.034,[[s*.15,y,.104],[s*.24,y+.042,.087],[s*(.315+.02*cos(i*7)),y+.009,.067],[s*(.32-.044*sin(i*4.8)),y-.006,.031],[s*(.312+.035*cos(i*2.7)),y+.037,.003]])
    }
   }
   lock(hairBase,dark,.035,[[.121,.24,-.08],[.023,.322,.048],[-.125,.345,.081],[-.213,.293,.11],[-.24,.337,.102]])
   lock(hairBase,0x35252a,.027,[[.07,.23,.073],[.128,.314,.056],[.225,.29,.012],[.271,.255,-.066],[.325,.293,-.103]])
   lock(hairBase,dark,.02,[[.143,.22,.168],[.221,.181,.142],[.239,.096,.118],[.192,.068,.155],[.208,.031,.155]])
   lock(hairBase,dark,.052,[[.126,.244,.132],[.02,.21,.221],[-.107,.133,.218],[-.185,.157,.174]])
   lock(hairBase,0x34212a,.028,[[.051,.205,.222],[.023,.141,.244],[-.034,.113,.256],[-.07,.122,.23]])
  }else{
   oval(head,dark,0,sage?.059:.338,sage?-.303:-.119,.161,.143,.138)
   for(const s of [-1,1]){
    for(let i=0;i<4;i++)lock(head,i===2&&sage?0x9c7c76:dark,.042,[[s*.028,.246-i*.022,.118],[s*.151,.238-i*.033,.124],[s*.234,.192-i*.036,.052],[s*.217,.146-i*.032,-.109],[0,.115,-.273]])
   }
   for(const side of [-1,1]){
    lock(head,dark,.057,[[side*.012,.185,.187],[side*.12,.226,.171],[side*.218,.193,.112],[side*.246,.14,.029],[side*.222,.1,-.135]])
    lock(head,0x362230,.033,[[side*.08,.212,.163],[side*.146,.285,.153],[side*.204,.227,.088],[side*.242,.212,.023],[side*.248,.144,-.072]])
   }
   if(sage){
    lock(head,0x84716d,.014,[[-.232,.055,-.108],[-.264,.088,.007],[-.235,.081,.083],[-.189,.12,.154]])
    lock(head,dark,.016,[[.035,.225,.179],[-.02,.179,.233],[-.088,.163,.229],[-.119,.118,.231],[-.163,.115,.208]])
    for(const s of [-1,1])lock(head,0x46527a,.051,[[s*.068,.046,-.297],[s*.09,-.081,-.334],[s*.13,-.26,-.289],[s*.174,-.38,-.309]])
   }
  }
 }
 return (t,amp)=>{
  mat.uniforms.jaw.value=amp*.89
  mat.uniforms.gaze.value=boy?-3.6+1.95*sin(t*1.1):sage?4.2+1.7*sin(t*.87):1.2
  mat.uniforms.brows.value=boy&&t>49?5:-2-amp*3
  mat.uniforms.blink.value=T.MathUtils.clamp(1.28-abs(sin(t*1.13+(boy?.18:.94)))*12,0,1)

 }
}

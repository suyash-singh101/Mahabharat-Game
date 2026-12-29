import * as T from 'three'
import {paint} from './pigment.js'
const {PI,sin,cos}=Math
const loader=new T.TextureLoader()
function hills(scene,name,radius,h,base,repeat){
 const tex=loader.load('./prologue/'+name+'.webp')
 tex.colorSpace=T.SRGBColorSpace
 tex.wrapS=T.MirroredRepeatWrapping
 tex.repeat.set(repeat,1)
 const shell=new T.CylinderGeometry(radius,radius,h*2,96,2,true)
 // Extend the upper rim with the last painted sky colour on steep camera angles.
 const uv=shell.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setY(i,Math.min(.999,uv.getY(i)*2))
 const backdrop=new T.Mesh(shell,
  new T.MeshBasicMaterial({map:tex,side:T.BackSide,fog:false}))
 backdrop.position.y=base+h
 backdrop.rotation.y=-PI/repeat+.08
 scene.add(backdrop)
 return backdrop
}

const noise=`
 float hash(vec2 v){vec3 b=fract(v.xyx*vec3(.1031,.1030,.0973));b+=dot(b,b.yzx+33.33);return fract((b.x+b.y)*b.z);}
 float mark(vec2 v){vec2 a=floor(v),f=smoothstep(vec2(0.),vec2(1.),fract(v));
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);}
`
function ground(scene,court){
 const mat=new T.ShaderMaterial({
  defines:court?{HALL:1}:{},
  vertexShader:`varying vec3 wp;void main(){
   wp=(modelMatrix*vec4(position,1.)).xyz;
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`,fragmentShader:`
  varying vec3 wp;
  ${noise}
  void main(){
   vec2 p=wp.xz;
   float distanceToEye=length(wp-cameraPosition);
   float rough=mark(p*vec2(1.,2.69))*.42+mark(p*vec2(3.,8.))*.28+mark(p*.42)*.3;
   float fine=mark(p*vec2(22.,110.))-.5;
   #ifdef HALL
    vec2 tile=fract(p*.45);
    float seam=min(min(tile.x,tile.y),min(1.-tile.x,1.-tile.y));
    vec3 c=mix(vec3(.057,.039,.094),vec3(.26,.138,.19),rough);
    c+=hash(floor(p*.45))*.025;
    c*=.78+.22*smoothstep(.0,.009,seam);
    vec2 f=mat2(.62,-.785,.785,.62)*vec2(p.x*.73,p.y*1.36);
    float spot=1.-smoothstep(.294,.39,max(abs(fract(f.x)-.5),abs(fract(f.y)-.5))+.03*fine);
    float beam=1.-smoothstep(1.22,1.55,abs(p.y-3.1+p.x*.37));
    c+=beam*(.13+spot*.9)*vec3(1.08,.52,.16);
    c+=vec3(.13,.06,.034)*mark(p*vec2(.4,26.))*beam;
    c=mix(c,vec3(.22,.138,.21),smoothstep(8.,20.,distanceToEye));
   #else
    vec3 c=mix(vec3(.36,.125,.068),vec3(.99,.555,.217),rough);
    c+=vec3(.14,.079,.048)*mark(p*vec2(.17,.38));
    float strokes=mark(p*vec2(4.,28.)+rough*3.);
    c+=vec3(.087,.043,.037)*(strokes-.56);
    c=mix(c,vec3(.84,.452,.241),.17+.11*mark(p*.23));
    c=mix(c,vec3(.9,.474,.257),smoothstep(15.,43.,length(p)));
   #endif
   gl_FragColor=vec4(c+fine*.024,1.);
   #include <colorspace_fragment>
  }`})
 const floor=new T.Mesh(new T.PlaneGeometry(court?34:108,court?34:108),mat)
 floor.rotation.x=-PI/2
 scene.add(floor)
 return floor
}

export function palace({group,mesh,ball,tube,cone,cube}){
 const hall=new T.Scene()
 hall.background=new T.Color(0x564260)
 hall.fog=new T.FogExp2(0x68516e,.054)
 hills(hall,'palace',15,19,-3.8,2)
 ground(hall,true)
 hall.add(new T.HemisphereLight(0xffd8c0,0x976592,1.62))
 const key=new T.DirectionalLight(0xffbd78,3.1)
 key.position.set(-5,6,2);hall.add(key)
 const stone=0x604155,sand=0x885c59,bronze=0x985127,gilt=0xd18a37,edge=0xffc369
 const step=new T.BoxGeometry()
 for(let i=0;i<5;i++){
  mesh(hall,step,stone,0,i*.14,.08,5.52-i*.46,.14,4.5-i*.47)
  mesh(hall,step,sand,0,i*.14+.062,.08,5.56-i*.46,.033,4.55-i*.47)
 }
 for(const side of [-1,1]){
  for(let j=-1;j<3;j++){
   const col=group(hall,side*5.4,0,j*5)
   mesh(col,new T.CylinderGeometry(.56,.73,8,12),stone,0,4,0,1,1)
   for(const [y,r,h] of [[.14,1,.28],[.32,.94,.1],[.6,.86,.52],[.94,.93,.14],[1.13,.77,.14],[1.96,.714,.08],[5.13,.69,.14],[5.4,.71,.14],[6.12,.96,.22]]){
    mesh(col,tube,sand,0,y,0,r,h)
   }
   for(let i=0;i<12;i++){
    const a=i*PI/6
    mesh(col,ball,stone,.71*sin(a),5.76,.71*cos(a),.19,.56,.19)
   }
  }
 }
 const throne=group(hall,0,.65,0)
 mesh(throne,cube,bronze,0,.209,-.025,1.48,.38,.847)
 mesh(throne,cube,0x982a24,0,.419,.034,1.396,.081,.891)
 function arch(w,h,z,col){
  const line=new T.Shape()
  line.moveTo(-w,0);line.lineTo(-w,h-.5)
  line.quadraticCurveTo(-w,h,-.57*w,h)
  line.bezierCurveTo(-.22*w,h,0,h+.35,0,h+.35)
  line.bezierCurveTo(0,h+.35,.22*w,h,.57*w,h)
  line.quadraticCurveTo(w,h,w,h-.5)
  line.lineTo(w,0);line.closePath()
  const m=new T.Mesh(new T.ExtrudeGeometry(line,{depth:.075,bevelSize:.034,bevelThickness:.023,bevelSegments:2}),paint(col))
  m.position.set(0,0,z);throne.add(m)
 }
 arch(.99,2.57,-.63,bronze);arch(.926,2.494,-.542,gilt)
 arch(.84,2.405,-.449,0x67353a);arch(.76,2.314,-.37,0x462532)
 for(const s of [-1,1]){
  mesh(throne,cube,bronze,.91*s,1.15,-.4,.14,2.3,.18)
  mesh(throne,ball,gilt,.91*s,2.31,-.4,.122,.16)
  for(const y of [.15,.28,1.92,2.05,2.22])mesh(throne,cube,gilt,.91*s,y,-.4,.188,.058,.209)
  const lion=group(throne,s*.64,.64,.51)
  mesh(lion,cube,bronze,0,-.39,-.36,.32,.92,1.03)
  mesh(lion,cube,gilt,0,.11,-.31,.365,.089,1.02)
  mesh(lion,ball,gilt,0,.025,.148,.202,.229,.17)
  for(let j=0;j<14;j++){
   const a=j*PI/7
   mesh(lion,ball,bronze,.225*sin(a),.24*cos(a),.074,.062,.109,.083).rotation.z=-a
  }
  for(const side of [-1,1]){
   mesh(lion,ball,0x462236,.079*side,.042,.294,.037,.016,.014).rotation.z=.39*side
   mesh(lion,ball,edge,.048*side,-.066,.29,.073,.049)
   mesh(lion,ball,gilt,.155*side,.181,.159,.055,.06)
  }
  mesh(lion,ball,0x653225,0,-.019,.341,.041,.03)
 }
 // Broad shafts of sunlight slant across the space behind the throne.
 for(let j=0;j<4;j++){
  const shaft=new T.Mesh(new T.PlaneGeometry(22,j===1?.37:1.06),new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 v;void main(){float edge=smoothstep(.0,.09,min(v.y,1.-v.y));gl_FragColor=vec4(1.,.48,.18,.34*edge*(1.-smoothstep(.08,.78,v.x)));}'
  }))
  shaft.position.set(-1,2.18+j*.88,-2.5+j*.24);shaft.rotation.z=-.47;hall.add(shaft)
 }
 return hall
}
export function field(){
 const field=new T.Scene()
 field.fog=new T.FogExp2(0xe7aa82,.025)
 field.background=new T.Color(0x778ca9)
 const sky=hills(field,'horizon',49,68,-10.3,2)
 sky.position.z=5
 ground(field,false)
 field.add(new T.HemisphereLight(0xffdfbf,0xba89a6,1.32))
 const sun=new T.DirectionalLight(0xffbd74,3.44)
 sun.position.set(6,4,-4);field.add(sun)
 return field
}

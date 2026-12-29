import * as T from 'three'
import {vec} from '../native-rig/anatomy.mjs'
import {clamp,mix,smooth} from './math.mjs'
const {PI,sin,cos,max,min}=Math

// A torn edge of hot metal, turning into a curl of sand. The same
// moving centre and radius test the guards, the cart and the shield.
export function sunlight(root,soil,flare){
 const count=152
 const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
   uniforms:{age:{value:0},gain:{value:0},iron:{value:0}},
   vertexShader:`varying vec2 p;
   void main(){
     p=uv;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
   fragmentShader:`varying vec2 p;
   uniform float age, gain, iron;
   void main(){
     float t=p.x*6.2831853;
     float q=age*3.7;
     float eddy=.31*sin(19.*t+q)+.21*sin(31.*t-q)+.24*sin(47.*t-q*.73);
     float fan=pow(max(0.,cos(14.*t-age*1.1)),9.);
     float d=p.y-.74-.038*eddy;
     float crisp=exp(-abs(d)*108.);
     float curl=exp(-abs(d+.128+.081*eddy)*42.)*(.45+.36*cos(11.*t+q));
     float hot=exp(-abs(d)*14.);
     float f=sin(7.*t-q*.55)+.44*sin(23.*t+q)+.44*eddy;
     float l=sin(141.*t+32.*d+8.*eddy);
     float spark=pow(max(0.,l),17.)*pow(max(0.,cos(89.*t-67.*d+10.*f)),8.);
     float gust=smoothstep(-.61,.68,f+eddy);
     float spray=exp(-abs(d)*3.8)*spark*gust;
     float tide=smoothstep(.0,.71,p.y)*(1.-smoothstep(.79,1.,p.y));
     float energy=(.882*crisp+.72*curl+.354*hot+spray+(.033+.12*fan)*tide)
       *clamp(.064+.267*eddy+.748*gust+.158*l,.0,1.);
     vec3 color=mix(vec3(3.82,1.24,.188),vec3(3.61,.644,.073),iron);
     color+=vec3(2.74,2.64,1.17)*crisp;
     gl_FragColor=vec4(color,energy*gain);
   }`
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(1,1,count,5),material)
 mesh.name='The crest of the Sun'
 mesh.frustumCulled=false
 mesh.visible=false
 root.add(mesh)
 const positions=mesh.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
 const stations=Array.from({length:count+1},(_,i)=>{
   const a=i*PI*2/count
   return {a,x:sin(a),z:cos(a)}
 })
 let wave=null,thrown=0
 function reset(){wave=null;mesh.visible=false}
 function update(s){
   if(s.wave&&wave!==s.wave){wave=s.wave;thrown=0}
   if(!wave)return
   const {weapon,point:c,fraction:u,radius:r,at,duration}=wave
   const age=s.time-at
   if(s.weapon!==weapon||age>duration+.19||age<0){reset();return}
   const tail=clamp((age-duration)/.19)
   const rolling=weapon==='mace',spin=weapon==='wheel'
   const crest=rolling?.36:spin?.237:.152
   const ground=soil(c.x,c.z)
   const elevation=max(.056,c.y-ground)
   const width=min(r*1.16,.47+.268*u)
   const kick=smooth(u,0,.21)
   const height=mix(elevation,.054,tail)
   for(let i=0;i<=count;i++){
     const {x,z,a}=stations[i]
     const ripple=.38*sin(13*a+4*u+tail)+.27*sin(21*a-6*u)+.18*cos(29*a-2*u)
     const floor=soil(c.x+x*r,c.z+z*r)
     const lift=crest*(.85+ripple)*kick
     for(let j=0;j<=5;j++){
       const k=j/5
       const d=r+width*(.26-k)*(.99+.46*ripple*k)+.137*tail
       const y=floor+max(.044,height*(1-.61*k*k)+lift*k+.157*ripple*(spin?1:.55)*kick)
       positions.setXYZ(j*(count+1)+i,c.x+x*d,y,c.z+z*d)
     }
   }
   positions.needsUpdate=true
   const uniforms=material.uniforms
   uniforms.age.value=u+tail*.34
   uniforms.iron.value=rolling?.849:spin?.417:0
   uniforms.gain.value=smooth(r,.028,.496)*(1.04-.56*u)*(1-smooth(tail))
   mesh.visible=r>.026
   // Lift the soil at the passing front. Stagger the releases so that
   // every hit can still be read in the dust.
   const pieces=rolling?37:spin?26:19
   while(thrown<pieces&&u>(thrown+.819)/pieces){
     const a=thrown++*2.39996
     const d=vec(sin(a),0,cos(a))
     const p=c.clone().addScaledVector(d,r)
     p.y=soil(p.x,p.z)+.052
     flare(rolling&&thrown%6===0?'slam':'step',p,d,(rolling?1.3:spin?1.08:.945)*(.94+.33*cos(a)))
   }
 }
 return {update,reset}
}

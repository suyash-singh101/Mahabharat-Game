import * as T from 'three'
import {vec} from '../native-rig/anatomy.mjs'
import {archeryPose,sight} from './marksman.mjs'
import {stations,tuskerAt,frontAt} from './hazards.mjs'
import {clamp,smooth} from './math.mjs'
import {at,axis} from './fragments.mjs'

const {sin,abs,floor,PI}=Math
// A thin wash of colour rests on the same relief as the ground. The
// closing inner contour reaches the centre on the hit, even in slow motion.
function footprint(root,soil){
  const g=new T.PlaneGeometry(2,2,26,48)
  g.rotateX(-PI/2)
  const {position:p}=g.attributes,local=p.clone()
  p.setUsage(T.DynamicDrawUsage)
  const uniforms={lane:{value:0},halfLength:{value:1},age:{value:0},
    front:{value:0},strength:{value:0},red:{value:1}}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms,
    vertexShader:`varying vec2 mark;
      void main(){
        mark=vec2(uv.x,1.-uv.y)*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 mark;
      uniform float lane,halfLength,age,front,strength,red;
      float ink(float d,float width){
        return 1.-smoothstep(width,width+max(fwidth(d),.002),abs(d));
      }
      void main(){
        vec2 u=mark*1.13;
        float edge=lane>.5?abs(u.x):length(u);
        float fill=1.-smoothstep(.62,1.,edge);
        float glow=exp(-abs(edge-1.)*13.);
        float outline=ink(edge-1.,.012);
        float cue=0.,mask=1.;
        if(lane>.5){
          float z=mark.y*halfLength;
          float distanceAhead=z-front;
          float step=fract((distanceAhead+.422*abs(u.x))*0.714);
          float wave=exp(-abs(step-.5)*19.);
          cue=wave*glow*.35+ink(step-.5,.026)*smoothstep(.76,.96,edge)*(1.-smoothstep(.96,1.,edge))*.68;
          mask=smoothstep(-.27,.16,distanceAhead)*(1.-smoothstep(5.,13.7,distanceAhead))*(1.-smoothstep(.69,1.,abs(mark.y)));
        }else{
          float angle=atan(u.y,u.x);
          float tick=smoothstep(.959,.995,cos(16.*angle))*(1.-smoothstep(.056,.14,abs(edge-.89)));
          float line=ink(edge-(1.-age),.012);
          cue=(.49*line+.73*tick)*smoothstep(.017,.061,age);
        }
        float band=1.-smoothstep(1.04,1.12,edge);
        float dust=.81+.19*sin(47.*u.y+6.*sin(19.*u.x))*sin(74.*u.x+14.*u.y);
        float light=(.054*fill+.316*glow+.481*outline+.73*cue)*mask*band*strength*dust;
        vec3 tint=mix(vec3(2.94,1.17,.049),vec3(2.63,.075,.018),red);
        gl_FragColor=vec4(tint,light);
      }`
  })
  const mark=new T.Mesh(g,material)
  mark.visible=false;mark.name='Line of fire';mark.frustumCulled=false;mark.renderOrder=3
  root.add(mark)
  let x=Infinity,z=Infinity,old
  function position(e,lane){
    const w=e.radius*1.13,d=lane?13.58:w
    mark.position.set(e.x,0,e.z);mark.rotation.y=e.yaw
    for(let i=0;i<p.count;i++){
      const a=local.getX(i)*w,b=local.getZ(i)*d
      const u=e.x+e.cos*a+e.sin*b,v=e.z-e.sin*a+e.cos*b
      p.setXYZ(i,a,soil(u,v)+.037,b)
    }
    p.needsUpdate=true
    uniforms.halfLength.value=d
    x=e.x;z=e.z;old=e
  }
  function show(s,e){
    mark.visible=false
    if(!e)return
    const lane=e.kind==='elephant'
    const track=s.time-e.start
    const a=clamp(track/e.wind)
    const post=s.time-e.at
    if(post>(lane?1.14:.156))return
    if(e!==old||abs(e.x-x)+abs(e.z-z)>.014)position(e,lane)
    mark.visible=true
    uniforms.lane.value=Number(lane)
    uniforms.red.value=Number(e.red&&!(s.weapon==='wheel'&&!lane))
    uniforms.age.value=a
    uniforms.front.value=lane?frontAt(e,s.time):0
    const fade=smooth(track,.025,.322)*(1-smooth(post,0,lane?1.1:.152))
    uniforms.strength.value=fade*(.513+.342*a+.19*smooth(a,.73,1)*sin(25*track))
  }
  return {show,reset(){mark.visible=false;old=null}}
}

// Link the field bowmen and the six on the road to the same projectile
// pool. The muzzle is read after the fingers open and before FX update.
export function battlefieldHazards(cast,targets,elephant){
  const {hero,world,archers,fx}=cast
  const {stage,soil}=world
  const warning=footprint(stage.root,soil)
  const tips=[]
  let bull=null,event=null,step=-1
  function reset(){
    bull=event=null;step=-1
    tips.length=0
    warning.reset()
  }
  function before(s){
    tips.length=0
    bull=null
    event=s.scene.kind==='fight'?s.hazards[0]:null
    warning.show(s,event)
    if(s.scene.kind!=='fight')return
    if(event?.kind==='elephant'){
      const e=event,loc=tuskerAt(e,s.time)
      const phase=(s.time-e.start)*1.138+.034
      const rider=elephant(s,0,loc,phase)
      bull={rider,loc,phase}
      return
    }
    if(!['rain','shots','cross'].includes(s.scene.hazard))return
    const posts=stations(s)
    const pair=s.id==='kalikeya'?world.wings:archers
    const aim=event?vec(event.x,soil(event.x,event.z)+1.227,event.z):hero.position.clone().add(vec(0,1.18,0))
    const order=event?.shooter===1?[1,0]:[0,1]
    for(const i of order){
      const f=pair[i],o=f.group,post=posts[i]
      const active=event&&(event.kind==='rain'||event.shooter===i)
      const release=active?s.time-event.arrival+event.flight:-20
      o.visible=true
      o.position.set(post.x,soil(post.x,post.z)-.023,post.z)
      o.scale.setScalar(1.126)
      sight(f,aim)
      const info=archeryPose(f,s,aim,{release,draw:active?event.wind-event.flight:1.01,seed:i,red:event?.kind==='rain'})
      if(!active)continue
      targets.volley.push(info.muzzle)
      tips.push(info.muzzle)
    }
  }
  function update(s){
    if(!event)return
    const left=event.at-s.time
    if(bull){
      const {loc,rider,phase}=bull
      const head=at(rider.node('Skull'))
      const k=floor(phase*4)
      if(k!==step){
        step=k
        const pad=rider.node(['PadForeL','PadHindR','PadForeR','PadHindL'][k%4])
        const p=pad?at(pad):vec(loc.x,0,loc.z)
        p.y=soil(p.x,p.z)+.052
        fx.flare('step',p,axis(loc.yaw+PI),1.87)
      }
      head.y+=.53
      fx.stars.glint(head,smooth(left,.083,.328)*(1-smooth(left,1.062,1.98)),true,s.elapsed)
    }else{
      const t=left-event.flight
      const pulse=smooth(t,-.034,.071)*(1-smooth(t,.37,.89))
      for(const p of tips)fx.stars.glint(p,pulse*.92,event.red&&s.weapon!=='wheel',s.elapsed*2.112)
    }
  }
  return {before,update,reset,warning,tips,get bull(){return bull}}
}

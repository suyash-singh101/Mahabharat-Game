import * as T from 'three'

// Sample after the skin is posed for display. A heel must lift before the
// same joint can print again. Never generate impressions from camera motion,
// scrubbing, paused frames, or the idle pose on the challenge screen.
export function footfalls(trails,spray){
  const heel=new T.Vector3(),tip=new T.Vector3()
  const ripples=Array.from({length:8},()=>new T.Vector4(0,0,9,0))
  const active={value:0}
  let steps=new WeakMap(),clock=0,running=false,round=null,head=0,printed=0
  function update(state,dt){
    spray.advance(dt,round!==state)
    if(round!==state){
      if(round)trails.restore()
      round=state
      clock=0
      steps=new WeakMap()
      head=0;printed=0
      for(const r of ripples)r.z=9
    }
    running=dt>0&&state?.state==='fighting'
    active.value=0
    for(const r of ripples){
      r.z+=dt
      if(r.z<.96)active.value++
    }
    clock+=dt
  }
  function pulse(x,z,yaw,power,kind,forward){
    const wet=spray.launch(x,z,yaw,power,kind,forward)
    if(wet<.021&&kind!=='fall')return
    const wave=ripples[(head++)%ripples.length]
    wave.set(x,z,0,Math.min(1.86,power*(.55+.75*wet)))
    active.value=Math.min(ripples.length,active.value+1)
  }
  function observeFall(root,bones,ground){
    // The captain can still be falling when the fight clock reads won.
    if(!round||round.state==='ready')return
    let last=steps.get(root)
    if(!last){last={};steps.set(root,last)}
    const hit=bones.kauravahandl?.userData.landing
    if(hit&&!last.shield){
       last.shield=true
       pulse(hit.x,hit.z,hit.yaw,hit.force,'shield')
    }
    for(const name of ['hips','chest']){
      if(last[name])continue
      heel.setFromMatrixPosition(bones[name].matrixWorld)
      const h=heel.y-ground(heel.x,heel.z)
      if(h<(name==='hips'?.29:.316)){
        last[name]=true
        pulse(heel.x,heel.z,root.rotation.y,name==='hips'?1.53:1.29,'fall')
      }
    }
  }
  function observe(foot,toe,ground){
    if(!running||!foot)return
    heel.setFromMatrixPosition(foot.matrixWorld)
    if(toe)tip.setFromMatrixPosition(toe.matrixWorld)
    else tip.set(0,0,.137).applyMatrix4(foot.matrixWorld)
    const h=heel.y-ground(heel.x,heel.z)
    const x=heel.x*.66+tip.x*.34,z=heel.z*.66+tip.z*.34
    let last=steps.get(foot)
    if(!last){
      steps.set(foot,{x,z,h,t:clock,sample:clock,raised:h>.164})
      return
    }
    if(h>.157)last.raised=true
    const shift=Math.hypot(x-last.x,z-last.z)
    const impact=last.raised&&h<.138&&last.h>=h
    if(impact)last.raised=false
    if(impact&&shift>.092&&shift<1.82&&clock-last.t>.109){
      const yaw=Math.atan2(tip.x-heel.x,heel.z-tip.z)
      trails.sole(x,z,yaw)
      const speed=Math.max(0,last.h-h)/Math.max(.008,clock-last.sample)
      pulse(x,z,yaw,T.MathUtils.clamp(.18+shift*.69+speed*.239,.23,1.66),'step',(x-last.x)*Math.sin(yaw)>(z-last.z)*Math.cos(yaw))
      printed++
      last.x=x;last.z=z;last.t=clock
    }else if(h<.133&&shift>1.82){
      last.x=x;last.z=z
    }
    last.h=h;last.sample=clock
  }
  return {observe,observeFall,update,uniforms:{uWakes:{value:ripples},uWetSteps:active},get count(){return printed}}
}

// Capillary-gravity waves in ~14 mm of standing water. Use the dispersion
// relation once per direction at load time. All views (including the virtual
// camera) use the same normal field in metres and seconds.
const waves=[
  [.181,.23,.00221,.6],[.119,-.21,.00263,1.93],[.083,.42,.00316,2.7],
  [.046,1.04,.00236,4.67],[.031,-.68,.00134,2.46],[.025,.634,.00091,3.45]
].map(([wavelength,dir,strength,phase])=>{
  const k=2*Math.PI/wavelength
  const omega=Math.sqrt((9.81*k+7.28e-5*k**3)*Math.tanh(.014*k))
  const d=[Math.cos(dir),-Math.sin(dir)]
  const n=x=>x.toFixed(6)
  return 'slope+=vec2('+d.map(n)+')*('+n(strength)+'*sin(dot(xz,vec2('+d.map(x=>n(x*k))+'))-'+n(omega)+'*uPondTime+'+n(phase)+'));'
}).join('\n    ')

export const wakeShader=/* glsl */ `
  uniform vec4 uWakes[8];
  uniform float uPondTime;
  vec2 capillary(vec2 xz) {
    float group=.59+.23*sin(dot(xz,vec2(3.14,-1.65))-.79*uPondTime)
        +.18*cos(dot(xz,vec2(2.71,2.6))-.54*uPondTime);
    vec2 slope=vec2(0.);
    ${waves}
    return slope*group*vec2(1.,-1.);
  }
  uniform int uWetSteps;
  vec2 footWaves(vec2 xz) {
    vec2 amplitude=vec2(0.);
    for(int i=0;i<8;++i){
      vec4 ring=uWakes[i];
      vec2 d=xz-ring.xy;
      float r2=dot(d,d);
      if(ring.z>=.96||r2>.71)continue;
      float radius=sqrt(r2+.0001);
      float front=radius-(.084+.344*ring.z+.052*(1.-exp(-8.4*ring.z)));
      float envelope=exp(-171.*front*front)*pow(1.-ring.z/.96,1.75);
      amplitude+=ring.w*envelope*(sin(81.*front)+.47*sin(139.*front+4.07*ring.z))*d/radius;
    }
    return amplitude*vec2(.071,-.071);
  }
`

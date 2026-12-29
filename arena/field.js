import * as T from 'three'

// Project the soil onto the same y=0 plane as combat. The army occupies
// a cylinder around it, so strafing moves the ground and ranks independently.
export function battlefield(scene, images) {
  function tex(img) {
    const t = new T.Texture(img)
    t.wrapS = t.wrapT = T.MirroredRepeatWrapping
    t.anisotropy = 8
    t.needsUpdate = true
    return t
  }
  const uniforms = {
    dawn: { value: tex(images.kurukshetra) },
    soil: { value: tex(images.plain) },
    clock: { value: 0 },
    hero: { value: new T.Vector3() },
    boss: { value: new T.Vector3() },
  }
  const field = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec3 ray;
    void main(){
      ray=(vec4(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.,0.)*viewMatrix).xyz;
      gl_Position=vec4(position.xy,1.,1.);
    }`,
      fragmentShader: `varying vec3 ray;uniform sampler2D dawn,soil;
    uniform float clock;uniform vec3 hero,boss;
    float hash(vec2 v){vec3 b=fract(v.xyx*vec3(.1031,.1030,.0973));b+=dot(b,b.yzx+33.33);return fract((b.x+b.y)*b.z);}
    float mark(vec2 v){
      vec2 a=floor(v),f=smoothstep(vec2(0.),vec2(1.),fract(v));
      return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
    }
    float shade(vec2 d){
      vec2 p=vec2(dot(d,vec2(.77,-.64)),dot(d,vec2(.64,.77)));
      float under=1.-smoothstep(.06,.68,length(p*vec2(.86,1.5)));
      return .57*under+.17*(1.-smoothstep(.12,1.,length((p-vec2(0.,.64))*vec2(1.56,1.))));
    }
    void main(){
      vec2 d=normalize(ray.xz);
      float yaw=atan(d.x,-d.y);
      float slope=ray.y/length(ray.xz);
      vec2 cam=cameraPosition.xz;
      float l=dot(d,cam);
      float along=sqrt(max(.01,l*l+18.*18.-dot(cam,cam)))-l;
      vec2 wall=cam+d*along;
      float side=atan(wall.x,-wall.y);
      // Three contiguous sectors of ranks, with just one sun. Move the
      // horizon less than the front line when the camera dollies in.
      float k=side*.47746483+.735;
      float skyY=.285+slope*1.43;
      skyY+=(cameraPosition.y/along-.107)*1.23*(1.-smoothstep(.14,.36,skyY));
      float haze=mark(vec2(k*17.+clock*.09,skyY*24.));
      float wave=sin(k*144.+clock*2.1)*.0026+sin(k*84.-clock*.7)*.0021;
      float ranks=1.-smoothstep(.26,.36,skyY);
      float u0=fract(k+wave*.39*ranks);
      float y=clamp(skyY+wave*ranks,.003,.997);
      vec2 coord=vec2(.012+.956*u0,y);
      vec2 dx=vec2(.456*dFdx(wall.x)*(-wall.y/324.)+.456*dFdx(wall.y)*(wall.x/324.),dFdx(y));
      vec2 dy=vec2(.456*dFdy(wall.x)*(-wall.y/324.)+.456*dFdy(wall.y)*(wall.x/324.),dFdy(y));
      vec3 sky=textureGrad(dawn,coord,dx,dy).rgb;
      if(u0<.028) sky=mix(textureGrad(dawn,coord+vec2(.956,0.),dx,dy).rgb,sky,smoothstep(0.,.028,u0));
      if(k<0.||k>1.){
        float disk=1.-smoothstep(.032,.071,length((coord-vec2(.359,.424))*vec2(1.,.333)));
        sky=mix(sky,textureGrad(dawn,coord+vec2(.121,0.),dx,dy).rgb,disk);
      }
      vec2 p=cam+d*min(50.,cameraPosition.y/max(.0001,-slope));
      float r=length(p);
      float grain=mark(p*vec2(1.7,3.6));
      vec2 a=p*.068+vec2(.053,.373);
      vec2 u=abs(fract(a*.5)*2.-1.);
      vec3 sand=texture2D(soil,vec2(u.x,u.y*.66+.141)).rgb;
      vec3 strokes=texture2D(soil,vec2(a.y*2.2,.24+.46*abs(fract(a.x*1.8)*2.-1.))).rgb;
      sand=mix(sand,strokes,.31);
      sand*=vec3(.96,.89,.87);
      float light=mark(p*.26+grain*.065);
      sand*=.82+.23*light+.085*grain+.082*(mark(p*vec2(27.,96.))-.5);
      sand+=vec3(.18,.116,.061)*smoothstep(2.,13.,r);
      float track=abs(r-8.+.029*grain+.009*mark(p*21.));
      float grooves=1.-smoothstep(.019,.046,min(track,abs(.21-track)));
      sand=mix(sand,vec3(.41,.19,.13),.54*grooves*(.4+.6*light));
      sand+=vec3(.12,.095,.055)*(1.-smoothstep(.02,.07,abs(.085-track)));
      float sector=abs(fract(atan(p.y,p.x)*5.09296)-.5);
      float diamond=(1.-smoothstep(.86,1.,sector*8.+track*2.5));
      sand=mix(sand,vec3(.98,.71,.33),diamond*(.18+.58*grain));
      sand*=1.-vec3(.79,.89,.67)*(shade(p-hero.xz)+shade(p-boss.xz));
      float mixAir=smoothstep(10.9,17.75,r+1.45*(haze-.5));
      if(slope>=0.)mixAir=1.;
      vec3 col=mix(sand,sky,mixAir);
      float dust=exp(-abs(skyY-.13)*16.)*(.065+.21*haze);
      col=mix(col,vec3(1.,.69,.365),dust);
      gl_FragColor=vec4(col,1.);
    }`,
    }),
  )
  field.frustumCulled = false
  field.renderOrder = -50
  scene.add(field)
  return (t, p, q) => {
    uniforms.hero.value.copy(p)
    uniforms.boss.value.copy(q)
    uniforms.clock.value = t
  }
}

export function shadows(scene, fighter) {
  // The same skeleton projects onto the arena. A single depth layer prevents
  // overlapping parts darkening the shadow at wrists, elbows and knees.
  const meshes = []
  fighter.root.traverse((m) => {
    if (!m.isMesh || !m.material.map) return
    const shade = new T.Mesh(
      m.geometry,
      new T.ShaderMaterial({
        uniforms: { tex: { value: m.material.map } },
        side: T.DoubleSide,
        depthWrite: true,
        depthFunc: T.LessDepth,
        transparent: true,
        vertexShader: `varying vec2 v;varying float height;
        void main(){ v=uv;vec4 pt=modelMatrix*vec4(position,1.);height=max(0.,pt.y);
        pt.xz+=height*vec2(.69,1.12);pt.y=.004;
        gl_Position=projectionMatrix*viewMatrix*pt; }`,
        fragmentShader: `uniform sampler2D tex;varying vec2 v;varying float height;
        void main(){if(texture2D(tex,v).a<.5)discard;
        gl_FragColor=vec4(.18,.07,.18,(.37-height*.087));}`,
      }),
    )
    shade.material.forceSinglePass = true
    shade.frustumCulled = false
    shade.matrixAutoUpdate = false
    shade.renderOrder = -10
    scene.add(shade)
    meshes.push([m, shade])
  })
  return () => {
    for (const [source, m] of meshes) {
      m.matrix.copy(source.matrixWorld)
      m.matrixWorldNeedsUpdate = true
    }
  }
}

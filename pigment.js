import * as T from 'three'

export const keyDirection=new T.Vector3(-.86,.52,-.3).normalize()
const paints=new Map()
const atlas=new T.TextureLoader().load('./prologue/portraits.webp')
atlas.colorSpace=T.SRGBColorSpace
atlas.anisotropy=4

// A narrow transition between the two main paint values, with a broken sunlit edge.
export function paint(color,face=null){
 if(!face && paints.has(color))return paints.get(color)
 const uniforms={pigment:{value:new T.Color(color)},keyDir:{value:keyDirection}}
 if(face)Object.assign(uniforms,{sheet:{value:atlas},blink:{value:0},gaze:{value:0},brows:{value:0},eyes:{value:new T.Vector4(...face.eyes)},jaw:{value:0}})
 const mat=new T.ShaderMaterial({
  side:T.DoubleSide,uniforms,defines:face?{PORTRAIT:1}:color===0xff7a19?{SILK:1}:{},
  vertexShader:`
   varying vec3 n,view,p;
   varying vec2 st;
   #ifdef PORTRAIT
    attribute vec3 hinge;
    uniform float jaw;
   #endif
   void main(){
    p=position;st=uv;
    #ifdef PORTRAIT
     p+=hinge*jaw;
    #endif
    vec4 mv=modelViewMatrix*vec4(p,1.);
    view=-mv.xyz;
    n=normalMatrix*normal;
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:`
   varying vec3 n,view,p;
   varying vec2 st;
   uniform vec3 pigment,keyDir;
   #ifdef PORTRAIT
    uniform sampler2D sheet;
    uniform float blink,gaze,brows;
    uniform vec4 eyes;
   #endif
   float hash(vec2 a){vec3 b=fract(a.xyx*vec3(.1031,.1030,.0973));b+=dot(b,b.yzx+33.33);return fract((b.x+b.y)*b.z);}
   float noise(vec2 v){
    vec2 a=floor(v),f=smoothstep(vec2(0.),vec2(1.),fract(v));
    return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
   }
   void main(){
    vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
    vec3 L=mat3(viewMatrix)*keyDir;
    vec2 coord=st*vec2(257.,378.);
    float daub=noise(coord+2.*noise(coord*.23))-.5;
    float grit=hash(floor(gl_FragCoord.xy))-.5;
    float light=dot(N,L)+.095*daub;
    float silhouette=1.-max(0.,dot(N,normalize(view)));
    float rim=smoothstep(.385,.75,silhouette+.056*daub)*smoothstep(.05,.61,light);
    vec3 albedo=pigment;
    #ifdef PORTRAIT
     vec2 q=st;
     vec2 rel=vec2(abs(q.x-eyes.x)-eyes.z,q.y-eyes.y);
     if(eyes.w>0.){
      float side=sign(q.x-eyes.x);
      float lid=1.-smoothstep(.88,1.12,length(rel/vec2(eyes.w,20.)));
      q.x-=gaze*lid;
      q.y+=brows*(1.-smoothstep(12.,28.,abs(rel.y+33.)))*(1.-smoothstep(38.,65.,abs(rel.x)))*(-rel.x/40.);
      albedo=texture2D(sheet,vec2(q.x/800.,1.-q.y/800.)).rgb;
      if(blink>.001&&abs(rel.x)<eyes.w+3.){
       float d=rel.x/eyes.w;
       float line=mix(-15.,11.,blink)*(1.-d*d)-d*2.;
       float cover=(1.-smoothstep(line-2.,line,rel.y))*smoothstep(-25.,-13.,rel.y)*(1.-smoothstep(.83,1.06,abs(d)));
       vec3 lidColor=texture2D(sheet,vec2(q.x/800.,1.-(eyes.y+21.)/800.)).rgb;
       albedo=mix(albedo,lidColor*.91,cover*smoothstep(.0,.32,blink));
       albedo=mix(albedo,vec3(.023,.009,.014),(1.-smoothstep(1.,2.8,abs(rel.y-line)))*(1.-smoothstep(.82,1.,abs(d)))*blink);
      }
     }else albedo=texture2D(sheet,vec2(q.x/800.,1.-q.y/800.)).rgb;
    #endif
    float bright=smoothstep(.21,.31,light);
    vec3 shade=mix(vec3(.63,.55,.69),vec3(1.3,1.04,.88),bright);
    shade+=smoothstep(.69,.73,light)*vec3(.27,.20,.098);
    vec3 result=albedo*shade+vec3(.022,.012,.033)*(1.-bright);
    #ifdef PORTRAIT
     result=mix(result,albedo,.46);
    #endif
    result+=vec3(1.,.435,.085)*rim*.82;
    result*=1.+daub*.124+grit*.042;
    #ifdef SILK
     float band=st.y+.08*sin(st.x*7.+st.y*2.);
     result=mix(result,vec3(.93,.176,.014),.27);
     result*=.69+.32*smoothstep(.33,.4,band)+.32*smoothstep(.72,.76,band);
     if(st.y>.94 || (st.y<.12&&st.y>.084))result+=vec3(.24,.115,.02);
    #endif
    gl_FragColor=vec4(result,1.);
    #include <colorspace_fragment>
   }`
 })
 if(!face)paints.set(color,mat)
 return mat
}

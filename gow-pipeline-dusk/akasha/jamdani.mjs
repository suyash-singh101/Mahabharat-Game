// Extra weft in little angular plants. The second coordinate is distance
// along the unrolled cloth. Neither camera motion nor the driver's turn
// changes which threads form the border of the shoulder cloth.
import * as T from 'three'
const vary=`
 varying float bright;
 varying float warp;
 varying vec3 upright;
 varying vec4 bolt;
`
const style=/* glsl */`
 uniform vec4 uWeave;
 float stitch(vec2 p,float aa){
   vec2 d=abs(p);
   float bud=abs(d.y-.176)+d.x;
   float leaf=abs(dot(d,vec2(1.,-1.)))+.68*abs(d.x+d.y-.241);
   float eye=abs(d.y+d.x-.312);
   float edge=min(min(bud-.084,leaf-.078),min(eye-.022,d.x+d.y-.078));
   return 1.-smoothstep(-aa,aa,edge);
 }
 float garden(vec2 coord,float period,float footprint){
   vec2 p=coord/period;
   p.x+=.5*mod(floor(p.y),2.);
   float aa=clamp(footprint/period,.005,.36);
   return mix(stitch(fract(p)-.5,aa),.191,smoothstep(.16,.52,aa));
 }
`
const cloth=/* glsl */`
    metalnessFactor=bright*.84;
    roughnessFactor-=.288*bright;
    vec3 fine=upright*vec3(5230.,4583.,5370.);
    float texel=length(fwidth(upright));
    float fiber=sin(fine.x+.56*sin(fine.z))*cos(fine.y)+.43*sin(fine.z+cos(fine.y));
    float twill=warp*fiber*(1.-smoothstep(.00045,.0024,texel));
    float linseed=sin(upright.x*48.+sin(upright.y*13.))*sin(17.*upright.z+cos(34.*upright.y));
    diffuseColor.rgb*=1.+.16*twill+.113*warp*linseed;
    float band=1.-smoothstep(.14,.55,abs(bolt.w-33.));
    float shirt=1.-smoothstep(.14,.55,abs(bolt.w-31.));
    vec2 plain=vec2(upright.x+.16*upright.z,upright.y+.147*upright.x);
    float micro=length(fwidth(bolt.xy));
    // Small, low contrast dots on the cotton. Reserve bright threads for
    // the dark middle and the two madder-coloured selvedges.
    float motif=garden(plain,.044,texel);
    float damp=(1.-smoothstep(.008,.124,length(vec2(upright.x*.714,upright.y-1.377))+.018*linseed))
       +.51*(1.-smoothstep(1.027,1.155,upright.y+.016*linseed));
    diffuseColor.rgb*=1.+shirt*(.118*motif-.343*damp*uWeave.z);
    float edge=min(bolt.x,.125-bolt.x);
    float h=max(micro*.37,.00037);
    float stripe=smoothstep(.021-h,.021+h,edge);
    float blossom=garden(bolt.xy+vec2(.021,.0),.04175,micro);
    float rail=garden(vec2(edge-.0017,bolt.y),.0158,micro);
    float foil=band*mix(rail*.56,blossom,stripe)*uWeave.x;
    vec3 dyed=diffuseColor.rgb*mix(vec3(1.),vec3(.85,1.,1.143)*uWeave.y,stripe);
    vec3 thread=vec3(.76,.379,.099)*(.931+.081*linseed+.182*twill);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(dyed,thread,saturate(foil)),band);
    metalnessFactor+=.52*foil;
    roughnessFactor-=.21*foil;
    // Turn high-frequency ridges into a bounded surface slope. Fade in
    // material space before a thread is narrower than two pixels.
    vec3 ax=dFdx(-vViewPosition),ay=dFdy(-vViewPosition);
    vec3 dx=cross(ay,normal),dy=cross(normal,ax);
    float area=dot(ax,dx);
    float high=.000032*twill+.000224*foil+.000093*shirt*motif;
    vec3 woven=sign(area)*(dFdx(high)*dx+dFdy(high)*dy)/max(1.e-12,abs(area));
    normal=normalize(normal-clamp(woven,vec3(-.184),vec3(.184))*uWeave.w);
`
export function jamdani(material){
 const weave=material.userData.weave=new T.Vector4(.58,.91,.91,1.03)
 material.customProgramCacheKey=()=> 'driver.textile'
 material.onBeforeCompile=shader=>{
   shader.uniforms.uWeave={value:weave}
   shader.vertexShader=vary+'attribute vec4 finishPaint; attribute vec4 finishFrame;\n'+shader.vertexShader
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      bright=finishPaint.x+finishPaint.y;
      warp=finishPaint.z;
      bolt=finishFrame;
      upright=position;
    `)
   shader.fragmentShader='#define DRIVER_CLOTH\n'+vary+style+shader.fragmentShader
    .replace('#include <lights_physical_fragment>',cloth+'\n#include <lights_physical_fragment>')
 }
}

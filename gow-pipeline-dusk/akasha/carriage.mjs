// The root occlusion uses only red. A measured cross-section of the
// wheelways fits in the remaining channels without another texture unit.
import * as T from 'three'
export async function roadCache(cavity){
 const src=T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Ruts.bin')
 const file=await fetch(src)
 if(!file.ok)throw Error('Missing cart tracks '+file.status)
 const data=new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
 const target=cavity.image.data
 if(data.length*4!==target.length*3)throw Error('Incorrect soil field size')
 for(let i=0,k=1;i<data.length;i+=3,k+=4){
   target[k]=data[i];target[k+1]=data[i+1];target[k+2]=data[i+2]
 }
 cavity.needsUpdate=true
}
export const wheelSpace=/* glsl */`
 uniform vec4 uRuts;
 // x is transverse, y is the arc integral of the undeviated spiral.
 // The numbering of the turn cancels the branch cut in atan. Wrap only
 // outside the clearance between the two nearest ranks.
 vec2 travel(vec2 p,float r,out mat2 frame,out float shoulder){
   float theta=atan(p.x,-p.y+1.e-7);
   float turn=(theta-.41)*.159154943;
   float j=turn+round((r-35.15)/19.3-turn);
   float R=35.15+19.3*j;
   float a=3.*theta+1.041*j,b=7.*theta-.58*j;
   float x=r-R-1.06*sin(a)-.35*sin(b);
   float s=.1627768*(R*R-1235.5225);
   vec2 across=p/r,along=vec2(-across.y,across.x);
   float grade=(3.07169+3.356*cos(a)+2.418*cos(b))/r;
   vec2 width=across-along*grade;
   vec2 lengthwise=along*(R/r);
   frame=transpose(mat2(width/14.4,lengthwise/40.8));
   shoulder=abs(x);
   x+=.524*sin(.103*s+.37*j)+.154*cos(.632*s+.58*x)+.118*sin(x*.73+.31*s);
   s+=.94*sin(s*.083)+.22*sin(x*1.15+1.31*j)+1.13*j;
   return vec2(.5+x/14.4,s/40.8);
 }
 float impression(vec2 uv,float lod){
   return (textureLod(uRootMask,uv,lod).g-.53)*.122399;
 }
 // Follow the viewing ray down the berm. The active constraints on
 // loading and heave are baked. No wheel shape is painted by the shader.
 #ifdef RUT_PARALLAX
 vec2 clayTrace(vec2 uv,vec2 drift,float lod){
   float depth=.043,step=.005375,previous=.01;
   for(int i=0;i<18;i++){
     float gap=depth+vHeave-impression(uv+drift*depth,lod);
     if(gap<=0.)return uv+drift*(depth+step*clamp(-gap/max(.000001,previous-gap),0.,1.));
     previous=gap;
     depth-=step;
   }
   return uv+drift*depth;
 }
 #endif
`

export const cartRuts=/* glsl */`
  vec2 acrossTrack=vec2(0.);
  if(radial>23.&&radial<164.){
    float lens=length(soilEye);
    mat2 frame;
    float shoulder;
    vec2 strip=travel(xz,radial,frame,shoulder);
    vec2 a=frame*soilDx,b=frame*soilDy;
    float lod=clamp(.5*log2(4194304.*min(dot(a,a),dot(b,b))+.001),0.,7.75);
    vec3 sight=normalize(soilEye);
    float range=smoothstep(23.,34.,radial)*(1.-smoothstep(151.,164.,radial));
    float seat=1.-smoothstep(5.11,6.88,shoulder);
    float road=seat*range;
    float crowd=smoothstep(5.21,7.48,shoulder)*range;
    vec3 wheel=vec3(0.);
    float shift=0.;
    float ledge=0.;
    if(seat>0.){
      vec2 gritOffset=.024*vec2(sheet.g-.5,grain.g-.5)+.013*vec2(grain.g-.5,loam.r-.5);
      strip+=gritOffset/vec2(14.4,40.8);
      float fade=(1.-smoothstep(9.,19.,lens))*uRuts.w;
      vec2 uv=strip;
      if(fade>.001){
        vec2 slip=(frame*sight.xz)/max(sight.y,.129);
        uv=clayTrace(strip,slip*fade,lod);
      }
      vec3 pave=textureGrad(uRootMask,uv,a,b).gba;
      shift=(pave.x-.53)*.122399;
      wheel=vec3(saturate(-shift*27.),pave.y,pave.z)*road;
      if(lens<58.){
        float d=exp2(lod)*.00048828;
        vec2 g=vec2(impression(uv+vec2(d,0.),lod)-impression(uv-vec2(d,0.),lod),
                    impression(uv+vec2(0.,d),lod)-impression(uv-vec2(0.,d),lod))/(d*2.);
        acrossTrack=(g*frame)*(1.-smoothstep(19.,58.,lens))*road*uRuts.y;
        if(lens<27.){
          vec2 light=frame*uSoilSun.xz;
          float t=.024*exp2(.54*lod),top=0.;
          for(int i=0;i<5;i++){
             float gap=impression(uv+light*t,lod)-shift-uSoilSun.y*t;
             top=max(top,gap/t);
             t*=1.81;
          }
          ledge=smoothstep(.017,.348,top)*road*(1.-smoothstep(12.,27.,lens));
        }
      }
    }
    float use=road*(1.-smoothstep(2.6,6.45,shoulder+.45*vSilt.x-.54*macro));
    float cold=clamp(.42+.88*vSilt.x+.38*vSilt.z+.54*(rock.a-.5)+.551*(macro-.47),0.,1.);
    float density=clamp(wheel.y*.78+.58*wheel.x+.13*use,0.,1.);
    float soft=clamp(.52*wheel.z+max(0.,shift*16.)*road,0.,1.);
    float churn=.48*vSilt.x-.28*vSilt.z-.67*macro+.46+.38*grain.b;
    // Compaction, water held between grains and the open water surface
    // have different scales. The latter needs a basin on a shallow slope.
    float sinks=trailNoise(.186*xz+vec2(7.51,.241));
    float drain=trailNoise(xz*.716+1.74*vSilt.z);
    float pore=.48*sinks+.344*drain+.592*basin-.126*vSilt.y-.092*cold-.21*soft;
    float retained=smoothstep(-.24,.63,pore+.163*density)*uRuts.x;
    float soaked=clamp(retained*(.47+.526*density+.366*wheel.x)+.14*density,0.,1.);
    float flood=(.34*density+.784*wheel.x+.21*basin-.21*soft-.27*abs(grain.a-.41))*retained;
    float film=smoothstep(.61,.798,flood)*(.98-.71*smoothstep(.046,.218,gradeSlope))*
      (1.-smoothstep(5.,24.,lens))*road;
    float wear=smoothstep(-.72,.42,.36*drain-.51*sinks+.26*vSilt.z+.44*macro);
    acrossTrack*=.38+.62*wear;
    ledge*=.745+.25*wear;
    density*=.48+.52*wear;
    float breakup=clamp(.24+macro*.51+.24*vSilt.x+.12*sheet.g+.17*vSilt.z,.28,1.13);
    vec3 alluvium=vec3(.233,.137,.069)*breakup;
    vec3 coat=mix(undercoat,basalt*vec3(1.16,1.05,.962),.728);
    coat=mix(coat,alluvium,.334+.132*use);
    coat*=max(.29,.887+.26*churn+.23*soft+.117*use-.38*crowd-.13*density);
    coat*=1.-.153*soft*clamp(.18+.62*vSilt.z,0.,1.);
    coat*=mix(vec3(1.),vec3(.347,.301,.263),clamp(.807*soaked+.273*moisture,0.,1.));
    coat*=1.-.64*film;
    float rough=clamp(.784+.071*soft+.144*(macro-.5)+.031*churn-.058*density-(.251+.061*grain.b)*soaked,.372,.946);
    rough=mix(rough,.147+.058*grain.b,film);
    diffuseColor.rgb=mix(diffuseColor.rgb,coat*uRuts.z,range);
    earthRoughness=mix(earthRoughness,rough,range);
    water=mix(water,film,range);
    earthAO*=1.-.171*crowd-.268*wheel.x-.096*soaked;
    moisture=mix(moisture,.482*soaked,range);
    compaction=max(compaction,.713*density);
    horizon=max(horizon,ledge*.816);
  }
`


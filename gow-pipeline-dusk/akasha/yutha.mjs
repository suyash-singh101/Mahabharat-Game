// The outer elephant companies share the Guard take with the animals
// beside the fight. A single palette also carries each rider, his bow,
// the mahout's hands and head, and the four corners of the cloth.
import * as T from 'three'
import {gilt} from './gilt.mjs'
import {column,printedSkin} from './cohorts.mjs'
const {min,max,sin,floor}=Math
const hash=x=>{const y=sin(x)*36367.27;return y-floor(y)}
const selection={centre:2.79,radius:5.11,cuts:[.01066,.01785,.0312,.0534,.0938]}
function metal(e,time,header,depth=false){
 const m=depth?new T.MeshDepthMaterial({side:T.DoubleSide}):gilt(true)
 m.defines={...m.defines,GAJA:1}
 const prepare=m.onBeforeCompile
 m.onBeforeCompile=function(s,r){
    prepare.call(this,s,r)
    s.uniforms.uPoseAtlas={value:e.poses}
    s.uniforms.uChargeTime=time
    const animation=header+'uniform float uChargeTime;\n'
    if(depth){
       s.vertexShader=animation+s.vertexShader.replace('#include <begin_vertex>',
        'vec3 transformed=rankPosition(rankMatrix(uChargeTime),uChargeTime);')
       return
    }
    const pass='varying vec4 vDye; varying vec2 vCompany;\n'
    s.vertexShader=animation+pass+'attribute vec3 aRest; attribute vec4 aPattern,aAlloy,aDye;\n'+s.vertexShader
     .replace('#include <beginnormal_vertex>',`
       mat3x4 stance=rankMatrix(uChargeTime);
       vec3 v0=incline(normal*mat3(stance));
       vec3 objectNormal=dot(v0,v0)<.00001?vec3(0.,1.,0.):normalize(v0);
     `)
     .replace('#include <begin_vertex>',`
       vec3 transformed=rankPosition(stance,uChargeTime);
       vFlank=aRest;
       vBlank=aPattern;
       vSmith=aAlloy;
       vDye=aDye;
       vCompany=aCompany.zw;
     `)
    s.fragmentShader=pass+s.fragmentShader
     .replace('#include <color_fragment>',`
       vec3 base=vDye.rgb*vDye.rgb;
       vec3 tint=mix(vec3(.71,.81,.97),vec3(1.25,.733,.362),smoothstep(.32,.96,vCompany.x));
       base*=mix(vec3(1.),tint,vSmith.x*.73);
       base*=1.+(vCompany.y-.55)*.61*vSmith.y;
       vec3 silk=mix(vec3(.043,.054,.106),vec3(.229,.018,.013),smoothstep(.23,.51,vCompany.y));
       silk=mix(silk,vec3(.318,.079,.008),smoothstep(.88,.97,vCompany.y));
       float cloth=smoothstep(.083,.17,base.r)*(1.-smoothstep(.15,.37,base.g));
       base=mix(base,silk*(.12+.86*sqrt(max(.0,base.r*4.))),vSmith.z*cloth*.937);
       base*=1.+vSmith.w*(vCompany.x-.35)*.74;
       diffuseColor.rgb*=base;
     `)
     .replace('#include <opaque_fragment>','outgoingLight*=.225+.789*vDye.a;\n#include <opaque_fragment>')
 }
 return m
}

// The road bends the rows once before baking. Sample the grade at the
// moved pivot, then fit each sole's actual support polygon independently.
// Keep the entire tower rigid. Blend the residual into the lower leg.
export function plantBulls(o,soil){
 const {position:p,aBank:bank,aTread:tread}=o.geometry.attributes
 const pts=[]
 for(let j=0;j<p.count;j++){
   if(p.getY(j)>.12)continue
   const x=p.getX(j),z=p.getZ(j)
   pts.push({point:new T.Vector3().fromBufferAttribute(p,j),foot:(x<0?0:1)+(z<0?0:2)})
 }
 const m=o.instanceMatrix.array
 const tmp=new T.Vector3(),up=new T.Vector3(0,1,0),q=new T.Quaternion()
 const gap=new Float32Array(4)
 for(let i=0,j=0;i<o.count;i++,j+=16){
    const s=m[j+5],u=m[j+8],c=m[j+10]
    const x=m[j+12],y=m[j+13],z=m[j+14]
    const sample=(a,b)=>(soil(x+c*a+u*b,z+c*b-u*a)-y)/s
    const grade=a=>min(.29,max(-.29,a))
    const a=grade((sample(.859,0)-sample(-.859,0))/1.718)
    const b=grade((sample(0,1.18)-sample(0,-1.18))/2.36)
    const h=sample(0,0)
    bank.setXYZ(i,a,b,h)
    q.setFromUnitVectors(up,tmp.set(-a,1,-b).normalize())
    gap.fill(Infinity)
    for(const {point,foot} of pts){
      tmp.copy(point).applyQuaternion(q)
      const distance=tmp.y+h-sample(tmp.x,tmp.z)
      gap[foot]=min(gap[foot],distance)
    }
    for(let k=0;k<4;k++){
      if(!Number.isFinite(gap[k]))throw Error('Unsupported elephant foot')
      tread.setComponent(i,k,-gap[k]-.017)
    }
 }
 bank.needsUpdate=tread.needsUpdate=true
}
export function yutha(host,beasts,tables,resources,time,soil,formation,header){
 for(const e of tables){
   const id=e.id,copies=beasts.filter((p,k)=>k%2===id)
   if(!copies.length)continue
   e.mounted=true
   const depth=metal(e,time,header,true)
   const rows=[],n=copies.length
   const timing=new Float32Array(n*4)
   for(const [i,p] of copies.entries()){
     p.y=soil(p.x,p.z);p.color=undefined
     const u=hash(p.x*.91+p.z*7.319),v=hash(p.x*4.7-p.z*6.813)
     timing.set([e.frameCount/(4.541+u*1.376),v*e.frameCount,
       .716*hash(p.z*7.66)+.284*u,hash(p.x*2.381)],4*i)
   }
   resources.textures.add(e.poses)
   for(const [k,source] of e.geometry.entries()){
     const main=k===4
     const g=new T.BufferGeometry()
     g.attributes={...source.attributes}
     g.setIndex(source.index)
     g.boundingSphere=new T.Sphere(new T.Vector3(0,selection.centre,0),selection.radius)
     g.setAttribute('aCompany',new T.InstancedBufferAttribute(main?timing:new Float32Array(n*4),4))
     g.setAttribute('aBank',new T.InstancedBufferAttribute(new Float32Array(n*3),3))
     g.setAttribute('aTread',new T.InstancedBufferAttribute(new Float32Array(n*4),4))
     const ink=source.userData.print
     if(ink)resources.textures.add(ink)
     const mat=ink?printedSkin({e},source,time,header):metal(e,time,header)
     let draw
     if(main){
        formation(host,'Elephant company '+id,g,mat,copies,false)
        draw=host.children.at(-1)
     }else{
        draw=new T.InstancedMesh(g,mat,n)
        draw.name='Yutha • '+id+' / '+k
        draw.count=0;draw.visible=false
        host.add(draw)
     }
     draw.frustumCulled=false
     draw.receiveShadow=true
     draw.customDepthMaterial=depth
     draw.userData.tower=k
     if(k<2)draw.userData.closeRanks=e.poses
     rows.push(draw)
   }
   const source=rows[4]
   for(const o of rows)o.boundingSphere=source.boundingSphere.clone()
   source.userData.envelope=selection.radius
   source.userData.plant=()=>plantBulls(source,soil)
   source.userData.collect=()=>column(source,rows,selection)
 }
}

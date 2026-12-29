// A cut is a set of separate rectangular grids in pattern space. The
// same vertices belong to the solver, the field shadow and the near and
// distant cloth. Coarse flags select an exact subset of the near stations.
import * as T from 'three'
const {sin,cos,exp,pow}=Math
const widths=[1.76,2.37,1.34,3.06,1.78,2.69,2.47]
const heights=[1.02,.86,1.61,.59,1.26,.78,1.757]
const scales=[.85,.707,1.09,.52,.992,.61,1.531]
const centres=[.604,.681,.644,.53,.704,.706,1.033]
export const cuts=[]
let span=0
for(let id=0;id<7;id++){
 const pieces=[]
 const h=heights[id],w=widths[id]
 const add=(nx,ny,strip,point)=>{
  const offset=span,rest=[],marks=[],uv=[]
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const u=i/nx,v=1-j/ny
   const [x,y,z,a,b,c]=point(u,v)
   rest.push(x,y,z);marks.push(a,b,c);uv.push(u,v)
   span++
  }
  pieces.push({id,nx,ny,offset,strip,rest,marks,uv})
 }
 add([32,40,24,48,32,40,36][id],[24,20,32,16,28,20,32][id],0,(u,v)=>{
   const rip=(c,s)=>exp(-((v-c)*(v-c))/(s*s))
   const tear=.049*sin(61*v)-.34*rip(.24,.042)-.59*rip(.64,.055)-.16*rip(.83,.031)
   const fly=.034*sin(35*v+id)+.017*cos(94*v-id)-.193*rip(.183,.016)-.161*rip(.82,.027)
   const cut=[tear,-.85*rip(.50,.197)+fly,fly*.22,fly-.45*rip(.28,.048),fly*.8-.43*rip(.35,.026),fly-.88*rip(.58,.097),.512*fly-.279*rip(.44,.066)][id]
   const taper=[.16,.31,.02,.79,.049,.29,.109][id]
   const lower=[.09,.28,.03,.48,.073,.35,.121][id]
   const down=lower*u+(1-v)*(1-taper*u)
   const x=w*u+cut*pow(u,2.01)
   return [-x,-h*down,0,.5+(x-centres[id])/scales[id],.5+(.5-v)*h/scales[id],id===6?8:id]
 })
 if(id!==2)for(let j=0;j<(id%2?2:1);j++){
   const above=j===0&&id%2===0
   const start=above?.044:-h*(j?.925:1.074)
   const reach=1.27+.171*id+.421*j
   add(36,4,j+1,(u,v)=>{
    const x=reach*u+.069*cos(v*12.6)*u**7
    const y=start+(v-.5)*(.094-.057*u)
    return [-x,y,.051*(j?1:-1),x,v,6+j]
   })
 }
 cuts.push(pieces)
}
export const vertices=span

export function cutSilk(id=0,far=false){
 const g=new T.BufferGeometry(),pos=[],uv=[],mark=[],index=[],link=[]
 for(const {nx,ny,strip,offset,rest,marks,uv:tex} of cuts[id]){
  if(strip&&far)continue
  const step=far?4:1,cols=nx/step+1
  for(let j=0;j<=ny;j+=step)for(let i=0;i<=nx;i+=step){
   const n=j*(nx+1)+i
   const a=pos.length/3
   pos.push(rest[3*n],rest[3*n+1],rest[3*n+2])
   uv.push(tex[2*n],tex[2*n+1])
   mark.push(marks[3*n],marks[3*n+1],marks[3*n+2])
   link.push(offset+n)
   if(j===ny||i===nx)continue
   const b=a+1,c=b+cols,d=a+cols
   if((i+j)/step%2)index.push(a,d,b,b,d,c)
   else index.push(a,d,c,a,c,b)
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(pos.map((_,i)=>i%3===2?-1:0),3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('gowSurface',new T.Float32BufferAttribute(mark,3))
 g.setAttribute('aLoom',new T.Float32BufferAttribute(link,1))
 g.setIndex(index)
 g.computeBoundingSphere()
 g.boundingSphere.radius+=1.057
 return g
}

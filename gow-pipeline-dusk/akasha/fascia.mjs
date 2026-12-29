import * as T from 'three'

// Shared angular cache. Interpolate on the CPU in neutral bind space so
// the live joints, shadow passes and velocity pass all see the correction.
let loading
export function fasciaSource(){
 return loading??=fetch(T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Fascia.bin')).then(async response=>{
   if(!response.ok)throw Error('Fascia '+response.status)
   return response.arrayBuffer()
 }).catch(err=>{loading=null;throw err})
}
function isVisible(o){
 for(let p=o;p;p=p.parent)if(!p.visible)return false
 return true
}
function nearCamera(o,maxDistSq=144){
 let root=o
 while(root.parent)root=root.parent
 const cam=root.userData?.cameraPos
 if(!cam)return true
 const e=o.matrixWorld.elements
 const dx=e[12]-cam.x,dy=e[13]-cam.y,dz=e[14]-cam.z
 return dx*dx+dy*dy+dz*dz<=maxDistSq
}
export function fascia(mesh,cache){
 const g=mesh.geometry,p0=g.attributes.position,n0=g.attributes.normal
 const [count,faces,frames,active]=new Uint32Array(cache,0,4)
 if(count!==p0.count||faces*3!==g.index.count)throw Error('Fascia needs a matching horse sculpt')
 const unit=new Float32Array(cache,16,6),ids=new Uint16Array(cache,40,active)
 const atlas=new Int16Array(cache,40+active*2),stride=active*6
 const rest=p0.clone(),norm=n0.array.slice(),base=rest.array
 p0.setUsage(T.DynamicDrawUsage);n0.setUsage(T.DynamicDrawUsage)
 const p1=p0.clone().setUsage(T.DynamicDrawUsage)
 const n1=n0.clone().setUsage(T.DynamicDrawUsage)
 g.setAttribute('coatBind',rest)
 g.userData.pingPongPos=true
 const u0=unit[0],u1=unit[1],u2=unit[2],u3=unit[3],u4=unit[4],u5=unit[5]
 let last,level
 return (cycle,weight=1)=>{
   if(!isVisible(mesh)||!nearCamera(mesh))return
   if(cycle===last&&weight===level||weight===0&&level===0)return
   last=cycle;level=weight
   const prevP=g.attributes.position
   const nextP=prevP===p0?p1:p0
   const nextN=g.attributes.normal===n0?n1:n0
   const x=nextP.array,y=nextN.array
   const a=cycle*frames,fl=Math.floor(a),k=fl%frames,t=a-fl
   let i=k*stride,j=(k+1)%frames*stride
   const w0=weight*u0,w1=weight*u1,w2=weight*u2,w3=weight*u3,w4=weight*u4,w5=weight*u5
   for(let l=0;l<active;l++,i+=6,j+=6){
     const v=ids[l]*3
     const a0=atlas[i],a1=atlas[i+1],a2=atlas[i+2],a3=atlas[i+3],a4=atlas[i+4],a5=atlas[i+5]
     x[v]=base[v]+w0*(a0+t*(atlas[j]-a0))
     x[v+1]=base[v+1]+w1*(a1+t*(atlas[j+1]-a1))
     x[v+2]=base[v+2]+w2*(a2+t*(atlas[j+2]-a2))
     y[v]=norm[v]+w3*(a3+t*(atlas[j+3]-a3))
     y[v+1]=norm[v+1]+w4*(a4+t*(atlas[j+4]-a4))
     y[v+2]=norm[v+2]+w5*(a5+t*(atlas[j+5]-a5))
   }
   nextP.needsUpdate=true;nextN.needsUpdate=true
   g.attributes.position=nextP
   g.attributes.normal=nextN
   if(g.attributes.priorPosition)g.attributes.priorPosition=prevP
 }
}

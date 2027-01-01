// The line stands still. Fit both soles of each reduced mesh once and
// carry the local slope in three instance components. Approach the next
// contact by the least change in slope that seats both support points.
// Above the knee the original performance is completely unchanged.
const {cos,sin,max}=Math
export function footholds(g,layout,depth,floor,plant){
 const p=g.attributes.position,base=g.attributes.aRest
 const shape=[]
 for(let j=0;j<p.count;j++){
  if(p.getY(j)>.087||base.getY(j)<-.076)continue
  shape.push([p.getX(j),p.getY(j),p.getZ(j)])
 }
 // Reuse the support samples across all six fits. Thousands of temporary
 // triples per soldier used to put GC in the middle of the load.
 const coords=Float64Array.from(shape.flat())
 const feet=new Float64Array(coords.length)
 const result=[]
 for(const {x,y,z, size,yaw} of layout){
   const c=cos(yaw),s=sin(yaw)
   const sample=(a,b)=>floor(x+(c*a+s*b)*size,z-depth+(c*b-s*a)*size)
   for(let j=0;j<coords.length;j+=3){
     const u=coords[j],w=coords[j+2]
     feet[j]=u;feet[j+1]=w;feet[j+2]=coords[j+1]+(y-sample(u,w))/size
   }
   const d=.31
   let a=(sample(d,0)-sample(-d,0))/(size*2*d)
   let b=(sample(0,d)-sample(0,-d))/(size*2*d)
   let h=0
   const near=[[0,0,0],[0,0,0]]
   for(let pass=0;pass<6;pass++){
    near[0][2]=near[1][2]=Infinity
    for(let j=0;j<feet.length;j+=3){
     const u=feet[j],w=feet[j+1],r=feet[j+2]
     const gap=r+a*u+b*w+h
     const k=near[u<0?0:1]
     if(gap<k[2]){k[0]=u;k[1]=w;k[2]=gap}
    }
    const [[u,w,l],[v,t,r]]=near
    const dx=u-v,dz=w-t
    const k=(r-l)/max(.00001,dx*dx+dz*dz)
    a+=dx*k;b+=dz*k;h+=-.004-l-k*(dx*u+dz*w)
   }
   if(!Number.isFinite(h))throw Error('Incomplete sole on field soldier')
   for(const [u,w] of near)plant(x+(c*u+s*w)*size,z-depth+(c*w-s*u)*size,.213*size,.86)
   result.push(a,b,h)
 }
 return Float32Array.from(result)
}

import {BufferAttribute} from 'three'
import {clamp,ease,mix,bell} from '../math.mjs'
// The skin scan contains the shadow of a folded lid in both base colour
// and vertex occlusion. The band belongs in the recess while open. Bind
// two estimates of the same skin in light, beyond the recess, on each side
// of it. Store a low-frequency colour and validity on the private geometry.
// Only the detail pass releases this shadow as the fold opens.
export function lidPigment(rows,geometry,map){
 const image=map?.image
 if(!image||!geometry.attributes.uv||typeof document==='undefined')return null
 const {width,height}=image,uv=geometry.attributes.uv
 const record=new Uint8Array(4*uv.count)
 // Read a pair of small local atlas regions only once per fitted face.
 const n=72
 for(const s of [-1,1]){
   const patch=rows.filter(q=>q.s===s&&q.upper>.035&&q.arc>.04&&q.arc<10)
   if(!patch.length)continue
   let x0=width,y0=height,x1=0,y1=0
   for(const v of patch){
     const x=Math.floor(uv.getX(v.j/3)*width),y=Math.floor(uv.getY(v.j/3)*height)
     v.U=x;v.V=y
     x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   }
   const w=x1-x0+1,h=y1-y0+1
   const canvas=document.createElement('canvas')
   canvas.width=w;canvas.height=h
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   ctx.drawImage(image,x0,y0,w,h,0,0,w,h)
   const rgb=ctx.getImageData(0,0,w,h).data
   const row=Array.from({length:n},()=>new Float64Array(8))
   for(const p of patch){
     const u=4*((p.V-y0)*w+p.U-x0)
     const x=2*p.x+n*.5
     for(let i=Math.max(0,Math.floor(x)-8);i<Math.min(n,Math.ceil(x)+9);i++){
       const f=bell(x-i,3.1)*p.upper,r=row[i]
       for(let j=0;j<=4;j+=4){
         const weight=f*(j?bell(p.arc-6.33,.94):bell(p.arc-1.13,.49))
         for(let k=0;k<3;k++)r[j+k]+=rgb[u+k]*weight
         r[j+3]+=weight
       }
     }
   }
   for(const v of patch){
     const x=clamp(2*v.x+n*.5,0,n-1.001),i=Math.floor(x),t=x-i
     const a=row[i],b=row[i+1],d=v.arc,j=4*(v.j/3)
     const weight=v.upper*ease(d,.22,1.27)*(1-ease(d,5.31,8.62))*
       (1-ease(Math.abs(v.x),10.8,14.1))*ease(Math.min(a[3],a[7],b[3],b[7]),.04,1.3)
     if(weight<.001)continue
     for(let k=0;k<3;k++){
       const first=mix(a[k]/a[3],b[k]/b[3],t)
       const last=mix(a[k+4]/a[7],b[k+4]/b[7],t)
       record[j+k]=Math.round(mix(first,last,ease(d,.84,6.94)))
     }
     record[j+3]=Math.round(255*weight)
   }
 }
 return new BufferAttribute(record,4,true)
}

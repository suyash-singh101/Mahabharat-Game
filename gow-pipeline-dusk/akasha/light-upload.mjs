import {Box3,Vector3} from 'three'

// Each irradiance texture carries four levels in the right half of its
// atlas. The padding around each volume is always black.
export const lightLevels=[[64,0,0],[32,0,66],[16,34,66],[8,52,66]]

// The two atlases alternate. The pixels to erase belong to the last write
// to this destination, not necessarily to the immediately preceding frame.
export function lightWriter(renderer,source){
 const previous=new WeakMap(),position=new Vector3(),box=new Box3()
 const width=source.image.width
 return (target,bounds)=>{
   let last=previous.get(target)
   if(!last||last.version!==target.version){
     // The CPU image also holds the original baked probes. Clear their
     // entire reserved region on startup and again on context restoration.
     renderer.copyTextureToTexture(source,target,null,position.set(width,0,0))
     previous.set(target,{version:target.version,bounds:bounds.slice()})
     return
   }
   const old=last.bounds
   const minX=Math.min(old[2],bounds[2]),maxX=Math.max(old[3],bounds[3])
   const minY=Math.min(old[4],bounds[4]),maxY=Math.max(old[5],bounds[5])
   const minZ=Math.min(old[0],bounds[0]),maxZ=Math.max(old[1],bounds[1])
   old.set(bounds)
   if(maxZ<minZ)return
   for(let level=0;level<lightLevels.length;level++){
     const [,x,z]=lightLevels[level]
     // Input bounds are one-based and inclusive. Each parent averages
     // children (2i-1, 2i). Three's source box has an exclusive maximum.
     box.min.set(x+1+((minX-1)>>level),1+((minY-1)>>level),z+1+((minZ-1)>>level))
     box.max.set(x+2+((maxX-1)>>level),2+((maxY-1)>>level),z+2+((maxZ-1)>>level))
     position.copy(box.min)
     position.x+=width
     renderer.copyTextureToTexture(source,target,box,position)
   }
 }
}

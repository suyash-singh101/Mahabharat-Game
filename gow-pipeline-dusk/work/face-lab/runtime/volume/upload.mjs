// Each fit knows the vertices it can ever write. Include short gaps
// between patches so UV seams do not turn into thousands of GL calls.
// Reuse the sorted, disjoint intervals. Three only merges adjacent ones.
export function uploads(attribute,marked){
 const ranges=[]
 for(let i=0;i<marked.length;){
   if(!marked[i]){i++;continue}
   const first=i
   let last=i++
   while(i<marked.length&&i-last<=128){
     if(marked[i])last=i
     i++
   }
   ranges.push({start:first*attribute.itemSize,count:(last+1-first)*attribute.itemSize})
 }
 return ()=>{
   attribute.clearUpdateRanges()
   for(const range of ranges)attribute.updateRanges.push(range)
 }
}

// The tissue, eyelids, lips and cheeks share one stress stream. Union all
// four write sets. This also covers a hidden pose that hasn't been uploaded
// yet, and a change of solver or a switch to a captured performance.
const stress=new WeakMap()
export function stressRegion(face,include){
 const n=face.geometry.attributes.position.count
 if(n<25000)return
 let record=stress.get(face)
 if(!record||record.mask.length!==n){
   record={mask:new Uint8Array(n),rev:0}
   stress.set(face,record)
 }
 include(record.mask)
 record.rev++
 record.send=null
}
// The offsets baked for each sculpt and the contact regions are the
// complete set of positions and normals the live solver may touch.
// Keep the original ordered streams for the GPU, including the static
// neck. Only the first upload and a restored context need every vertex.
const surfaces=new WeakMap()
export function skinUploads(position,mask){
 surfaces.set(position,{mask})
}
export function queueStress(face){
 const {position,normal,faceStress:attribute}=face.geometry.attributes
 const record=stress.get(face)
 if(!record||record.mask.length!==position.count)return
 const surface=surfaces.get(position)
 if(surface){
   if(surface.rev!==record.rev||surface.normal!==normal){
     const union=surface.mask.slice()
     for(let i=0;i<union.length;i++)union[i]|=record.mask[i]
     surface.p=uploads(position,union)
     surface.n=uploads(normal,union)
     surface.normal=normal
     surface.rev=record.rev
   }
   surface.p()
   surface.n()
 }
 if(!attribute||attribute.count!==position.count)return
 if(!record.send||attribute!==record.attribute){
   record.send=uploads(attribute,record.mask)
   record.attribute=attribute
 }
 record.send()
}

// Match a topology before any draw. Bind-space hair and cloth can already
// be moving when the viewer receives the index levels.
export function rangeKey(o){
 const {name,geometry:g}=o
 // Leaf and meadow grades change both the index and instance list.
 // Their draws are already partitioned by projected size in visibility.
 if(!g?.index||g.userData.regional||g.userData.grades||g.attributes.aRib||g.attributes.aLink)return
 const p=g.attributes.position
 const line=g.attributes.fibre||g.attributes.yarn||g.attributes.bend
 if(!p||(!g.attributes.normal&&!line))return
 if(name==='Kurukshetra earth'||g.groups?.length>1&&Array.isArray(o.material))return
 if(g.index.count<30000&&!(o.isInstancedMesh&&g.index.count*o.count>130000))return
 if(o.isInstancedMesh&&/Parched grass|Trampled stubble|^Lances|^Guidon/.test(name))return
 const ix=g.index.array
 let hash=0x811c9dc5
 for(let j=0;j<63;j++)hash=Math.imul(hash^ix[Math.floor(ix.length*j/63)],16777619)
 if(line){
  // Different grooms can have identical counts and sequential ribbon indices.
  for(let j=0;j<31;j++){
   const i=Math.floor((j+.31)*p.count/31)
   hash=Math.imul(hash^Math.round(p.getX(i)*1e5),16777619)
   hash=Math.imul(hash^Math.round(p.getY(i)*1e5),16777619)
  }
  hash=Math.imul(hash^(g.attributes.yarn?17:g.attributes.fibre?23:31),16777619)
 }
 const parts=g.userData.sections?.filter(Boolean)??[ix.length]
 return [p.count,parts.join('.'),(hash>>>0).toString(36)].join('/')
}

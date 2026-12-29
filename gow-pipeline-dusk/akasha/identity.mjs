// Bind coordinates, decoupled from scene traversal order, material cloning
// and geometry ids. Only 23 samples are needed to distinguish paired fittings.
export function pieceKey(geometry){
 const a=geometry?.attributes.position
 if(!a)return
 let h=0x811c9dc5
 for(let j=0;j<23;j++){
  const i=Math.floor(a.count*j/23)
  h=Math.imul(h^Math.round(a.getX(i)*100000),16777619)
  h=Math.imul(h^Math.round(a.getY(i)*100000),16777619)
  h=Math.imul(h^Math.round(a.getZ(i)*100000),16777619)
 }
 return a.count+'_'+geometry.index?.count+'_'+(h>>>0).toString(36)
}

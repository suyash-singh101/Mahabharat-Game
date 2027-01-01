import {Scene} from 'three'

// The light layout is cached by scene in WebGLRenderer. Drawing an unlit
// camera against the main scene invalidates every lit material on return.
// Use a separate key and retain all original world transforms and parents.
export function actorLayer(scene,layer){
 const full=Object.create(scene)
 full.background=null
 const subset=new Scene()
 subset.matrixWorldAutoUpdate=false
 const list=subset.children

 // These two opaque layers are assigned exclusively by their owners.
 // Project their registered meshes, without another walk through every
 // tree, army formation and attachment. Three still performs its normal
 // frustum test and stable depth/material sort. Keep full traversal for
 // LOD selection, custom group ordering and passes with unfrozen poses.
 function select(rows,renderer){
   if(scene.matrixWorldAutoUpdate||!renderer.sortObjects)return full
   list.length=0
   next:for(let i=0;i<rows.length;i++){
     const {o}=rows[i]
     if(!o.visible||!o.layers.isEnabled(layer))continue
     for(let p=o.parent;p!==scene;p=p.parent){
       if(!p||!p.visible)continue next
       if(p.isLOD||p.isGroup&&p.renderOrder!==0)return full
       // A selected parent projects its descendants itself, including
       // any attached shield, thumb guard or sword in this layer.
       if(p.isMesh&&p.layers.isEnabled(layer))continue next
     }
     list.push(o)
   }
   return subset
 }
 return {select,full}
}

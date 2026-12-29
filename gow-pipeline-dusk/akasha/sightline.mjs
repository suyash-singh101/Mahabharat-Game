// A portrait is composed on demand, after the battle has paused. Find a
// sightline past high shoulders, hands and a raised shield in the actual pose.
// Downsample the armour once and measure how close it comes to each line
// from a candidate camera through the eyes, nose, brow, mouth and chin.
import {Vector3} from 'three'
const V=(...a)=>new Vector3(...a)
const up=V(0,1,0)
const placements=[
 [.37,-.082,0],[-.37,-.085,.08],[.15,.07,.2],[-.18,.066,.22],
 [.51,.21,.28],[-.51,.21,.3],[.06,.275,.36],[-.03,.45,.44],
 [.82,.19,.46],[-.82,.19,.48],[.82,.426,.51],[-.82,.426,.54],
 [.37,.61,.59],[-.37,.61,.59],[1.29,.056,.7],[-1.29,.056,.7]
]

export function sightline(stage,hero,eyes,focus,front,across){
 const center=eyes[0].clone().lerp(eyes[1],.5)
 const tests=[...eyes,center,center.clone().addScaledVector(up,.038),
   center.clone().addScaledVector(up,-.033),center.clone().addScaledVector(up,-.066),
   center.clone().addScaledVector(up,-.091)]
 const cost=[1.54,1.54,1.33,.57,1.04,.83,.36]
 const p=V(),cloud=[]
 const collect=o=>{
   if(!o.isMesh||o.isInstancedMesh||!o.geometry?.attributes.position)return
   const tag=o.userData.portraitPiece
   if(tag&&!['kavacha','tailoring','regalia'].includes(tag))return
   const a=o.geometry.attributes.position
   const step=Math.max(1,Math.floor(a.count/1831))
   for(let i=0;i<a.count;i+=step){
     o.getVertexPosition(i,p)
     p.applyMatrix4(o.matrixWorld).sub(center)
     if(p.lengthSq()>1.3||p.lengthSq()<.0065)continue
     cloud.push(p.x,p.y,p.z)
   }
 }
 const group=hero.root
 group.traverseVisible(collect)
 for(const unit of [...stage.fight.unit,...stage.fight.foes]){
   const root=unit.group
   if(!root.visible||root.position.distanceToSquared(group.position)>7.84)continue
   root.traverseVisible(collect)
 }
 let best=Infinity,preferred
 for(const [slide,tilt,bias] of placements){
   const ray=front.clone().multiplyScalar(.87).addScaledVector(across,slide).addScaledVector(up,tilt)
   const eye=ray.setLength(.951).add(focus)
   let score=bias
   // Avoid cutting through the extended arm with the near plane.
   const rel=eye.clone().sub(center)
   let gap=.042
   for(let i=0;i<cloud.length;i+=3){
    const u=cloud[i]-rel.x,v=cloud[i+1]-rel.y,w=cloud[i+2]-rel.z
    gap=Math.min(gap,u*u+v*v+w*w)
   }
   score+=1.54*(1.-Math.sqrt(gap/.042))
   for(let k=0;k<tests.length&&score<best;k++){
    const d=eye.clone().sub(tests[k])
    const dist=d.length()
    d.normalize()
    const {x,y,z}=tests[k].clone().sub(center)
    let nearest=.0036
    for(let i=0;i<cloud.length;i+=3){
     const u=cloud[i]-x,v=cloud[i+1]-y,w=cloud[i+2]-z
     const s=u*d.x+v*d.y+w*d.z
     if(s<.055||s>dist-.028)continue
     const r=u*u+v*v+w*w-s*s
     if(r<nearest)nearest=r
    }
    const cover=Math.max(0.,.039-Math.sqrt(Math.max(0.,nearest)))/.039
    score+=cost[k]*Math.min(1.,cover*1.8)
   }
   if(score<best){best=score;preferred=eye}
   if(best<.08)break
 }
 return preferred
}


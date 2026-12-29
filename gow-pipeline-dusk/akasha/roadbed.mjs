// The moving teams read a small footprint of the same baked erosion field
// sampled by carriage.mjs. A fresh layer can lift off a dry shoulder while
// the opposite wheel runs through a darker compacted trough.
const {sin,cos,atan2,hypot,round,max,min,abs,floor}=Math
export function roadbed(soil,deposition){
 return function loose(x,z){
   const r=hypot(x,z)
   const theta=atan2(x,-z+1.e-7)
   const turn=(theta-.41)*.159154943
   const j=turn+round((r-35.15)/19.3-turn)
   const R=35.15+19.3*j
   const a=3*theta+1.041*j,b=7*theta-.58*j
   let u=r-R-1.06*sin(a)-.35*sin(b)
   let s=.1627768*(R*R-1235.5225)
   const zone=r>31&&r<157&&abs(u)<6.88
   u+=.524*sin(.103*s+.37*j)+.154*cos(.632*s+.58*u)+.118*sin(u*.73+.31*s)
   s+=.94*sin(s*.083)+.22*sin(u*1.15+1.31*j)+1.13*j
   const [loam,bed,straw]=deposition(x,z)
   let d=0,packed=0,grains=0
   if(zone){
     const mask=soil.cavity.image.data
     const U=floor(2048*(.5+u/14.4)),V=floor(s*2048/40.8)
     for(let i=-4;i<=4;i+=4)for(let k=-2;k<=2;k+=2){
       const at=(((U+i)&2047)+2048*((V+k)&2047))*4
       d+=mask[at+1]
       packed+=mask[at+2]
       grains+=mask[at+3]
     }
     d=(d/2295-.53)*.122399
     grains/=2295
     packed/=2295
   }
   const damp=min(.957,max(.0,.291+.49*packed+.26*bed+max(0,-d)*10.8-.41*grains+.087*straw))
   return {d,damp,loose:(1-damp)*max(.26,1+.661*loam+.317*straw)+.067}
 }
}

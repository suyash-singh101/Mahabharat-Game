// Periodic sub-grid turbulence. XYZ are independent signed displacements
// after interpolation. W measures proximity to the centre of a billow.
// Wrap the seed lookup, leaving the distance itself in the current tile.
export function billows(n=48,cells=7){
 let seed=18439
 function random(){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  return seed>>>24
 }
 const table=new Float32Array(cells**3*3),data=new Uint8Array(n**3*4)
 for(let i=0;i<data.length;i++)data[i]=random()
 for(let i=0;i<table.length;i++)table[i]=.081+.838*random()/255
 let ptr=3
 for(let k=0;k<n;k++)for(let j=0;j<n;j++)for(let i=0;i<n;i++,ptr+=4){
  const x=cells*(i+.5)/n,y=cells*(j+.5)/n,z=cells*(k+.5)/n
  const cx=Math.floor(x),cy=Math.floor(y),cz=Math.floor(z)
  let dist=1
  for(let a=cz-1;a<=cz+1;a++)for(let b=cy-1;b<=cy+1;b++){
    const row=cells*((b+cells)%cells+cells*((a+cells)%cells))
    for(let c=cx-1;c<=cx+1;c++){
     const t=(row+(c+cells)%cells)*3
     const dx=c+table[t]-x,dy=b+table[t+1]-y,dz=a+table[t+2]-z
     dist=Math.min(dist,dx*dx+dy*dy+dz*dz)
    }
  }
  data[ptr]=Math.min(255,Math.max(0,Math.round(255*(1.18-1.28*Math.sqrt(dist)))))
 }
 return data
}

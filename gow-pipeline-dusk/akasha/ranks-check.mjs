import {test} from '../browser.mjs'
import {pilot,replayInputs} from '../native-rig/pilot.mjs'
import assert from 'node:assert/strict'

// Reconstruct the moving sole in the live scene from the shipped atlas.
// Cover the interpolated frames, both model reductions and every individual
// phase. Static placement on its own misses toe and ankle drift.
await test(async page=>{
 await page.evaluate(pilot,replayInputs)
 const report=await page.evaluate(()=>{
  const g=__GOW__,root=g.studyRoot(),surface=root.parent.userData.footing
  g.bossFrame(1/60)
  const M=root.matrix.clone(),point=root.position.clone()
  const stats={soldiers:0,archers:0,samples:0,above:-Infinity,below:Infinity,travel:0,outliers:0}
  const half=new Float16Array(65536)
  for(let i=0,bits=new Uint16Array(half.buffer);i<65536;i++)bits[i]=i
  const decode=Float32Array.from(half)
  root.traverseVisible(o=>{
   const atlas=o.userData.regiment
   if(!atlas)return
   const {width,height,data}=atlas.image
   const pose=Float32Array.from(data,i=>decode[i])
   const {aCompany:timing,position:p,aLink:link,aBank:bank,aRest:rest}=o.geometry.attributes
   const ids=[]
   for(let j=0;j<p.count;j++)if(p.getY(j)<.064&&rest.getY(j)>-.076)ids.push(j)
   for(let i=0;i<o.count;i++){
    stats.soldiers++
    if(height<250)stats.archers++
    o.getMatrixAt(i,M)
    M.premultiply(o.matrixWorld)
    const left=bank.getX(i),front=bank.getY(i),above=bank.getZ(i)
    const rate=timing.getX(i),start=timing.getY(i)
    for(let k=0;k<43;k++){
      const phase=((start+rate*k*.3123)%height+height)%height
      const lo=Math.floor(phase),u=phase-lo
      const h=lo*4*width,d=((lo+1)%height-lo)*4*width
      let a=1,b=1
      for(const j of ids){
        const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
        const sample=(r)=>pose[r]*x+pose[r+1]*y+pose[r+2]*z+pose[r+3]
        const skin=r=>sample(r)*(1-u)+sample(r+d)*u
        const first=h+12*link.getX(j),second=h+12*link.getY(j),w=link.getZ(j)/255
        const at=off=>w?(1-w)*skin(first+off)+w*skin(second+off):skin(first+off)
        point.set(at(0),at(4),at(8))
        stats.travel=Math.max(stats.travel,Math.hypot(x-point.x,z-point.z))
        point.y+=point.x*left+point.z*front+above
        point.applyMatrix4(M)
        const gap=point.y-surface(point.x,point.z)
        if(x<0)a=Math.min(a,gap)
        else b=Math.min(b,gap)
      }
      stats.samples+=2
      stats.above=Math.max(stats.above,a,b)
      stats.below=Math.min(stats.below,a,b)
      for(const gap of [a,b])if(!Number.isFinite(gap)||gap<-.015||gap>.005)stats.outliers++
    }
   }
  })
  return stats
 })
 console.log(report)
 assert.equal(report.soldiers,238)
 assert.equal(report.archers,38)
 assert.equal(report.outliers,0)
},{w:900,h:512})

import {canopyInputs,integrateCanopy} from './canopy.mjs'

// Send only packed grove instances, rank transforms and distant elephants.
// The worker never receives a live Three scene, texture or animation buffer.
export async function bakeCanopy(root,atlas){
  root.updateWorldMatrix(true,true)
  const inputs=canopyInputs(root)
  let worker,light
  try{
    if(typeof Worker==='undefined')throw new Error('No worker support')
    const {default:CanopyWorker}=await import('./canopy-worker.mjs?worker&inline')
    worker=new CanopyWorker()
    light=await new Promise((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data)
      worker.onmessageerror=worker.onerror=reject
      worker.postMessage(inputs)
    })
  }catch{
    // Some local documents disallow blob workers. Use the identical kernel.
    light=integrateCanopy(inputs)
  }finally{
    worker?.terminate()
  }
  const {width,height,depth,data}=atlas.image
  const row=64*4
  for(let z=0,k=0;z<64;z++)for(let y=0;y<32;y++,k+=row){
    const i=4*(1+width*(y+1+height*(depth-65+z)))
    data.set(light.subarray(k,k+row),i)
  }
  atlas.needsUpdate=true
}

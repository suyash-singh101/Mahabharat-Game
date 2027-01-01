import {integrateCanopy} from './canopy.mjs'

self.onmessage=({data})=>{
  const image=integrateCanopy(data)
  self.postMessage(image,[image.buffer])
}

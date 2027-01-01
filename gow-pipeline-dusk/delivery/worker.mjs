import {assemble} from './assemble.mjs'

self.onmessage=async({data:{id,frames}})=>{
  try{
    const result=await assemble(frames)
    self.postMessage({id,result},result.views??[result])
  }catch(e){
    self.postMessage({id,error:e.message})
  }
}

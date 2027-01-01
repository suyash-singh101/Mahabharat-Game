// Only retry interrupted reads. Decoding, format checks and missing
// assets must never trigger a second download of an intact file.
function retryDelay(response,attempt){
  if(attempt>=2||globalThis.navigator?.onLine===false)return null
  if(response&&!response.ok&&![408,429,500,502,503,504].includes(response.status))return null
  const delay=attempt?1250:350
  const after=response?.headers.get('Retry-After')
  if(!after)return delay
  const ms=/^\d+$/.test(after)?Number(after)*1000:Date.parse(after)-Date.now()
  return Number.isFinite(ms)&&ms<=5000?Math.max(delay,ms):null
}

export async function mediaBytes(path,priority='auto'){
  for(let attempt=0;;attempt++){
    let response
    try{
      response=await fetch(path,{priority})
      if(!response.ok)throw Error('HTTP '+response.status)
      const bytes=await response.arrayBuffer()
      if(bytes.byteLength)return bytes
      throw Error('Empty response')
    }catch(cause){
      const delay=retryDelay(response,attempt)
      if(delay==null||cause?.name==='AbortError'){
        throw Error('A game file could not be loaded. Please try again.',{cause:Error(path+' '+(cause?.message??cause),{cause})})
      }
      await new Promise(resolve=>setTimeout(resolve,delay))
    }
  }
}

// Overlap the next stage's network reads with construction of the current
// scene. Only compressed bytes go in the queue. The regular consumer owns
// the transfer and begins decoding when the previous stage is finished.
export function transfers(read=mediaBytes){
  const queue=new Map()
  function prepare(path){
    if(queue.has(path))return
    const pending=read(path,'low')
    queue.set(path,pending)
    // A group can be cancelled before its consumer attaches.
    pending.catch(()=>{})
  }
  function take(path){
    const pending=queue.get(path)
    if(!pending)return read(path)
    queue.delete(path)
    return pending
  }
  return {prepare,take,clear:()=>queue.clear()}
}

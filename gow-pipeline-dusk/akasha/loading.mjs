// Loads often finish together, even more so from disk. Awaiting an already
// resolved promise drains the same microtask queue without yielding to input.
// Keep this out of the simulation and all post-startup render paths.
// Give timers, input and the film priority over CPU setup. Boosted yield
// continuations can keep each other ahead of all three during a busy load.
function nextTask(){
 const scheduler=globalThis.scheduler
 if(scheduler?.postTask&&globalThis.document?.visibilityState==='visible')
   return scheduler.postTask(()=>{},{priority:'background'})
 return scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0))
}
let lastPaint=0,painting=null
export function yieldTask(){
  // Share one paint across concurrent builders, then resume each in
  // a separate task. Hidden pages must still make progress.
  if(!globalThis.requestAnimationFrame||globalThis.document?.hidden)return nextTask()
  if(painting)return painting.then(nextTask)
  // Several teams, standards and ranks finish decoding at once. Give
  // input and painting a turn before another full display interval passes.
  if(performance.now()-lastPaint<9)return nextTask()
  painting=new Promise(resolve=>{
    const frame=requestAnimationFrame(finish)
    const timeout=setTimeout(finish,64)
    function finish(){
      cancelAnimationFrame(frame)
      clearTimeout(timeout)
      lastPaint=performance.now()
      painting=null
      resolve()
    }
  })
  return painting.then(nextTask)
}

export function sliceBudget(ms=5){
  let until=performance.now()+ms
  return ()=>{
    const t=performance.now()
    if(t<until)return false
    until=t+ms
    return true
  }
}

// Offline mesh tools use the same builders as the browser, synchronously.
export function finishSteps(steps){
  let step
  do{step=steps.next()}while(!step.done)
  return step.value
}
export async function buildSteps(steps){
  const budget=sliceBudget()
  for(;;){
    const step=steps.next()
    if(step.done)return step.value
    if(budget())await yieldTask()
  }
}

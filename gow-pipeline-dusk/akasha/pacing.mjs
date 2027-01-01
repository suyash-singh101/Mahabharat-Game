// Both games advance in 120 Hz ticks. Browser timestamps are quantized, so
// 16.6 / 16.8 ms can otherwise alternate between one and three ticks. Snap
// only near a tick boundary and carry the entire remainder into the next frame.
export function frameClock(){
 let remainder=0
 return function delta(seconds){
   if(seconds<=0||seconds>.065){remainder=0;return seconds}
   const elapsed=seconds+remainder
   const nearest=Math.round(elapsed*120)/120
   const result=Math.abs(nearest-elapsed)<.00075?nearest:elapsed
   remainder=elapsed-result
   return result
 }
}

// Observe presentation intervals, never the game clock (hit-stop, slow motion,
// paused menus and fixed-step capture are independent of rendering load).
export function frameBudget(){
 const budget=1/45
 let maxScale=1,minScale=.625,scale=1
 let elapsed=0,frames=0,late=0,clear=0,cooldown=0
 function clearWindow(){elapsed=frames=late=0}
 function resize(w,h){
   const pixels=Math.sqrt(w*h)
   maxScale=Math.min(1,1224/pixels)
   minScale=Math.min(maxScale,Math.max(.60,Math.min(.82,878/pixels)))
   scale=Math.min(1,1140/pixels)
   clear=cooldown=0
   clearWindow()
 }
 function sample(dt,prepare){
   if(dt<=0||dt>=.1){
     if(elapsed>=.65)prepare?.(null)
     clearWindow();clear=0;return
   }
   if(cooldown>0){cooldown-=dt;return}
   elapsed+=dt
   frames++
   if(dt>budget*1.06)late++
   if(elapsed<.65)return
   const mean=elapsed/frames
   const down=late>=3&&(mean>budget||late>frames*.19)
   const recovering=mean<budget*.81&&late<=1
   const next=down?Math.max(minScale,scale-(mean>budget*1.3?.10:.055)):
     recovering&&clear>=3?Math.min(maxScale,scale+.045):scale
   // Prepare at most one depthless attachment per refresh. A prediction
   // does not change resolution, the sampling window or the history.
   if(elapsed<.75){
     if(next!==scale)prepare?.(next)
     return
   }
   // Drop quickly under sustained pressure. Ignore an isolated shader,
   // audio or tab hitch, and require four clean windows before recovery.
   clear=recovering&&clear<3?clear+1:0
   if(next!==scale)cooldown=.65
   else prepare?.(null)
   scale=next
   clearWindow()
 }
 return {resize,sample,get scale(){return scale}}
}

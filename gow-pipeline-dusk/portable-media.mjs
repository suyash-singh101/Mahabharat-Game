// Node packaging for both file:// players. Keep the archive out of the game
// script cache. Each temporary document owns at most one base64 text node,
// transfers its bytes to the player and is removed before play begins.
import {writeFileSync,readdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'

function unpack(){
  addEventListener('message',event=>{
    if(event.source!==parent||event.data!=='unpack'||!event.ports.length)return
    const port=event.ports[0]
    try{
      const node=document.getElementById('bytes')
      const text=node.textContent
      node.remove()
      let bytes
      if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(text)
      else{
        const bin=atob(text)
        bytes=new Uint8Array(bin.length)
        for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)
      }
      port.postMessage(bytes.buffer,[bytes.buffer])
    }catch{port.postMessage(null)}
    finally{port.close()}
  })
}

// Inlined into the player. Local files have opaque origins. Use a fresh
// private channel per document and keep file names and MIME types here.
function reader(files,archive,assets){
  function read({src,size}){
    return new Promise((resolve,reject)=>{
      const frame=document.createElement('iframe')
      frame.hidden=true
      const {port1,port2}=new MessageChannel()
      const timer=setTimeout(finish,15000)
      function finish(bytes){
        clearTimeout(timer)
        frame.onload=frame.onerror=null
        frame.remove()
        port1.close()
        if(bytes instanceof ArrayBuffer&&bytes.byteLength===size)resolve(bytes)
        else reject(new Error('Missing or unreadable archive file '+src))
      }
      port1.onmessage=e=>finish(e.data)
      port1.onmessageerror=frame.onerror=()=>finish()
      frame.onload=()=>frame.contentWindow.postMessage('unpack','*',[port2])
      frame.src='./'+src
      document.body.appendChild(frame)
    })
  }
  const parts=[]
  return async function load(progress){
    while(archive.loadedChunks<files.length){
      const batch=files.slice(archive.loadedChunks,archive.loadedChunks+3)
      // Commit in file order only after the entire batch loaded. A retry
      // retains any split model from an earlier, successfully read batch.
      const results=await Promise.allSettled(batch.map(read))
      const bad=results.find(r=>r.status==='rejected')
      if(bad)throw bad.reason
      for(let i=0;i<batch.length;i++){
        let at=0
        for(const [length,path,type] of batch[i].parts){
          parts.push(new Uint8Array(results[i].value,at,length))
          at+=length
          if(path){
            assets.set(path,URL.createObjectURL(new Blob(parts,{type})))
            parts.length=0
            archive.registeredAssets++
          }
        }
        archive.loadedBytes+=at
        archive.loadedChunks++
      }
      progress()
    }
  }
}

export function portableMedia(dir,prefix,paths,read,mime,limit=8*1024*1024){
  const stale=new RegExp('^'+prefix+'-[0-9]+\\.(?:js|html)$')
  for(const name of readdirSync(dir))if(stale.test(name))rmSync(join(dir,name))
  const files=[],bytes=Buffer.allocUnsafe(limit)
  let size=0,total=0,parts=[]
  function flush(){
    if(!size)return
    const src=prefix+'-'+String(files.length+1).padStart(3,'0')+'.html'
    const raw=bytes.toString('base64',0,size)
    writeFileSync(join(dir,src),'<!doctype html><meta charset="utf-8"><script type="application/octet-stream" id="bytes">'+raw+'</script><script>('+unpack+')()</script>')
    files.push({src,size,parts})
    size=0
    parts=[]
  }
  for(const path of paths){
    const data=read(path)
    if(!data.length)throw Error('Empty game asset '+path)
    total+=data.length
    for(let start=0;start<data.length;){
      const n=Math.min(data.length-start,limit-size)
      data.copy(bytes,size,start,start+n)
      size+=n
      start+=n
      parts.push(start===data.length?[n,path,mime(path)]:[n])
      if(size===limit)flush()
    }
  }
  flush()
  return {files,total,reader:String(reader)}
}

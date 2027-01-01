// Real file:// playback bootstrap, including retries within a split asset.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {portableMedia} from '../../portable-media.mjs'

const dir=mkdtempSync(join(tmpdir(),'dusk-player-'))
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome'})
try{
 const inputs={'/a':Buffer.from('one'),'/b':Buffer.from(Array.from({length:230},(_,i)=>i)),'/c':Buffer.from('three')}
 const {reader,files,total}=portableMedia(dir,'test',Object.keys(inputs),path=>inputs[path],()=>'application/octet-stream',32)
 const file=join(dir,files[4].src),block=readFileSync(file)
 writeFileSync(file,'<!doctype html><script>onmessage=e=>e.ports[0].postMessage(null)</script>')
 const entry=join(dir,'test.html')
 writeFileSync(entry,'<!doctype html><body><script>window.openArchive='+reader+'</script>')
 const page=await browser.newPage()
 await page.context().setOffline(true)
 await page.goto(pathToFileURL(entry).href)
 const saved=await page.evaluate(async manifest=>{
   const assets=window.assets=new Map()
   const stat=window.stat={loadedChunks:0,loadedBytes:0,registeredAssets:0}
   window.read=window.openArchive(manifest,stat,assets)
   try{await read(()=>{})}catch(e){return {...stat,error:e.message,frames:document.querySelectorAll('iframe').length}}
 },files)
 assert(saved.error.includes(files[4].src))
 assert.deepEqual([saved.loadedChunks,saved.loadedBytes,saved.registeredAssets,saved.frames],[3,96,1,0])
 writeFileSync(file,block)
 const {stat,frames,bytes}=await page.evaluate(async()=>{
   await read(()=>{})
   const bytes={}
   for(const [key,url] of assets)bytes[key]=[...new Uint8Array(await (await fetch(url)).arrayBuffer())]
   return {stat,frames:document.querySelectorAll('iframe').length,bytes}
 })
 assert.equal(frames,0)
 assert.deepEqual(stat,{loadedChunks:files.length,registeredAssets:3,loadedBytes:total})
 for(const [k,data] of Object.entries(inputs))assert.deepEqual(bytes[k],[...data])
 console.log('Offline loading, split model retry, byte identity and document cleanup passed')
}finally{
 await browser.close()
 rmSync(dir,{recursive:true,force:true})
}

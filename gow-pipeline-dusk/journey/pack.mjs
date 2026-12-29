// A file:// build of the same game. The browser reads local classic scripts
// in order and serves the GLBs, plates, sound and lighting from object URLs.
// No localhost server, service worker, external origin or security flag.
import {build} from 'vite'
import {readFileSync,writeFileSync,mkdirSync,readdirSync,copyFileSync,rmSync} from 'node:fs'
import {resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {battleMedia,chariotMedia} from '../media.mjs'
import {atlas} from './sound.mjs'
process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const folder='gow-pipeline-dusk/journey/'
const local=resolve(process.env.JOURNEY_DIR||'gow-pipeline-dusk/offline/journey')
const write=(file,data)=>writeFileSync(resolve(local,file),data)
const read=path=>readFileSync(path,'utf8')
const storyDir='gow-pipeline-dusk/work/story-cinematics/media'
const faceFiles={
  '/face-media/cuticle.png':'gow-pipeline-dusk/work/face-lab/runtime/cuticle.png',
  '/face-media/stroma.bin':'gow-pipeline-dusk/work/face-lab/runtime/stroma.bin',
  '/face-media/tissue.wasm':'gow-pipeline-dusk/work/face-lab/runtime/volume/tissue.wasm',
  ...Object.fromEntries(['charge','boarding','disarm','splinter','fall'].map(id=>[
    `/face-media/takes/${id}-hero.bin`,
    `gow-pipeline-dusk/work/face-lab/runtime/takes/${id}-hero.bin`,
  ])),
}
const media=url=>{
  if(faceFiles[url])return readFileSync(faceFiles[url])
  if(url.startsWith('/story-media/'))return readFileSync(storyDir+'/'+url.slice(13))
  return readFileSync(url.startsWith('/gow-pipeline-dusk/')?url.slice(1):'public'+url)
}
const type=url=>({
  '.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp',
  '.ktx2':'image/ktx2','.js':'text/javascript',
  '.m4a':'audio/mp4','.mp3':'audio/mpeg','.wav':'audio/wav','.woff2':'font/woff2',
  '.svg':'image/svg+xml','.wasm':'application/wasm','.bin':'application/octet-stream'
})[extname(url)]??'application/octet-stream'
const inline=url=>'data:'+type(url)+';base64,'+media(url).toString('base64')

// Install the default resolver before even the first eager texture load.
// Route the small number of direct fetch/image calls during bundling only.
const entry=resolve(folder+'main.js')
const virtual=resolve(folder+'local-assets.mjs')
const direct=new Map([
  [resolve('gow-pipeline-dusk/gi-bridge.js'),['await fetch(url)','await fetch(window.journeyAsset(url))']],
  [resolve(folder+'sound.mjs'),['await fetch(file)','await fetch(window.journeyAsset(file))']],
  [resolve(folder+'films.mjs'),['sharedAudio.src=src','sharedAudio.src=window.journeyAsset(src)']],
])
const result=await build({
  configFile:false,root:process.cwd(),publicDir:false,logLevel:'warn',
  // The portable classic script has no module URL for Three's texture loader.
  define:{'import.meta.url':'document.baseURI'},
  plugins:[{
    name:'journey-file',enforce:'pre',
    resolveId(id){if(id==='journey:media')return virtual},
    load(id){
      if(id===virtual)return "import {DefaultLoadingManager} from 'three';DefaultLoadingManager.setURLModifier(window.journeyAsset)"
    },
    transform(code,id){
      if(id===entry)return "import 'journey:media'\n"+code
      if(!direct.has(id))return
      const [from,to]=direct.get(id)
      assert(code.includes(from),'Check portable media binding in '+id)
      return code.replaceAll(from,to)
    }
  }],
  build:{write:false,copyPublicDir:false,target:'es2022',cssCodeSplit:false,minify:true,
    lib:{entry,name:'Chakravyuha',formats:['iife']}}
})
const output=(Array.isArray(result)?result[0]:result).output
const chunks=output.filter(c=>c.type==='chunk')
assert.equal(chunks.length,1,'The portable player must be one classic script')
mkdirSync(local,{recursive:true})
for(const name of readdirSync(local)){
  if(/^field-\d+\.js$/.test(name))rmSync(resolve(local,name),{force:true})
}
copyFileSync('public/journey/Cinzel-license.txt',resolve(local,'Cinzel-license.txt'))
copyFileSync('gow-pipeline-dusk/rendering-credits.md',resolve(local,'Rendering-credits.md'))
write('battle.js',chunks[0].code)
const css=output.filter(c=>c.fileName.endsWith('.css')).map(c=>c.source).join('\n')
const storyMedia=readdirSync(storyDir)
  .filter(file=>/\.(?:webp|m4a)$/.test(file))
  .sort()
  .map(file=>'/story-media/'+file)
const files=[...new Set([
  ...Object.values(battleMedia).flat(),...chariotMedia,...Object.values(atlas),
  '/charge-ultra/models/chariot_pandava.glb',
  ...['env_bounce.f32','env_direct.f32','chariot_lm.f32','probes_sh.bin'].map(p=>'/charge-ultra/gi/'+p),
  ...['earth','bronze','cloth','wood','shield','horse'].flatMap(name=>
    ['albedo','height','normal','orm'].map(k=>'/charge-ultra/tex/'+name+'_'+k+'.ktx2')),
  ...['bump','orm'].map(k=>'/charge-ultra/models/abhimanyu_body_'+k+'.ktx2'),
  ...storyMedia,
  ...Object.keys(faceFiles),
])]

// Cap each script at ~8 MiB of raw bytes (~10.7 MiB base64) and load them
// in 4-chunk pipelined batches, removing each script tag right after decode
// so V8 collects temporary base64 strings incrementally instead of peaking near OOM.
const chunkFiles=[],limit=8*1024*1024
let group='',size=0,bytes=0
function flush(){
  if(!size)return
  const name='field-'+String(chunkFiles.length+1).padStart(3,'0')+'.js'
  write(name,group)
  chunkFiles.push(name)
  group='';size=0
}
for(const url of files){
  const data=media(url)
  bytes+=data.length
  for(let start=0;start<data.length;){
    const end=Math.min(data.length,start+limit-size)
    group+='fieldPart("'+data.toString('base64',start,end)+'"'
    if(end===data.length)group+=','+JSON.stringify(url)+',"'+type(url)+'"'
    group+=');\n'
    size+=end-start;start=end
    if(size>=limit)flush()
  }
}
flush()
const bootLoader=`<script>
;(function(){
  const files=${JSON.stringify(chunkFiles)};
  const totalAssets=${files.length};
  const totalBytes=${bytes};
  const assets=new Map(),parts=[];
  const archive=window.journeyArchive={
    totalChunks:files.length,loadedChunks:0,
    totalAssets,registeredAssets:0,
    totalBytes,loadedBytes:0,
    startMs:performance.now(),endMs:0,ready:false,failed:null
  };
  const bar=document.querySelector('#loader progress');
  const status=document.querySelector('#loader [role=status]');
  const retryBtn=document.querySelector('#loader button');
  function paint(text){
    if(status&&text!=null&&status.textContent!==text)status.textContent=text;
    const frac=totalBytes?Math.min(1,archive.loadedBytes/totalBytes):1;
    if(bar)bar.value=Math.max(.005,.04*frac);
  }
  function decode(b64){
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(b64);
    const bin=atob(b64),out=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
    return out;
  }
  window.fieldPart=function(encoded,path,type){
    if(archive.failed)return;
    const chunk=decode(encoded);
    parts.push(chunk);
    archive.loadedBytes+=chunk.byteLength;
    if(!path)return;
    assets.set(path,URL.createObjectURL(new Blob(parts,{type})));
    parts.length=0;
    archive.registeredAssets++;
  };
  window.journeyAsset=function(path){
    if(/^(?:data|blob):/.test(path))return path;
    const key=new URL(path,'file:///').pathname;
    if(!assets.has(key))throw Error('Missing local asset '+key);
    return assets.get(key);
  };
  function yieldFrame(){
    if(document.hidden)return new Promise(r=>setTimeout(r,0));
    return new Promise(resolve=>{
      let done=false;
      const go=()=>{if(!done){done=true;resolve();}};
      requestAnimationFrame(go);
      setTimeout(go,32);
    });
  }
  function loadScript(src){
    return new Promise((resolve,reject)=>{
      const el=document.createElement('script');
      el.src='./'+src;
      el.async=false;
      el.onload=()=>{el.remove();resolve();};
      el.onerror=()=>{el.remove();reject(new Error('Archive file '+src+' could not be loaded'));};
      document.head.appendChild(el);
    });
  }
  function fail(msg,retry){
    archive.failed=msg;
    paint('Unable to load local archive · '+msg);
    if(bar)bar.hidden=true;
    if(retryBtn){
      retryBtn.hidden=false;
      retryBtn.textContent=retry?'Retry':'Reload';
      retryBtn.onclick=retry||(()=>location.reload());
    }
  }
  async function runFrom(index,committedBytes){
    archive.failed=null;
    parts.length=0;
    archive.loadedBytes=committedBytes;
    if(bar)bar.hidden=false;
    if(retryBtn)retryBtn.hidden=true;
    let safeStart=index,safeBytes=committedBytes;
    const batchSize=4;
    paint('Registering local archive · 0 / '+totalAssets);
    await yieldFrame();
    for(let i=index;i<files.length;i+=batchSize){
      const end=Math.min(files.length,i+batchSize);
      const batchStart=safeStart,batchBytes=safeBytes;
      const jobs=[];
      for(let j=i;j<end;j++){
        const src=files[j];
        jobs.push(loadScript(src).then(()=>{
          if(archive.failed)return;
          archive.loadedChunks=Math.max(archive.loadedChunks,j+1);
          if(parts.length===0){safeStart=j+1;safeBytes=archive.loadedBytes;}
        }).catch(err=>{archive.failed=err.message;return {err,src};}));
      }
      const results=await Promise.all(jobs);
      const bad=results.find(r=>r&&r.err);
      if(bad){
        parts.length=0;
        fail(bad.err.message,()=>runFrom(batchStart,batchBytes));
        return;
      }
      paint('Registering local archive · '+archive.registeredAssets+' / '+totalAssets);
      await yieldFrame();
    }
    archive.endMs=performance.now();
    archive.ready=true;
    paint('Entering Kurukshetra');
    await yieldFrame();
    try{
      await loadScript('battle.js');
    }catch(err){
      fail(err.message,null);
    }
  }
  runFrom(0,0);
})();
</script>`
const styles=['cue','menus'].map(file=>read(folder+file+'.css')).join('\n')
  .replace(/url\(['"]?(\/journey\/[^'")]+)['"]?\)/g,(_,url)=>'url("'+inline(url)+'")')
const html=read(folder+'index.html')
  .replace(/<base .*?>\n|<link rel="(?:preload|stylesheet)".*?>\n/g,'')
  .replace('/chakra.svg',inline('/chakra.svg'))
  .replace('</head>',()=>'<style>'+styles+'\n'+css+'</style></head>')
  .replace(/<script type="module".*?<\/script>/,()=>bootLoader)
assert(!html.includes('type="module"')&&html.includes('battle.js'))
write('Chakravyuha.html',html)
console.log('Built '+local+'/Chakravyuha.html')
console.log(files.length+' assets, '+(bytes/1048576).toFixed(1)+' MiB before base64, '+chunkFiles.length+' media scripts')

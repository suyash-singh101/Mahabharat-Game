// Build the same viewer as a portable folder of local classic scripts for file://.
// Media assets are split into bounded ~6 MiB chunks and registered asynchronously
// with live progress updates and immediate GC of decoded base64 strings.
// No browser flags, server, CDN or network requests are needed.
import {build} from 'vite'
import {readFileSync,writeFileSync,mkdirSync,readdirSync,rmSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {battleMedia,combatSounds,chariotMedia} from './media.mjs'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const local=process.env.OFFLINE_DIR||'offline'
mkdirSync(local,{recursive:true})
// Clean any stale chunk scripts in this target folder without touching subdirectories (e.g. journey/).
for(const name of readdirSync(local)){
  if(/^media-\d+\.js$/.test(name))rmSync(resolve(local,name),{force:true})
}
writeFileSync(local+'/Rendering-credits.md',readFileSync('rendering-credits.md'))

const localMedia=resolve('local-media.mjs')
const result=await build({
 configFile:false,root:process.cwd(),publicDir:false,logLevel:'warn',
 // The portable classic script has no module URL for Three's texture loader.
 define:{'import.meta.url':'document.baseURI'},
 plugins:[{name:'local-casting-media',enforce:'pre',
  // The diffraction plate starts at module evaluation. Bind resource URLs
  // before any eager material, matching the Journey viewer's load order.
  resolveId(id){if(id==='cast:local')return localMedia},
  load(id){
    if(id===localMedia)return `import {DefaultLoadingManager} from 'three';
function resolveCast(url){
  if(!url||/^(?:data|blob):/.test(url))return url;
  if(window.castMedia?.has(url))return window.castMedia.get(url);
  try{
    const key=new URL(url,'file:///').pathname;
    if(window.castMedia?.has(key))return window.castMedia.get(key);
  }catch{}
  return url;
}
window.resolveCastMedia=resolveCast;
DefaultLoadingManager.setURLModifier(resolveCast);`
  },
  transform(code,id){
   if(id===resolve('main.js'))return "import 'cast:local'\n"+code
   if(id===resolve('gi-bridge.js')){
    assert(code.includes('await fetch(url)'))
    return code.replace('await fetch(url)','await fetch(window.resolveCastMedia?.(url)??window.castMedia?.get(url)??url)')
   }
 }}],
 build:{write:false,copyPublicDir:false,target:'es2022',lib:{entry:resolve('main.js'),name:'AbhimanyuCasting',formats:['iife']},
  minify:true,cssCodeSplit:false}
})
const out=(Array.isArray(result)?result[0]:result).output
const chunks=out.filter(m=>m.type==='chunk')
assert.equal(chunks.length,1)
const css=out.filter(m=>m.fileName.endsWith('.css')).map(m=>m.source).join('\n')
assert(css.includes('font-face')&&css.includes('data:'))
writeFileSync(local+'/viewer.js',chunks[0].code)

const mimeFor=url=>({
  glb:'model/gltf-binary',png:'image/png',ktx2:'image/ktx2',wasm:'application/wasm',js:'text/javascript',
  m4a:'audio/mp4',wav:'audio/wav',mp3:'audio/mpeg'
})[url.split('.').pop()]??'application/octet-stream'

const urls=[...new Set([
  ...['env_bounce.f32','env_direct.f32','chariot_lm.f32','probes_sh.bin'].map(p=>'/charge-ultra/gi/'+p),
  ...['earth','bronze','cloth','wood','shield','horse'].flatMap(n=>
    ['albedo','height','normal','orm'].map(k=>'/charge-ultra/tex/'+n+'_'+k+'.ktx2')),
  ...['bump','orm'].map(k=>'/charge-ultra/models/abhimanyu_body_'+k+'.ktx2'),
  ...Object.values(battleMedia).flat(),
  ...combatSounds,
  ...chariotMedia,
])]

// Keep each classic script under ~8 MiB of raw bytes (~10.7 MiB base64) so V8
// can decode, build the Blob, drop the script node, and collect strings incrementally.
const chunkFiles=[],chunkLimit=8*1024*1024
let script='',chunkBytes=0,totalBytes=0
function flush(){
  if(!chunkBytes)return
  const file='media-'+String(chunkFiles.length+1).padStart(3,'0')+'.js'
  writeFileSync(local+'/'+file,script)
  chunkFiles.push(file)
  script='';chunkBytes=0
}
for(const url of urls){
  const diskPath=url.startsWith('/gow-pipeline-dusk/')?'..'+url:'../public'+url
  const data=readFileSync(diskPath)
  const mime=mimeFor(url)
  totalBytes+=data.length
  for(let start=0;start<data.length;){
    const end=Math.min(data.length,start+chunkLimit-chunkBytes)
    script+='castPart("'+data.toString('base64',start,end)+'"'
    if(end===data.length)script+=','+JSON.stringify(url)+','+JSON.stringify(mime)
    script+=');\n'
    chunkBytes+=end-start
    start=end
    if(chunkBytes>=chunkLimit)flush()
  }
}
flush()

const bootLoader=`<script>
;(function(){
  const files=${JSON.stringify(chunkFiles)};
  const totalAssets=${urls.length};
  const totalBytes=${totalBytes};
  const media=window.castMedia=new Map();
  const parts=[];
  const archive=window.castArchive={
    totalChunks:files.length,loadedChunks:0,
    totalAssets,registeredAssets:0,
    totalBytes,loadedBytes:0,
    startMs:performance.now(),endMs:0,ready:false,failed:null
  };
  const $=id=>document.getElementById(id);
  function paintProgress(label,detail){
    const s=$('loading-status'),d=$('loading-detail'),f=$('loading-fill'),b=$('loading-progress');
    if(s&&label!=null&&s.textContent!==label)s.textContent=label;
    if(d&&detail!=null&&d.textContent!==detail)d.textContent=detail;
    const frac=totalBytes?Math.min(1,archive.loadedBytes/totalBytes):1;
    const progress=0.24*frac;
    if(f)f.style.transform='scaleX('+progress.toFixed(4)+')';
    if(b)b.setAttribute('aria-valuenow',String(Math.round(progress*100)));
  }
  function decodeBase64(b64){
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(b64);
    const bin=atob(b64),out=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
    return out;
  }
  window.castPart=function(encoded,path,mime){
    if(archive.failed)return;
    const bytes=decodeBase64(encoded);
    parts.push(bytes);
    archive.loadedBytes+=bytes.byteLength;
    if(!path)return;
    media.set(path,URL.createObjectURL(new Blob(parts,{type:mime})));
    parts.length=0;
    archive.registeredAssets++;
  };
  window.registerCast=function(path,mime,payload){
    window.castPart(payload,path,mime);
  };
  function fail(msg,detail,retry){
    archive.failed=msg;
    const l=$('loading'),a=$('loading-actions'),r=$('loading-retry'),rl=$('loading-reload');
    if(l){l.hidden=false;l.classList.add('failed');}
    paintProgress('Loading failed · '+msg,detail||'Verify the local folder is complete, then retry or reload.');
    if(a)a.hidden=false;
    if(r){r.hidden=!retry;r.textContent='Retry loading';r.onclick=retry||null;}
    if(rl)rl.onclick=function(){location.reload();};
  }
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
  async function runFrom(index,committedBytes){
    const l=$('loading'),a=$('loading-actions');
    if(l)l.classList.remove('failed');
    if(a)a.hidden=true;
    archive.failed=null;
    parts.length=0;
    archive.loadedBytes=committedBytes;
    let fileStart=index,fileStartBytes=committedBytes;
    const batchSize=4;
    paintProgress('Registering local archive','0 / '+totalAssets+' assets · chunk '+(index+1)+' / '+files.length);
    await yieldFrame();
    for(let i=index;i<files.length;i+=batchSize){
      const end=Math.min(files.length,i+batchSize);
      const batchSafeStart=fileStart,batchSafeBytes=fileStartBytes;
      const jobs=[];
      for(let j=i;j<end;j++){
        const src=files[j];
        jobs.push(loadScript(src).then(()=>{
          if(archive.failed)return;
          archive.loadedChunks=Math.max(archive.loadedChunks,j+1);
          if(parts.length===0){fileStart=j+1;fileStartBytes=archive.loadedBytes;}
        }).catch(err=>{archive.failed=err.message;return {err,src};}));
      }
      const results=await Promise.all(jobs);
      const bad=results.find(r=>r&&r.err);
      if(bad){
        parts.length=0;
        fail(bad.err.message,'Missing or unreadable local file: '+bad.src,()=>runFrom(batchSafeStart,batchSafeBytes));
        return;
      }
      paintProgress(
        'Registering local archive',
        archive.registeredAssets+' / '+totalAssets+' assets · chunk '+end+' / '+files.length
      );
      await yieldFrame();
    }
    archive.endMs=performance.now();
    archive.ready=true;
    paintProgress('Starting renderer',totalAssets+' local assets ready');
    await yieldFrame();
    try{
      await loadScript('viewer.js');
    }catch(err){
      fail(err.message,'Could not load viewer.js from the local folder.',()=>location.reload());
    }
  }
  runFrom(0,0);
})();
</script>`

let html=readFileSync('index.html','utf8')
 .replace('/chakra.svg','data:,').replace('</head>',()=>'<style>'+css+'</style></head>')
 .replace('<script type="module" src="./main.js"></script>',()=>bootLoader)
writeFileSync(local+'/Preview.html',html)
writeFileSync(local+'/Bosses.html',html.replace('<body>','<body data-boss>').replace('Dusk at Kurukshetra','Boss fights'))
console.log('Built local viewer with',urls.length,'assets ('+(totalBytes/1048576).toFixed(1)+' MiB raw) across',chunkFiles.length,'chunk scripts')

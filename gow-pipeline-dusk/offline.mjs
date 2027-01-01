// Local file:// viewer. The loader shares the campaign archive format.
import {portableMedia} from './portable-media.mjs'
import {morphCache} from './akasha/morph-cache.mjs'
import {build} from 'vite'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {battleMedia,combatSounds,chariotMedia} from './media.mjs'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const local=process.env.OFFLINE_DIR||'offline'
mkdirSync(local,{recursive:true})
writeFileSync(local+'/Rendering-credits.md',readFileSync('rendering-credits.md'))

const localMedia=resolve('local-media.mjs')
const result=await build({
 configFile:false,root:process.cwd(),publicDir:false,logLevel:'warn',
 // The portable classic script has no module URL for Three's texture loader.
 define:{'import.meta.url':'document.baseURI'},
 plugins:[morphCache(),{name:'local-casting-media',enforce:'pre',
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

const readMedia=url=>readFileSync(url.startsWith('/gow-pipeline-dusk/')?'..'+url:'../public'+url)
const {files:chunkFiles,total:totalBytes,reader}=portableMedia(local,'media',urls,readMedia,mimeFor)

const bootLoader=`<script>
;(function(){
  const files=${JSON.stringify(chunkFiles)};
  const totalAssets=${urls.length};
  const totalBytes=${totalBytes};
  const media=window.castMedia=new Map();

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
  const loadMedia=(${reader})(files,archive,media);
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
  async function run(){
    const l=$('loading'),a=$('loading-actions');
    if(l)l.classList.remove('failed');
    if(a)a.hidden=true;
    archive.failed=null;
    const progress=()=>paintProgress('Registering local archive',
      archive.registeredAssets+' / '+totalAssets+' assets · chunk '+archive.loadedChunks+' / '+files.length);
    progress();
    await yieldFrame();
    try{await loadMedia(progress);}
    catch(err){fail(err.message,'Check the local archive files and retry.',run);return;}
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
  run();
})();
</script>`

let html=readFileSync('index.html','utf8')
 .replace('/chakra.svg','data:,').replace('</head>',()=>'<style>'+css+'</style></head>')
 .replace('<script type="module" src="./main.js"></script>',()=>bootLoader)
writeFileSync(local+'/Preview.html',html)
writeFileSync(local+'/Bosses.html',html.replace('<body>','<body data-boss>').replace('Dusk at Kurukshetra','Boss fights'))
console.log('Built local viewer with',urls.length,'assets ('+(totalBytes/1048576).toFixed(1)+' MiB raw) across',chunkFiles.length,'media chunks')

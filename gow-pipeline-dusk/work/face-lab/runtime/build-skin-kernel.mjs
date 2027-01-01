// Optional development step only. The small generated module is checked in
// so all three site entries and both portable players can run it offline.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'

const here=fileURLToPath(new URL('.',import.meta.url))
const dir=mkdtempSync(join(tmpdir(),'skin-kernel-'))
try{
 const file=join(dir,'skin.wasm')
 execFileSync(process.env.ZIG||'zig',['cc','-target','wasm32-freestanding','-O3',
  '-ffp-contract=off','-msimd128','-nostdlib','-Wl,--no-entry','-Wl,--export=solve','-Wl,--export=blockWidth',
  '-Wl,--export=__heap_base','-Wl,--strip-all',join(here,'skin-kernel.c'),'-o',file])
 const data=readFileSync(file)
 if(!WebAssembly.validate(data))throw Error('Invalid skin kernel')
 writeFileSync(join(here,'skin-binary.mjs'),
   '// Generated from skin-kernel.c with build-skin-kernel.mjs\nexport default "'+data.toString('base64')+'"\n')
}finally{rmSync(dir,{recursive:true,force:true})}

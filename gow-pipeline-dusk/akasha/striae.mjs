// Relief, luminance and height for the trunks in the windbreak. Regrade the
// supplied bark surface for two species and wet ground in grove.mjs.
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readdirSync} from 'node:fs'
const root=resolve(process.env.VEGETATION||'../GoWR_Extracted_Assets/Tier3_Environment_And_Atmosphere/21_Vegetation_Assets/textures/png')
const files=readdirSync(root)
const W=1536,read=k=>{
 const source=files.find(f=>f.startsWith('TX_iwtree_bark_a_gen_0'+k+'_'))
 if(!source)throw new Error('Bark source missing')
 return execFileSync('magick',[resolve(root,source),'-set','colorspace','sRGB','-resize',W+'x'+W,'-depth','8','rgb:-'],{maxBuffer:W*W*3+4096})
}
const [n,d,h]=['n','d','h'].map(read)
const pixels=Buffer.alloc(W*W*4)
for(let i=0,j=0;j<d.length;i+=4,j+=3){
 pixels[i]=n[j]
 pixels[i+1]=255-n[j+1]
 pixels[i+2]=Math.min(255,Math.round(.293*d[j]+.608*d[j+1]+.099*d[j+2]))
 pixels[i+3]=h[j]
}
execFileSync('magick',['-size',W+'x'+W,'-depth','8','rgba:-','-strip','-define','png:color-type=6',fileURLToPath(new URL('../assets/Akasha/Striae.png',import.meta.url))],{input:pixels})

// Bundle local timber samples in one linear texture. RG stores the two
// signed surface slopes, B is weathered luminance and A is gloss.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const root=resolve(process.env.TIMBER_ROOT||'../../Ryse_Extracted_Assets/Tier3_Environment_And_Atmosphere/20_Environmental_Destruction_Assets/textures/png')
function raw(key){
 return execFileSync('magick',[resolve(root,'wood_fine_a_blend_'+key+'.png'),'-alpha','off','-depth','8','rgb:-'])
}
const n=raw('ddna'),a=raw('diff'),s=raw('ddna_gloss')
const data=Buffer.alloc(4*512*512)
if(n.length!==512*512*3||a.length!==n.length||s.length!==n.length)throw Error('Incorrect grain field')
for(let i=0,k=0;i<n.length;i+=3,k+=4){
 const write=(j,x)=>data[k+j]=Math.max(0,Math.min(255,Math.round(x)))
 write(0,127.5+3.73*(n[i]-127.5))
 write(1,127.5+3.73*(n[i+1]-127.5))
 write(2,127.5+2.46*(.24*a[i]+.68*a[i+1]+.08*a[i+2]-44.6))
 write(3,s[i])
}
execFileSync('magick',['-size','512x512','-depth','8','rgba:-','-strip','PNG32:assets/Akasha/Teak.png'],{input:data})

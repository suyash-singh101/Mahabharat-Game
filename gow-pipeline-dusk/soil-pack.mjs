// Build two linear-data texture packages from local material channels.
// Source rows increase down the image. Terrain uses UV V toward world -Z.
// Positive X/Y slope must oppose the matching source height derivative.
import {execFileSync} from 'node:child_process'
import {readdirSync} from 'node:fs'
const r='../../Ryse_Extracted_Assets/Tier3_Environment_And_Atmosphere/18_Terrain_Materials/png/'
const g='../../GoWR_Extracted_Assets/Tier3_Environment_And_Atmosphere/18_Terrain_Materials/textures/png/'
const size=1536
const field='sand_less_stones_dry_a_'
const stones='TX_van_cratterrain_gravel_a_gen_0'
const clay='TX_mud_02_'
const side=size+'x'+size
function read(dir,pref){
 const matches=readdirSync(dir).filter(n=>n.startsWith(pref)&&n.endsWith('.png'))
 if(matches.length!==1)throw Error('Missing/ambiguous source channel '+pref)
 const src=execFileSync('magick',[dir+matches[0],'-alpha','off','-resize',side,'-depth','8','rgb:-'],{maxBuffer:32000000})
 if(src.length!==3*size**2)throw Error(pref)
 return src
}
const pack=(label,data)=>execFileSync('magick',['-size',side,'-depth','8','rgba:-','-strip','-define','png:color-type=6','soil-'+label+'.png'],{input:data})
const byte=(n,lo=0)=>Math.round(Math.min(255,Math.max(lo,n)))
const out=Buffer.alloc(size**2*4)
const [normal,base,relief]=['ddna.png','diff.png','displ.png'].map(name=>read(r,field+name))
const [clodN,clodD,clodAO]=['n_','d_','ao_'].map(name=>read(g,clay+name))
for(let i=0,j=0;i<out.length;i+=4,j+=3){
 const fine=clodN[j]-127.5
 out[i]=byte(127.5+(normal[j]-127.5)*1.48+fine*.82)
 out[i+1]=byte(127.5+(normal[j+1]-127.5)*1.48-(clodN[j+1]-127.5)*.82)
 // Desaturate pale shell flecks, retain the broader strata of the plain.
 const rock=Math.max(0,base[j+1]-165)
 out[i+2]=byte(125+(base[j+1]-130)*1.09-.81*rock+(clodD[j]-25)*1.25+(clodAO[j]-242)*.48)
 out[i+3]=byte(157+(relief[j]-39)*1.41+(clodAO[j]-242)*1.36,62)
}
pack('loam',out)
const [n,d,h]=['n_','d_','h_'].map(name=>read(g,stones+name))
for(let i=0,j=0;i<out.length;i+=4,j+=3){
 out[i]=n[j]
 out[i+1]=255-n[j+1]
 const rock=d[j+1]-24
 out[i+2]=byte(119+1.98*rock-.88*Math.max(0,rock-30))
 out[i+3]=byte(92+h[j]*.62,76)
}
pack('gravel',out)


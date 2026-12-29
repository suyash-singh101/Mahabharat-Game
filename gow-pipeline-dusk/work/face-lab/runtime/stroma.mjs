import {DataTexture,RepeatWrapping,ClampToEdgeWrapping,LinearFilter,LinearMipmapLinearFilter,RGBAFormat,UnsignedByteType} from 'three'
// Share the linear polar relief across the cast. Each globe indexes it
// differently. Pigment and optical axes continue to come from that eye.
let pending
export let weave
const defaultStroma='./'+'stroma.bin'
export function loadStroma(url){
 if(pending)return pending
 const src=url??new URL(defaultStroma,import.meta.url)
 return pending=fetch(src).then(async r=>{
   if(!r.ok)throw Error('Missing local iris field '+r.status)
   const data=new Uint8Array(await r.arrayBuffer())
   if(data.length!==1024*192*4)throw Error('Incorrect iris field dimensions')
   const t=new DataTexture(data,1024,192,RGBAFormat,UnsignedByteType)
   t.name='Stroma and collarette'
   t.generateMipmaps=true;t.wrapS=RepeatWrapping;t.wrapT=ClampToEdgeWrapping
   t.magFilter=LinearFilter;t.minFilter=LinearMipmapLinearFilter;t.anisotropy=4
   t.needsUpdate=true
   weave=t
   return t
 })
}

import {sliceBudget,yieldTask} from '../akasha/loading.mjs'

// Request the decoder's native pixel layout. A conversion through a
// canvas or even a request for RGBA from a BGRA frame can premultiply
// transparent material channels. Validate all four bytes per texel
// against the lossless build before handing this buffer to the GPU.
export async function browserMap(input,size,expected,Decoder=globalThis.ImageDecoder){
  if(!expected||!Decoder||!globalThis.crypto?.subtle)return
  let codec,frame
  try{
    codec=new Decoder({type:'image/webp',data:input,colorSpaceConversion:'none'})
    frame=(await codec.decode()).image
    const format=frame.format
    if(!/^(BGR|RGB)[AX]$/.test(format)||frame.allocationSize()!==size)return
    const out=new Uint8Array(size)
    await frame.copyTo(out)
    if(format.startsWith('BG')){
      const busy=typeof document!=='undefined'&&sliceBudget(4)
      for(let offset=0;offset<size;){
        const end=Math.min(size,offset+1048576)
        for(;offset<end;offset+=4){
          const blue=out[offset]
          out[offset]=out[offset+2]
          out[offset+2]=blue
        }
        if(busy&&offset<size&&busy())await yieldTask()
      }
    }
    const bytes=await crypto.subtle.digest('SHA-256',out)
    const actual=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
    if(actual===expected)return out
  }catch{
    // WebCodecs support, allowed allocations and layouts vary by browser.
    // The packaged decoder accepts the same unmodified input bytes.
  }finally{
    frame?.close()
    codec?.close()
  }
}

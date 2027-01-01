import decode,{init} from '@jsquash/webp/decode.js'
import wasm from '@jsquash/webp/codec/dec/webp_dec.wasm?url&inline'

let ready
export async function rgba(input){
  // The versioned module lives inside the worker. This decoder preserves
  // RGB at zero alpha and never sends the image through a colour profile.
  await (ready??=init({locateFile:()=>wasm}))
  const result=await decode(input)
  return new Uint8Array(result.data.buffer,result.data.byteOffset,result.data.byteLength)
}

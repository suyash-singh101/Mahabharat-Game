// Decode straight into the destination typed array. Array.from over a
// binary string boxes each sample and builds a second, temporary array.
export function decode64(text){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(text)
 const raw=atob(text),bytes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 return bytes
}

// The packer writes one GLB 2.0 JSON chunk followed by one BIN. Each
// accessor view fits wholly in a frame, including the shared portrait bank.
// Give the loader its individual ArrayBuffers without concatenating a
// second 50 MiB body or handing the page an interleaved transfer to split.
export async function splitModel(blocks,step){
  const first=blocks[0]
  const head=new DataView(first.buffer,first.byteOffset,first.byteLength)
  const length=blocks.reduce((sum,b)=>sum+b.length,0)
  const u=i=>head.getUint32(i,true)
  const offset=28+u(12)
  if(u(0)!==0x46546c67||u(4)!==2||u(8)!==length||u(16)!==0x4e4f534a||
    offset>first.length||u(offset-4)!==0x004e4942||offset+u(offset-8)!==length)
    throw Error('Invalid packed model header')
  const header=new TextDecoder().decode(first.subarray(20,offset-8))
  const {bufferViews,buffers}=JSON.parse(header)
  if(buffers.length!==1||buffers[0].byteLength!==length-offset)throw Error('Invalid model buffer')
  const views=[]
  for(const v of bufferViews){
    if(step&&views.length%32===0){
      const pause=step()
      if(pause)await pause
    }
    const byteOffset=v.byteOffset??0
    if(!Number.isSafeInteger(byteOffset)||byteOffset<0||!Number.isSafeInteger(v.byteLength))
      throw Error('Invalid model buffer view')
    let start=offset+byteOffset,k=0
    while(k<blocks.length&&start>=blocks[k].length)start-=blocks[k++].length
    const block=blocks[k]
    if(v.buffer!==0||!block||start<0||v.byteLength<1||start+v.byteLength>block.length)
      throw Error('Invalid model buffer view')
    const index=block.byteOffset+start
    views.push(block.buffer.slice(index,index+v.byteLength))
  }
  return {header,views}
}

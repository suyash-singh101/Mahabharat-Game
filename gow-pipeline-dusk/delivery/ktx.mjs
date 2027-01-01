import * as zlib from 'node:zlib'
import {read,write} from 'three/addons/libs/ktx-parse.module.js'
import assert from 'node:assert/strict'

// Reorder the 16 bytes of each UASTC block in separate planes before
// compression. Restore a normal KTX2 container for Three's Basis worker.
// Its transcoder receives the original blocks, including the smallest mips.
export function textureFrame(input){
  if(!zlib.zstdDecompressSync)return
  const tex=read(input)
  if(tex.supercompressionScheme!==2||tex.dataFormatDescriptor[0].colorModel!==166)return
  for(const mip of tex.levels){
    mip.levelData=zlib.zstdDecompressSync(mip.levelData)
    assert.equal(mip.levelData.length,mip.uncompressedByteLength)
    assert.equal(mip.levelData.length%16,0)
  }
  tex.supercompressionScheme=0
  const bytes=Buffer.from(write(tex,{keepWriter:true}))
  const copy=read(bytes)
  assert.deepEqual(copy.dataFormatDescriptor,tex.dataFormatDescriptor)
  assert.deepEqual(copy.keyValue,tex.keyValue)
  assert.equal(copy.levels.length,tex.levels.length)
  const rows=[]
  for(const [i,{levelData}] of copy.levels.entries()){
    assert.ok(tex.levels[i].levelData.equals(levelData))
    rows.push([levelData.byteOffset-bytes.byteOffset,levelData.length,16,1,0,0])
  }
  return {bytes,rows}
}

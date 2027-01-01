import {gunzipSync} from 'node:zlib'
import {basename} from 'node:path'

// Offsets, sizes and prediction strides describe the native runtime tables.
// Never round, re-quantise or resample the underlying surfaces or poses.
function crowd(data,add,images){
  const base=data.readUInt32LE()
  const entries=JSON.parse(data.toString('utf8',4,base))
  for(const entry of entries){
    const [offset,length]=entry.atlas
    add(base+offset,length*2,12,2,2,entry.bones*12)
    for(const level of entry.levels){
      if(level.maps)images.push([base+level.maps[0],level.maps[1],level.size])
      for(const [name,n] of Object.entries({tris:1,local:4,rest:3,uv:2,link:4,paint:4,color:4})){
        if(!level[name])continue
        const [start,count,type]=level[name],bytes=Number(type.match(/\d+/)[0])/8
        add(base+start,count*bytes,n,bytes,name==='link'||name==='paint'?0:1)
      }
    }
  }
}

export function tableFrame(path,input){
  const bytes=input.readUInt16LE()===0x8b1f?gunzipSync(input):input
  const rows=[],images=[]
  const add=(start,count,n,size,mode,stride=0)=>rows.push([start,count,n,size,mode,stride])
  switch(basename(path)){
    case 'charge-hero.bin':
    case 'boarding-hero.bin':
    case 'disarm-hero.bin':
    case 'splinter-hero.bin':
    case 'fall-hero.bin': {
      const at=bytes.readUInt32LE(8),words=bytes.readUInt32LE(12)/2
      add(at,bytes.length-at,2,2,basename(path)==='charge-hero.bin'?5:2,words)
      break
    }
    case 'Nali.bin': {
      const side=bytes.readUInt32LE()
      add(16,side*side*4,4,1,4,side*4)
      break
    }
    case 'Ruts.bin':
      add(0,bytes.length,3,1,4,2048*3)
      break
    case 'Fascia.bin': {
      const active=bytes.readUInt32LE(12),at=40+active*2
      add(at,bytes.length-at,6,2,3,active*6)
      break
    }
    case 'Visibility.bin': {
      const base=4+bytes.readUInt32LE()
      add(base,bytes.length-base,3,1,1)
      break
    }
    case 'D65.bin':
    case 'P3.bin':
      add(0,bytes.length,4,2,1)
      break
    case 'Retinue.bin':
    case 'Reserve.bin':
    case 'Yutha.bin':
      crowd(bytes,add,images)
      break
    case 'chariot_lm.f32':
    case 'env_direct.f32':
    case 'env_bounce.f32':
      add(8,bytes.length-8,basename(path)==='chariot_lm.f32'?8:4,4,1)
      break
  }
  return {bytes,rows,images}
}

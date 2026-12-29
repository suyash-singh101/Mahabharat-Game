// Assemble two lightweight GLB props from the supplied local environment library.
// Keep one instance of repeated meshes. Bake a 768 px mip into each material slot.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
const input='../../GoWR_Extracted_Assets/Tier3_Environment_And_Atmosphere/20_Environmental_Destruction_Assets/models/glb/',dest='assets/Dusk/'
mkdirSync(dest,{recursive:true})
for(const [file,label,count] of [['Ruined_Outpost_Ash_And_Rubble_Pile','Coals',2],['Broken_Battlefield_Barricade_Plank_03','Rail',1]]){
 const b=readFileSync(input+file+'.glb'),n=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+n))
 g.nodes=g.nodes.slice(0,count).map((o,i)=>({mesh:i,name:label+i}));g.scenes=[{nodes:g.nodes.map((_,i)=>i)}];g.scene=0
 g.meshes=g.meshes.slice(0,count)
 const blocks=[b.subarray(28+n)]
 let off=blocks[0].length
 for(const [i,im] of g.images.entries()){
   const img=await loadImage(input+im.uri)
   const res=Math.min(img.width,768),tex=createCanvas(res,res),p=tex.getContext('2d')
   p.imageSmoothingQuality='high'
   p.drawImage(img,0,0,res,res)
   const data=tex.toBuffer('image/jpeg',94),pad=Buffer.alloc((4-data.length%4)%4)
   blocks.push(data,pad)
   const bufferView=g.bufferViews.push({buffer:0,byteOffset:off,byteLength:data.length})-1
   off+=data.length+pad.length
   g.images[i]={bufferView,mimeType:'image/jpeg'}
 }
 g.buffers[0].byteLength=off
 const json=Buffer.from(JSON.stringify(g)),aligned=Buffer.alloc(Math.ceil(json.length/4)*4,32)
 json.copy(aligned)
 const hdr=Buffer.from(b.subarray(0,20));hdr.writeUInt32LE(28+aligned.length+off,8);hdr.writeUInt32LE(aligned.length,12)
 const bin=Buffer.alloc(8);bin.writeUInt32LE(off,0);bin.write('BIN\0',4)
 writeFileSync(dest+label+'.glb',Buffer.concat([hdr,aligned,bin,...blocks]))
}
for(const [name,path] of Object.entries({
 "boughs": "../../Ryse_Extracted_Assets/Tier3_Environment_And_Atmosphere/21_Vegetation_Assets/textures/png/bush_round_leaf_diff.png",
 "soot": "../../Ryse_Extracted_Assets/Tier3_Environment_And_Atmosphere/19_Atmospheric_Effects/png/black_smoke1.png",
 "dust": "../../Ryse_Extracted_Assets/Tier3_Environment_And_Atmosphere/19_Atmospheric_Effects/png/Fog_Ground_Wispy_v1.png",
 "cinder": "../../Ryse_Extracted_Assets/Tier3_Environment_And_Atmosphere/19_Atmospheric_Effects/png/fire_ball_romans_smoke_tip.png"
}))copyFileSync(path,dest+name+'.png')


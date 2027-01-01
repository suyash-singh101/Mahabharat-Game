import {TextureLoader,DataTexture,LinearFilter,LinearMipmapLinearFilter} from 'three'
import {surface} from './client.mjs'
import {restorable,compactTextures} from './volumes.mjs'

// Parts of the terrain need the alpha plane while building the field.
// Wait for the campaign to finish that work before releasing RGBA data.
const maps=new Set()
export function compactFieldTextures(...volumes){
  return compactTextures(...volumes,...maps)
}

// Packed data maps are plain RGBA. Upload the decoded bytes, so WebGL
// cannot synchronously re-decode an HTML image on the game thread.
export class SurfaceLoader extends TextureLoader{
  load(url,onLoad,progress,onError){
    const image=surface(url)
    if(!image)return super.load(url,onLoad,progress,onError)
    const texture=new DataTexture(null,image.width,image.height)
    texture.flipY=true
    texture.generateMipmaps=true
    texture.magFilter=LinearFilter
    texture.minFilter=LinearMipmapLinearFilter
    restorable(texture,image.read)
    maps.add(texture)
    texture.addEventListener('dispose',()=>maps.delete(texture))
    this.manager.itemStart(url)
    image.read().then(bytes=>{
      texture.image.data=bytes
      texture.needsUpdate=true
      onLoad?.(texture)
    },error=>{
      maps.delete(texture)
      this.manager.itemError(url)
      onError?.(error)
    }).finally(()=>this.manager.itemEnd(url))
    return texture
  }
}

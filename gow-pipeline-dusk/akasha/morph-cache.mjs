// Three r188 keys the immutable RGBA32F morph texture by BufferGeometry.
// A private live face and its rest mesh need different vertex buffers but
// exactly the same morph lookup. Redirect only this texture lookup to the
// first geometry with the same bank. Three still owns allocation, disposal
// and recreation per WebGL context. Weights always come from the actor.
export function morphCache(){
 return {
   name:'dusk-morph-cache',enforce:'pre',
   transform(code,id){
     if(!id.endsWith('/three/build/three.module.js'))return
     const entry='function WebGLMorphtargets( gl, capabilities, textures ) {'
     const at=code.indexOf(entry)
     const point=code.indexOf('const objectInfluences = object.morphTargetInfluences;',at)
     if(at<0||point<at||point-at>512){
       this.warn('Unknown Three.js morph layout. Using the default per-geometry texture cache.')
       return
     }
     // The layer atlas is private to this renderer. Once uploaded, only
     // the original attributes are needed. On context restoration Three
     // creates a new morph cache and fills a fresh atlas from those.
     const init='const texture = new DataArrayTexture( buffer, width, height, morphTargetsCount );'
     const index=code.indexOf(init,point)
     if(index>point&&index-point<3000){
       const at=index+init.length
       code=code.slice(0,at)+'\n\t\t\ttexture.onUpdate = t => { t.image.data = null; };'+code.slice(at)
     }
     return code.slice(0,point)+'geometry = geometry.morphSource || geometry;\n\t\t'+code.slice(point)
   }
 }
}

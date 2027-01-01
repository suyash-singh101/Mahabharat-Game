// The two sampling domains share a 3D sampler. Check occupancy, mip
// confinement and that the pressure of a moving light blocker does not
// overwrite either the weather layers or the spherical harmonics.
import assert from 'node:assert/strict'
import * as T from 'three'
import {packWeather} from './shelf.mjs'
import {voxelLight} from './voxel.mjs'

const nx=12,ny=6,nz=108
const sh=Uint16Array.from({length:nx*ny*nz*4},(_,i)=>i%3111)
const atlas=new T.Data3DTexture(sh,nx,ny,nz)
const root=new T.Group(),player=new T.Group(),old=new T.Group()
root.add(player,old);old.visible=false
const shGrid=packWeather(atlas)
const {data,width:w,height:h,depth:d}=atlas.image
const stage={root,nativeHero:{root:player},hero:{root:old},silk:{},hem:{meshes:[]},fight:{unit:[],foes:[]}}
const read=(x,y,z,c=0)=>data[(x+w*(y+h*z))*4+c]
assert.equal(shGrid.w,nz)
for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)for(let c=0;c<4;c++){
 assert.equal(read(x,y,z,c),sh[4*(x+nx*(y+ny*z))+c])
}
let source
const initialized=new Set()
const renderer={initTexture(tex){initialized.add(tex)},copyTextureToTexture(src,dst,range,start){
  assert(initialized.has(dst))
  assert.equal(dst,u.uProbeVolume.value)
  assert.notEqual(dst,previous)
  previous=dst
  assert.equal(range,null)
  assert.deepEqual(start.toArray(),[66,0,0])
  assert.equal(src.image.width+start.x,w)
  assert(src.image.depth<d-66&&src.image.height===h)
  source=src.image.data
}}
const u={uProbeVolume:{value:atlas},uGridOrigin:{value:new T.Vector3()},uGridControl:{value:new T.Vector4()}}
const twig=new T.InstancedMesh(new T.SphereGeometry(2.94),new T.MeshBasicMaterial(),1)
twig.name='Windbreak • limbs'
twig.setMatrixAt(0,new T.Matrix4().makeTranslation(-7,4.5,-1.7))
root.add(twig)
const mesh=new T.Mesh(new T.BoxGeometry(.14,.88,.88,3,26,26))
mesh.name='GoWShieldMesh_1'
mesh.position.set(-.73,1,.13)
player.add(mesh)
const before=data.slice(0,w*h*(nz+64)*4)
let previous=atlas
const cells=await voxelLight(renderer,stage,{sharedUniforms:u})
assert.equal(initialized.size,2)
assert(initialized.has(atlas))
const f=T.DataUtils.fromHalfFloat
const contact=Array.from({length:3},(_,c)=>f(read(33,6,d-33,c)))
assert(contact[0]<.14&&contact[1]>.78&&contact[2]>.98)
function moments(n,x,z){
 let w=0,sum=0
 for(let k=1;k<=n;k++)for(let j=1;j<=n/2;j++)for(let i=1;i<=n;i++){
  const p=(x+i+66*(j+34*(z+k)))*4
  const a=f(source[p+3])
  assert(a>=0&&a<=1)
  w+=a;sum+=a*(i-.5)
 }
 return {x:(sum/w/n-.5)*6.656,w}
}
for(const x of [-.76,-.19,.036,.685]){
 mesh.position.x=x
 cells.update({})
 for(const layer of [[64,0,0],[32,0,66],[16,34,66],[8,52,66]]){
  const a=moments(...layer)
  assert(Math.abs(a.x-x)<3.2/layer[0]&&a.w>0)
 }
}
mesh.visible=false
cells.update({})
assert(!source.some(Boolean))
assert.deepEqual(data.slice(0,before.length),before)
cells.dispose()
console.log('Intact SH and weather atlas. Directional visibility',contact,'4 poses × 4 cone levels')

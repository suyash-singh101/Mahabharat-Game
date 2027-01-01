import assert from 'node:assert/strict'
import {Box3,BufferGeometry,Float32BufferAttribute,Frustum,Matrix4,Mesh,PerspectiveCamera,Vector3} from 'three'
import {plainSectors} from '../../akasha/plain-sectors.mjs'

// Include seams, all radial bands, grazing views and a transformed field.
// Test by the original triangle indices so a duplicate cannot hide a hole.
const positions=[],indices=[]
for(let ring=0;ring<8;ring++){
  const d=159*1.4**ring
  for(let i=0;i<96;i++){
    const a=i*Math.PI/48
    positions.push(Math.sin(a)*d,Math.cos(5*a),Math.cos(a)*d)
    if(!ring)continue
    const n=ring*96+i,k=ring*96+(i+1)%96
    indices.push(n,k,k-96,n,k-96,n-96)
  }
}
const geom=new BufferGeometry()
geom.setAttribute('position',new Float32BufferAttribute(positions,3))
geom.setIndex(indices)
const mesh=new Mesh(geom)
mesh.position.set(1,.4,1)
mesh.rotation.y=.342
mesh.updateMatrixWorld(true)
const mat=mesh.material,groups=geom.groups
const sectors=await plainSectors(mesh)
const camera=new PerspectiveCamera(37,1.8,.01,3000)
const frustum=new Frustum(),eye=new Matrix4(),tri=new Box3(),p=new Vector3()
const key=(a,i)=>a[i]+','+a[i+1]+','+a[i+2]
const all=new Set()
for(let i=0;i<indices.length;i+=3)all.add(key(indices,i))
const sorted=geom.index.array
assert.equal(sorted.length,indices.length)
for(let i=0;i<sorted.length;i+=3)assert.ok(all.delete(key(sorted,i)))
assert.equal(all.size,0)
for(let j=0;j<48;j++){
  const angle=j*Math.PI/24
  camera.position.set(Math.cos(angle)*10,4,Math.sin(angle)*7)
  camera.lookAt(Math.sin(angle)*300,Math.sin(4*angle)*20,Math.cos(angle)*300)
  camera.updateMatrixWorld(true)
  frustum.setFromProjectionMatrix(eye.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  sectors.select(frustum)
  const visible=new Set()
  for(const {start,count} of geom.groups){
    assert.equal(count%3,0)
    for(let i=start;i<start+count;i+=3)visible.add(key(sorted,i))
  }
  assert.ok(visible.size>0&&visible.size<indices.length/3)
  for(let i=0;i<indices.length;i+=3){
    tri.makeEmpty()
    for(let k=0;k<3;k++)tri.expandByPoint(p.fromBufferAttribute(geom.attributes.position,indices[i+k]).applyMatrix4(mesh.matrixWorld))
    if(frustum.intersectsBox(tri))assert.ok(visible.has(key(indices,i)))
  }
  sectors.restore()
  assert.equal(geom.groups,groups)
  assert.equal(mesh.material,mat)
}
console.log('48 views preserved all potentially visible distant triangles')

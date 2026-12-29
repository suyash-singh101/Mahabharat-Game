import * as T from 'three'
import {rigid} from './akasha/drop.mjs'

const v=(...a)=>new T.Vector3(...a)
const {sin,cos,max}=Math

// Every fragment has one rigid bone in a single draw. Initial positions are
// bracketed by the real shield's bind transform and its current hand socket.
export function shieldPieces(root,captain,soil){
  const points=[],colors=[],indices=[],ids=[],weights=[]
  const hand=captain.node('HandL')
  const pieces=captain.gear.fragments.map(({vertices,colors:paint,faces},k)=>{
    const shape={origin:v(),axis:v(0,0,1),points:[]}
    const bone=new T.Bone(),pivot=v(),p=v(),offset=points.length/3
    for(let i=0;i<vertices.length;i+=3)pivot.add(p.fromArray(vertices,i))
    pivot.multiplyScalar(3/vertices.length)
    for(let i=0;i<vertices.length;i+=3){
      p.fromArray(vertices,i).sub(pivot)
      shape.points.push(p.clone())
      points.push(p.x,p.y,p.z)
      ids.push(k,0,0,0); weights.push(1,0,0,0)
    }
    colors.push(...paint)
    for(const i of faces)indices.push(i+offset)
    return {bone,pivot,origin:v(),velocity:v(),spin:v(sin(k*9),.38,cos(k*7)).normalize(),
      speed:(k%2?-1:1)*(7+k*1.42),shape,radius:max(.067,...shape.points.map(q=>q.length())),body:null}
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.37,metalness:.45,side:T.DoubleSide,
  }))
  mesh.name='Shattered sun dhal'
  const bones=pieces.map(p=>p.bone)
  mesh.add(...bones)
  mesh.bind(new T.Skeleton(bones))
  mesh.visible=false
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  root.add(mesh)
  let start=-Infinity
  const grip=new T.Quaternion()
  function launch(time,hub,direction){
    start=time
    hand.getWorldQuaternion(grip)
    const scale=hand.getWorldScale(v()).x
    for(const [i,p] of pieces.entries()){
      const {origin,velocity,pivot}=p
      hand.localToWorld(origin.copy(pivot))
      velocity.copy(origin).sub(hub).normalize().multiplyScalar(1.56+.97*sin(i*3.69))
      velocity.addScaledVector(direction,.34+.56*cos(i*3.21))
      velocity.y+=1.59+.73*sin(i*5.21)
      boneStart(p,scale)
    }
  }
  function boneStart(p,scale){
    const {bone,origin,spin,speed,shape,radius,velocity}=p
    bone.position.copy(origin)
    bone.quaternion.copy(grip)
    bone.scale.setScalar(scale)
    bone.userData.landing=null
    p.body=rigid(bone,shape,radius,soil)
    p.body.launch(velocity,spin.clone().multiplyScalar(speed))
  }
  function render(time){
    const t=time-start
    mesh.visible=Number.isFinite(t)&&t>=0
    if(mesh.visible)for(const p of pieces)p.body.pose(t)
  }
  function reset(){start=-Infinity;mesh.visible=false}
  return {launch,render,reset}
}

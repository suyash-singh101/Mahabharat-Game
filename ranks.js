import * as T from 'three'
const {PI,cos,sin}=Math

// Every formation turns in local space. Project its silhouettes toward a
// single world-space sun so the shadows don't turn with the regiments.
const projection=new T.Matrix4().set(1,-1.54,0,0, 0,.002,0,.009, 0,-.84,1,0, 0,0,0,1)
const shade=new T.MeshBasicMaterial({color:0x744750,transparent:true,opacity:.56,depthWrite:false,side:T.DoubleSide})
export function ranks({group,tube,ball,cone},scene,arena=false){
 const formation=group(scene),shadows=group(scene)
 shadows.matrixAutoUpdate=false
 const markers=[]
 const gold=0xc68942,iron=0x252239,skin=0x86492a
 const unit=new T.Object3D()
 const silhouettes=[]
 const kettle=new T.CylinderGeometry(.055,.083,.15,5)
 for(let i=arena?6:0;i<7;i++){
  const ring=group(formation),radius=arena?15:2+i*1.65
  const line=group(shadows)
  silhouettes.push(line)
  // Mantle and shield sizes vary between ranks, with staggered rear files.
  const n=arena?148:30+23*i,count=n*(i<2?1:2)
  const size=arena?1:.71
  function place(j,x,y,z,width,height,depth){
   const rear=j>=n
   if(arena){x=-x;z=-z}
   const a=.19+((j%n)+(rear?.42:0))/n*5.92,r=radius+(z-(rear?.521:0))*size
   x*=size
   unit.rotation.set(0,arena?a+PI:a,0)
   unit.position.set(r*sin(a)+x*cos(a),y,r*cos(a)-x*sin(a))
   unit.scale.set(width*size,height,depth*size)
   unit.updateMatrix()
  }
  const shield=[0x763239,0x312937,0x2b3553][i%3]
  for(const [geo,color,y,width,height,x=0,z=0,depth=width] of [
   [tube,iron,.23,.075,.46,-.096],[tube,iron,.23,.075,.46,.096],
   [tube,shield,.48,.215,.28],[ball,iron,.77,.236,.34],
   [ball,skin,1.119,.149,.179],[ball,0x614035,1.216,.172,.132],
   [cone,gold,1.356,.063,.21],[tube,iron,.891,.021,1.78,.255],
   [cone,0xe8c094,1.879,.054,.218,.255],
   [ball,0xc28138,.746,.263,.264,-.075,.175,.06],
   [ball,shield,.746,.229,.229,-.075,.196,.067],
   [ball,gold,.746,.07,.07,-.075,.26,.045]
  ]){
   const army=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color}),count)
   for(let j=0;j<count;j++){
    place(j,x,y,z,width,height,depth)
    army.setMatrixAt(j,unit.matrix)
   }
   ring.add(army)
  }
  const shadow=new T.InstancedMesh(ball,shade,count)
  for(let j=0;j<count;j++){
   place(j,0,.67,0,.215,.78,.2)
   shadow.setMatrixAt(j,unit.matrix)
  }
  line.add(shadow)
  const elephants=[]
  for(let j=0;j<n;j+=18){
   const a=.19+(j+.35)/n*5.92
   if((j/18+i)%4===0&&i>1){
    elephants.push(a)
    continue
   }
   const mast=group(ring,(radius-.12)*sin(a),0,(radius-.12)*cos(a))
   const pole=new T.Mesh(tube,new T.MeshStandardMaterial({color:0x502d28}))
   pole.scale.set(.021,2.9,.021);pole.position.y=1.45;mast.add(pole)
   const pennant=new T.Mesh(new T.PlaneGeometry(1,1,12,1),new T.MeshBasicMaterial({color:j%4?0xe56622:0xb52917,side:T.DoubleSide}))
   pennant.position.y=2.84;mast.add(pennant)
   markers.push({mast,a,pennant})
  }
  if(!i)elephants.push(PI)
  for(const a of elephants){
   const rad=i?radius-.282:0
   const pad=new T.Mesh(ball,shade)
   pad.position.set(rad*sin(a),1.15,rad*cos(a))
   pad.rotation.y=a
   pad.scale.set(1.19*size,1.43,.56*size)
   line.add(pad)
  }
  // Parade elephants with caparisons and sunshades.
  if(elephants.length)for(const [geo,color,x,y,z,w,h,d,tilt=0] of [
   [ball,0x494052,0,1.37,0,1.07,.744,.61],
   [ball,0x8d2125,-.041,1.66,0,.717,.587,.667],
   [tube,0x412f3d,-.58,.584,.3,.184,1.17,.184],
   [tube,0x412f3d,.53,.584,.3,.184,1.17,.184],
   [tube,0x412f3d,-.58,.584,-.3,.184,1.17,.184],
   [tube,0x412f3d,.53,.584,-.3,.184,1.17,.184],
   [ball,0x635061,.925,1.544,0,.545,.56,.48],
   [ball,0x524253,.809,1.491,.422,.335,.48,.153],
   [ball,0x524253,.809,1.491,-.422,.335,.48,.153],
   [ball,0x564356,1.324,.959,0,.152,.736,.154,.172],
   [cone,0xffddb1,1.468,1.212,.162,.072,.59,.072,-1.52],
   [cone,0xffddb1,1.468,1.212,-.162,.072,.59,.072,-1.52],
   [ball,gold,.014,2.135,0,.58,.19,.472],
   [tube,0x622d20,0,2.44,0,.41,.56,.376],
   [tube,gold,0,2.709,0,.449,.055,.393],
   [tube,iron,0,2.951,0,.028,.5,.028],
   [cone,gold,0,3.224,0,.587,.333,.587],
   [kettle,0x801923,0,3.425,0,1,1,1]
  ]){
   const herd=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color}),elephants.length)
   elephants.forEach((a,index)=>{
    const rad=i?radius-.282:0
    unit.position.set(rad*sin(a)+size*(x*cos(a)+z*sin(a)),y,rad*cos(a)+size*(z*cos(a)-x*sin(a)))
    unit.rotation.set(0,a,tilt,'YXZ')
    unit.scale.set(w*size,h,d*size);unit.updateMatrix()
    herd.setMatrixAt(index,unit.matrix)
   })
   ring.add(herd)
  }
 }
 return function animate(t,army,clock=t){
  formation.visible=shadows.visible=arena||army||t>53
  if(!formation.visible)return
  formation.position.z=arena||army?0:21
  formation.updateMatrix()
  shadows.matrix.multiplyMatrices(projection,formation.matrix)
  shadows.matrixWorldNeedsUpdate=true
  formation.children.forEach((ring,i)=>{
   const scale=arena?1:.44+.27*T.MathUtils.smoothstep(t,18.5,20.7)
   ring.scale.y=scale
   silhouettes[i].scale.y=scale
   ring.rotation.y=arena?t:army?.876*i+(i%2?1:-1)*(t-15)*.508/(1+i*.36):PI+(.56+i*.2)*(1-T.MathUtils.smoothstep(t,53,56.75))
   silhouettes[i].rotation.y=ring.rotation.y
  })
  for(const {mast,pennant,a} of markers){
   mast.rotation.y=-mast.parent.rotation.y+.58
   const pos=pennant.geometry.attributes.position
   for(let j=0;j<pos.count;j++){
    const u=(j%13)/12
    pos.setXYZ(j,u*.92,-.19+Math.sin(7*u-clock*6+a)*u*.086+(j<13?1:-1)*.18*(1-u*.82),.088*sin(clock*4-u*7+a))
   }
   pos.needsUpdate=true
  }
 }
}

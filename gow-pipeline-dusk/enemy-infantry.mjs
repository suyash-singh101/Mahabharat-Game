import {insertFace} from './insert-face.mjs'
import * as THREE from 'three'

// Kaurava shield line. Dimensions below in mm. Closed rings share their
// first and last vertices. A pointed end uses a single vertex on the axis.
// The lance pivots independently at the right hand in calibration.armies.
export function infantryGeometry(detail = 1, variant = 0) {
  const fine = detail >= 2, mid = detail >= 1, red = (variant & 1) === 1
  const n = fine ? 12 : mid ? 7 : 5
  const { PI, sin, cos, abs, pow } = Math, tau = 2 * PI
  const P = [], C = [], I = [], palette = new Map()
  const skin = red ? 0xa95536 : 0xbc724a, hair = 0x251818, brow = 0x1a1519
  const mail = 0x333044, iron = red ? 0x4f4450 : 0x34374a
  const gilt = 0xe2aa51, brass = 0xae713a, bronze = 0x76503c, leather = 0x502d23
  const indigo = 0x28335c, madder = 0xa52c24, cloth = red ? madder : indigo
  const silk = red ? indigo : madder
  const id = (x,y,z) => [x,y,z]
  function frame(x,y,z,rx=0,ry=0,rz=0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')).elements
    return (u,v,w) => [x+m[0]*u+m[4]*v+m[8]*w, y+m[1]*u+m[5]*v+m[9]*w, z+m[2]*u+m[6]*v+m[10]*w]
  }
  function vertex([x,y,z,override], key, light) {
    if (!palette.has(key)) palette.set(key, new THREE.Color(key))
    const color = override || palette.get(key)
    const l = light * (.965 + .035*cos(1.02*x+.55*y-.16*z))
    C.push(l*color.r,l*color.g,l*color.b)
    P.push(.001*x,.001*y,.001*z)
    return P.length/3-1
  }
  // [height, radius, depth, lateral, forward, finish, occlusion, fluting]
  function loft(k, finish, rows, F=id, folds=0) {
    let prev
    for (const [y,w,d=w,x=0,z=0,col=finish,l=1,rib=0] of rows) {
      const row = []
      for (let j=0;j<(w?k:1);j++) {
        const a = tau*j/k, p = rib ? cos(folds*a+.004*y) : 0
        const v = F(x+(w+rib*p)*sin(a), y, z+(d+rib*p)*cos(a))
        row.push(vertex(v,col,l*(1+.16*p)))
      }
      if (prev) for (let j=0;j<k;j++) {
        const a=prev[j%prev.length], b=prev[(j+1)%prev.length]
        const c=row[(j+1)%row.length], d=row[j%row.length]
        if (a!==b) I.push(a,b,c)
        if (c!==d) I.push(a,c,d)
      }
      prev = row
    }
  }
  function lens(col,x,y,z,w,h,d,k=7,F=id) {
    loft(k,col,[[y-h,0,0,x,z,col,.45],[y-.31*h,w*.92,d*.92,x,z,col,.84],
      [y+.49*h,w*.87,d*.87,x,z],[y+h,0,0,x,z]],F)
  }
  function bar(col,a,b,r,R=r,k=5,F=id) {
    const [x,y,z]=b.map((c,i)=>c-a[i])
    const h=Math.hypot(x,y,z), g=frame(...a,Math.atan2(Math.hypot(x,z),y),Math.atan2(x,z))
    loft(k,col,[[0,r],[h,R]],(u,v,w)=>F(...g(u,v,w)))
  }

  const stance = red ? 1 : -1
  for (const s of [-1,1]) {
    const footX=s*(red?168:181), footZ=s*stance*(red?92:125)
    const kneeX=s*(red?136:143), kneeZ=footZ*.49+50
    const shoe=frame(footX,0,footZ,0,s*.23)
    if(mid) loft(fine?9:6,leather,[
      [0,0,0,0,42,hair],
      [0,55,113,0,42,hair],[24,57,115,0,43,leather,.68],
      [63,53,101,0,39],[102,47,55,0,0,bronze]
    ],shoe)
    const ankle=[mid?74:0,mid?50:58,53,footX,footZ]
    const knee=[453,67,70,kneeX,kneeZ]
    const thigh=[782,75,69,s*79,-10]
    if (!mid) loft(5,leather,[ankle,knee,thigh])
    else {
      loft(fine?9:6,iron,[ankle,[135,55,57,footX,footZ,brass],
        [164,53,56,footX,footZ,iron,.6],
        [337,72,76,kneeX,kneeZ-28],
        [377,70,74,kneeX,kneeZ-10,brass],[393,68,71,kneeX,kneeZ-8,gilt],
        [408,60,63,kneeX,kneeZ-6,leather,.54],knee])
      loft(fine?12:6,cloth,[[414,64,64,kneeX,kneeZ,bronze],
        [454,71,73,kneeX,kneeZ,cloth,.68,3],[498,82,87,kneeX-s*10,kneeZ-9,cloth,.97,5],
        [565,76,71,s*96,kneeZ*.44,cloth,.81,3],[658,66,63,s*83,6,cloth,.43],thigh],id,5)
      if (fine) {
        bar(brass,[footX,153,footZ+56],[kneeX,388,kneeZ+63],5,10)
        lens(bronze,kneeX,441,kneeZ+61,64,56,26,9)
        lens(gilt,kneeX,442,kneeZ+82,20,23,10,7)
      }
    }
  }
  // The hem fans over the advanced thigh, with vertical folds in the silk.
  loft(fine?24:mid?10:6,silk,[
    [566,222,153,0,29,bronze,.72,9],
    ...(mid?[[582,224,151,0,29,gilt,.92,9],[596,221,150,0,28,silk,.72,9],
      [766,194,138,0,-10,silk,.91,5]]:[]),
    [919,148,115,0,-17,silk,.43,2]],id,9)
  const torso=frame(0,0,0,-.011,red?-.105:.068)
  const waist=[851,153,122],chest=[1287,234,154,0,22]
  loft(fine?18:mid?9:6,iron,[waist,
    ...(mid?[[1000,155,129],[1148,186,138,0,11,iron,.84]]:[]),chest,
    [1363,207,125,0,16,bronze],[1418,84,79,0,19,mail,.62]],torso)
  if(mid) {
    loft(n,leather,[[836,163,131],[864,167,139,0,0,brass],
      [913,166,140,0,0,leather],[928,161,136,0,0,gilt]],torso)
    lens(gilt,0,887,132,44,39,21,7,torso)
  }
  if(fine) {
    // Overlapping strips of darkened metal, narrow returned bronze hems.
    for(let i=0;i<4;i++){
      const y=955+i*65,w=160+i*12,z=i*5,d=133+i*3
      loft(16,iron,[[y-9,w-6,d-6,0,z,mail,.41],[y,w+6,d+5,0,z,brass],
        [y+7,w+6,d+5,0,z,bronze],[y+15,w+4,d+3,0,z,iron],
        [y+66,w+9,d+2,0,z+5,iron,.5]],torso)
    }
    loft(16,cloth,[[1337,141,146,0,13,brass],[1347,136,141,0,13,cloth],
      [1422,96,101,0,22,cloth,.56]],torso)
    for(const s of [-1,1]){
      bar(gilt,[0,1264,181],[s*125,1339,136],7,6,6,torso)
      bar(brass,[s*125,1339,136],[s*162,1378,88],7,6,6,torso)
    }
    lens(gilt,0,1266,174,53,59,19,11,torso)
    lens(madder,0,1266,190,27,34,12,9,torso)
    for(const s of [-1,1])bar(gilt,[s*94,590,169],[s*60,839,128],5,7)
    loft(10,cloth,[[516,55,18,0,201,gilt],[537,61,21,0,197,cloth],
       [679,68,23,0,166,cloth,.87,4],[852,51,15,0,126,cloth,.52]],id,4)
  }
  // The right wrist is invariant under variation to match the lance pivot.
  const fist=[-320,1220,205]
  const cx=red?143:184, cy=red?1112:1038, cz=red?341:310, yaw=red?-.106:.244
  const shield=frame(cx,cy,cz,red?.11:-.102,yaw,red?-.06:.17)
  for (const s of [-1,1]) {
    const shoulder=[s*202,1329,s*22*stance]
    const elbow=s<0?[-301,red?1030:1052,-24*stance]:[296,1065,98]
    const grip=s<0?fist:shield(0,0,-76)
    bar(skin,elbow,shoulder,58,83,mid?8:5)
    bar(skin,elbow,grip,64,38,mid?8:5)
    if(mid){
      lens(skin,...elbow,62,62,63,6)
      lens(leather,...grip,53,64,53,7)
      const sleeve=frame(...shoulder,0,0,-s*.265)
      loft(fine?12:7,bronze,[[-64,99,106,0,0,brass],
        [-39,102,113,0,0,bronze],[29,113,123],[72,88,114,0,0,brass],[99,0]],sleeve)
    }
    if (fine) {
      const at=t=>elbow.map((x,i)=>x+(grip[i]-x)*t)
      bar(iron,at(.19),at(.86),71,52,9)
      bar(gilt,at(.19),at(.253),72,72,9)
      bar(brass,at(.81),at(.86),55,55,9)
      bar(brass,elbow.map((x,i)=>x*.42+shoulder[i]*.58),elbow.map((x,i)=>x*.33+shoulder[i]*.67),81,85,10)
      const cap=frame(...shoulder,0,0,-s*.265)
      loft(14,iron,[[0,117,129,0,0,brass],[9,119,131,0,0,gilt],
        [18,119,130],[66,102,124],[92,75,89,0,0,bronze],[108,0,0,0,0,gilt]],cap)
      for(const a of [-.61,0,.61])lens(gilt,110*sin(a),34,123*cos(a),10,10,11,6,cap)
      loft(14,brass,[[61,100,117,0,0,bronze],[66,106,126],[71,104,123,0,0,gilt],[76,94,111,0,0,bronze]],cap)
      bar(leather,shield(52*s,0,24),shield(52*s,0,-87),11,11,6)
    }
  }
  if(!mid){
    lens(leather,...fist,51,55,54,5)
    lens(skin,-299,1040,0,58,59,63,5)
  }
  if(fine){
    for(let i=0;i<4;i++) lens(i%2?0x784631:0x81503b,-311+(i-1)*1.5,1185+i*22,241,32-i,13,18,8)
    lens(0x734328,-283,1246,224,20,32,27)
    bar(leather,shield(-52,0,-86),shield(52,0,-86),15,15,7)
  }
  const turn=frame(red?8:-11,1530,38,red?.09:.062,red?.198:-.132,red?.023:-.048)
  const head=(x,y,z)=>turn(x*(red?.838:.862),y*.864,z*.867)
  loft(mid?9:5,skin,[[-201,82,85],[-52,79,81]],head)
  if(fine){
    insertFace(P,C,I,red?1:0,(x,y,z)=>head(x*1.047,y*.991,z*.988))
    for(const s of [-1,1])lens(gilt,s*88,-14,-2,7,11,7,8,head)
    bar(0x941c0c,[0,53,113],[0,73,114],2.1,4.2,6,head)
    loft(16,cloth,[[-179,95,106,0,-24,bronze],[-164,102,114,0,-24,gilt],[-155,101,108,0,-24,cloth],
      [-132,98,101,0,-24,cloth,.57],[-122,91,96,0,-24,brass,.62]],head)

  }else{
    loft(n,skin,[[-113,44,66,0,25,hair],[-44,85,97,0,14,hair],
      [4,99,114,0,5,skin],[96,96,112,0,2,skin,.63]],head)
  }
  // Pointed iron helm and a cloth-bound domed helm share the same eye line.
  if(mid){
    loft(fine?16:7,hair,[[-69,99,89,0,-56],[-43,113,95,0,-56],
      [82,113,109,0,-36]],head)
    loft(fine?18:9,red?cloth:iron,[[69,107,136,0,0,leather],[77,117,142,0,0,gilt],
      [93,119,144,0,0,red?madder:bronze],[128,114,131],[red?165:156,red?95:74,red?112:91],
      [red?183:216,35,40,0,-12,brass],[red?205:253,0,0,0,-25,gilt]],head)
    if (fine) {
      for(const s of [-1,1]) {
        bar(brass,[s*93,83,47],[s*87,-34,59],24,14,7,head)
        lens(gilt,s*99,43,55,12,15,17,7,head)
      }
      lens(gilt,0,100,139,24,36,10,9,head)
      lens(red?indigo:madder,0,99,148,11,20,6,8,head)
      for(let i=0;i<8;i++){
        const a=tau*i/8
        const A=(w,d,h)=>[w*sin(a),h,d*cos(a)]
        if (!red) {
          bar(gilt,A(116,145,98),A(116,134,129),4,4,5,head)
          bar(gilt,A(116,134,129),A(76,95,157),4,4,5,head)
          bar(brass,A(76,95,157),[29*sin(a),214,35*cos(a)-12],5,4,5,head)
        }
      }
      if(red){
        loft(18,madder,[[94,114,137,0,0,bronze],[105,122,146],[118,118,140],
          [125,116,136,0,0,brass]],(x,y,z)=>head(x,y+x*.18,z))
        for(let t=0;t<3;t++){
          const F=frame(0,171,-12,-.33-t*.29,.05,.14*(t-1))
          loft(7,t===1?madder:0x711b23,[[0,11,12],[54,23,27],[102,21,26,0,-19],[138,0,0,0,-63]],(...p)=>head(...F(...p)))
        }
      }
    }
  }else{
    loft(6,bronze,[[62,115,138],[126,111,125],[218,0,0,0,-19,gilt]],head)
  }
  // Dhal forged over a shallow dome. A rolled outer edge and embossed
  // counter-curving flames surround the boss beside the four strap rivets.
  const face=(x,h,z)=>shield(x,-z,h)
  const ground=red?0x68272b:0x29314a
  const spokes=fine?36:mid?14:9
  loft(spokes,ground,[
    [11,0,0,0,0,leather],[mid?-18:0,283,283,0,0,bronze],
    ...(mid?[[-14,298,298,0,0,brass],[4,300,300,0,0,gilt],[11,286,286,0,0,brass],
      [14,258,258,0,0,bronze],[17,251,251],[44,151,151]]:[]),
    [mid?53:39,78,78,0,0,brass],[80,0,0,0,0,gilt]
  ],face)
  if(fine){
    loft(36,gilt,[[11,276],[17,272],[14,267,267,0,0,brass]],face)
    loft(32,brass,[[19,233],[25,230,230,0,0,gilt],[21,225]],face)
    loft(24,brass,[[47,103],[59,96,96,0,0,gilt],[59,89,89,0,0,bronze],
      [57,77],[68,68,68,0,0,gilt],[90,47,47,0,0,brass],[104,0,0,0,0,gilt]],face)
    for(let j=0;j<16;j++){
      const a=j*tau/16
      const bend=(x,r,z)=>{
        const angle=a+(r-113)*(red?.0005:-.0016)
        return shield(r*sin(angle)+x*cos(angle),r*cos(angle)-x*sin(angle),88-r*.266+z)
      }
      if(j%4!==2) loft(6,brass,[[98,0],[135,red?21:16,7,0,0,gilt],[168,15,7,3,0,brass],
        [j%2===0?224:200,0,0,red?0:7,0,gilt]],bend)
      lens(gilt,283*sin(a),283*cos(a),11,8,8,6,5,shield)
      if(j%4===2) {
        const x=162*sin(a), y=162*cos(a)
        lens(0x513029,x,y,43,34,34,18,8,shield)
        lens(gilt,x,y,50,27,27,24,10,shield)
      }
    }
  } else if(mid){
    for(const s of [-1,1]) for(const t of [-1,1])
      lens(gilt,107*s,107*t,45,28,28,20,5,shield)
  }
  const geo=new THREE.BufferGeometry()
  geo.name = 'Kaurava • '+(red?'Crest':'Spire')+' • LOD '+(2-detail)
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3))
  geo.setIndex(I)
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return geo
}



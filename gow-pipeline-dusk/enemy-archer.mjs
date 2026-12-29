import {insertFace} from './insert-face.mjs'
import * as THREE from 'three'

// Bowmen of the Kaurava line. Dimensions are millimetres until the final
// vertex write. The whole figure, including its nocked shaft, is instanced.
export function archerGeometry(detail = 2, variant = 0) {
  const near = detail >= 2, alt = variant % 2 !== 0
  const {sin, cos, PI, abs, pow} = Math, tau = PI * 2
  const V = (x,y,z) => new THREE.Vector3(x,y,z), vec = p => V(...p)
  const mix = (a,b,t) => vec(a).lerp(vec(b),t).toArray()
  const P = [], C = [], I = [], palette = new Map()
  const madder=alt?0x62282a:0x852c27, scarlet=alt?0x994331:0xac4032, wine=0x551c28
  const iron=0x25303f, steel=0x414958, shadow=0x14161f, bronze=0x996241
  const brass=0xc48a43, gold=0xe9b45e, leather=0x422222, hide=0x6d3825
  const skin=alt?0x905034:0xaa6541, flesh=alt?0xac6845:0xc17850
  const hair=0x281918, ivory=0xd4ba92, lapis=0x15404a, ink=0x100f14
  function vertex(p,c,l=1) {
    if (!palette.has(c)) palette.set(c,new THREE.Color(c))
    const rgb=palette.get(c)
    l*=.956+.046*Math.sin(p[0]*.048+p[2]*.06+p[1]*.013)+.038*sin(p[1]*.093+p[2]*.041)
    C.push(rgb.r*l,rgb.g*l,rgb.b*l)
    P.push(p[0]*.001,p[1]*.001,p[2]*.001)
    return P.length/3-1
  }
  // Closed, seamless transverse rings. All bevels, folds and inlaid trim
  // use smooth normals with a small painted occlusion term at the joins.
  function rings(n,rows,at,cap=true) {
    const start=P.length/3
    for(let k=0;k<rows;k++) for(let i=0;i<n;i++){
      let [p,c,l]=at(k,tau*i/n,i)
      const d=vertex(p,c,l),next=start+n*k+(i+1)%n
      if(k)I.push(d-n,next-n,next,d-n,next,d)
    }
    if(cap) for(let i=1;i<n-1;i++){
      const last=start+(rows-1)*n
      I.push(start,start+i+1,start+i,last,last+i,last+i+1)
    }
  }
  function lathe(c,rows,n=near?12:7,modifier=null) {
    rings(n,rows.length,(k,a,i)=>{
      const [x,y,z,w,d=w,l=1,color=c]=rows[k]
      const p=[x+w*sin(a),y,z+d*cos(a)]
      const ao=modifier?.(p,a,k)??1
      return [p,color,l*ao]
    })
  }
  function oval(c,p,r,n=near?8:5,m=near?5:3) {
    const rows=[]
    for(let k=0;k<m;k++){
      const a=-1.40+2.8*k/(m-1)
      rows.push([p[0],p[1]+r[1]*sin(a),p[2],r[0]*cos(a),r[2]*cos(a),.83+.21*sin(a)])
    }
    lathe(c,rows,n)
  }
  function sweep(c,points,width,n=near?8:5,depth=1) {
    const a=points.map(vec)
    let x=V(1,0,0)
    const frames=a.map((p,i)=>{
      const y=(a[i+1]||p).clone().sub(a[i-1]||p).normalize()
      if(abs(x.dot(y))>.97)x=V(0,0,1)
      const z=x.clone().cross(y).normalize()
      x=y.clone().cross(z).normalize()
      return [x,z]
    })
    rings(n,a.length,(i,phi)=>{
      const [x,z]=frames[i],r=typeof width==='number'?width:width[i]
      const p=a[i].clone().addScaledVector(x,sin(phi)*r).addScaledVector(z,cos(phi)*r*depth)
      return [p.toArray(),c,.96+.08*cos(phi*2)]
    })
  }
  function band(c,a,b,t,u,r,s=r,n=near?9:5){
    sweep(c,[mix(a,b,t),mix(a,b,u)],[r,s],n)
  }
  // Both heels land at y=0. The forward foot points along the aim line.
  for(const s of [-1,1]){
    const x=s*161,z=s*128,k=s*146,lead=z+27
    lathe(hide,[[x+10*s,0,z+59,58,128,.48],[x+11*s,29,z+65,60,132],[x+10*s,56,z+58,59,122],[x,96,z,47,57]],near?10:5)
    const calf=[[x,57,z,46,56],[x,114,z,49,54],[x-7*s,304,z+26,70,77],[k,394,lead,62,69],[k,484,lead,65,65]]
    lathe(leather,calf,near?10:6)
    if(near) {
      for(const y of [103,337,367]){
        const t=(y-103)/264
        band(bronze,[x,103,z],[k,367,lead-7],t,t+.052,55+20*t,55+20*t,10)
      }
      lathe(iron,[[x,108,z+40,30,21],[k,290,z+79,53,31],[k,355,lead+55,50,26],[k,381,lead+58,20,17]],9)
      sweep(brass,[[x,112,z+60],[k,286,z+109],[k,353,lead+81],[k,379,lead+73]],[2,5,6,2],4)
    }
    lathe(alt?iron:wine,[[k,380,lead,64,68],[k,413,lead,83,94],[k,510,lead,92,97],[113*s,644,z*.35,87,93],[91*s,805,0,85,92]],near?16:7,(p,a,j)=>{
      const fold=(j>0?9:2)*sin(6*a+j*.8)
      p[0]+=sin(a)*fold;p[2]+=cos(a)*fold
    })
    band(brass,[k,373,lead],[k,407,lead],0,.4,70,76)
  }
  // Split pleated antariya, broad sash and overlapping iron cuirass.
  const pleat=(p,a,k)=>{
    const f=(5-k)*3.1*cos(9*a+.17*k)
    p[0]+=sin(a)*f;p[2]+=cos(a)*f
    p[1]+=(4-k)*6*sin(a+.2)+8*cos(8*a)
    return .77+.23*cos(9*a+.17*k)
  }
  lathe(madder,[[0,643,0,242,201,.6],[0,666,0,238,197,1,brass],[0,674,0,236,195,1,brass],[0,688,0,233,191,1,scarlet],[0,819,0,204,171],[0,922,0,168,141]],near?36:12,pleat)
  // Embroidered front panel tucked beneath the sash.
  const tab=[[0,615,222,10,4,.8,brass],[0,639,221,59,5,1,brass],[0,648,220,62,6],[0,727,205,67,8],[0,820,181,61,8],[0,897,151,51,6]]
  lathe(wine,tab,near?12:6)
  if(near){
    for(let side of [-1,1]){
      const edge=tab.map(([x,y,z,w])=>[x+side*w*.87,y,z+5])
      sweep(brass,edge,3.1,4)
      sweep(0xe5b464,[[0,666,229],[44*side,710,218],[0,787,199]],[2.5,3.8,2.5],4)
    }
    oval(brass,[0,715,220],[11,17,6])
  }
  lathe(iron,[[0,846,0,163,125],[0,959,0,151,126],[0,1134,0,163,131],[0,1274,0,206,146],[0,1368,0,209,112],[0,1420,0,82,84]],near?18:8)
  if(near){
    for(let k=0;k<4;k++){
      const y=982+55*k,w=157+7*k,d=136+3*k
      lathe(k%2?iron:steel,[[0,y,0,w+5,d,.44],[0,y+5,0,w+6,d+2,1,bronze],[0,y+10,0,w+6,d+1],[0,y+53,0,w+2,d-1]],18,(p,a)=>{p[1]+=26*(1-cos(a))})
    }
    for(let k=-4;k<=4;k++) {
      const a=k*.254
      for(const y of [1228,1328])oval(brass,[206*sin(a),y+18*(1-cos(a)),145*cos(a)],[6,7,6],6,3)
    }
  }
  lathe(steel,[[0,1199,0,213,151,.54],[0,1209,0,216,154,1,brass],[0,1221,0,216,154],[0,1326,0,213,145],[0,1370,0,210,116],[0,1416,0,95,90]],near?18:8,(p,a,k)=>{p[1]+=(k<3?51:15)*(1-abs(cos(a)))})
  lathe(wine,[[0,876,0,195,169],[0,893,0,193,166,1,scarlet],[0,969,0,169,141],[0,981,0,169,141,1,brass]],near?18:8)
  lathe(hide,[[0,910,0,193,169],[0,952,0,181,158]],near?16:8)
  // Quiver crossbelt over the right shoulder.
  const belt=[[-148,1361,-158],[-158,1415,-28],[-148,1399,80],[-123,1352,137],[-64,1234,162],[47,1082,150],[142,935,105]]
  sweep(hide,belt,32,near?8:4,.35)
  if(near)for(let side of [-1,1])sweep(brass,belt.map(([x,y,z])=>[x+side*23,y+side*9,z+(z>0?8:-6)]),3,4)
  function boss(p,r){
    const [x,y,z]=p
    oval(bronze,p,[r,r,12],near?14:6,near?5:3)
    oval(brass,[x,y,z+9],[r*.76,r*.76,10],near?12:5,near?5:3)
    if(near){
      for(let i=0;i<8;i++)oval(gold,[x+r*.55*cos(i*PI/4),y+r*.55*sin(i*PI/4),z+16],[4,4,4],5,3)
      oval(lapis,[x,y,z+19],[r*.36,r*.36,10],8,4)
    }
  }
  boss([0,932,169],39)
  boss([-87,1272,156],42)
  // Layered arm guards and bent elbows with leather cuffs.
  const grip=[270,1174,469],nock=[-109,1267,226]
  for(const s of [-1,1]){
    const A=[s*211,1334,0],B=s===1?[331,1105,173]:[-341,1122,-8],D=s===1?grip:nock
    sweep(skin,[A,mix(A,B,.4),mix(A,B,.8),B],[70,66,60,54])
    sweep(flesh,[B,mix(B,D,.20),mix(B,D,.70),D],[55,66,44,33])
    oval(skin,B,[55,54,55])
    for(let j=0;j<(near?3:1);j++){
      const a=mix(A,B,j*.14),r=101-j*2
      lathe(j%2?iron:steel,[[a[0],a[1]-32,a[2],r,r+14,.75,bronze],[a[0],a[1]-23,a[2],r+1,r+14,1,brass],[a[0],a[1]-15,a[2],r+1,r+13],[a[0],a[1]+18,a[2],r-7,r+7],[a[0]-11*s,a[1]+76,a[2],r*.52,r*.74]],near?12:6,(p,phi)=>{p[1]+=8*s*sin(phi)})
      if(near) for(const off of [-.47,.42])oval(brass,[a[0]+r*sin(off),a[1]-7,a[2]+(r+13)*cos(off)],[6,6,7],6,4)
    }
    band(iron,B,D,.225,.819,68,44)
    for(const [t,r] of [[.224,71],[.79,49]])band(brass,B,D,t,t+.05,r,r-2)
    if(near)for(const t of [.33,.68])band(bronze,B,D,t,t+.024,81-40*t)
    oval(hide,D,s===1?[46,59,48]:[52,47,41])
    if(near) {
      for(let k=0;k<4;k++)oval(skin,[D[0]+s*4,D[1]+29-k*19,D[2]+30],[32,11,20],7,4)
      sweep(flesh,[[D[0]-s*31,D[1]+7,D[2]-5],[D[0]-s*26,D[1]+34,D[2]+26],[D[0]+s*5,D[1]+17,D[2]+47]],[14,16,10],6)
    }
  }
  // The head is turned slightly toward the target. Build in its own frame
  // to keep the beard, brow, turban wrap and ear ornaments aligned.
  const headStart=P.length
  sweep(skin,[[0,1380,0],[0,1503,18]],[74,62])
  lathe(madder,[[0,1382,0,105,110],[0,1415,0,122,119],[0,1445,8,92,92]],near?14:7)
  if(near){
    insertFace(P,C,I,alt?3:2,(x,y,z)=>[x*.974,1524+y*.95,z*.941+6])
    oval(hair,[0,1552,-58],[91,96,62],10,6)
    for(let s of [-1,1])oval(gold,[s*84,1511,8],[7,10,6],9,5)
    sweep(madder,[[0,1579,114],[0,1595,115]],[2.4,4.2],5)
  }else{
  const chin=alt?1444:1431
  lathe(skin,[[0,1450,57,39,46,.72],[0,1478,32,69,79,.84],[0,1515,23,80,90,.94],[0,1534,21,86,94,1.08],[0,1555,15,87,97,.79],[0,1574,15,90,100,1.03],[0,1611,9,92,101,.89],[0,1644,6,87,95,.69]],near?24:8,(p,a,k)=>{
    if(k===3||k===5)p[2]+=3*sin(2*a)**2
    return 1-.07*cos(4*a)
  })
  // A tapered, close-clipped jaw with thin irregular locks at the edges.
  lathe(hair,[[0,chin,77,21,25,.77],[0,1449,54,51,58],[0,1467,42,65,70,1.15],[0,1479,33,74,77,1.12]],near?20:7,(p,a,k)=>{
    p[1]+=(k===3?39:8)*sin(a)**2 + 2*cos(9*a+.7*k)
    return .87+.18*sin(17*a+k*.3)
  })
  for(let s of [-1,1]){
    sweep(hair,[[s*56,1475,63],[s*73,1504,41],[s*80,1542,20],[s*78,1627,0]],[12,15,12,20],near?7:4)
    sweep(hair,[[s*1,1502,114],[s*11,1505,114],[s*25,1502,112],[s*39,1491,105],[s*50,alt?1494:1483,99]],[4,7,7,5,.8],near?7:4)
    sweep(hair,[[s*9,1565+s,116],[s*25,1571+s,113],[s*43,1574+s,106],[s*64,1569,86]],[3,6,5,1.6],near?7:3)
    if(near){
      oval(flesh,[s*86,1538,15],[15,28,16])
      oval(gold,[s*93,1513,25],[8,12,7])
      // The eye and lid follow the curvature of the socket.
      const eye=t=>[s*(16+34*t),1552+t*2+s*.7,112-12*t-3*t*t]
      sweep(0x522d24,[eye(0),eye(.52),eye(1)],[1,7,1],7)
      sweep(0xc9b297,[eye(.03),[s*33,1553+s*.7,108],eye(.97)],[1,4.4,1],7,1.38)
      oval(ink,[s*34+2,1553+s*.7,114-s*.7],[4.9,4.4,2],8,5)
      sweep(hair,[eye(0),[s*33,1558+s*.7,110],eye(1)],[.7,1.9,.5],5)
      for(let i=0;i<9;i++){
        const a=(.09+i*.144)*s
        const x=sin(a),z=cos(a)
        const top=[71*x,1475+24*x*x,36+76*z]
        const bottom=[47*x,chin+8+13*x*x+4*sin(3*i),66+43*z]
        sweep(i%2?0x331f19:0x27191a,[top,mix(top,bottom,.55),bottom],[3.2,4.2,.6],4)
      }
    }
  }
  lathe(flesh,[[0,1513,113,7,10],[0,1518,117,14,16],[0,1525,121,11,15],[0,1559,106,8,12],[0,1576,106,7,11]],near?10:5)
  if(near){
    oval(0x8b4739,[0,1488,112],[22,4.6,6])
    for(const s of [-1,1])oval(skin,[11*s,1519,118],[6,6,8])
    sweep(madder,[[0,1576,115],[0,1600,113]],[2.3,4],5)
  }
  }
  // A wrapped pagri with alternating bias pleats and a trailing strip.
  oval(madder,[0,1665,-5],[131,102,138],near?16:8,near?7:4)
  const wraps=near?5:2
  for(let i=0;i<wraps;i++){
    const f=i/(wraps-1),y=1625+82*f,r=110+14*sin(PI*f)
    lathe([scarlet,wine,madder,scarlet,madder][i],[[0,y-23,-6,r-11,r,.44],[0,y-14,-6,r+1,r+8,.81],[0,y-7,-6,r+4,r+10,1.07],[0,y+10,-6,r+4,r+8,.93],[0,y+24,-6,r-8,r,.64]],near?16:8,(p,a,k)=>{
      p[1]+=(i%2===0?-23:21)*sin(a)+6*sin(a*2+.34)-8*cos(a)+3*sin(5*a+i)
    })
  }
  sweep(madder,[[88,1660,-64],[119,1536,-123],[182,1474,-151],[221,1406,-168],[308,1369,-194]],[38,41,52,32,4],near?8:4,.37)
  boss([7,1646,124],28)
  const angle=alt?.41:.24
  for(let i=headStart;i<P.length;i+=3){
    const x=P[i],z=P[i+2]
    P[i]=x*cos(angle)+z*sin(angle)
    P[i+2]=z*cos(angle)-x*sin(angle)+.012
    P[i+1]+=.035*x
  }
  // Back quiver and the feathered ends of the spare arrows.
  const q=[118,950,-131],rim=[-201,1434,-151]
  band(leather,q,rim,0,1,55,79)
  for(let f of [.88,.974])band(brass,q,rim,f,f+.03,79,82)
  for(let i=0;i<(near?8:4);i++){
    const a=2.399*i,start=[-188+43*cos(a),1409,-151+43*sin(a)]
    const end=[-319+63*cos(a),1610+24*sin(i*15),-168+69*sin(a)]
    sweep(hide,[start,end],5,4)
    band(i%3?ivory:scarlet,start,end,.56,.95,8,15,4)
    if(near)band(madder,start,end,.81,.88,16,15,4)
  }
  // Composite bow. Both limbs bend toward the nock, then recurve at
  // the siyahs. The half-drawn string and arrow share the same nock.
  const axis=V(.15,.982,-.108).normalize()
  const pass=vec(grip).addScaledVector(axis,72).add(V(-13,0,0))
  const dir=pass.clone().sub(vec(nock)).normalize()
  const bow=(y,d)=>vec(grip).addScaledVector(axis,y).addScaledVector(dir,d).toArray()
  for(let s of [-1,1]){
    const path=[[0,0],[115,0],[175,26],[273,44],[383,36],[491,1],[604,-73],[722,-216],[773,-229],[819,-188]].map(([y,z])=>bow(s*y,z))
    sweep(bronze,path,[19,18,23,25,23,19,16,11,10,6],near?8:5)
    for(const j of (near?[1,2,4,6,7,8]:[1,7]))band(gold,path[j-1],path[j],.79,1,[0,22,25,26,25,21,19,13,13][j],undefined,near?7:4)
    if(near)sweep(brass,path.map((p,i)=>vec(p).addScaledVector(dir,[17,16,21,22,20,16,14,9,7,4][i]).toArray()),3.1,4)
    sweep(ivory,[path.at(-1),nock],near?1.9:3,4)
  }
  const shaft=t=>vec(nock).addScaledVector(dir,t).toArray()
  sweep(0xc68644,[shaft(-9),shaft(736)],5.4,near?6:4)
  sweep(ivory,[shaft(-6),shaft(25),shaft(108)],[12,15,6],4)
  sweep(steel,[shaft(719),shaft(746),shaft(814)],[6,22,.7],4)
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3))
  geo.setIndex(I)
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  geo.name='Kaurava archer'
  return geo
}



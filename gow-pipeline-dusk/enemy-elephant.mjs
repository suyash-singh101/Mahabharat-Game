// Y-up Kaurava tusker in metres. Bake one indexed vertex-colour mesh for
// all copies of each variant, including the crew, trappings and howdah.
import * as THREE from 'three'

export function elephantGeometry(detail=2, variant=0) {
  const near=detail>=2, other=!!(variant&1), lead=other?-1:1
  const {PI,sin,cos,abs,pow}=Math, tau=2*PI
  const V=(...a)=>new THREE.Vector3(...a)
  const leather=0x532d1f, aged=0x8e5325, bronze=0xc6823d, gold=0xf0b858
  const dark=0x21191d, red=0x98201c, wine=0x550e19, blue=0x1e324d
  const grey=other?0x716866:0x71686a, tusk=0xf8dfb3, flesh=0x994f32
  const dress=other?blue:red, trim=other?red:blue
  const P=[],I=[],C=[],palette=new Map()
  const regions=[]
  const mark=(name,...params)=>regions.push({first:P.length/3,name,params})
  mark('body')
  const color=c=>{
    if(!palette.has(c))palette.set(c,new THREE.Color(c))
    return palette.get(c)
  }
  // Closed U, open V. Share the seam normal and keep the cap fan compact.
  function grid(n,m,c,point,flip=false,closed=true) {
    const off=P.length/3, width=closed?n:n+1
    for(let v=0;v<=m;v++)for(let u=0;u<width;u++){
      const [x,y,z,t=1,dye=c]=point(u/n,v/m,v)
      const rgb=color(dye)
      P.push(x,y,z)
      C.push(rgb.r*t,rgb.g*t,rgb.b*t)
    }
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const a=off+j*width+i,b=off+j*width+(i+1)%width
      if(flip)I.push(a,b+width,b,a,a+width,b+width)
      else I.push(a,b,b+width,a,b+width,a+width)
    }
  }
  function loft(c,n,rows,p=1) {
    const sp=q=>Math.sign(q)*pow(abs(q),p)
    grid(n,rows.length-1,c,(u,v,j)=>{
      const [x,y,z,w,d,t=1,paint=c]=rows[j],a=tau*u
      return [x+w*sp(sin(a)),y,z+d*sp(cos(a)),t,paint]
    })
  }
  function oval(c,x,y,z,w,h,d,n=near?10:6,m=near?6:3){
    grid(n,m,c,(u,v)=>{
      const b=PI*.996*(v-.5)
      return [x+w*sin(u*tau)*cos(b),y+h*sin(b),z+d*cos(u*tau)*cos(b),.64+.47*v]
    })
  }
  // Parallel-transport the frame to avoid a sudden twist in the trunk.
  function tube(c,n,rows){
    const pts=rows.map(([x,y,z])=>V(x,y,z))
    let x
    const basis=pts.map((p,i)=>{
      const t=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(i-1,0)]).normalize()
      if(!x)x=abs(t.x)>.88?V(0,1,0):V(1,0,0)
      const y=t.clone().cross(x).normalize()
      x=y.clone().cross(t).normalize()
      return [x,y]
    })
    grid(n,rows.length-1,c,(u,v,j)=>{
      const [a,b]=basis[j],r=rows[j][3],l=rows[j][4]??1
      const p=pts[j].clone().addScaledVector(a,r*cos(tau*u)).addScaledVector(b,r*sin(tau*u))
      return [p.x,p.y,p.z,l,rows[j][5]??c]
    })
  }
  const rod=(c,p,q,r,s=r,n=near?7:4)=>tube(c,n,[[...p,r],[...q,s]])
  const box=(c,x,y,z,w,h,d)=>{
    const g=new THREE.BoxGeometry(w,h,d)
    const p=g.attributes.position,base=P.length/3
    for(let i=0;i<p.count;i++){
      P.push(x+p.getX(i),y+p.getY(i),z+p.getZ(i))
      const l=p.getY(i)>0?1:.7,rgb=color(c)
      C.push(rgb.r*l,rgb.g*l,rgb.b*l)
    }
    for(const i of g.index.array)I.push(base+i)
    g.dispose()
  }
  // Rounded rump, low abdomen and the high shoulder of the Asian elephant.
  const back=[[-1.93,2.18,.09,.11],[-1.79,2.15,.48,.57],[-1.56,2.12,.75,.78],
    [-1.12,2.06,.92,1.01],[-.64,2,.978,1.13],[-.08,2,1.01,1.15],[.51,2.07,.947,1.06],
    [.86,2.09,.83,.94],[1.18,2.17,.68,.75],[1.41,2.26,.31,.38]]
  grid(near?24:12,back.length-1,grey,(u,v,i)=>{
    const [z,y,w,h]=back[i],a=u*tau
    return [w*sin(a)*(1-.08*cos(a)),y-h*cos(a),z,.79-.32*cos(a)]
  })
  mark('tail')
  tube(grey,near?8:5,[[0,2.37,-1.83,.075],[.095*lead,1.75,-1.96,.044],[.22*lead,1,-1.99,.035],[.38*lead,.63,-1.91,.029]])
  tube(dark,6,[[.34*lead,.74,-1.93,.035],[.4*lead,.58,-1.89,.067],[.49*lead,.32,-1.75,.005]])
  for(const s of [-1,1])for(const front of [false,true]){
    const z=front?.754:-1.136,x=(front?.539:.57)*s
    const step=s*lead*(front?.235:-.198)
    mark('leg',s,front,x,z,step)
    const limb=[
      [.001,.217,.237,step+.036,.55],[.042,.277,.306,step+.042,.81],[.145,.29,.307,step+.021,.93],
      [.286,.247,.241,step,.76],[.47,.232,.222,step*.88,.8],[.69,.253,.244,step*.67+(front?0:-.053),.85],
      [.956,.267,.287,step*.50+(front?.035:-.05),.81],[1.11,.286,.308,step*.34+(front?-.048:.031),.78],
      [1.39,.322,.361,step*.21+(front?-.105:.089),.78],[1.74,.39,.451,0,.87],
      [2.05,.38,.458,0,.96],[2.38,.209,.305,0,.96]]
    loft(grey,near?14:8,limb.filter((_,i)=>near||![1,4,6,8].includes(i)).map(([y,w,d,dz,l])=>
      [x+s*.057*(1-y/2),y,z+dz,w,d,l]))
    const fx=x+s*.052
    loft(aged,near?14:8,[[fx,.304,z+step,.26,.261,.68],[fx,.404,z+step*.93,.255,.255,1.1,bronze]])
    if(!near)continue
    for(const y of [.302,.406])loft(gold,14,[[fx,y-.011,z+step*(1.19-.64*y),.266,.267],[fx,y+.011,z+step*(1.19-.64*y),.265,.266]])
    for(let k=-1;k<=1;k++)oval(0x9e8873,fx+.214*sin(k*.697),.094,z+step+.04+.267*cos(k*.697),.068,.064,.041,7,4)
  }
  mark('head')
  // Forehead domes, cheeks, lower lip and the ridged, flexed proboscis.
  loft(grey,near?24:12,[[0,1.673,1.28,.29,.29,.45],[0,1.821,1.39,.47,.435,.65],
    [0,2.038,1.451,.589,.538,.8],[0,2.3,1.456,.652,.597,.98],[0,2.54,1.393,.671,.637,.95],
    [0,2.839,1.304,.641,.659,1.03],[0,3.053,1.26,.559,.511,1],[0,3.223,1.224,.384,.326,1],
    [0,3.25,1.206,.024,.071,.91]])
  oval(dark,0,1.872,1.802,.327,.096,.217)
  oval(grey,0,1.809,1.779,.254,.125,.243)
  const curve=new THREE.CatmullRomCurve3((other?
    [[0,2.45,1.77],[0,2.07,1.974],[.04,1.528,2.087],[.185,.969,2.245],[.503,.785,2.529],[.697,1.02,2.8],[.69,1.225,2.836]]:
    [[0,2.45,1.77],[0,2.07,1.974],[-.045,1.48,2.138],[-.142,.912,2.197],[-.325,.55,2.442],[-.628,.56,2.669],[-.716,.709,2.69]]).map(p=>V(...p)))
  const trunk=[],rings=near?42:12
  for(let i=0;i<=rings;i++){
    const t=i/rings,p=curve.getPoint(t),fold=(i%2&&near)?1:0
    const r=.083+.222*(1-t)**1.55+.016*t**21-.008*fold
    trunk.push([...p.toArray(),r,.98-.21*fold-.17*t])
  }
  mark('trunk')
  tube(grey,near?15:8,trunk)
  const tip=curve.getPoint(1)
  oval(0x3c2a27,tip.x,tip.y,tip.z,.09,.033,.08,near?10:5,near?4:2)
  for(const s of [-1,1]){
    mark('head')
    oval(grey,.249*s,2.909,1.444,.348,.369,.443,near?16:7,near?8:4)
    const trows=[[.34,2.062,1.755,.144,.68],[.403,1.921,1.967,.136,.69],[.478,1.855,2.197,.116,.87],
      [.574,1.874,2.501,.095,.97],[.647,1.967,2.777,.074,1.04],[.688,2.132,3.019,.041,1.10],[.691,2.298,3.174,.002,1.14]]
    tube(tusk,near?12:6,trows.map(([x,...a])=>[x*s,...a]))
    tube(aged,near?12:6,[[s*.399,1.935,1.938,.144,.79],[s*.445,1.889,2.083,.135,1.12,bronze]])
    if(near)tube(gold,12,[[s*.443,1.886,2.06,.139],[s*.452,1.88,2.095,.138]])
    mark('ear',s)
    // Smaller, pleated ears attached by a continuous folded interior.
    const outline=[[.51,2.89],[.88,2.994],[1.126,2.923],[1.29,2.754],[1.334,2.43],
      [1.292,2.218],[1.241,2.152],[1.208,2.021],[1.10,1.944],[.91,1.652],[.765,1.628],[.658,1.869],[.585,2.176],[.474,2.486]]
    grid(outline.length,near?6:3,grey,(u,v,j)=>{
      const [x,y]=outline[Math.round(u*outline.length)],r=near?[.01,.63,.929,1,.948,.71,.01][j]:[.04,.87,1,.02][j]
      const x1=.806+r*(x-.806),y1=2.443+r*(y-2.443)
      const z=1.5-(x1-.47)*(.48+s*lead*.155)+.072*sin(u*tau*5)*r*r+(.5-v)*.392
      return [x1*s,y1,z,.584+.31*r+.153*sin(u*tau*4),near&&j===1?0x7d5d58:grey]
    },s<0)
    mark('head')
    oval(dark,s*.509,2.432,1.855,.078,.052,.057,near?12:6,near?6:3)
    if(near){
      oval(0xeddaaa,s*.519,2.449,1.907,.013,.011,.012,6,3)
      tube(0x524846,6,[[s*.419,2.444,1.939,.013],[s*.50,2.497,1.889,.033],[s*.59,2.496,1.797,.014]])
    }
  }
  mark('body')
  // Plum-and-gold caparison. Let the fall flare away from the legs.
  for(const s of [-1,1]){
    function drape(q,t){
      const z=-1.51+q*2.202
      const hem=1.475+.198*abs(q-.5)*2+.029*cos(q*tau*8)
      const x=.775+.335*pow(t,.445)+.073*sin(t*PI)-.085*(2*q-1)**4+.026*cos(q*tau*8)*t
      return [s*x,3.005+(hem-3.005)*t,z]
    }
    grid(near?48:16,near?9:4,dress,(u,t)=>[...drape(u,t),.835+.161*cos(tau*8*u)-.37*(1-t)**8],s<0,false)
    for(const [a,b,c] of [[.672,.896,trim],[.647,.675,gold],[.88,.904,gold],[.955,1,bronze]]){
      if(!near&&a>.88)continue
      grid(near?32:8,1,c,(u,t)=>{
        const [x,y,z]=drape(u,a+(b-a)*t)
        return [x+s*.015,y,z]
      },s<0,false)
    }
    if(near){
      for(let k=0;k<7;k++){
        const q=(k+1)/8
        grid(2,8,k%2?bronze:aged,(u,v)=>{
          const [x,y,z]=drape(q+.011*(u-.5),.077+.358*v)
          return [x+s*.016,y,z]
        },s<0,false)
        const [x,y,z]=drape(q,.45)
        oval(k%2?gold:bronze,x,y,z,.026,.057,.036,6,3)
      }
    }
    if(near)for(let k=0;k<8;k++){
      const q=(k+.5)/8
      for(const sign of [-1,1])grid(4,1,gold,(u,t)=>{
        const [x,y,z]=drape(q+.056*(u-.5)*2,.765+sign*.065*(1-abs(u-.5)*2)+t*.015)
        return [x+s*.027,y,z]
      },s<0,false)
      const [x,y,z]=drape(q,1)
      tube(gold,6,[[x,y+.024,z,.018],[x,y-.078,z,.019],[x,y-.139,z,.055]])
      oval(bronze,x,y-.14,z,.05,.034,.05,6,3)
    }
  }
  mark('head')
  // Layered forehead defence tapering to a pendant between the tusks.
  const plate=[[2.126,.094,2.286],[2.276,.188,2.218],[2.425,.243,2.161],
    [2.614,.432,2.057],[2.794,.558,2.034],[3.015,.56,1.94],[3.214,.429,1.782],[3.275,.325,1.629]]
  function face(u,k,bump=0){
    const [y,w,d]=plate[k],x=w*u
    return [x,y+.062*abs(u)**2,d-.88*x*x+bump]
  }
  grid(near?16:6,plate.length-1,bronze,(u,v,k)=>[...face(2*u-1,k),.84+.16*cos(6*PI*u),k===3||k===6?aged:bronze])
  for(const s of [-1,1]){
    tube(gold,near?6:3,plate.map((_,i)=>[...face(s,i,0),.023]))
    if(near)for(let i=1;i<7;i++){
      const [x,y,z]=face(s*.815,i,.016)
      oval(gold,x,y,z,.035,.035,.036,7,4)
    }
    for(const k of near?[1,2,3]:[2]){
      const scale=k/3
      tube(aged,near?6:3,[[s*.369,1.675,1.21,.034],[s*.447*scale,1.403,1.401,.029],[0,1.238,1.477,.021]])
    }
  }
  oval(aged,0,1.225,1.493,.114,.133,.079)
  oval(gold,0,1.215,1.541,.083,.093,.049)
  oval(aged,0,2.83,1.979,.245,.247,.089,near?16:8,near?5:3)
  oval(wine,0,2.83,2.032,.257,.258,.052,near?18:8,near?6:4)
  if(near){
    for(let i=0;i<12;i++){
      const a=tau*i/12
      tube(gold,6,[[.059*cos(a),2.83+.059*sin(a),2.088,.011],[.145*cos(a),2.83+.145*sin(a),2.085,.03],[.226*cos(a),2.83+.226*sin(a),2.067,.006]])
    }
    for(let q=0;q<4;q++)oval(gold,0,2.212+q*.112,2.28-q*.054,.041,.052,.028,7,4)
    for(const s of [-1,1])tube(leather,6,[[s*.488,2.702,1.833,.046],[s*.73,2.783,1.565,.039],[s*.724,2.977,1.154,.042],[s*.522,3.082,.92,.035]])
  }
  oval(gold,0,2.831,2.095,.083,.083,.047)
  mark('body')
  // A padded saddle bridges the ribcage beneath an octagonal timber railing.
  loft(dress,near?20:8,[[0,2.862,-.381,.836,1.139,.56],[0,3,-.381,1.041,1.147],[0,3.164,-.381,.973,1.09]],.486)
  const cz=-.392
  for(const [y,w,d,c,h] of [[3.112,1.935,2.086,aged,.114],[3.188,1.844,2.01,gold,.061],[3.38,1.754,1.903,trim,.33],[3.559,1.866,1.965,bronze,.086]]){
    box(c,0,y,cz,w,h,d)
  }
  for(const s of [-1,1])for(const r of [-1,1]){
    const x=.795*s,z=cz+r*.889
    rod(aged,[x,3.091,z],[x,4.421,z],.058,.042,near?8:5)
    if(near){
      for(const y of [3.546,4.226,4.31])loft(gold,8,[[x,y-.033,z,.072,.072],[x,y+.033,z,.073,.073]])
      rod(bronze,[x,4.08,z],[x*.702,4.419,z],.035)
      rod(bronze,[x,4.08,z],[x,4.419,cz+(z-cz)*.717],.035)
    }
  }
  if(near)for(const s of [-1,1])for(let i=-3;i<=3;i++){
    const x=i*.238
    box(aged,x,3.384,cz+s*.969,.041,.302,.038)
    box(bronze,.89*s,3.384,cz+x,.046,.302,.057)
    for(const [a,b] of [[x,cz+s*.993],[s*.911,cz+x]])oval(gold,a,3.38,b,.042,.042,.041,7,3)
  }
  // Scalloped eaves, bright corner ribs and stepped lotus finial.
  const n=near?40:16, sp=a=>Math.sign(a)*pow(abs(a),.472)
  const roof=[[1.125,4.41],[1.136,4.49],[1.029,4.556],[.737,4.626],[.502,4.745],[.291,4.895],[.024,4.926]]
  function roofAt(u,r,y){
    return [sp(sin(tau*u))*r,y,cz+1.062*r*sp(cos(tau*u))]
  }
  grid(n,roof.length-1,dress,(u,v,k)=>[...roofAt(u,...roof[k]),.854+.157*cos(tau*8*u),k===0||k===1?bronze:k===5?gold:dress])
  grid(near?80:n,1,trim,(u,v)=>[...roofAt(u,1.084,4.235+.216*v+.072*(1-v)*cos(tau*16*u))])
  if(near){
    for(let i=0;i<8;i++){
      tube(gold,5,roof.slice(1,-1).map(([r,y])=>[...roofAt(i/8,r,y+.007),.017]))
      const [x,y,z]=roofAt(i/8,1.083,4.396)
      tube(gold,6,[[x,y,z,.018],[x,4.195,z,.031],[x,4.133,z,.061]])
    }
    grid(80,1,gold,(u,v)=>[...roofAt(u,1.091,4.232+.03*v+.072*cos(tau*16*u))])
  }
  loft(gold,near?12:6,[[0,4.867,cz,.181,.181],[0,4.918,cz,.207,.207],[0,4.98,cz,.079,.079],
    [0,5.076,cz,.104,.104],[0,5.209,cz,.004,.004]])
  // Mahout at the nape and a shield-bearer seated to one side of the litter.
  function crew(x,y,z,driver){
    mark('crew',x,y,z,driver)
    const cloth=driver?trim:dress
    const at=(a,b,c)=>[x+a,y+b,z+c]
    loft(cloth,near?11:6,[
      [...at(0,-.084,0),.203,.174,.66],[...at(0,.115,0),.167,.114,.79],
      [...at(0,.31,.013),.209,.14],[...at(0,.449,.03),.232,.118,1.1],
      [...at(0,.507,.031),.094,.098,.92]])
    oval(flesh,...at(0,.616,.058),.116,.153,.128,near?10:6,near?6:3)
    oval(driver?red:bronze,...at(0,.718,.042),.148,.115,.147,near?12:6,near?6:3)
    if(near){
      loft(gold,12,[[...at(0,.671,.045),.157,.156],[...at(0,.708,.045),.15,.154]])
      loft(bronze,12,[[...at(0,.06,0),.193,.144],[...at(0,.117,0),.183,.133]])
      oval(dark,...at(0,.534,.083),.102,.097,.098,9,4)
      oval(flesh,...at(0,.607,.164),.028,.05,.044,6,3)
      for(const s of [-1,1]){
        rod(dark,at(s*.021,.655,.186),at(s*.084,.656,.157),.013)
        oval(bronze,...at(s*.203,.439,.027),.086,.074,.136,7,4)
      }
      rod(gold,at(-.164,.442,.128),at(.132,.131,.11),.032)
    }
    for(const s of [-1,1]){
      const hand=at(s*(driver?.192:.254),driver?.206:.303,driver?.372:.31)
      tube(flesh,near?8:4,[[...at(.204*s,.421,.018),.072],[...at(.295*s,.18,.13),.062],[...hand,.039]])
      if(near)oval(flesh,...hand,.061,.061,.068,7,4)
      if(driver){
        tube(blue,near?8:4,[[...at(.09*s,.003,0),.127],[...at(.359*s,-.048,.108),.114],
          [...at(.592*s,-.207,.169),.084],[...at(.641*s,-.499,.036),.056]])
        if(near){
          oval(leather,...at(.663*s,-.51,.133),.068,.063,.128,8,4)
          tube(leather,5,[[...hand,.017],[.38*s,3.358,1.321,.016],[.65*s,2.907,1.568,.017],[.513*s,2.717,1.782,.018]])
        }
      }
    }
    if(!driver){
      oval(aged,...at(.236,.268,.314),.226,.226,.064,near?14:7,near?6:3)
      oval(gold,...at(.236,.268,.37),.068,.068,.048,near?8:5,near?5:3)
      rod(leather,at(-.401,-.36,.28),at(-.147,.803,.34),.021)
      rod(gold,at(-.147,.803,.34),at(-.102,1.006,.347),.062,.003)
    }
  }
  crew(0,3.161,.934,true)
  crew(-.41*lead,3.315,.189,false)
  const geom=new THREE.BufferGeometry()
  geom.setAttribute('position',new THREE.Float32BufferAttribute(P,3))
  geom.setAttribute('color',new THREE.Float32BufferAttribute(C,3))
  geom.setIndex(I)
  geom.computeVertexNormals()
  geom.computeBoundingSphere()
  geom.userData={regions,trunk:trunk.map(p=>p.slice(0,3))}
  return geom
}



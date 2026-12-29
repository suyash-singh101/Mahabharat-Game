// Articulated shoulder defence. From the neck out, five lames overlap
// along the humeral axis. Their rolled hems are actual profile sections.
import * as T from 'three'
import {Forge} from '../champions-forge.mjs'
const {sin,cos,PI,abs}=Math
const {lerp,smoothstep}=T.MathUtils
const V=(...p)=>new T.Vector3(...p)
const paint=(hex,metal=.86,gilt=0)=>({color:new T.Color(hex),mask:[Math.round(metal*255),Math.round(gilt*255),0,0]})
const quilt=paint(0x251f2b,.04),cord=paint(0x946c44,.28),steel=paint(0x6d6d74,.84),worn=paint(0x756250,.88,.19)
const inlay=paint(0x2c211f,.65),bronze=paint(0x96602c,.84,.27),leaf=paint(0xd6a258,.93,.73)
const ivory=paint(0xf9db94,.945,.95),gilt=paint(0xeac476,.935,.87),hide=paint(0x452117,.16)
const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))

export function pauldrons(parent,reference,rig,pegs){
 const g=new Forge({skeleton:rig})
 const socket=key=>{
  const i=rig.bones.findIndex(o=>o.name===key)
  return V().setFromMatrixPosition(rig.boneInverses[i].clone().invert()).multiplyScalar(1000)
 }
 for(const [i,side] of ['Left','Right'].entries()){
  const origin=socket('JO'+side+'UpperArm1'),axis=socket('JO'+side+'LowerArm1').sub(origin).normalize()
  const top=V(0,1,0);top.addScaledVector(axis,-top.dot(axis)).normalize()
  const front=top.clone().cross(axis).multiplyScalar(i===0?-1:1)
  const [foot,mid,tip]=pegs[i]
  const position=(x,r,a)=>origin.clone().addScaledVector(axis,x)
   .addScaledVector(top,r*cos(a)).addScaledVector(front,(r*1.018+5.4)*sin(a)).toArray()

  // Use the same continuous field on metal, reinforcements and fasteners.
  const start=g.points.length/3
  const shell=[[-116,-49,135],[-86,4,141],[-36,56,138],[21,109,132],[80,160,127]]
  const count=shell.length
  for(let k=count-1;k>=0;k--){
   const [a,b,r]=shell[k]
   const half=1.684-.042*k
   const round=q=>{
    const edge=smoothstep(abs(q),half-.234,half+.048)
    const crown=.76+.24*cos(2.73*q)
    const drop=(k===0?-1:1)*8.7*edge
    const inner=a+drop+.036*(k-2)*r*cos(2*q)
    const outer=b-drop+7.4*crown-7.7*edge
    return [inner,outer]
   }
   // A shallow stiffening flute is pressed into the center of each band.
   const at=(u,theta,offset=0)=>{
    const [x,y]=round(theta),s=lerp(x,y,u)
    const relief=1.05*sin(10.94*theta+.31*k)*sin(PI*u)**2
    let height=r+3.46*sin(PI*u)+relief+offset
    if(k===0)height-=24*(1-u)**2
    if(k===4)height-=3*u
    return position(s,height,theta)
   }
   if(k===0){
    // Padded return below the innermost lame. Close the hollow visible
    // from head height. Leave the rim proud of the inner backing.
    const cushion=(s,t,h=0)=>{
     const theta=(s*2-1)*half
     const fold=2.92*cos(theta*27)*sin(t*PI)
     const rad=108-61*t-11*t*t+fold
     const x=round(theta)[0]-8*sin(t*PI)+14*t*t-.49*fold-h
     return position(x,rad,theta)
    }
    g.grid(117,20,(i,j,s,t)=>[cushion(s,t),j<5?hide:quilt,1-.56*t],false,i===0)
    for(const [u,w,d,m] of [[.002,4.27,.58,bronze],[.053,1.14,2.68,ivory],
     [.119,1.45,1.83,inlay],[.167,1.05,1.81,gilt],[.483,.84,1.1,bronze]]){
      g.tube(line(92,t=>[...at(u,half*(2*t-1),d),w]),m,w,8)
    }
    for(let j=0;j<48;j++){
     g.tube(line(5,t=>[...cushion((j+.16+.68*t)/48,.129+.028*t,.49+sin(t*PI)),1.12]),cord,1,6)
    }
    g.tube(line(116,t=>[...cushion(t,.289,1),1.82]),hide,1,7)
    for(let j=-7;j<=7;j++){
     g.bead(at(.313,j*.202,2.16),2.99,2.99,2.99,gilt,9)
    }
   }
   const angles=76
   g.grid(angles,19,(col,row,s,u)=>{
    const t=(2*s-1)*half
    const trim=row>15||col===0||col===angles-1
    const tone=trim?bronze:k%2===0?steel:worn
    return [at(u,t),tone,.67+.345*smoothstep(u,0,.56)+.055*cos(5*t)]
   },false,i===1)
   // Leather backing, closed underside and folded bright regions.
   for(const u of [0,1]){
    g.grid(angles,5,(col,row,s,v)=>{
     const t=(2*s-1)*half
     return [at(u,t,-v*9),row===0?bronze:row===1?inlay:hide,.91-.47*v]
    },false,Boolean(i)===Boolean(u))
   }
   g.grid(47,5,(col,row,s,u)=>[at(u,(2*s-1)*half,-9),hide,.62],false,i===0)
   for(const [u,w,off,colour] of [[1,3.05,.65,leaf],[.951,.94,1.58,ivory],[.879,1.38,1.52,inlay],[.826,.72,1.71,gilt]]){
    g.tube(line(88,t=>[...at(u,half*(t*2-1),off),w]),colour,w,6)
   }
   for(const side of [-1,1]){
    g.grid(19,4,(col,row,s,v)=>[at(s,half*side,-8.7*v),row===0?leaf:hide,.93-.62*v],false,side===1)
    g.tube(line(24,t=>[...at(t,half*side,.5),2.46]),leaf,2.46,7)
    g.tube(line(24,t=>[...at(t,(half-.049)*side,1.16),1.23]),inlay,1.23,6)
    // Rivet with a blackened washer, and a second peened pin under the roll.
    const theta=side*(half-.149)
    g.bead(at(.664,theta,1.44),9.4,9.4,9.4,inlay,12)
    g.bead(at(.664,theta,5.76),6.8,6.8,6.8,leaf,12)
    g.bead(at(.664,theta,10.2),2.84,2.84,2.84,ivory,8)
   }

   for(let j=-3;j<=3;j++){
    const t=j*.348
    if(k===0&&abs(j)>2)continue
    for(const sign of [-1,1]){
     g.tube(line(14,u=>{
      const x=.77-.445*u
      const v=t+sign*(sin(u*PI)*.114+.015)
      return [...at(x,v,1.34),.66+.83*sin(PI*u)]
     }),k%2===0?gilt:leaf,1,5)
     // Gold leaves and centre vein are separate heights.
     g.grid(4,7,(col,row,w,u)=>{
      const x=.72-.259*u
      const v=t+sign*(.062*sin(u*PI)+.018+(w-.5)*.051*sin(u*PI))
      return [at(x,v,1.28+sin(w*PI)*sin(u*PI)*1.37),w>.5?leaf:bronze]
     },false,sign===1)
    }
    g.bead(at(.755,t,1.5),2.89,2.89,2.89,gilt,7)
   }
  }
  for(let j=start;j<g.points.length/3;j++){
   const q=V().fromArray(g.points,j*3).multiplyScalar(1000)
   const x=q.sub(origin).dot(axis)
   const t=smoothstep(x,-97,48),u=smoothstep(x,-6,106)
   const k=4*j
   g.ids[k]=foot;g.ids[k+1]=mid;g.ids[k+2]=tip
   g.weights[k]=1-t;g.weights[k+1]=t*(1-u);g.weights[k+2]=t*u
  }
 }
 const plate=parent.getObjectByName('Hastinapura • chasing and plates')
 const name='Kavacha • articulated shoulders'
 g.attach(parent,{skeleton:rig,bindMatrix:reference.bindMatrix,material:plate.material},name).set(false,false)
}

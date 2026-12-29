// Four handmade barefoot capsules. The toe wall is higher than the
// two rounded heels, the bearing wall returns into the sole at the bars,
// and a recessed cleft separates the two softer heel bulbs.
import * as T from 'three'
const {sin,cos,min,max,PI,atan2,abs,exp}=Math
const {lerp,smoothstep}=T.MathUtils
const tau=2*PI,N=68
const bell=x=>exp(-x*x)
const V=(...q)=>new T.Vector3(...q)

function capsule(front,side,foot){
 const cx=foot.x*1000,cz=foot.z*1000
 // Millimetres in the flat bearing plane. The hind wall is a little
 // narrower. Give the inside and the outside quarters distinct curvature.
 return (a,put)=>{
   const x=sin(a),z=-cos(a),q=.5+.5*z,h=smoothstep(z,.38,.92)
   const bulb=h*(1.-.55*bell(x/.22)),cleft=bell(x/.23)*h
   const toe=(1.-q)**2
   const X=x*(front?75:70.4)*(1.-.082*q+.047*side*x-.048*h)
   const Z=(front?83:86.5)*z-3.5-14.7*cleft
   const rim=88-36*q-8.7*h+7*toe+2.14*sin(1.7*side+4*a)+1.37*cos(11*a)
   const peak=41.-7*h+3.7*side*x
   const R=x*(front?58:54.8)*(1.-.022*q)+1.84*side*x*x
   const B=z*(56.-2.5*q)+peak-15.1*cleft
   const p=(u,y,w,m)=>put((u+cx)*.001,y*.001,(w+cz)*.001,m)
   // Fetlock narrows at the two tendons running into the pastern.
   const tendon=bell((z-.59)/.144)
   p(x*(58.7-5.5*tendon),150.7,59.+z*65.1-.5*tendon,-.74)
   p(x*(54.6-4.5*tendon),141.2,55.+z*59.1,-.612)
   p(x*(50.5-2.6*tendon),130.2,52.+z*55.5,-.55)
   p(x*49.6,118.7-5*q,51.+z*51.-6.*cleft,-.422)
   for(const t of [.19,.38,.59,.78,.921]){
    const u=sin(PI*t)
    p(lerp(x*49.6,R*1.026,t)+x*bulb*5.7*u,
      lerp(118.7-5*q,rim+7.03,t),lerp(51.+z*51.-6.*cleft,B*1.033,t)+u*(10*bulb-5.*cleft),-.422+.384*t)
   }
   p(R*1.032,rim+6.2,B+z*2.3,-.054)
   p(R*1.004,rim+3.7,B+.69*z,-.028)
   p(R*.996,rim+2.26,B-.42*z,-.012)
   p(R,rim,B,0.)
   for(const t of [.034,.093,.18,.28,.38,.48,.58,.68,.78,.87,.918]){
     const fade=sin(t*PI)
     const grain=1.52*fade-.48*sin(t*5*PI)+.196*sin(a*15+t)
     p(lerp(R,X,t)-x*grain,lerp(rim,1.78,t),lerp(B,Z,t)-z*grain,t)
   }
   const chip=.99*bell((x+.391)/.084)*toe+1.46*bell((z-.146)/.16)
   p(X-.24*x,4.+chip,Z, .97)
   p(X-.94*x,1.45+.28*chip,Z-.74*z, .998)
   p(X-2.47*x,.076+.1*chip,Z-2.*z,1.012)
   p(X-6.35*x,.146+.21*chip,Z-6.7*z,1.027)
   p(X-9.21*x,.442+.28*chip,Z-9.1*z,1.046)
   // The white line surrounds a shallow, concave sole. Raise a V-shaped
   // frog from the centreline, divided at its heel by the central sulcus.
   for(let j=0;j<20;j++){
     const t=1-j/20
     const ax=(X-10.7*x)*t,bz=(Z-10.31*z)*t
     const width=max(0,bz+31)*.402
     const groove=abs(ax)-width
     const rise=1.-smoothstep(groove,-4,2)
     const pad=smoothstep(bz,-35,-14)
     const floor=2.+17.2*(1.-t*t)
     const centre=bell(ax/4.76)*smoothstep(bz,9,41)
     const bar=bell((abs(ax)-21.-.345*bz)/3.87)*smoothstep(bz,-17,24)
     const height=lerp(floor,5.3+6.9*centre+4.2*(1.-q),pad*rise)+pad*5.8*bell(groove/3.1)-7.*bar
     p(ax,max(.47,height),bz,1.084+.347*rise*pad+.032*t)
   }
 }
}

export function bearingPoints(front,foot){
 const points=[]
 const build=capsule(front,1,foot)
 for(let i=0;i<N;i++)build(i*tau/N,(x,y,z)=>{if(y<.108)points.push([y,z])})
 return points
}

export function horn(g,restLeg){
 const {position:p,uv,skinIndex,skinWeight,normal}=g.attributes
 const keep=[],rim=new Map(),n=p.count
 const indices=g.index.array
 for(let k=0;k<indices.length;k+=3){
   const a=indices[k],b=indices[k+1],c=indices[k+2]
   if(p.getY(a)+p.getY(b)+p.getY(c)>.164*3){
     keep.push(a,b,c)
     continue
   }
   for(let d=0;d<3;d++){
     const x=indices[k+d],y=indices[k+(d+1)%3]
     if(!rim.delete(y*n+x))rim.set(x*n+y,[x,y])
   }
 }
 const position=[],st=[],joints=[],weights=[],mark=[],id=new Map(),tri=[]
 const v=V()
 function add(x,y,z,m){
   const k=position.length/3
   position.push(x,y,z)
   mark.push(m)
   return k
 }
 // Re-index after the cut so only the new sole can reach the ground.
 for(const i of keep){
   if(!id.has(i)){
     const {x,y,z}=v.fromBufferAttribute(p,i)
     id.set(i,add(x,y,z,-1))
     st.push(uv.getX(i),uv.getY(i))
     for(let c=0;c<4;c++){
       joints.push(skinIndex.getComponent(i,c))
       weights.push(skinWeight.getComponent(i,c))
     }
   }
   tri.push(id.get(i))
 }
 const above=position.length/3
 const next=new Map(rim.values())
 let total=0
 while(next.size){
   const head=next.keys().next().value
   const front=p.getZ(head)<.32,side=p.getX(head)>0?1:-1
   const guide=restLeg((front?'F':'B')+(side<0?'L':'R'))
   const foot=guide[5]
   const cap=capsule(front,side,foot)
   const hi=[],dots=[]
   let i=head
   while(next.has(i)){
     hi.push(id.get(i))
     dots.push(V().fromBufferAttribute(p,i))
     const to=next.get(i)
     next.delete(i);i=to
   }
   if(hi.length<32||i!==head)throw Error('Unexpected fetlock section')
   total++
   const center=V()
   for(const a of dots)center.add(a)
   center.divideScalar(dots.length)
   const start=atan2(dots[0].x-center.x,center.z-dots[0].z)
   const count=hi.length
   const span=[0]
   for(let q=0;q<count;q++){
     const a=dots[q],b=dots[(q+1)%count]
     span.push(span[q]+Math.hypot(a.x-b.x,a.z-b.z,.45*(a.y-b.y)))
   }
   const s=span[count]
   const rings=[]
   for(let q=0;q<N;q++){
     const t=q/N
     let k=0
     cap(start+t*tau,(x,y,z,m)=>{
       const layer=rings[k]??=[]
       layer.push(add(x,y,z,m))
       st.push(t,m);joints.push(0,0,0,0);weights.push(1,0,0,0)
       k++
     })
   }
   let a=0,b=0
   while(a<count||b<N){
     const k=hi[a%count],l=rings[0][b%N]
     if(b>=N||a<count&&span[a+1]/s<(b+1)/N)tri.push(k,hi[(++a)%count],l)
     else tri.push(k,rings[0][(++b)%N],l)
   }
   for(let j=1;j<rings.length;j++)for(let q=0;q<N;q++){
     const next=(q+1)%N,m=rings[j-1],n=rings[j]
     tri.push(m[q],m[next],n[q],m[next],n[next],n[q])
   }
   const tip=add(foot.x,.0068,foot.z,1.428)
   st.push(.5,1);joints.push(0,0,0,0);weights.push(1,0,0,0)
   const last=rings.at(-1)
   for(let q=0;q<N;q++)tri.push(last[q],last[(q+1)%N],tip)
 }
 if(total!==4)throw Error('Expected four hooves')
 g.setAttribute('position',new T.Float32BufferAttribute(position,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(st,2))
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
 g.setIndex(tri)
 g.deleteAttribute('normal')
 g.computeVertexNormals()
 const mask=new Float32Array(4*mark.length)
 for(let i=above;i<mark.length;i++){
   mask[4*i]=mark[i];mask[4*i+3]=7
 }
 for(const [k,i] of id){
   if(p.getY(k)>.215)g.attributes.normal.setXYZ(i,normal.getX(k),normal.getY(k),normal.getZ(k))
 }
 g.userData.hoofMark=mask
 g.computeBoundingSphere()
}

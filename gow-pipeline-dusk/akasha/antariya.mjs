// The two loose ends of each soldier's silk waist cloth. Constrain a
// coarse weave in world space and reconstruct the pleats over it in the
// soldier's frame. Links retain their original length as the hips turn.
import * as T from 'three'
import {sampler,clothNormals} from './cloth-grid.mjs'
const {sin,cos,min,max,ceil,PI,exp,sqrt}=Math
const {smoothstep}=T.MathUtils
const W=10,H=14,row=W+1,N=row*(H+1)
const V=(...a)=>new T.Vector3(...a),idx=(i,j)=>j*row+i
const grid=()=>Array.from({length:N},()=>V())
function patch(q,n){
 const i=q|0,x=q-i,b=x*x,c=b*x
 return [max(i-1,0),.5*(2*b-x-c),i,1-2.5*b+1.5*c,min(i+1,n),.5*(x+4*b-3*c),min(i+2,n),.5*(c-b)]
}
function brocade(root,material,kit,dir){
 const U=60,Vdim=42
 const wave=new Float64Array((U+1)*(Vdim+1)),edge=new Float64Array(wave.length)
 const sampled={array:new Float64Array(wave.length*3)}
 function knots(count,n){
   return Array.from({length:count+1},(_,i)=>{
    const k=patch(i/count*n,n)
    return [[k[0],k[1]],[k[2],k[3]],[k[4],k[5]],[k[6],k[7]]]
   })
 }
 const sample=sampler(knots(U,W),knots(Vdim,H),row,H+1)
 const xyz=[],paint=[],st=[],hue=[],indices=[]
 const silk=dir===1?kit.silk:kit.lining
 const tint=silk.color
 for(let j=0;j<=Vdim;j++)for(let i=0;i<=U;i++){
  const u=i/U,t=j/Vdim,k=j*(U+1)+i
  const p=2*u-1
  const ripple=.0028*sin(11*PI*p+5*t)+.0016*cos(p*24.9-5*t)
  const flare=smoothstep(t,.68,1)
  const w=(.0051*sin(4.64*PI*p+3.8*t)+ripple)*(.3+t)
  const hem=(.009*sin(p*16+5*t)+.036*p*p)*flare
  wave[k]=dir*w;edge[k]=hem
  xyz.push(0,0,0);paint.push(...silk.mask);st.push(u,t,dir,25)
  const shade=(.686+.18*sin(23.1*p+4*t)+w*14.2+.18*t)*(.61+.39*smoothstep(t,0,.316))
  hue.push(tint.r*shade,tint.g*shade,tint.b*shade)
  if(i&&j){
    const m=k-U-1
    if(dir>0)indices.push(m-1,k-1,m,m,k-1,k)
    else indices.push(m-1,m,k-1,m,k,k-1)
  }
 }
 const geo=new T.BufferGeometry()
 const pos0=new T.Float32BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage)
 const pos1=new T.Float32BufferAttribute(new Float32Array(xyz.length),3).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',pos0)
 geo.setAttribute('finishFrame',new T.Float32BufferAttribute(st,4))
 geo.setAttribute('finishPaint',new T.Uint8BufferAttribute(paint,4,true))
 geo.setAttribute('color',new T.Float32BufferAttribute(hue,3))
 geo.setIndex(indices)
 geo.computeVertexNormals()
 const norm0=geo.attributes.normal.setUsage(T.DynamicDrawUsage)
 const norm1=new T.Float32BufferAttribute(new Float32Array(norm0.array.length),3).setUsage(T.DynamicDrawUsage)
 geo.userData.pingPongPos=true
 const mesh=new T.Mesh(geo,material)
 mesh.castShadow=mesh.receiveShadow=true
 mesh.name='Brocade • '+(dir>0?'front':'back')
 mesh.frustumCulled=false
 root.add(mesh)
 const low=grid()
 const nVerts=wave.length
 function draw(posFlat,inv,up,front,soil,fall){
   const ie=inv.elements
   const i0=ie[0],i1=ie[1],i2=ie[2],i4=ie[4],i5=ie[5],i6=ie[6],i8=ie[8],i9=ie[9],i10=ie[10],i12=ie[12],i13=ie[13],i14=ie[14]
   for(let i=0,i3=0;i<N;i++,i3+=3){
     const px=posFlat[i3],py=posFlat[i3+1],pz=posFlat[i3+2]
     const pt=low[i]
     pt.x=i0*px+i4*py+i8*pz+i12
     pt.y=i1*px+i5*py+i9*pz+i13
     pt.z=i2*px+i6*py+i10*pz+i14
   }
   sample(low,sampled)
   const source=sampled.array
   const prevPos=geo.attributes.position
   const nextPos=prevPos===pos0?pos1:pos0
   const nextNorm=geo.attributes.normal===norm0?norm1:norm0
   geo.attributes.position=nextPos
   geo.attributes.normal=nextNorm
   const dst=nextPos.array
   const fx=front.x,fy=front.y,fz=front.z,ux=up.x,uy=up.y,uz=up.z
   if(fall>0){
     const world=root.matrixWorld.elements
     const w0=world[0],w2=world[2],w5=world[5],w8=world[8],w10=world[10],w12=world[12],w13=world[13],w14=world[14]
     const invW5=1/w5
     for(let k=0,i=0;k<nVerts;k++,i+=3){
       const w=wave[k],hem=edge[k]
       const x=w*fx+hem*ux+source[i]
       let y=w*fy+hem*uy+source[i+1]
       const z=w*fz+hem*uz+source[i+2]
       const h=y*w5+w13
       if(h<.073){
         const a=x*w0+z*w8+w12,b=x*w2+z*w10+w14
         const lift=soil(a,b)+.001-h
         if(lift>0)y+=lift*invW5
       }
       dst[i]=x;dst[i+1]=y;dst[i+2]=z
     }
   }else{
     for(let k=0,i=0;k<nVerts;k++,i+=3){
       const w=wave[k],hem=edge[k]
       dst[i]=w*fx+hem*ux+source[i]
       dst[i+1]=w*fy+hem*uy+source[i+1]
       dst[i+2]=w*fz+hem*uz+source[i+2]
     }
   }
   nextPos.needsUpdate=true
   if(geo.attributes.priorPosition)geo.attributes.priorPosition=prevPos
   clothNormals(geo)
 }
 return draw
}
function panel(root,material,kit,dir){
 const n=kit.rank
 const pos=new Float64Array(N*3),pri=new Float64Array(N*3)
 const anc=new Float64Array(N*3),sea=new Float64Array(N*3),bas=new Float64Array(N*3)
 const yNorm=new Float64Array(N),tSq=new Float64Array(N),memBase=new Float64Array(N),stiffLerp=new Float64Array(N)
 const draw=brocade(root,material,kit,dir)
 const length=(dir===1?.378:.354)+.026*n
 const width=(dir===1?.114:.122)+.004*n
 for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){
   const k=idx(i,j),k3=k*3
   const u=2*i/W-1,t=j/H
   const fold=.0135*sin(11*u+1.89*t)+.0078*cos(21*u-1.8*t)
   const edge=1-u*u,spread=smoothstep(t,.077,.345)
   bas[k3]=(width+.035*spread+.017*t)*u
   bas[k3+1]=.935-t*length+.006*u
   bas[k3+2]=dir*(.16+(.009+fold)*edge*spread+.036*spread-.037*u*u)
   yNorm[k]=t
   tSq[k]=t*t
   memBase[k]=113+738*(1-t)*(1-t)
   stiffLerp[k]=t<.325?1.-smoothstep(t,.121,.257):0
 }
 const rawLinks=[]
 function link(i,j,k){
   if(j<2*row)return
   const i3=i*3,j3=j*3
   const dx=bas[i3]-bas[j3],dy=bas[i3+1]-bas[j3+1],dz=bas[i3+2]-bas[j3+2]
   const strength=i<2*row?1:.5
   rawLinks.push([i,j,sqrt(dx*dx+dy*dy+dz*dz),strength,k])
 }
 for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){
  const a=idx(i,j)
  if(j<H)link(a,a+row,1)
  if(i<W)link(a,a+1,.884)
  if(i<W&&j<H){link(a,a+row+1,.75);link(a+1,a+row,.75)}
  if(i<W-1)link(a,a+2,.235)
  if(j<H-1)link(a,a+row*2,.245)
 }
 const nLinks=rawLinks.length
 const lA=new Int32Array(nLinks),lB=new Int32Array(nLinks),lFreeA=new Uint8Array(nLinks)
 const lD=new Float64Array(nLinks),lWF=new Float64Array(nLinks),lAF=new Float64Array(nLinks)
 for(let k=0;k<nLinks;k++){
   const [i,j,d,w,f]=rawLinks[k]
   lA[k]=i*3;lB[k]=j*3;lFreeA[k]=i>=2*row?1:0
   lD[k]=d;lWF[k]=w*f;lAF[k]=(1-w)*f
 }
 const pinEnd=2*row
 const vertical=V(),out=V()
 function tick(time,dt,scale,pose,caps,nCaps,inv,up,front,soil,fall){
   const reset=dt<0||dt>.167
   const pe=pose.elements
   const p0=pe[0],p1=pe[1],p2=pe[2],p4=pe[4],p5=pe[5],p6=pe[6],p8=pe[8],p9=pe[9],p10=pe[10],p12=pe[12],p13=pe[13],p14=pe[14]
   for(let i=0,i3=0;i<N;i++,i3+=3){
     const bx=bas[i3],by=bas[i3+1],bz=bas[i3+2]
     const ax=p0*bx+p4*by+p8*bz+p12
     const ay=p1*bx+p5*by+p9*bz+p13
     const az=p2*bx+p6*by+p10*bz+p14
     anc[i3]=ax;anc[i3+1]=ay;anc[i3+2]=az
     if(reset){
       pri[i3]=ax;pri[i3+1]=ay;pri[i3+2]=az
       pos[i3]=ax;pos[i3+1]=ay;pos[i3+2]=az
       sea[i3]=ax;sea[i3+1]=ay;sea[i3+2]=az
     }
   }
   vertical.set(0,1,0).transformDirection(pose)
   out.set(0,0,dir).transformDirection(pose)
   const vx=vertical.x,vy=vertical.y,vz=vertical.z
   const ox=out.x,oy=out.y,oz=out.z
   const steps=reset?1:min(6,max(1,ceil(dt*60)))
   const h=reset?0:dt/steps,h2=h*h,friction=exp(-10.4*h)
   const wind=1.9+1.33*sin(time*4.63+n)+.75*sin(time*8.7)
   const maxStep=.058*scale,maxStepSq=maxStep*maxStep
   const invSteps=1/steps,fallMem=1.-fall*.83
   const iters=reset?28:5
   const c0ox=caps[0],c0oy=caps[1],c0oz=caps[2],c0vx=caps[3],c0vy=caps[4],c0vz=caps[5],c0den=caps[6],c0r0=caps[7],c0dr=caps[8]
   const c1ox=caps[9],c1oy=caps[10],c1oz=caps[11],c1vx=caps[12],c1vy=caps[13],c1vz=caps[14],c1den=caps[15],c1r0=caps[16],c1dr=caps[17]
   const c2ox=caps[18],c2oy=caps[19],c2oz=caps[20],c2vx=caps[21],c2vy=caps[22],c2vz=caps[23],c2den=caps[24],c2r0=caps[25],c2dr=caps[26]
   for(let it=0;it<steps;it++){
     const wt=(it+1)*invSteps
     for(let i=0,i3=0;i<pinEnd;i++,i3+=3){
       const px=sea[i3]+(anc[i3]-sea[i3])*wt
       const py=sea[i3+1]+(anc[i3+1]-sea[i3+1])*wt
       const pz=sea[i3+2]+(anc[i3+2]-sea[i3+2])*wt
       pos[i3]=px;pos[i3+1]=py;pos[i3+2]=pz
       pri[i3]=px;pri[i3+1]=py;pri[i3+2]=pz
     }
     for(let i=pinEnd,i3=pinEnd*3;i<N;i++,i3+=3){
       const y=yNorm[i]
       let ax=pos[i3],ay=pos[i3+1],az=pos[i3+2]
       let sx=(ax-pri[i3])*friction,sy=(ay-pri[i3+1])*friction,sz=(az-pri[i3+2])*friction
       const slSq=sx*sx+sy*sy+sz*sz
       if(slSq>maxStepSq){
         const inv=maxStep/sqrt(slSq)
         sx*=inv;sy*=inv;sz*=inv
       }
       const carry=(.95-.47*y)*invSteps
       const s0=sea[i3],s1=sea[i3+1],s2=sea[i3+2]
       const dx=anc[i3]-s0,dy=anc[i3+1]-s1,dz=anc[i3+2]-s2
       ax+=dx*carry;ay+=dy*carry;az+=dz*carry
       pri[i3]=ax;pri[i3+1]=ay;pri[i3+2]=az
       ax+=sx*.94+wind*h2*y*scale
       ay+=sy*.94-9.81*h2
       az+=sz*.94+h2*scale*(1.86*sin(time*7.25-y*3.61)+.62*wind)*y
       const mem=1.-exp(-memBase[i]*fallMem*h2)
       const tx=s0+dx*wt,ty=s1+dy*wt,tz=s2+dz*wt
       pos[i3]=ax+(tx-ax)*mem
       pos[i3+1]=ay+(ty-ay)*mem
       pos[i3+2]=az+(tz-az)*mem
     }
     for(let p=0;p<iters;p++){
       const rev=(p&1)!==0
       const soilCheck=p%3===0
       for(let k=0;k<nLinks;k++){
         const li=rev?nLinks-1-k:k
         const a=lA[li],b=lB[li]
         const dx=pos[b]-pos[a],dy=pos[b+1]-pos[a+1],dz=pos[b+2]-pos[a+2]
         const l=sqrt(dx*dx+dy*dy+dz*dz)
         const r=l>1.e-6?l:1.e-6
         const ratio=(r-lD[li]*scale)/r
         if(lFreeA[li]){
           const af=ratio*lAF[li]
           pos[a]+=dx*af;pos[a+1]+=dy*af;pos[a+2]+=dz*af
         }
         const wf=ratio*lWF[li]
         pos[b]-=dx*wf;pos[b+1]-=dy*wf;pos[b+2]-=dz*wf
       }
       for(let i=pinEnd,i3=pinEnd*3;i<N;i++,i3+=3){
         let x=pos[i3],y=pos[i3+1],z=pos[i3+2]
         // Capsule 0
         {
           let dx=x-c0ox,dy=y-c0oy,dz=z-c0oz
           let w=(dx*c0vx+dy*c0vy+dz*c0vz)*c0den
           if(w<0)w=0;else if(w>1)w=1
           dx-=c0vx*w;dy-=c0vy*w;dz-=c0vz*w
           const r=(c0r0+w*c0dr)*scale,ds=dx*dx+dy*dy+dz*dz
           if(ds<r*r){
             const inv=r/(sqrt(ds)||1)
             x=c0ox+c0vx*w+dx*inv;y=c0oy+c0vy*w+dy*inv;z=c0oz+c0vz*w+dz*inv
           }
         }
         // Capsule 1
         {
           let dx=x-c1ox,dy=y-c1oy,dz=z-c1oz
           let w=(dx*c1vx+dy*c1vy+dz*c1vz)*c1den
           if(w<0)w=0;else if(w>1)w=1
           dx-=c1vx*w;dy-=c1vy*w;dz-=c1vz*w
           const r=(c1r0+w*c1dr)*scale,ds=dx*dx+dy*dy+dz*dz
           if(ds<r*r){
             const inv=r/(sqrt(ds)||1)
             x=c1ox+c1vx*w+dx*inv;y=c1oy+c1vy*w+dy*inv;z=c1oz+c1vz*w+dz*inv
           }
         }
         // Capsule 2
         if(nCaps>2){
           let dx=x-c2ox,dy=y-c2oy,dz=z-c2oz
           let w=(dx*c2vx+dy*c2vy+dz*c2vz)*c2den
           if(w<0)w=0;else if(w>1)w=1
           dx-=c2vx*w;dy-=c2vy*w;dz-=c2vz*w
           const r=(c2r0+w*c2dr)*scale,ds=dx*dx+dy*dy+dz*dz
           if(ds<r*r){
             const inv=r/(sqrt(ds)||1)
             x=c2ox+c2vx*w+dx*inv;y=c2oy+c2vy*w+dy*inv;z=c2oz+c2vz*w+dz*inv
           }
         }
         const rx=sea[i3]+(anc[i3]-sea[i3])*wt
         const ry=sea[i3+1]+(anc[i3+1]-sea[i3+1])*wt
         const rz=sea[i3+2]+(anc[i3+2]-sea[i3+2])*wt
         // A pre-creased fold resists turning inside out against the
         // waistband. Restrict inward travel under a high, bent knee.
         const adx=x-rx,ady=y-ry,adz=z-rz
         const inward=adx*ox+ady*oy+adz*oz
         const rise=adx*vx+ady*vy+adz*vz
         const reach=tSq[i]*scale
         if(inward<-.138*reach){
           const push=-.138*reach-inward
           x+=ox*push;y+=oy*push;z+=oz*push
         }
         if(rise>.164*reach){
           const push=.164*reach-rise
           x+=vx*push;y+=vy*push;z+=vz*push
         }
         const sl=stiffLerp[i]
         if(sl>0){
           x+=(rx-x)*sl;y+=(ry-y)*sl;z+=(rz-z)*sl
         }
         if(y<.104&&soilCheck){
           const floorY=soil(x,z)+.014
           if(floorY>y)y=floorY
         }
         pos[i3]=x;pos[i3+1]=y;pos[i3+2]=z
       }
     }
   }
   if(reset)pri.set(pos)
   sea.set(anc)
   draw(pos,inv,up,front,soil,fall)
 }
 return tick
}

export function antariya(group,bone,material,kit){
 const sides=[1,-1].map(d=>panel(group,material,kit,d))
 const pelvis=bone('joPelvis1'),bind=pelvis.matrixWorld.clone().invert()
 const rightUp=bone('JORightUpperLeg1'),rightLow=bone('JORightLowerLeg1')
 const leftUp=bone('JOLeftUpperLeg1'),leftLow=bone('JOLeftLowerLeg1')
 const pose=new T.Matrix4(),inv=new T.Matrix4(),local=new T.Matrix4()
 const front=V(),up=V()
 const caps=new Float64Array(27)
 let previous=-1
 function writeCap(offset,ax,ay,az,bx,by,bz,r0,r1){
   const vx=bx-ax,vy=by-ay,vz=bz-az
   const lenSq=vx*vx+vy*vy+vz*vz
   caps[offset]=ax;caps[offset+1]=ay;caps[offset+2]=az
   caps[offset+3]=vx;caps[offset+4]=vy;caps[offset+5]=vz
   caps[offset+6]=1/(lenSq>1.e-6?lenSq:1.e-6)
   caps[offset+7]=r0;caps[offset+8]=r1-r0
 }
 return function dress(time,soil){
   if(time<0){previous=-1;return}
   if(time===previous)return
   const dt=previous<0?-1:time-previous
   previous=time
   pelvis.updateWorldMatrix(true,false)
   pose.multiplyMatrices(pelvis.matrixWorld,bind)
   inv.copy(group.matrixWorld).invert()
   local.multiplyMatrices(inv,pose)
   front.set(0,0,1).transformDirection(local)
   up.set(0,1,0).transformDirection(local)
   const pe=pose.elements
   writeCap(0,
     pe[4]*.903+pe[8]*-.003+pe[12],pe[5]*.903+pe[9]*-.003+pe[13],pe[6]*.903+pe[10]*-.003+pe[14],
     pe[4]*.756+pe[8]*.001+pe[12],pe[5]*.756+pe[9]*.001+pe[13],pe[6]*.756+pe[10]*.001+pe[14],
     .181,.119)
   const ru=rightUp.matrixWorld.elements,rl=rightLow.matrixWorld.elements
   writeCap(9,ru[12],ru[13],ru[14],rl[12],rl[13],rl[14],.164,.138)
   const lu=leftUp.matrixWorld.elements,ll=leftLow.matrixWorld.elements
   writeCap(18,lu[12],lu[13],lu[14],ll[12],ll[13],ll[14],.164,.138)
   const sx=group.scale.x,fall=group.userData.fallen??0
   for(let i=0;i<sides.length;i++)sides[i](time,dt,sx,pose,caps,3,inv,up,front,soil,fall)
 }
}

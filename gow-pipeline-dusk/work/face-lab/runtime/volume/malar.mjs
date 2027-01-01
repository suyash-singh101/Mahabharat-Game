import {uploads,stressRegion} from './upload.mjs'
// Abhimanyu only. Local offsets in the fitted face's millimetre frame.
// Keep the hinge motion, lid margin, nostril and lip seal independent.
// Only the lab's private draw buffers are written. The source stays intact.
import {BufferAttribute,DynamicDrawUsage} from 'three'
import {bell,ease,clamp} from '../math.mjs'
import {buildSteps,finishSteps} from '../../../../akasha/loading.mjs'
const {abs,hypot,floor,max,min,sign,sqrt}=Math
const W=43,H=35,count=W*H,spacing=4.2
const E=1e-16
function faces(P,T,V){
 V.fill(0)
 for(let k=0;k<T.length;k+=3){
   const a=T[k],b=T[k+1],c=T[k+2]
   const x=P[b]-P[a],y=P[b+1]-P[a+1],z=P[b+2]-P[a+2]
   const u=P[c]-P[a],v=P[c+1]-P[a+1],w=P[c+2]-P[a+2]
   const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
   V[a]+=nx;V[b]+=nx;V[c]+=nx
   V[a+1]+=ny;V[b+1]+=ny;V[c+1]+=ny
   V[a+2]+=nz;V[b+2]+=nz;V[c+2]+=nz
 }
}
function blur(source,dest,stride){
 // Two separable convolutions in the local material chart. The fourth
 // component is the reference area, for normalised interpolation.
 const d=stride*4
 const line=stride===1?4*W:source.length
 for(let a=0;a<source.length;a+=line){
   const b=a+line
   for(let i=a;i<b;i++){
     dest[i]=6*source[i]+4*((i-d>=a?source[i-d]:0)+(i+d<b?source[i+d]:0))+
                  (i-2*d>=a?source[i-2*d]:0)+(i+2*d<b?source[i+2*d]:0)
   }
 }
}
// The inner sockets and the lining of the mouth share the face mesh.
// Exclude them by connectivity so that their inward normals and their
// opposite motion never leak through the cheek during compression.
function exterior(nodes,tri){
 const parent=new Int32Array(nodes.length).fill(-1)
 function find(a){
   while(parent[a]>=0){
     if(parent[parent[a]]>=0)parent[a]=parent[parent[a]]
     a=parent[a]
   }
   return a
 }
 function link(i,j){
   let a=find(i),b=find(j)
   if(a===b)return
   if(parent[b]<parent[a]){const tmp=b;b=a;a=tmp}
   parent[a]+=parent[b];parent[b]=a
 }
 for(let i=0;i<tri.length;i+=3){
   link(tri[i]/3,tri[i+1]/3)
   link(tri[i]/3,tri[i+2]/3)
 }
 let shell=0
 for(let i=1;i<parent.length;i++)if(parent[i]<parent[shell])shell=i
 return n=>find(n.k/3)===shell
}
function* prepare(face,guide,include){
 const g=face.geometry,p=g.userData.bindPosition||g.attributes.position
 const native=face.isSkinnedMesh&&face.skeleton.bones.some(b=>b.name==='JoHead1')
 const scale=native?.001085:.001,side=native?-scale:scale
 const rest=p.array,baseNormal=guide.array
 const P=g.morphAttributes.position.map(a=>a.array)
 const N=g.morphAttributes.normal?.map(a=>a.array)
 const slot=new Int32Array(p.count).fill(-1),nodes=[],tri=[]
 // Use the original fitted position attribute even after a pass switch.
 for(let i=0;i<p.count;i++){
   if(i%2048===0)yield
   const j=i*3
   const x=rest[j]/side-2,y=1570.71-(rest[j+1]-(native?.111765703:0))/scale,z=(rest[j+2]+(native?.010651681:0))/side-9
   const u=abs(x)
   if(u>79||y< -5||y>119||z< -19)continue
   const X=x/spacing+21,Y=y/spacing+4
   const a=floor(X),b=floor(Y),v=X-a,w=Y-b
   const k=nodes.length
   slot[i]=3*k
   const nose=ease(u,8+7*ease(y,14,30),18+4*ease(y,17,34))
   const muzzle=ease(hypot(x/29,(y-60)/17),1.02,1.39)
   const mask=nose*ease(y,5.9,12.9)*(1-ease(y,44,62))*(1-ease(u,48,62))*ease(z,41,64)*muzzle
   const pad=bell(u-36,23)*bell(y-22,17)
   const mobile=bell(u-28,19)*bell(y-36,21)
   const cover=ease(z,38,63)*ease(y,.75,7.5)*(1-ease(y,56,69))*ease(u,7,13)
   // Keep the orbicularis and alar wing intact while the larger pads
   // move. The canthus, nostril, lips and tragus are outside this chart.
   const front=ease(z,12,49)
   const edge=ease(u,12,29)*ease(y,6.4,20)*(1-ease(u,58,72))*
     (1-ease(y,62,84))*front
   const oral=ease(hypot(u/28,(y-60)/14),.965,1.61)
   const inner=1-ease(z,91,99)
   const core=bell(u-33,21)*bell(y-30,24)*edge*inner*oral
   const arch=bell(u-48,17.7)*bell(y-20+.193*(u-48),13.6)*edge
   const concave=bell(u-46,21.2)*bell(y-50+.28*(u-46),24.8)*edge*oral
   const angle=bell(u-55,16.5)*bell(y-69+.36*(u-55),17.3)*ease(z,-8,22)*
     (1-ease(z,46,81))*(1-ease(u,61,73))
   const base=ease(y,70.5,82)*(1-ease(y,100,117))*ease(z,49,79)
   const chin=bell(x,27.8)*base
   const tip=bell(x,21.7)*bell(y-104,10)*base
   const plane=bell(u-34,18)*bell(y-86+.371*(u-34),15.1)*ease(z,12,41)*
     (1-ease(z,60,86))*ease(y,49,79)
   // On the fitted face the nasolabial pad rises toward the nose.
   // Ease the shelf where the pad rolls into the base of the ala,
   // leaving compression at the mouth corner and lower lid intact.
   const line=29.4+.47*(u-22)
   const ledge=bell(u-29.2,15.2)*edge*oral*
     (bell(y-line,8.9)-.465*bell(y-line-11,8.5))
   const contour=min(1,2.8*(edge*oral+chin+plane+angle))
   const region=ease(z,32,57)*ease(u,13,24)*(1-ease(u,59,69))*ease(y,3.4,11)*
     (1-ease(y,64,80))*ease(hypot(u/26,(y-61)/15),1,1.24)
   nodes.push({j,k:k*3,ledge,region,core,arch,concave,angle,chin,tip,plane,contour,cell:4*(a+b*W),s:(1-v)*(1-w),t:v*(1-w),r:(1-v)*w,f:v*w,cover,
     mask,pad,mobile,sign:sign(x)})
 }
 yield
 const I=g.index.array
 for(let i=0;i<I.length;i+=3){
   const a=slot[I[i]],b=slot[I[i+1]],c=slot[I[i+2]]
   if(a>=0&&b>=0&&c>=0)tri.push(a,b,c)
 }
 yield
 const outer=exterior(nodes,tri)
 const T=Uint32Array.from(tri)
 const targets=nodes.filter(n=>(n.mask>.0001||n.contour>.0001||n.region>.0001)&&outer(n))
 const nLen=nodes.length,tLen=targets.length
 const xyz=new Float32Array(nLen*3),dis=xyz.slice()
 const atRest=xyz.slice(),atPose=xyz.slice()
 const nJ=new Uint32Array(nLen),nK=new Uint32Array(nLen),nCell=new Uint32Array(nLen)
 const nW=new Float32Array(nLen),nS=new Float32Array(nLen),nT=new Float32Array(nLen),nR=new Float32Array(nLen),nF=new Float32Array(nLen)
 for(let h=0;h<nLen;h++){
   const u=nodes[h],{j,k}=u
   xyz[k]=rest[j];xyz[k+1]=rest[j+1];xyz[k+2]=rest[j+2]
   nJ[h]=j;nK[h]=k;nCell[h]=u.cell
   nS[h]=u.s;nT[h]=u.t;nR[h]=u.r;nF[h]=u.f
 }
 yield
 faces(xyz,T,atRest)
 for(let h=0;h<nLen;h++){
   const u=nodes[h],k=u.k
   const d=hypot(atRest[k],atRest[k+1],atRest[k+2])
   const w=outer(u)?u.cover*min(d*1e6,24):0
   u.weight=w;nW[h]=w
   if(d<E){u.mask=0;continue}
   atRest[k]/=d;atRest[k+1]/=d;atRest[k+2]/=d
 }
 yield
 // Normals are only transported at targets. Preserve every triangle
 // in each target's fan in the original order, plus every vertex that
 // contributes to the displacement grid. The remaining face has no
 // influence on the pose.
 const selected=new Uint8Array(nLen),live=new Uint8Array(nLen)
 for(const v of targets)selected[v.k/3]=live[v.k/3]=1
 const tris=[]
 for(let i=0;i<T.length;i+=3){
   const a=T[i],b=T[i+1],c=T[i+2]
   if(!selected[a/3]&&!selected[b/3]&&!selected[c/3])continue
   live[a/3]=live[b/3]=live[c/3]=1
   tris.push(a,b,c)
 }
 const fan=Uint32Array.from(tris)
 const active=[],restFan=[]
 for(let h=0;h<nLen;h++){
   if(live[h]||nW[h])active.push(h)
   if(live[h])restFan.push(h)
 }
 const full=Uint32Array.from(active),quiet=Uint32Array.from(restFan)
 yield
 const tJ=new Uint32Array(tLen),tK=new Uint32Array(tLen),tCell=new Uint32Array(tLen),tPadOffset=new Uint32Array(tLen)
 const tS=new Float32Array(tLen),tT=new Float32Array(tLen),tR=new Float32Array(tLen),tF=new Float32Array(tLen)
 const tMask=new Float32Array(tLen),tPadSqrt=new Float32Array(tLen),tMobile=new Float32Array(tLen),tSign=new Float32Array(tLen)
 const tCore=new Float32Array(tLen),tArch=new Float32Array(tLen),tConcave=new Float32Array(tLen),tAngle=new Float32Array(tLen)
 const tChin=new Float32Array(tLen),tTip=new Float32Array(tLen),tPlane=new Float32Array(tLen),tLedge=new Float32Array(tLen)
 const tContour=new Float32Array(tLen),tRegion=new Float32Array(tLen)
 const regList=[]
 for(let h=0;h<tLen;h++){
   const v=targets[h]
   tJ[h]=v.j;tK[h]=v.k;tCell[h]=v.cell;tPadOffset[h]=4*(v.j/3)
   tS[h]=v.s;tT[h]=v.t;tR[h]=v.r;tF[h]=v.f
   tMask[h]=v.mask;tPadSqrt[h]=sqrt(v.pad);tMobile[h]=v.mobile;tSign[h]=v.sign
   tCore[h]=v.core;tArch[h]=v.arch;tConcave[h]=v.concave;tAngle[h]=v.angle
   tChin[h]=v.chin;tTip[h]=v.tip;tPlane[h]=v.plane;tLedge[h]=v.ledge
   tContour[h]=v.contour;tRegion[h]=v.region
   if(v.region)regList.push(h)
 }
 const regIdx=Uint32Array.from(regList),regLen=regIdx.length
 const grid=new Float32Array(count*4),tmp=grid.slice()
 const stride=W*4
 const smoothArr=new Float32Array(p.count*4)
 const smooth=new BufferAttribute(smoothArr,4).setUsage(DynamicDrawUsage)
 const written=new Uint8Array(p.count)
 for(const h of regIdx)written[tPadOffset[h]>>2]=1
 const sendPad=uploads(smooth,written)
 stressRegion(face,mask=>{for(const i of tPadOffset)mask[i>>2]=1})
 // Average actual surface orientations over the cheek only. Keep this
 // separate from the optical normal, which contains pores and fine creases.
 function filter(settings){
   grid.fill(0)
   for(let q=0;q<regLen;q++){
     const h=regIdx[q],k=tK[h],c=tCell[h],reg=tRegion[h]*1e6
     const x=atPose[k],y=atPose[k+1],z=atPose[k+2]
     const ws=reg*tS[h],wt=reg*tT[h],wr=reg*tR[h],wf=reg*tF[h]
     grid[c]+=ws*x;grid[c+1]+=ws*y;grid[c+2]+=ws*z;grid[c+3]+=ws
     grid[c+4]+=wt*x;grid[c+5]+=wt*y;grid[c+6]+=wt*z;grid[c+7]+=wt
     const c2=c+stride
     grid[c2]+=wr*x;grid[c2+1]+=wr*y;grid[c2+2]+=wr*z;grid[c2+3]+=wr
     grid[c2+4]+=wf*x;grid[c2+5]+=wf*y;grid[c2+6]+=wf*z;grid[c2+7]+=wf
   }
   const passes=settings.filter??2
   for(let i=0;i<passes;i++){blur(grid,tmp,1);blur(tmp,grid,W)}
   for(let q=0;q<regLen;q++){
     const h=regIdx[q],c=tCell[h],c2=c+stride
     const s0=tS[h],t0=tT[h],r0=tR[h],f0=tF[h]
     const x=s0*grid[c]+t0*grid[c+4]+r0*grid[c2]+f0*grid[c2+4]
     const y=s0*grid[c+1]+t0*grid[c+5]+r0*grid[c2+1]+f0*grid[c2+5]
     const z=s0*grid[c+2]+t0*grid[c+6]+r0*grid[c2+2]+f0*grid[c2+6]
     const d=1/max(E,sqrt(x*x+y*y+z*z))
     const o=tPadOffset[h]
     smoothArr[o]=x*d;smoothArr[o+1]=y*d;smoothArr[o+2]=z*d;smoothArr[o+3]=tRegion[h]
   }
   sendPad()
   smooth.needsUpdate=true
   if(face.geometry.attributes.facePad!==smooth)face.geometry.setAttribute('facePad',smooth)
 }
 const cachedDPos=new Float32Array(tLen*3)
 const cachedDNorm=new Float32Array(tLen*3)
 // These are touched only by a close-up. Include the fitted stencil and
 // the private output pages in the same bounded walk as the skin kernel.
 include?.(fan,full,quiet,xyz,dis,atRest,atPose,nJ,nK,nCell,nW,nS,nT,nR,nF,tJ,tK,tCell,tPadOffset,
   tS,tT,tR,tF,tMask,tPadSqrt,tMobile,tSign,tCore,tArch,tConcave,tAngle,tChin,tTip,
   tPlane,tLedge,tContour,tRegion,regIdx,smoothArr,cachedDPos,cachedDNorm)
 const lastWeights=new Float32Array(P.length)
 let hasCache=false,lastAmount=-1,lastJaw=-1,lastSculpt=-1,solveFrame=0
 return function pose(p,settings={}){
   const {position,normal,faceStress}=face.geometry.attributes
   const pos=position.array,nrm=normal.array
   const weights=face.morphTargetInfluences
   const s=p.source,load=clamp(.71*(s.Brace||0)+.87*(s.Squint||0)+.43*(s.Flinch||0)+.25*(s.Guard||0)+.152*(s.Cry||0))
   const amount=(settings.amount??1)*ease(load,.055,.78)
   const sculpt=settings.profile??1
   if(!amount&&!sculpt)return
   const jaw=clamp(p.jaw||0)
   const cadence=settings.cadence??1
   if(hasCache&&sculpt===lastSculpt){
     let maxDiff=max(abs(amount-lastAmount),abs(jaw-lastJaw))
     for(let i=0;i<P.length;i++){
       const dw=abs((weights[i]||0)-lastWeights[i])
       if(dw>maxDiff)maxDiff=dw
     }
     const quiet=amount<.002&&lastAmount<.002&&abs(jaw-lastJaw)<.006&&maxDiff<.012
     const stepped=cadence>1&&((++solveFrame)%cadence)!==0&&maxDiff<.09&&abs(amount-lastAmount)<.06
     if(quiet||stepped){
       const stress=faceStress?.array
       const dampStress=!!(stress&&p.simulated&&amount>.001)
       for(let h=0,o=0;h<tLen;h++,o+=3){
         const j=tJ[h]
         pos[j]+=cachedDPos[o];pos[j+1]+=cachedDPos[o+1];pos[j+2]+=cachedDPos[o+2]
         nrm[j]+=cachedDNorm[o];nrm[j+1]+=cachedDNorm[o+1];nrm[j+2]+=cachedDNorm[o+2]
         if(dampStress){
           const si=tJ[h],t=1-.342*amount*tMask[h]
           stress[si]*=t;stress[si+1]*=t;stress[si+2]*=t
         }
       }
       if(face.geometry.attributes.facePad!==smooth)face.geometry.setAttribute('facePad',smooth)
       position.needsUpdate=true;normal.needsUpdate=true
       if(dampStress)faceStress.needsUpdate=true
       p.malar=amount
       return
     }
   }
   solveFrame=0
   grid.fill(0)
   const actP=[],actPW=[]
   for(let i=0;i<P.length;i++){const w=weights[i];if(w){actP.push(P[i]);actPW.push(w)}}
   const nActP=actP.length
   const invSide=1/side,invNegScale=-1/scale
   const used=amount?full:quiet
   for(let q=0;q<used.length;q++){
     const h=used[q]
     const j=nJ[h],k=nK[h]
     let x=pos[j]-rest[j],y=pos[j+1]-rest[j+1],z=pos[j+2]-rest[j+2]
     for(let i=0;i<nActP;i++){
       const w=actPW[i],m=actP[i]
       x+=w*m[j];y+=w*m[j+1];z+=w*m[j+2]
     }
     xyz[k]=rest[j]+x;xyz[k+1]=rest[j+1]+y;xyz[k+2]=rest[j+2]+z
     if(!amount)continue
     x*=invSide;y*=invNegScale;z*=invSide
     dis[k]=x;dis[k+1]=y;dis[k+2]=z
     const w=nW[h]
     if(w===0)continue
     const c=nCell[h],c2=c+stride
     const ws=w*nS[h],wt=w*nT[h],wr=w*nR[h],wf=w*nF[h]
     grid[c]+=ws*x;grid[c+1]+=ws*y;grid[c+2]+=ws*z;grid[c+3]+=ws
     grid[c+4]+=wt*x;grid[c+5]+=wt*y;grid[c+6]+=wt*z;grid[c+7]+=wt
     grid[c2]+=wr*x;grid[c2+1]+=wr*y;grid[c2+2]+=wr*z;grid[c2+3]+=wr
     grid[c2+4]+=wf*x;grid[c2+5]+=wf*y;grid[c2+6]+=wf*z;grid[c2+7]+=wf
   }
   if(amount){blur(grid,tmp,1);blur(tmp,grid,W)}
   const influence=settings.share??.919
   const bulk=settings.bulk??.434
   const lift=settings.lift??.249
   const clarity=settings.normal??.92
   const stress=faceStress?.array
   const core=sculpt*(settings.mid??1.7)*(.688+.312*amount)
   const arch=sculpt*(settings.arch??.64)
   const hollow=sculpt*(settings.cut??2.45)*(.741+.259*amount)
   const back=sculpt*(settings.back??1.33)
   const chin=sculpt*(settings.chin??2.59)*(.89+.31*jaw)
   const round=sculpt*(settings.roll??.88)*(.62+.38*amount)
   const length=sculpt*(settings.shorten??1.34)
   const doStress=!!(stress&&p.simulated)
   for(let h=0,o=0;h<tLen;h++,o+=3){
     const j=tJ[h],k=tK[h],w=amount*tMask[h]
     let dx=0,dy=0,dz=0
     if(w){
       const c=tCell[h],c2=c+stride,s0=tS[h],t0=tT[h],r0=tR[h],f0=tF[h]
       const d=1/max(E,s0*grid[c+3]+t0*grid[c+7]+r0*grid[c2+3]+f0*grid[c2+7])
       const x=(s0*grid[c]+t0*grid[c+4]+r0*grid[c2]+f0*grid[c2+4])*d
       const y=(s0*grid[c+1]+t0*grid[c+5]+r0*grid[c2+1]+f0*grid[c2+5])*d
       const z=(s0*grid[c+2]+t0*grid[c+6]+r0*grid[c2+2]+f0*grid[c2+6])*d
       const pad=tPadSqrt[h],mobile=tMobile[h]
       const liftLimit=ease(-y,1.15,5.28)
       const volume=ease(z,.41,2.87)*max(z,0)*bulk*pad
       const ride=ease(-y,1.51,4.8)*mobile
       dx=w*(influence*(x-dis[k])+tSign[h]*(.293*volume+.276*ride))
       dy=w*(influence*(y-dis[k+1])-lift*pad*liftLimit*y+.179*ride)
       dz=w*(influence*(z-dis[k+2])-volume+.276*ride)
     }
     if(sculpt){
       const release=tCore[h]*core,crest=tArch[h]*arch,soft=tConcave[h]*hollow
       const jawB=tAngle[h]*back,ledge=tPlane[h]*back
       dx+=tSign[h]*(-.211*release+.54*crest-.794*soft+.837*jawB+.618*ledge)
       dy+=.123*release-.293*crest+.323*jawB+.32*ledge-tTip[h]*length
       dz+=-release-round*tLedge[h]+.63*crest-.813*soft+.276*jawB+.636*ledge+tChin[h]*chin
     }
     const px=dx*side,py=-dy*scale,pz=dz*side
     cachedDPos[o]=px;cachedDPos[o+1]=py;cachedDPos[o+2]=pz
     pos[j]+=px;pos[j+1]+=py;pos[j+2]+=pz
     xyz[k]+=px;xyz[k+1]+=py;xyz[k+2]+=pz
     if(doStress&&w){
       const si=tJ[h],t=1-.342*w
       stress[si]*=t;stress[si+1]*=t;stress[si+2]*=t
     }
   }
   // Transport each authored normal by the rotation from its rest fan
   // to its new area-weighted fan. Remove the native relative normal
   // morph exactly once, since Three.js adds it back in the vertex stage.
   faces(xyz,fan,atPose)
   if(settings.filter!==0)filter(settings)
   const actN=[],actNW=[]
   if(N)for(let i=0;i<N.length;i++){const v=weights[i];if(v){actN.push(N[i]);actNW.push(v)}}
   const nActN=actN.length
   const scClarity=min(1,sculpt)*clarity,amClarity=amount*clarity
   for(let h=0,o=0;h<tLen;h++,o+=3){
     const k=tK[h],j=tJ[h]
     const w=clamp(max(tMask[h]*amClarity,tContour[h]*scClarity))
     if(!w){cachedDNorm[o]=cachedDNorm[o+1]=cachedDNorm[o+2]=0;continue}
     const a=atRest[k],b=atRest[k+1],c=atRest[k+2]
     const px0=atPose[k],py0=atPose[k+1],pz0=atPose[k+2]
     const len=sqrt(px0*px0+py0*py0+pz0*pz0)
     if(len<E){cachedDNorm[o]=cachedDNorm[o+1]=cachedDNorm[o+2]=0;continue}
     const invLen=1/len
     const x=px0*invLen,y=py0*invLen,z=pz0*invLen
     const d=1+a*x+b*y+c*z
     if(d<.035){cachedDNorm[o]=cachedDNorm[o+1]=cachedDNorm[o+2]=0;continue}
     const invD=1/d
     const f=b*z-c*y,g0=c*x-a*z,h0=a*y-b*x
     const nx=baseNormal[j],ny=baseNormal[j+1],nz=baseNormal[j+2]
     const X=g0*nz-h0*ny,Y=h0*nx-f*nz,Z=f*ny-g0*nx
     let tx=nx+X+(g0*Z-h0*Y)*invD,ty=ny+Y+(h0*X-f*Z)*invD,tz=nz+Z+(f*Y-g0*X)*invD
     for(let i=0;i<nActN;i++){
       const A=actN[i],v=actNW[i]
       tx-=A[j]*v;ty-=A[j+1]*v;tz-=A[j+2]*v
     }
     const dnx=(tx-nrm[j])*w,dny=(ty-nrm[j+1])*w,dnz=(tz-nrm[j+2])*w
     cachedDNorm[o]=dnx;cachedDNorm[o+1]=dny;cachedDNorm[o+2]=dnz
     nrm[j]+=dnx;nrm[j+1]+=dny;nrm[j+2]+=dnz
   }
   hasCache=true;lastAmount=amount;lastJaw=jaw;lastSculpt=sculpt
   for(let i=0;i<P.length;i++)lastWeights[i]=weights[i]||0
   position.needsUpdate=true;normal.needsUpdate=true
   if(doStress)faceStress.needsUpdate=true
   p.malar=amount
 }
}

export function malar(face,include){
 const guide=face.geometry.attributes.normal
 let solve
 function apply(p,settings){
   if(settings===false)return
   solve??=finishSteps(prepare(face,guide,include))
   solve(p,settings)
 }
 // Build the stencil between loading paints. The first simulated pose
 // should only have to solve it, including when the opening is skipped.
 apply.prepare=async()=>{solve??=await buildSteps(prepare(face,guide,include))}
 return apply
}

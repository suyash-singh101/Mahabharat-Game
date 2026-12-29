// Transform a fixed budget of Lagrangian parcels into a moving volume in
// the chord frame of one vehicle. Parcels have no dependency on render
// cadence. Old material remains in the air when the emitter turns away.
import * as T from 'three'
import {duration} from './wheelwind.mjs'
const {sin,cos,exp,sqrt,max,min,round,PI}=Math
const {smoothstep}=T.MathUtils
const nx=80,ny=26,nz=240
const dx=.119,dy=.101,dz=.131
const cells=nx*ny*nz
const spin=1<<15,mask=spin-1
const vx=new Float32Array(spin),vy=vx.slice(),vz=vx.slice(),weight=vx.slice(),mix=vx.slice()
let seed=1570127
const noise=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
for(let i=0;i<spin;i++){
   const angle=2*PI*noise(),length=.281+1.298*noise()
   vx[i]=length*sin(angle)
   vz[i]=length*cos(angle)
   vy[i]=(.079+noise()**1.5)*(.845+noise()*.405)
   mix[i]=noise()
   weight[i]=.552+noise()*.897
}
const V=()=>new T.Vector3()
export function winnow(){
  const field=new Float32Array(cells)
  const bytes=new Uint8Array(cells),occupied=new Uint32Array(cells)
  let count=0,revision=-1,lastDrawTime=-1e9
  const density=new T.Data3DTexture(bytes,nx,ny,nz)
  density.format=T.RedFormat
  density.minFilter=density.magFilter=T.LinearFilter
  density.name='Cart wheels • loose soil'
  const origin=V(),metric=V(),axis=V(),transverse=V(),up=V().set(0,1,0),basis=new T.Matrix4()
  const matrix=new T.Matrix4(),inverse=new T.Matrix4()
  let positive=0,peak=0,dropped=0
  const nxny=nx*ny,nxMax=nx-2,nyMax=ny-2,nzMax=nz-2
  const halfNx=.5*(nx-1),halfNy=.5*(ny-1),halfNz=.5*(nz-1)
  function deposit(x,y,z,w){
     if(x<1||y<1||z<1||x>=nxMax||y>=nyMax||z>=nzMax){dropped++;return}
     const a=x|0,b=y|0,c=z|0
     x-=a;y-=b;z-=c
     const k=(c*ny+b)*nx+a,s=k+nxny
     const l=(1-x)*w,r=w-l
     const p=(1-y)*(1-z),q=y*(1-z),u=(1-y)*z,v=y*z
     let ww,idx
     ww=l*p;if(ww>1.e-12){if(!field[k])occupied[count++]=k;field[k]+=ww}
     idx=k+1;ww=r*p;if(ww>1.e-12){if(!field[idx])occupied[count++]=idx;field[idx]+=ww}
     idx=k+nx;ww=l*q;if(ww>1.e-12){if(!field[idx])occupied[count++]=idx;field[idx]+=ww}
     idx=k+nx+1;ww=r*q;if(ww>1.e-12){if(!field[idx])occupied[count++]=idx;field[idx]+=ww}
     ww=l*u;if(ww>1.e-12){if(!field[s])occupied[count++]=s;field[s]+=ww}
     idx=s+1;ww=r*u;if(ww>1.e-12){if(!field[idx])occupied[count++]=idx;field[idx]+=ww}
     idx=s+nx;ww=l*v;if(ww>1.e-12){if(!field[idx])occupied[count++]=idx;field[idx]+=ww}
     idx=s+nx+1;ww=r*v;if(ww>1.e-12){if(!field[idx])occupied[count++]=idx;field[idx]+=ww}
  }
  const draw=(h,wake)=>{
     if(revision===wake.revision)return
     if(count>0&&wake.time>lastDrawTime&&wake.time-lastDrawTime<.031)return
     revision=wake.revision
     lastDrawTime=wake.time
     for(let i=0;i<count;i++){
       const k=occupied[i]
       field[k]=bytes[k]=0
     }
     count=0;positive=0;peak=0;dropped=0
     const pulses=h.pulses
     // The volume follows the trail, not the camera. Following the long
     // chord instead of the axle keeps the inside of a corner in frame.
     const first=pulses[0]
     if(!first)return
     let x=0,z=0,y=0,sx=0,sz=0,weighting=0
     for(const p of pulses){
       const w=p.foot?.19:1.
       x+=p.x*w;z+=p.z*w;y+=p.y*w
       sx+=p.u*w;sz+=p.v*w
       weighting+=w
     }
     axis.set(sx,0,sz).normalize()
     transverse.crossVectors(up,axis)
     // The road can lose several metres of elevation over one second.
     // Regress a plane through all contacts, then shear the volume along
     // it. The affine transform is inverted in the fragment shader.
     x/=weighting;y/=weighting;z/=weighting
     let xx=.23,zz=.23,xz=0,xy=0,zy=0
     for(const p of pulses){
       const f=p.x-x,g=p.z-z,h=p.y-y
       xx+=f*f;zz+=g*g;xz+=f*g;xy+=f*h;zy+=g*h
     }
     const det=xx*zz-xz*xz
     const gradeX=(xy*zz-zy*xz)/det,gradeZ=(zy*xx-xy*xz)/det
     let x0=0,x1=0,y0=0,y1=0,z0=0,z1=0
     for(const e of pulses){
       const a=e.x-x,b=e.z-z,c=e.y-y-a*gradeX-b*gradeZ,t=wake.time-e.start
       const h=a*axis.z-b*axis.x,k=a*axis.x+b*axis.z
       const wind=1.536*t*t/(t+.76),wd=1.23+1.373*t
       x0=min(x0,h-wd-wind*axis.z);x1=max(x1,h+wd-wind*axis.z)
       y0=min(y0,c-.324-.319*t);y1=max(y1,c+1.726+.386*t)
       z0=min(z0,k-wd-wind*axis.x);z1=max(z1,k+wd+1.376-wind*axis.x)
     }
     const X=max(dx,(x1-x0)/(nx-5)),Y=max(dy,(y1-y0)/(ny-5)),Z=max(dz,(z1-z0)/(nz-5))
     const snap=(lo,hi,step)=>round(.5*(lo+hi)/step)*step
     origin.set(x,0,z)
     const side=origin.dot(transverse),along=origin.dot(axis)
     origin.addScaledVector(axis,snap(along+z0,along+z1,Z)-along)
     origin.addScaledVector(transverse,snap(side+x0,side+x1,X)-side)
     origin.y=y+gradeX*(origin.x-x)+gradeZ*(origin.z-z)+.5*(y0+y1)
     transverse.y=transverse.x*gradeX+transverse.z*gradeZ
     axis.y=axis.x*gradeX+axis.z*gradeZ
     basis.makeBasis(transverse,up,axis)
     const extent=metric.set(nx*X,ny*Y,nz*Z)
     matrix.copy(basis).scale(extent).setPosition(origin)
     const dx0=X,dy0=Y,dz0=Z
     const invDx0=1/dx0,invDy0=1/dy0,invDz0=1/dz0
     const axX=axis.x,axZ=axis.z
     inverse.copy(matrix).invert()
     let parcels=0
     for(const e of pulses){
       const t=wake.time-e.start
       if(t<=0||t>=duration||e.mass<.002)continue
       const n=e.foot?112:48
       const grains=1/(n*dx0*dy0*dz0)
       const fade=(1-smoothstep(t,.82,duration))*exp(-1.218*t)
       const amount=e.mass*grains*.0218*fade*(.536+.464*smoothstep(t,.0,.122))
       const burst=1-exp(-t*6.321),suspension=1-exp(-t*1.233)
       const angle=t*4.62+e.roll
       const rollX=cos(angle),rollZ=sin(angle)
       const step=.066+.241*burst+.573*t
       const lift=(1.453*suspension+.249*burst)*(.77+.233*e.spread)
       const fall=.426*t*t
       const id=e.id*191
       // The spinning rim and the air drawn behind the cart shear in
       // opposite directions. Fine grains follow the wake for longer.
       const run=e.speed*(.133*suspension-.023*burst)
       const side=e.shear*(.316*burst+.592*t)
       const ox=e.x-origin.x+e.u*run+e.v*side,oz=e.z-origin.z+e.v*run-e.u*side
       const oy=e.y-origin.y+.023
       const release=1.823*(t-suspension/1.233)
       const rearScale=burst*(e.foot?1.38:.792)
       for(let j=0;j<n;j++){
          const i=(id+j)&mask,grain=mix[i]
          const rise=vy[i]*lift
          const h0=rise-fall*grain
          const cloud=step*(.372+.73*vy[i])
          const ax=cloud*(vx[i]*rollX+vz[i]*rollZ)
          const az=cloud*(vz[i]*rollX-vx[i]*rollZ)
          const drift=release*(.333+.914*rise)
          const rear=rearScale*(grain-.5)
          const px=ox+ax+e.u*rear-drift
          const pz=oz+az+e.v*rear+.152*drift
          const py=oy+max(0,h0+az*.135)
          const d=amount*weight[i]*(1-smoothstep(-h0,.0,.222))
          if(d<.00001)continue
          deposit((px*axZ-pz*axX)*invDx0+halfNx,(py-gradeX*px-gradeZ*pz)*invDy0+halfNy,
             (px*axX+pz*axZ)*invDz0+halfNz,d)
          parcels++
       }
     }
     for(let i=0;i<count;i++){
        const k=occupied[i],rho=field[k]
        // Square-root companding stores the translucent fringe as well
        // as the optically thick material against the contact surface.
        bytes[k]=min(255,.5+sqrt(6502.5*rho))
        positive+=rho;peak=max(peak,rho)
     }
     h.stats={parcels,dropped,occupied:count,peak,mass:positive*dx0*dy0*dz0}
     density.needsUpdate=true
  }
  return {draw,origin,matrix,inverse,density,get count(){return count}}
}

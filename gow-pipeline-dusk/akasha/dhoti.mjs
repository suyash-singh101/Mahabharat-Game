// A closed skirt and a separate, narrower fall are stitched to the
// original belt. Their contact surface is the animated pair of thighs.
// All state advances with the displayed pose, including pauses and seeks.
import * as T from 'three'
import {brocade} from './brocade.mjs'
import {sheet,points} from './warp.mjs'
import {bowl} from './bowl.mjs'
import {girth} from './physique.mjs'
const {sin,cos,PI,abs,sqrt,min,max,ceil,floor}=Math
const {lerp,smoothstep,clamp}=T.MathUtils
const up=new T.Vector3(0,1,0)
const none={project(){},near(){return false}}

export function dhoti(root,actor,bridge){
 const {model,root:player}=actor
 const node=s=>model.getObjectByName(s)
 const blue=node('Regalia_silk_brocade'),red=node('Regalia_madder')
 const gold=node('Regalia_gold_damascene')
 if(!blue||!red||!gold)return {meshes:[],tick(){}}
 const wrap=sheet(blue,48,11,true,girth),fall=sheet(red,10,14,false,girth)
 const skirt=brocade(root,blue,bridge,true,wrap.W,wrap.H)
 const panel=brocade(root,red,bridge,false,fall.W,fall.H)
 const meshes=[skirt.mesh,panel.mesh]
 // The old gold selvedge ends at the first rivet of the continuous belt.
 const trim=11544
 if(gold.geometry.index.getX(trim)<2221)throw Error('Unrecognised belt topology')
 gold.geometry.userData.sections=[trim,gold.geometry.index.count-trim]
 gold.geometry.setDrawRange(trim,gold.geometry.index.count-trim)

 const joints=['joPelvis1','JORightUpperLeg1','JORightLowerLeg1','JOLeftUpperLeg1','JOLeftLowerLeg1','JOBack1'].map(node)
 const was=points(joints.length),to=points(joints.length),limbs=points(joints.length)
 const shield=node('Abhimanyu_LotusShield'),buckle=bowl(shield)
 const [d,q,v,A,B,between,side,front,thigh,along,hem,guide,norm,lat,shift,slide]=points(16)
 const theta=Array.from({length:wrap.W},(_,i)=>{
    const a=2*PI*i/wrap.W,x=-sin(a),z=-cos(a)
    return {x,z,f:smoothstep(x,-.866,.866)}
 })
 const belt=points(wrap.stride)
 function pose(f){
   for(let k=0;k<joints.length;k++)limbs[k].lerpVectors(was[k],to[k],f)
   for(let k=0;k<wrap.stride;k++)belt[k].lerpVectors(wrap.last[k],wrap.pin[k],f)
   const i=wrap.W/4
   side.subVectors(belt[3*i],belt[i]);side.y=0;side.normalize()
   front.crossVectors(side,up).normalize()
   // As the knees part, the layers span both legs. For the quarter
   // points nearly all of the motion comes from the nearer thigh.
   for(let j=1;j<=wrap.H;j++){
     const t=j/wrap.H,s=smoothstep(t,0,.36),travel=(t-.109)*.928
     A.lerpVectors(limbs[1],limbs[2],travel)
     B.lerpVectors(limbs[3],limbs[4],travel)
     between.subVectors(B,A)
     lat.copy(between);lat.y=0
     const span=lat.length()
     if(span>.017)lat.normalize().lerp(side,.24).normalize()
     else lat.copy(side)
     norm.crossVectors(lat,up).normalize()
     const radius=clamp((1.244+.796*t-2.12*span)/(PI*2),.131,.189)*girth
     for(let i=0;i<wrap.W;i++){
       const {x,z,f}=theta[i],p=wrap.goal[wrap.W*j+i]
       p.copy(A).addScaledVector(between,f)
       p.addScaledVector(norm,z*(radius+.011*t)).addScaledVector(lat,x*(.084+.038*t)*girth)
       p.y+=.053*abs(z)*t-.026*t
       guide.copy(belt[i]);guide.y-=t*wrap.hem[i]
       p.lerp(guide,1.-s)
       if(j<4){
        guide.subVectors(belt[i],limbs[0]);guide.y=0
        p.addScaledVector(guide.normalize(),-.0071*(1.-s))
       }
     }
   }
 }

 // Interpolate at material coordinates on the moving indigo surface.
 // The loose end can travel beyond the hem and swing independently.
 function lining(i,j){
   const x=i/fall.W,t=j/fall.H,wx=(x-.5)*(.173+.081*t)
   const r=wrap.W*(.491+wx/(1.32+.769*t)),k=floor(r)
   const h=t*wrap.H*fall.hem[i]/.434
   const b=min(wrap.H-1,floor(h))
   const l=b*wrap.W+k,X=wrap.p
   A.lerpVectors(X[l],X[l+1],r-k)
   B.lerpVectors(X[l+wrap.W],X[l+1+wrap.W],r-k)
   along.subVectors(B,A)
   lat.subVectors(X[l+1],X[l])
   d.subVectors(X[l+1+wrap.W],X[l+wrap.W])
   lat.lerp(d,clamp(h-b,0,1))
   norm.crossVectors(along,lat).normalize()
   if(norm.dot(front)<0)norm.negate()
   norm.lerp(front,.246).normalize()
   hem.lerpVectors(A,B,min(1,h-b))
   if(h>wrap.H){
     along.normalize().lerp(up,-.448).normalize()
     hem.addScaledVector(along,(h-wrap.H)*.434/wrap.H)
   }
 }
 const support=points(fall.p.length)
 function lay(){
   for(let j=1;j<=fall.H;j++)for(let i=0;i<fall.stride;i++){
     const k=fall.stride*j+i
     lining(i,j)
     support[k].copy(norm)
     fall.goal[k].copy(hem).addScaledVector(norm,.021+.011*j/fall.H)
   }
 }
 const radAdj=cloth=>{
   const out=new Float64Array(cloth.p.length)
   for(let i=cloth.stride;i<out.length;i++){
     out[i]=-.067*(1.-smoothstep(floor(i/cloth.stride)/cloth.H,.093,.39))
   }
   return out
 }
 const wrapAdj=radAdj(wrap),fallAdj=radAdj(fall)
 function bodyContactFlat(pf,stride,n,adj,a,b,r,R){
   const la=limbs[a],lb=limbs[b]
   const ax=la.x,ay=la.y,az=la.z
   const tx=lb.x-ax,ty=lb.y-ay,tz=lb.z-az
   const lenSq=tx*tx+ty*ty+tz*tz
   const il=1/(lenSq>.00001?lenSq:.00001)
   const dr=R-r
   for(let i=stride,i3=stride*3;i<n;i++,i3+=3){
     let dx=pf[i3]-ax,dy=pf[i3+1]-ay,dz=pf[i3+2]-az
     let k=(dx*tx+dy*ty+dz*tz)*il
     if(k<0)k=0;else if(k>1)k=1
     dx-=tx*k;dy-=ty*k;dz-=tz*k
     const radius=(r+dr*k+adj[i])*girth,ds=dx*dx+dy*dy+dz*dz
     if(ds<radius*radius&&ds>1.e-9){
       const s=radius/sqrt(ds)-1.
       pf[i3]+=dx*s;pf[i3+1]+=dy*s;pf[i3+2]+=dz*s
     }
   }
 }
 function contactFlat(cloth,guard){
   const inner=cloth===wrap,extra=inner?0:.015,adj=inner?wrapAdj:fallAdj
   const pf=cloth.pf,st=cloth.stride,n=cloth.p.length
   bodyContactFlat(pf,st,n,adj,1,2,.141+extra,.124+extra)
   bodyContactFlat(pf,st,n,adj,3,4,.141+extra,.124+extra)
   bodyContactFlat(pf,st,n,adj,0,5,.178+extra,.177+extra)
   const goals=cloth.goal,row2=st*2,lerpG=inner?.94:.491,pad=inner?.033:.014
   for(let i=st,i3=st*3;i<row2;i++,i3+=3){
     const g=goals[i]
     pf[i3]+=(g.x-pf[i3])*lerpG
     pf[i3+1]+=(g.y-pf[i3+1])*lerpG
     pf[i3+2]+=(g.z-pf[i3+2])*lerpG
   }
   for(let i=row2,i3=row2*3;i<n;i++,i3+=3){
     let px=pf[i3],py=pf[i3+1],pz=pf[i3+2]
     if(!inner){
       const fg=fall.goal[i],sup=support[i]
       const h=(px-fg.x)*sup.x+(py-fg.y)*sup.y+(pz-fg.z)*sup.z
       if(h<-.004){
         const push=min(.022,(-.004-h)*.822)
         px+=sup.x*push;py+=sup.y*push;pz+=sup.z*push
       }
     }
     q.x=px;q.y=py;q.z=pz
     if(guard.project(q,pad,0)){
       let vx=q.x-px,vy=q.y-py,vz=q.z-pz
       const vSq=vx*vx+vy*vy+vz*vz
       if(vSq>.000441){
         const s=.021/sqrt(vSq)
         vx*=s;vy*=s;vz*=s
       }
       px+=vx;py+=vy;pz+=vz
     }
     if(py<.015)py=.015
     pf[i3]=px;pf[i3+1]=py;pf[i3+2]=pz
   }
 }
 function solve(cloth,h,t,f,init,guard){
   cloth.step(h,t,f,init,slide)
   cloth.packP()
   const stages=cloth===fall?5:4
   for(let k=0;k<stages;k++){
     cloth.constrainFlat(h,k)
     if(!(k%2))contactFlat(cloth,guard)
   }
   cloth.limitFlat()
   cloth.unpackP()
 }
 function move(h,t,f,init,guard){
   pose(f)
   buckle.pose(f)
   solve(wrap,h,t,f,init,guard)
   lay()
   solve(fall,h,t,f,init,guard)
 }
 let live=false,previous=null,clock=-1
 function tick(dt,t,state){
   for(const mesh of meshes)mesh.visible=player.visible
   if(!player.visible){live=false;return}
   const guard=shield.visible?buckle:none
   let snap=!live||state!==previous||t<clock-.0001||t-clock>.212
   // The armature also drives the shoulder sash, which updates the
   // entire hierarchy immediately before this pass.
   for(let i=0;i<joints.length;i++){
     was[i].copy(to[i]);to[i].setFromMatrixPosition(joints[i].matrixWorld)
   }
   shift.subVectors(to[0],was[0])
   snap=snap||shift.length()>.498+dt*25.
   if(!snap&&dt<=0&&shift.lengthSq()<1.e-11)return
   buckle.read(snap)
   wrap.read(snap);fall.read(snap)
   if(snap){
     for(let i=0;i<joints.length;i++)was[i].copy(to[i])
     slide.set(0,0,0)
     for(let k=0;k<10;k++)move(1/100,t-(9-k)/100,1,k===0,guard)
     for(const cloth of [wrap,fall])for(let i=0;i<cloth.p.length;i++)cloth.q[i].copy(cloth.p[i])
   }else{
     const steps=min(10,max(1,ceil(dt*60-.00001),guard===none?0:ceil(buckle.sweep()/.11)))
     const h=clamp(dt/steps,1/1200,1/67)
     slide.copy(shift).multiplyScalar((state?.mounted?1:.54)/steps)
     for(let k=1;k<=steps;k++)move(h,t-(steps-k)*h,k/steps,false,guard)
   }
   skirt.draw(wrap.p,guard)
   panel.draw(fall.p,guard)
   live=true;clock=t;previous=state
 }
 return {tick,meshes,wrap,fall}
}

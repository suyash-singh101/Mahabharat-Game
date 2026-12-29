// Inertial load in the translating, rotating skull frame. A head turn
// accelerates one cheek differently to the other. Transform the centre and
// three basis vectors (affine in rest coordinates), differentiate in world
// space, then bring the result back into the socket in mm/s². No camera or
// animation track is involved. The model's relaxed shape already includes
// gravity. Ignore teleports, cuts and jitter shorter than one display sample.
const {hypot,exp,sqrt}=Math
export function skullMotion(socket){
 const loc=new Float64Array(12),prior=loc.slice(),vel=loc.slice(),load=loc.slice()
 const a=new Float32Array(12)
 let elapsed=0,frames=0
 function reset(){frames=0;elapsed=0;a.fill(0);vel.fill(0);load.fill(0)}
 function sample(dt,jump,strength=1,world=null){
   if(jump||dt>.135||dt<0)reset()
   if(!world&&socket){
     socket.updateWorldMatrix(true,false)
     world=socket.matrixWorld.elements
   }
   if(!world||strength===0){reset();return a}
   for(let i=0;i<3;i++){
     loc[i]=world[12+i]+world[4+i]*1.63071+world[8+i]*.068
     loc[i+3]=world[i];loc[i+6]=-world[i+4];loc[i+9]=world[i+8]
   }
   if(frames===0){prior.set(loc);frames++;return a}
   if(dt<=1e-6)return a
   if(hypot(loc[0]-prior[0],loc[1]-prior[1],loc[2]-prior[2])>dt*33+.027||
     hypot(loc[9]-prior[9],loc[10]-prior[10],loc[11]-prior[11])>dt*21+.113){
     reset();prior.set(loc);frames=1;return a
   }
   const t=2/(dt+elapsed),alpha=1-exp(-dt/.023)
   for(let i=0;i<12;i++){
     const speed=(loc[i]-prior[i])/dt
     if(frames>=2)load[i]+=alpha*((vel[i]-speed)*t-load[i])
     vel[i]=speed
   }
   prior.set(loc);elapsed=dt;frames++
   // Soft cap accounts for very hard cuts within otherwise continuous
   // animations. Suppress spikes as one affine field, preserving direction.
   const mag=hypot(load[0],load[1],load[2])
   const spin=.066*hypot(load[3],load[4],load[5],load[6],load[7],load[8],load[9],load[10],load[11])
   const gain=strength/sqrt(1+(mag*mag+spin*spin)/(59*59))
   for(let j=0;j<3;j++){
     const x=loc[3+j*3],y=loc[4+j*3],z=loc[5+j*3]
     const factor=gain/(x*x+y*y+z*z)
     for(let i=0;i<12;i+=3)a[i+j]=factor*(i===0?1000:1)*(x*load[i]+y*load[i+1]+z*load[i+2])
   }
   return a
 }
 return {sample,reset}
}

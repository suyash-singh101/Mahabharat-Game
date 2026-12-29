// Distance from the upper waterline measured ALONG the folded lid, in mm.
// At the supratarsal fold two quite different points can have the same
// height and depth. Height masks give them the wrong order when unfolding.
// Bind once. The source is a continuous intersection with the same ring
// used for highlights/occlusion, not the nearest row of vertices in a UV map.
const {abs,min,max,sqrt}=Math
const length2=(v,w)=>(v.x-w.x)**2+(v.y-w.y)**2+(v.z-w.z)**2

export function chart(rows,I){
 const n=rows.length,d=new Float64Array(n).fill(32)
 const r=Float64Array.from(rows,q=>Math.sqrt((q.z-63.85)**2+q.x*q.x+q.y*q.y)-16.74)
 const m=new Float64Array(I.length*5)
 function side(i,j,k,o){
   const a=rows[i],b=rows[j],c=rows[k]
   const ab2=length2(a,b),ac2=length2(a,c),bc=sqrt(length2(b,c))
   const f=(ab2-ac2+bc*bc)/max(1e-12,2*bc)
   m[o]=sqrt(ab2);m[o+1]=sqrt(ac2);m[o+2]=bc
   m[o+3]=f;m[o+4]=sqrt(max(0,ab2-f*f))
   if(r[i]*r[j]>0||a.b<.16||b.b<.16||a.y< -7.25||abs(a.x)>14.5)return
   const u=r[i]/(r[i]-r[j])
   if(u>=0&&u<=1){
     d[i]=min(d[i],u*m[o])
     d[j]=min(d[j],(1-u)*m[o])
   }
 }
 for(let t=0;t<I.length;t+=3){
   const i=I[t]/3,j=I[t+1]/3,k=I[t+2]/3
   side(i,j,k,t*5);side(j,k,i,t*5+5);side(k,i,j,t*5+10)
 }
 // Piecewise-linear Eikonal update across the opposite edge. Fall back
 // to either endpoint if the perpendicular foot is outside the triangle.
 function relax(i,j,k,o){
   const a=d[j],b=d[k],c=d[i]
   if(c<=min(a,b))return
   let v=min(a+m[o],b+m[o+1])
   const l=m[o+2],s=(b-a)/l
   if(abs(s)<1){
     const h=m[o+4],f=m[o+3],q=sqrt(1-s*s),u=f-h*s/q
     if(u>=0&&u<=l)v=min(v,a+s*f+q*h)
   }
   if(v<c)d[i]=v
 }
 for(let pass=0;pass<16;pass++){
   const step=pass%2?-3:3
   for(let t=step<0?I.length-3:0;t>=0&&t<I.length;t+=step){
     const i=I[t]/3,j=I[t+1]/3,k=I[t+2]/3
     relax(i,j,k,t*5);relax(j,k,i,t*5+5);relax(k,i,j,t*5+10)
   }
 }
 for(let i=0;i<n;i++){
   rows[i].radial=r[i]
   rows[i].arc=r[i]<0?-d[i]:d[i]
 }
}


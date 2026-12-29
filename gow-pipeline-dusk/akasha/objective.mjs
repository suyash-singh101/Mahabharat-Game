// First-order approximation for secondary images through a fast prime.
// z increases towards the sensor. Positions and curvatures are in mm.
// Matrix transport after Lee and Eisemann, Practical real-time lens flare.
// Estimates barrel clipping from the tightest aperture on a given route.
const {abs,min,max}=Math
// Radius, gap to next face, index and clear radius. Air gaps are 1.
// Cemented doublets straddle a nine-leaf stop. The four final numbers
// approximate relative red, green, blue and total coating reflectance.
const faces=[
 [28.3,5.22,1.69,17.2, .68,.96,.92,.95],
 [91, .6,1,16.87, .72,.74,1.22,.61],
 [22.3,5.8,1.616,14.9, 1.13,.64,.47,.91],
 [-125,1.65,1.73,13.42,.66,.82,.94,.51],
 [20.23,6.4,1,11.37, .91,.86,.42,1.03],
 [0,5.3,1,7.14],
 [-22,1.67,1.73,11.8, .58,.91,.97,1.14],
 [76.3,5.24,1.609,13.2,.82,.84,.91,.67],
 [-19.1,.31,1,14.07, .90,.62,.43,.89],
 [136,3.34,1.66,14.5, .44,.94,1.19,.73],
 [-31,0,1,14.72, .71,.89,1.12,.62]
]
const front=faces.map((_,k)=>k?faces[k-1][2]:1)
function transfer(late=-1,early=-1){
 let x=1,p=0,y=0,q=1,k=0,dir=1,turns=0
 const planes=[]
 while(k<faces.length){
  const [r,g,eta,clear]=faces[k]
  planes.push({x,y,clear,stop:!r})
  if(r){
   const reflect=turns===0&&k===late||turns===1&&k===early
   const rel=reflect?-1:dir>0?front[k]/eta:eta/front[k]
   p=rel*p+(rel-1)*x/r
   q=rel*q+(rel-1)*y/r
   if(reflect){dir*=-1;turns++}
  }
  const z=dir>0?g:-faces[k-1][1]
  x+=z*p;y+=z*q;k+=dir
 }
 return {x,y,p,q,planes}
}
const prime=transfer()
const backFocus=-prime.x/prime.p
const focal=prime.y+prime.q*backFocus
const stop=prime.planes.find(e=>e.stop)
const pupil=stop.clear/abs(stop.x)
// Each reflection pair has its own image of the stop. Choose it as the
// ray parameter so the individual aperture leaves remain visible.
function reflect(late,early){
 const {x,y,p,q,planes}=transfer(late,early)
 const aperture=planes.filter(s=>s.stop).sort((a,b)=>abs(b.x)-abs(a.x))[0]
 const ax=aperture.clear/aperture.x,ay=-aperture.y/aperture.x
 const a=x+p*backFocus,b=y+q*backFocus
 const radius=a*ax/focal,offset=(b+a*ay)/focal
 const bounds=planes.map(t=>({size:ax*t.x/t.clear,shift:(t.y+t.x*ay)/t.clear}))
 // Approximate normal-incidence Fresnel reflection with relative coating
 // tints. Energy is spread over the actual projected pupil area.
 let energy=(ax/pupil)**2,colour=[1,1,1]
 for(const index of [late,early]){
  const f=faces[index],eta=front[index]/f[2]
  energy*=((eta-1)/(eta+1))**2*f[7]
  colour=colour.map((v,i)=>v*f[i+4])
 }
 return {late,early,radius,offset,bounds,colour,energy}
}
export const ghosts=[]
for(let i=1;i<faces.length;i++){
 for(let j=0;j<i;j++)if(faces[i][0]&&faces[j][0])ghosts.push(reflect(i,j))
}
export const prescription={focal,pupil,backFocus}


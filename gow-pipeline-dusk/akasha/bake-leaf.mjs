// An unfolded lamina. The first two channels hold the local normal, B is
// a pigment and thickness field, A is oxidation. The scale of the normal
// is chosen for a 13 cm leaf. All coordinates are fractions of the blade.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const {floor,sqrt,sin,cos,exp,min,max,abs}=Math
const n=512,W=n*4,H=n*2,N=W*H
const pixels=Buffer.alloc(N*4),h=new Float32Array(n*n)
const sat=x=>max(0,min(1,x)),wave=x=>x*x*(3-2*x)
const gauss=x=>exp(-x*x),byte=x=>Math.round(255*sat(x))
const pattern=new Float32Array(256*256)
let seed=4719
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
for(let k=0;k<pattern.length;k++)pattern[k]=random()-.5
const at=(i,j)=>pattern[(i&255)+(j&255)*256]
function value(x,y){
 const i=floor(x),j=floor(y),a=wave(x-i),b=wave(y-j)
 return (1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1))
}
function cells(x,y){
 const u=floor(x),v=floor(y)
 let a=3,b=3
 for(let j=v-1;j<=v+1;j++)for(let i=u-1;i<=u+1;i++){
  const dx=x-i-.5-at(i,j)*.85,dy=y-j-.5-at(i+37,j+19)*.85
  const r=dx*dx+dy*dy
  if(r<a){b=a;a=r}else if(r<b)b=r
 }
 return sqrt(b)-sqrt(a)
}
for(let id=0;id<8;id++){
 const peepal=id>=4
 const phase=random()*21.71,base=(id&3)*n+(id>>2)*n*W
 const count=peepal?7+(id%3):5+(id%2)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const t=sat((j-9)/(n-18)),x=2*sat((i-9)/(n-18))-1
  const u=x-.016*sin(t*11+phase)*sin(t*3.14),d=abs(u)
  const a=13*id+2.83*x,b=4.82*t+phase
  const swell=value(a,b)
  const groove=value(3.71*a,3.21*b)
  const pore=value(35.2*a,32.41*b)
  const noise=random()-.5
  const rib=gauss(d/(.019-.014*t))
  const v=(t+.154*t*t-.026*sin(5*t+phase))*(peepal?1.139:.889)
  const arc=.096*d+.116*sin(d*1.76)*d+.052*d*d*d
  const f=count*(v-arc+.019*groove)+.04*sin(x*62+phase)*d+(u>0?.095:-.082)
  const phase1=abs(f-Math.round(f))
  const arch=gauss(phase1/(.051-.032*d))*(1-wave(sat((d-.66)/.34)))
  const branches=f*4.32+(u>0?2.41:-1.87)*x+groove*.79
  const alternate=gauss((branches-Math.round(branches))/.089)
  const net=cells(18*x+.68*groove+phase,53*t+swell+.42*groove)
  const film=gauss(net/.081)
  const trace=1.-.44*min(1,phase1*4)
  const edge=wave(sat((d-.903)/.095))
  const speck=wave(sat(9*(value(8*a,12*b)+pore*.24-.334)))
  const mottled=wave(sat(6.7*(swell+.396*groove+.139*pore+(id%4===2?.17:0)+edge*.124-.385)))
  const stain=sat(.37*edge+.84*mottled+.56*speck+.09+noise*.07)
  const vein=.53*rib+.294*arch+.073*alternate+.048*film
  const chlorophyll=.495+.177*swell+.126*groove+.079*pore+.093*noise+vein-.156*speck+.14*(trace-.82)
  h[j*n+i]=.0028*rib+.00128*arch+.00038*alternate+.00015*film
          -.0037*gauss(phase1/.19)+.007*swell+.005*groove+.00068*pore+.00021*noise-.0013*speck
  const p=4*(base+j*W+i)
  pixels[p+2]=byte(chlorophyll)
  pixels[p+3]=byte(stain)
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const p=4*(base+j*W+i)
  const dx=h[j*n+max(0,i-1)]-h[j*n+min(n-1,i+1)]
  const dy=h[max(0,j-1)*n+i]-h[min(n-1,j+1)*n+i]
  pixels[p]=byte(.5+123*dx)
  pixels[p+1]=byte(.5+78*dy)
 }
}
mkdirSync('assets/Akasha',{recursive:true})
execFileSync('magick',['-size',W+'x'+H,'-depth','8','rgba:-','-strip','-define','png:color-type=6','assets/Akasha/Patra.png'],{input:pixels})

// All time arguments are seconds. Y grows down in the portrait coordinate system.
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
export const mix=(a,b,u)=>a+(b-a)*u
export function ease(x,a=0,b=1){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}
export function arc(x,a,b,c,d){return ease(x,a,b)*(1-ease(x,c,d))}
export function bell(x,width){
  const u=x/width
  return u*u>12?0:Math.exp(-u*u)
}
export const oval=(x,y,u,v)=>bell(x,u)*bell(y,v)
export function step(x,begin,end){
  const u=clamp((x-begin)/(end-begin))
  return u*u*u*(10+u*(6*u-15))
}
export function curve(t,keys){
  let i=0
  while(i+2<keys.length&&t>keys[i+2])i+=2
  if(i+2===keys.length)return keys[i+1]
  return mix(keys[i+1],keys[i+3],step(t,keys[i],keys[i+2]))
}
export function blink(t,at,weight=1,fall=.082,hold=.032,rise=.175){
  const u=t-at
  if(u<0||u>=fall+hold+rise)return 0
  if(u<fall)return weight*step(u,0,fall)
  const x=clamp((u-fall-hold)/rise)
  return weight*(1-x*x*(3-2*x))**1.8
}
export const put=(p,key,v)=>{p[key]=Math.max(p[key]||0,v)}
export const add=(p,key,v)=>{p[key]=(p[key]||0)+v}
export function seed(x){
  let n=(x|0)>>>0
  return ()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)+.5)/4294967296
}

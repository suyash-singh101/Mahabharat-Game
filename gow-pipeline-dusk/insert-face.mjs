import templates from './front-faces.mjs'
const bytes=src=>Uint8Array.from(atob(src),c=>c.charCodeAt(0))
export function insertFace(P,C,I,index,frame){
 const {xyz,rgb,idx}=templates[index],offset=P.length/3
 const pp=new Int16Array(bytes(xyz).buffer),cc=bytes(rgb),ii=new Uint16Array(bytes(idx).buffer)
 for(let i=0;i<pp.length;i+=3){
  const v=frame(pp[i]/128,pp[i+1]/128,pp[i+2]/128)
  P.push(.001*v[0],.001*v[1],.001*v[2])
  C.push((cc[i]/255)**2,(cc[i+1]/255)**2,(cc[i+2]/255)**2)
 }
 for(const j of ii)I.push(offset+j)
}


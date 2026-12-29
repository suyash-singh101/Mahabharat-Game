// Local amendments to the two additive weapon poses. A least squares fit
// of 1,966 weighted skin samples, joint spacing and a 20.18 mm leather grip
// in a .855 scale skeleton. Values are rotation vectors in radians, ordered
// from the metacarpal knuckle to the end joint. Left and right mirror in X.
import * as T from 'three'
const curl={
 Pinky :[.13788,.08258,.12085,-.00801],
 Ring  :[.02221,.53034,.29200,.02047],
 Middle:[.16284,.37500,.31954,.00150],
 Index :[.60999,.24188,.23115,.07233],
 Thum  :[.12811,.44209,.50033,-.18893,.00989]
}
export function wrapFingers(name,base){
 const parts=/^JO(Right|Left)(Pinky|Ring|Middle|Index|Thum)([ABC])1$/.exec(name)
 if(!parts)return
 const [,side,finger,joint]=parts,d=curl[finger],s=side==='Right'?1:-1
 const i='ABC'.indexOf(joint)
 const axis=new T.Vector3(d[i],i?0:(d[4]||0)*s,i?0:d[3]*s)
 const angle=axis.length()
 base.multiply(new T.Quaternion().setFromAxisAngle(axis.normalize(),angle))
}
export const holdAxis=side=>new T.Vector3(-side*.23456,.12626,-1).normalize()
export function mountPoint(bone,side){
 bone.position.set(side*.052391,.103623,0)
}


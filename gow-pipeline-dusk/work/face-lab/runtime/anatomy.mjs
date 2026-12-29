// Continuous action fields defined on the game's portrait, in millimetres.
// X is the actor's left. Y is inferior. Z is anterior. The origin is at eye
// height, between the globes. These coordinates work on every fitted head.
// No bone, pose matrix or source morph is authored by this module.
import {clamp,ease,bell,oval} from './math.mjs'
const {abs,max,min,sign,sqrt,tanh}=Math

// Each action can act on a vertex, a hair root, or a fitted oral appliance.
// Only the non-zero displacements get stored in the run-time basis.
export function sculpt({part,x,y,z,shout,blink,id},emit){
 const side=x<0?-1:1,u=abs(x),s=x<0?'R':'L'
 const front=ease(z,14,68)
 if(part==='teeth'||part==='tongue'){
   // Rigid upper incisors. Travel of the mandible comes from the real Cry
   // shape. Carry lateral motion only into its lower arch and the tongue.
   const lower=part==='tongue'?1:ease(shout,.45,5.9)
   emit('jawSide',lower*2.17,0,0)
   emit('forward',0,0,lower*2.2)
   if(part==='tongue'){
     const tip=ease(z,45,73)*bell(u,15)
     const body=ease(z,20,62)
     emit('tongue',.5*tip,-6.4*tip-1.32*body,4.2*tip)
     emit('tongueBack',0,-2.55*body,-3.55*body)
   }
   return
 }
 if(y>95&&part==='face'&&z>10){
   const reach=ease(y,101,118)*ease(z,10,48)
   const pad=oval(x,y-132,13,13)*reach
   const cord=bell(u-22+(y-124)*.165,5.2)*bell(y-133,34)*reach
   emit('throat',0,-3.6*pad,2.62*pad-.46*cord)
   emit('strap',.29*side*cord,-.83*cord,.86*cord)
 }
 if(!front||y< -74||y>121||u>84)return
 const isFace=part==='face',brow=part==='brows'||part==='eyebrows'
 if((isFace||brow)&&y<13){
   const line=-13.2-.123*(u-22)+.006*max(0,u-39)**2
   const arch=y-line
   const soft=brow?1:front*ease(-y,2,10)
   // Medial frontalis. The medial ends lift together but have separate
   // controls. Interpolate across the glabella instead of splitting the skin.
   const inside=bell(u-13.1,17.8)*(brow?1:bell(arch,arch<0?17:10))*soft
   const corner=bell(u-39,15.7)*(brow?1:bell(arch,arch<0?15.5:9))*soft
   const fold=oval(u-8.7,y+13.6,8,14)*soft
   const f=ease(x,-5,5)
   for(const [name,a] of [['L',f],['R',1-f]]){
     if(!a)continue
     const dir=name==='L'?1:-1
     emit('inside'+name,-dir*inside*a*.97,-6.92*inside*a,inside*a*.73)
     emit('outside'+name,dir*corner*a*1.42,-5.6*corner*a,.49*corner*a)
     emit('lower'+name,dir*-.89*inside*a,2.47*(inside+.53*corner)*a,1.06*inside*a)
   }
   const pinch=(inside+.39*corner)*ease(u,0,10)
   emit('knit',-side*2.07*pinch,.55*fold,.84*fold)
   if(brow){
     // The veteran brow ridge was sculpted after the original groom.
     const ridge=[4.2,6.1,5.2,4.8,5.4,3.,4.7,5.2,5.9,3.4][id]||0
     const fit=oval(u-25,y+14-.11*(37-u),27,9)*ease(-y,4,11)
     emit('rest',0,-(ridge?1.18:.49)*fit,(ridge||1.02)*fit)
   }
 }
 if(brow)return
 if(y<22&&y> -18&&u>10&&u<61&&z>48&&part!=='beard'){
   const lid=part==='cilia'||part==='contact'
   const dermis=lid?1:ease(z,51,74)
   const center=u-31.62
   const upper=part==='contact'?0:lid?(blink>0?1:0):ease(blink,.045,1.45)*ease(y,-10.53,-5.23)
   const lower=part==='contact'?1:lid?1-upper:ease(-blink,.075,1.34)
   const fall=bell(center,12.5)
   const crease=oval(center,y+5.8,15.1,5.6)
   const hood=dermis*(lid?upper*fall:upper*fall*.79+.21*crease)
   const bag=dermis*oval(center,y-6.7,15,6)
   const margin=dermis*(lid?lower*fall:lower*fall*.72+.28*bag)
   const rim=dermis*oval(center-13,y-2.,6.3,6.)
   // A lid rotating round a convex globe changes depth. Include an
   // intermediate bulge and a medial sweep, both zero at full closure.
   emit('wide'+s,.11*side*hood,-2.32*hood+.69*margin,-.495*hood-.15*margin)
   emit('squeeze'+s,-side*.7*rim,.97*hood-1.73*margin-.67*rim,.31*hood+.45*margin+.36*rim)
   emit('lidFollow'+s,0,2.92*hood+1.17*margin,.43*hood-.27*margin)
   emit('sweep'+s,-side*(.58*hood+.41*margin),0,.43*hood+.126*margin)
   emit('closed'+s,-.18*side*hood,.37*hood-.17*margin,.08*hood+.27*margin)
   if(lid){
     if(part==='contact'){
       emit('rest',0,-.084*margin,.307+.29*margin)
       emit('wet',0,-.142*margin,.274*margin)
     }else{
       emit('rest',0,.064*hood,.168+.483*hood+.767*margin)
     }
     return
   }
 }
 if(!isFace&&part!=='beard')return
 if(y< -12)return
 // Zygomaticus, levator labii and the alar wing move as continuous pads.
 const cheek=oval(u-36,y-23,18.6,16.2)*front
 const apple=oval(u-29,y-16,16.7,12.7)*front
 const canthus=oval(u-45,y-6.5,9.,9.)*front
 const nasolabial=oval(u-20-.42*(y-34),y-43,4.9,16.9)*front
 const outer=oval(u-25-.42*(y-34),y-43,6.8,18.5)*front
 const mid=ease(u,0,12)
 const raise=(cheek+.71*apple)*mid
 emit('cheek'+s,side*mid*(.86*cheek-.65*apple),-2.28*raise-.65*canthus,
   mid*(1.96*apple+.47*cheek+.61*outer-.94*nasolabial))
 const nose=ease(z,68,94)
 const wing=oval(u-12.7,y-32.2,6.8,6.9)*nose
 const lift=oval(u-11.8,y-34,10.4,16)*nose
 const corrugation=oval(u-8,y-13,8.8,9.3)*nose
 emit('nose'+s,-.46*side*mid*lift,mid*(-2.56*lift-1.1*corrugation),
   mid*(.76*lift+1.17*corrugation-.8*nasolabial+.63*outer))
 emit('flare',side*(1.72*wing+.32*lift)*mid,-.49*wing,.99*wing)
 const hollow=oval(u-40,y-49,15.,14.)*front
 const masseter=oval(u-52,y-64,13,21)*front
 emit('clench',side*(1.96*masseter-.42*hollow),-.77*masseter,.5*masseter-1.19*hollow)
 emit('exhale',side*.72*hollow,.22*hollow,1.55*hollow)
 if(y<23||u>64)return
 const face=ease(z,37,82)
 const lips=ease(z,58,85)
 const chin=oval(x,y-84,24.5,15.7)*face
 const groove=oval(x,y-74.8,19,4.4)*face
 const chinSide=oval(u-22,y-73,12,12)*face
 const corner=oval(u-23.9,y-60.75,11.,8.5)*face
 const wide=oval(u-22.7,y-60.75,17.7,12.9)*face
 const lowerFace=ease(y,53,91)*bell(x,52)*front
 const inner=bell(x,20.3)
 // The lips overlap at rest in profile. Spatial masks alone assign some
 // vermilion vertices to the wrong lip. The signed jaw excursion labels
 // the two sheets through the fold, including inside the mouth.
 const top=1-ease(shout,.06,5.31)
 const low=1-top
 const seam=60.84-1.14*bell(u-10.,5.9)+1.45*bell(u-21,4.6)
 const upper=top*bell(y-seam,8.4)*bell(x,22.1)*lips
 const lower=low*bell(y-seam,10.1)*bell(x,22.6)*lips
 const lipPad=(upper+lower)
 const mouth=oval(x,y-61.,30.4,15.)*face
 const margin=bell(y-seam,5.86)*inner*lips
 const jaw=(low*.89+.11)*mouth+lowerFace*.82
 emit('jawSide',2.27*jaw,.44*tanh(x*.049)*jaw,.13*jaw)
 emit('forward',0,-.14*jaw,2.24*jaw)
 // The original battle cry retracts the lower lip by over ten millimetres.
 // Preserve its mandibular hinge but keep soft tissue rolling over the teeth.
 emit('jawRoll',-.31*lower,.95*lower,5.37*lower+1.14*upper+.89*chin)
 emit('liftLip',0,-3.18*upper-.79*lift,.74*upper)
 emit('dropLip',.75*side*mid*lower,3.64*lower+.56*chin,-.83*lower)
 emit('tuck',0,-2.25*lower+.45*upper,-3.31*lower)
 emit('press',0,.86*upper-1.39*lower-.47*chin,-1.04*lipPad-.52*margin)
 emit('seal',0,1.41*upper-2.36*lower,-.47*upper+.95*lower)
 emit('chin',.41*side*mid*chin,-2.38*chin-1.69*lower-1.17*chinSide,
   1.92*chin-1.54*groove+.85*lower)
 emit('round',-.307*x*mouth+.47*side*mid*nasolabial,
   1.32*lower-1.09*upper,4.83*lipPad+1.42*mouth+.86*corner)
 emit('spread',.189*x*mouth,-.36*corner,-.97*lipPad-.64*wide)
 emit('rollIn',0,.96*upper-1.18*lower,-2.*margin-1.18*lipPad)
 emit('pull'+s,side*mid*(2.86*wide+.61*outer),mid*(-3.47*corner-1.36*wide-1.44*cheek),
   mid*(-2.83*corner-.94*nasolabial+1.16*outer))
 emit('down'+s,side*mid*.93*wide,mid*(3.08*corner+.91*wide+.72*chinSide),
   mid*(-1.02*corner-.39*nasolabial+.68*chinSide))
 emit('dimple'+s,side*mid*1.53*corner,-.61*mid*corner,
   mid*(-2.1*corner+.98*oval(u-32,y-62,5.7,10.4)*face))
 emit('quiver',0,.63*lower+.19*chin,.33*lower)
}

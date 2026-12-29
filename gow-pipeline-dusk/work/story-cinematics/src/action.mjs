// Stunt animation. All poses are evaluated from the exposure time, including
// the free flight of objects after they lose contact with the hand or axle.
import {shot,panel,cel,joint,glow,path,curve,mix,ease,sin,cos} from '../engine/cinema/tools.js'

export const actionArt={
 release:['debt'],pierce:['intercept'],catchSon:['intercept'],
 axle:['overturn'],overturnCart:['overturn','intercept'],
 cutFlight:['intercept'],guard:['disarm'],leap:['disarm','intercept'],blade:['disarm','intercept'],fallPair:['echo','ember']
}
const frame=[0,0,836,470]
const paint=(c,img,i)=>c.drawImage(img,-836*(i%2),-470*(i>>1))
function cut(parent,n,img,i,mask,box=frame,segments){
 return cel(parent,n,box,c=>{
  if(mask)c.clip(new Path2D(mask))
  paint(c,img,i)
 },{density:1.45,segments})
}
function sky(world,art){
 const bg=panel(world,-560)
 if(!art.intercept)cel(bg,0,frame,c=>c.drawImage(art.ember,...frame),{density:2})
 else cel(bg,0,frame,c=>c.drawImage(art.intercept,839,472,829,462,...frame))
}
function position(part,x,y,r=0,s=1){
 part.pivot.position.set(x,y,0);part.pivot.rotation.z=r;part.pivot.scale.setScalar(s)
}
// Film particles are released from a particular contact point, not a loop
// attached to the camera. Metal and earth have very different trajectories.
function spray(parent,x,y,fire=true,n=25){
 const grains=Array.from({length:n},(_,i)=>{
  const v=(i*157.137)%1,a=i*2.39996,s=54+305*v
  const {mesh,material}=cel(parent,24,[-8,-5,16,10],c=>{
   path(c,'M-7 0 L2 -3 7 2 -4 3Z',fire?'#ffcb72':'#703625')
   path(c,'M-7 0 L2 -3 5 0 -2 -1Z',fire?'#fffde3':'#ffb356')
  })
  mesh.scale.setScalar((.35+.82*v)*(fire?.72:1.1))
  return t=>{
   const k=t-.12*v
   mesh.visible=k>0&&k<1.5
   if(!mesh.visible)return
   mesh.position.set(x+s*cos(a)*k,y+(fire?s*sin(a)-46:-s)*k+275*k*k,0)
   mesh.rotation.set(6*k,4*k,a+7*k)
   material.opacity=1-ease(k,.13,fire?.58:1.32)
  }
 })
 const spark=glow(parent,25,x,y,fire?114:187,fire?'#fff4ac':'#ffb564')
 return t=>{grains.forEach(f=>f(t));spark.material.opacity=t<0?0:(fire?.87:.41)*Math.exp(-t*(fire?12:4))}
}
function plume(world,x,y,strength=1){
 const cells=Array.from({length:15},(_,i)=>{
  const q=i*2.39,age=i/15,r=147+age*62
  const {mesh,material}=glow(panel(world,77+52*i),26,x,y,r,i%2?'#ffb266':'#e69661')
  return t=>{
   const k=Math.max(0,t-.32*age)
   mesh.position.set(x+sin(q)*(48+k*308),y+cos(q)*52-132*k,0)
   mesh.scale.set(.17+k*1.38,.17+k*.68,1)
   material.opacity=ease(k,0,.23)*(1-ease(k,.6,1.68))*.64*strength
  }
 })
 return t=>cells.forEach(fn=>fn(t))
}
function shaft(parent,order,embedded=false){
 return cel(parent,order,[-2,-16,349,32],c=>{
  path(c,'M20 -3H340V3H20Z','#3d1e26')
  path(c,'M20 -3H340V-1H20Z','#eda966')
  if(!embedded){
  path(c,'M0 0 L40 -11 32 0 40 11Z','#623126')
  path(c,'M0 0 L40 -11 30 -1Z','#fff7bc')
  path(c,'M0 0 L34 1 40 11Z','#d38a39')
  }
  path(c,'M269 -3 L288 -14 337 -14 326 -3Z M269 3 L288 14 337 14 326 3Z','#ffdb9c')
  for(let i=7;i<=43;i+=6)path(c,'M'+(272+i)+' -3l12 -11h2l-10 11Z','#c37a56')
 },{density:2})
}
function release(world,art){
 // The extreme close-up retains the grip from the preceding over-shoulder.
 const g=panel(world,0)
 cel(g,0,frame,c=>{
  paint(c,art.debt,2)
  // A feathered strip beneath the departing arrow follows the shaft angle.
  for(const [x,w] of [[289,43],[342,79]]){
   c.save();c.translate(x,132+.05*(x-291));c.rotate(.05)
   for(let j=-7;j<=7;j++){
    c.globalAlpha=(1-ease(Math.abs(j),3,7))
    c.drawImage(art.debt,x,592+j*.33,w,1,0,j-1,w,2)
   }
   c.restore()
  }
  path(c,'M333 126L341 126 341 135 334 135Z','#673624')
  path(c,'M334 126L336 126 335 135 333 135Z','#ebb061')
 },{density:2})
 const shot=shaft(g,3).mesh
 const spring=cel(g,2,[318,-42,107,303],c=>{
  path(c,'M399 -40L421 132 397 260 419 132Z','#452033')
 })
 const light=glow(g,4,291,132,70,'#ffc46191')
 return t=>{
  const k=Math.max(0,t-.23)
  const x=291-618*k-660*k*k
  shot.position.set(x,132+.054*(x-291),0);shot.rotation.z=.053
  shot.scale.setScalar(.403)
  spring.mesh.visible=k>.015&&k<.14
  spring.mesh.position.x=-58*ease(k,0,.102)
  light.mesh.position.copy(shot.position);light.material.opacity=.84
  return [3.18-.86*ease(t,.31,.74),-297*ease(t,.18,.72)-139,-189-38*ease(t,.29,.68)]
 }
}
function pierce(world,art){
 sky(world,art)
 // The cape and Lakshmana recoil together. The shaft is parented to the
 // rib cage on contact. Only its free end continues to oscillate.
 const hero=joint(panel(world,0),405,458)
 cel(hero.content,3,[-5,-34,519,505],c=>{
  c.clip(new Path2D('M0 96Q40 103 85 169L163 205 201 213 195 202 174 205 161 194Q165 172 197 168L173 163 165 153Q137 181 149 157Q113 185 116 146L149 135 163 115Q142 133 121 105L105 108Q100 81 145 91L126 79 151 83 178 65Q120 80 136 39Q143 72 189 34L184 23 205 36 241 14 217 9Q244 -27 280 7L294 -6 311 15Q342 29 327 41L344 59 346 76 356 90 354 98 376 110 373 121 377 133 376 150 382 153 383 164Q400 186 374 190L357 196 359 228 373 236 397 245Q437 257 437 287L461 318 463 328Q487 357 491 447L501 470H326L317 454 295 444 280 470H0Z'))
  path(c,'M179 6Q216 -30 282 -17L318 12Z','#2b1921')
  paint(c,art.intercept,0)
 },{density:1.45})
 const missile=shaft(hero.content,5).mesh,tail=shaft(hero.content,5,true).mesh
 const chips=spray(hero.content,465,343,true,16)
 const bow=joint(panel(world,121),578,366)
 cel(bow.content,12,[467,85,175,544],c=>{
  path(c,'M476 99Q492 136 529 168Q615 237 592 355Q614 470 512 562L481 602Q488 579 505 555Q586 466 572 355Q591 245 519 175Q471 132 476 99Z','#54221b')
  path(c,'M476 99Q492 136 529 168Q615 237 592 355Q600 238 525 171Q479 129 476 99Z','#ffe099')
  path(c,'M476 102L481 601 479 603 474 102Z','#613126')
  path(c,'M574 321L598 323 595 335 572 333Z M572 377L597 377 596 390 572 389Z','#d5943d')
 })
 return t=>{
  const k=t-.51,a=Math.max(0,k),pull=ease(a,0,.27),sink=ease(a,.81,2.19)
  const r=.012*ease(t,0,.49)-.117*pull+.042*ease(a,.28,.87)-.178*sink
  position(hero,413-13*pull-32*sink,452-7*pull+108*sink,r,1.035)
  const x=k<0?476-1250*k:476-22*ease(a,0,.05)
  missile.position.set(x,343-(x-454)*.123,0)
  missile.rotation.z=-.122+.041*sin(67*a)*Math.exp(-5.6*a)
  missile.visible=k<.018;tail.visible=!missile.visible
  tail.position.copy(missile.position);tail.position.x-=16;tail.rotation.copy(missile.rotation)
  chips(k)
  const drop=Math.max(0,a-.23)
  position(bow,586+23*drop,447-28*ease(t,0,.55)+588*drop*drop,-.19+drop*1.46,.95)
  const j=Math.exp(-12*a)*sin(37*a)
  return [1.25+.047*pull+.11*sink,-56-48*pull-96*sink+13*j,-7+33*sink-7*j]
 }
}
function catchSon(world,art){
 // Father braces against the weight. The hanging arm follows with lag.
 const p=joint(panel(world,0),377,268)
 const {points}=cut(p.content,2,art.intercept,2,null,frame,[110,72])
 const base=points.array.slice()
 return t=>{
  const sink=curve(t,0,0,.54,1,.96,.85,1.68,.95,3.5,1.06)
  const head=curve(t,0,0,.58,.54,1.04,.41,2.9,1)
  const swing=.135*sin(5.07*t)*Math.exp(-1.42*t)-.052*ease(t,0,.8)
  const v=points.array
  for(let j=0;j<base.length;j+=3){
   const x=base[j],y=base[j+1],arm=ease(x,494,568)*(1-ease(x,646,717))*ease(y,190,274)
   const son=ease(x,408,448)*(1-ease(x,561,606))*(1-ease(y,158,236))
   const father=ease(x,146,220)*(1-ease(x,387,426))*(1-ease(y,122,217))
   v[j]=x-arm*(y-237)*swing-9*head*son+6*head*father
   v[j+1]=y+arm*(x-494)*swing+9*head*father+7*sink*son
  }
  points.needsUpdate=true
  const focus=ease(t,.63,3.57)
  return [1.23+.32*focus,-6+62*focus,57-112*sink-44*focus]
 }
}
// Atlas the leading half of the tyre around the axle. Dust and the rail
// remain fixed in world space instead of turning through the spokes.
function rollingRim(parent,img,x,y,angle,w,h,order,whole){
 const plane=joint(parent,x,y)
 plane.pivot.rotation.z=angle
 plane.pivot.scale.set(w,h,1)
 const spin=joint(plane.content,x,y)
 const r=whole?218:172
 cel(spin.content,order,[x-r-1,y-r-1,2*r+2,2*r+2],c=>{
  c.translate(x,y);c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.clip()
  for(const sign of [1,-1]){
   c.save();c.scale(sign,sign);c.beginPath();c.rect(-r,-r,r*2,r+1);c.clip()
   c.scale(1/.952,1/1.044);c.rotate(.38);c.translate(-401,-228);paint(c,img,1)
   c.restore()
  }
  // Keep the projecting hub coaxial as it turns.
  c.save();c.beginPath();c.arc(0,0,71,0,Math.PI*2);c.clip()
  c.fillStyle='#512921';c.fill()
  c.beginPath();c.arc(0,0,66,0,Math.PI*2);c.fillStyle='#955228';c.fill()
  c.beginPath();c.arc(0,0,61,0,Math.PI*2);c.clip()
  c.drawImage(img,1210,184,93,103,-62,-62,124,124);c.restore()
 },{density:1.65})
 return spin.pivot
}
function axle(world,art){
 const g=panel(world,0)
 cut(g,1,art.overturn,1)
 const spokes=rollingRim(g,art.overturn,405,230,-.38,.956,1.061,3,false)
 cut(g,4,art.overturn,1,'M194 303Q273 384 386 380Q395 414 448 403Q507 454 634 442V470H194Z')
 const grit=spray(g,372,397,false)
 const dirt=plume(world,325,422,.28)
 return t=>{
  const j=ease(t,.64,.92)
  spokes.rotation.z=7.9*t-1.4*j
  spokes.rotation.y=.19*j
  grit(t-.31);dirt(t-.55)
  return [1.14+.28*t,-66*t,22-69*j]
 }
}
function overturnCart(world,art){
 sky(world,art)
 const group=panel(world,0),img=art.overturn
 const driver=joint(group,164,177),prince=joint(group,677,157),cart=joint(group,395,356)
 const wheel=joint(group,463,126)
 const farRim=rollingRim(cart.content,img,534,363,-.53,.353,.49,6,true)
 cut(cart.content,4,img,2,'M203 263L226 257 248 278 378 207 465 171 460 158 478 147 512 223 531 233 542 255 527 267L492 272 287 395 253 387 226 303 238 293Z',[192,143,456,307])
 cut(wheel.content,5,img,2,'M335 142Q339 35 430 14Q474 7 505 35L494 44 460 33 441 78 435 80 443 36 413 46 427 84 420 88 401 61 379 84 416 100 413 107 369 105 356 144 348 141 345 150Z',[327,7,187,152])
 cut(driver.content,7,img,2,'M11 224L25 215 16 212 23 209 44 212 52 206 57 191 82 178 77 164Q55 158 87 126L103 120 117 127Q139 116 135 100Q137 87 167 75Q165 95 146 101L139 121 115 137Q144 126 176 144Q209 103 227 114Q251 100 273 122L244 125 238 157 263 154 281 149 285 142Q315 146 319 164L303 162 283 161 271 178Q269 211 246 208Q243 251 191 222L163 201 130 201 116 227 87 237 75 248 74 270 69 269 67 255 59 270 56 267 61 253 49 266 46 265 57 251 44 257 53 247 75 237 90 217 89 211 67 213 45 224 32 237 34 225 15 232 26 221Z',[7,69,317,211])
 const sash=cut(prince.content,8,img,2,'M532 146Q564 71 627 92L654 94 594 71 566 73Q568 64 591 63Q670 19 676 79L714 93 717 84 729 71Q773 73 751 113L738 116 746 134 760 137 787 135 792 120 796 122 797 129 811 111 814 114 807 124 821 116 821 121 813 127 823 125 823 129 809 134 820 137 800 140 785 144 755 153 734 146 716 164 736 181 753 182 762 187 750 186 759 195 756 198 747 192 752 202 750 204 741 196 743 204 727 187 704 176 690 182Q677 228 644 226L625 232 596 223 567 245Q561 236 575 219L585 210 616 210 628 196 604 190 595 174 558 186Q557 171 578 155L605 163 661 143 679 102Q643 145 598 123L563 136Z',[526,32,303,220],[47,31])
 const rest=sash.points.array.slice()
 const burst=spray(group,401,235,false,39)
 const earth=spray(group,488,394,false,26)
 const fog=plume(world,475,421),cloud=plume(world,156,457)
 return t=>{
  const k=t-.72,land=ease(t,1.18,1.56),s=Math.min(1.7,t)
  position(driver,187-121*k+45*k*k,166+233*k*k,-.42*k-.03,.925)
  position(prince,651+120*k-46*k*k,157+241*k*k,.58*k+.035,.96)
  const {array:v}=sash.points
  for(let j=0;j<v.length;j+=3){
   const x=rest[j],y=rest[j+1],w=(1-ease(x,556,678))*(1-ease(y,133,165))
   v[j+1]=y+13*w*sin(8*t-.027*x)+7*w*k
  }
  sash.points.needsUpdate=true
  const flop=Math.max(0,t-1.38)
  position(cart,439-65*s,321+116*(Math.min(t,1.38)-.63)**2+86*land-27*sin(12*flop)*Math.exp(-5*flop),.71-1.08*Math.min(t,1.42)+.23*land)
  farRim.rotation.z=4.64*t
  position(wheel,470-151*k,102+319*k*k-9*k,-3.88*k,.93)
  burst(t);earth(t-1.28);fog(t-1.19);cloud(t-1.33)
  const hit=Math.max(0,t-1.63)
  return [1.32-.285*ease(t,0,.61)+.128*land,0,53-53*ease(t,0,.51)+43*land+12*Math.exp(-7*hit)*sin(34*hit)]
 }
}
function leap(world,art){
 sky(world,art)
 const hero=joint(panel(world,27),403,230)
 const mantle=cut(hero.content,4,art.disarm,1,'M62 179Q103 101 198 171Q234 97 331 162L408 183 378 206Q328 204 308 224Q288 237 254 201Q207 194 180 215Q145 234 129 169Q110 137 62 179Z',[55,117,366,122],[46,19])
 const base=mantle.points.array.slice()
 cut(hero.content,5,art.disarm,1,'M199 5L230 12 306 59 318 54 324 65 340 78 336 84 350 94 350 105 376 135 402 146 395 124 415 115Q451 88 476 125L468 131 475 142 472 150 470 164 453 163 467 180 491 190 513 196 510 222 479 216 458 220 448 216 424 252Q504 271 495 314L463 343 424 378 427 414Q406 412 384 374L409 351 436 311 373 321Q313 369 281 365L218 393 169 437 151 446Q143 429 175 385L194 379 245 338 272 319Q274 293 310 293L309 262 283 264Q277 230 372 229L380 189 348 142 326 103 309 87 297 86 299 72Z',[142,1,375,451])
 const shield=joint(hero.content,542,210)
 cut(shield.content,6,art.disarm,1,'M519 143Q559 118 580 200Q602 305 554 308Q514 310 501 220Q493 168 519 143Z',[492,128,105,188])
 const dirt=plume(world,148,451,.33)
 return t=>{
  const a=t-.81
  position(hero,391+251*a,222+176*a*a,-.14+.16*t,.88+.09*t)
  shield.pivot.rotation.y=-.27+.6*ease(t,.29,1.41)
  const v=mantle.points.array
  for(let j=0;j<v.length;j+=3)v[j+1]=base[j+1]+(1-ease(base[j],109,376))*sin(7*t+.026*base[j])*17
  mantle.points.needsUpdate=true
  dirt(t)
  return [1.05+.071*ease(t,.87,1.41),30*a,0]
 }
}
function blade(world,art){
 sky(world,art)
 const g=panel(world,0)
 const fist=joint(g,260,754),splinter=joint(g,614,120)
 cut(fist.content,4,art.disarm,2,'M0 165L59 186 175 205 218 213 302 168 325 170Q328 125 366 123Q396 121 427 160L547 113 530 133 550 130 539 151 551 147 538 173 456 228Q476 301 434 315L401 318 383 301 379 330 349 337 312 362 273 374 159 459Q110 467 117 419L184 346 58 388 0 402Z',[0,100,560,363])
 cut(splinter.content,6,art.disarm,2,'M588 97L834 2 834 65 601 148 624 116 597 118 626 94Z',[580,1,255,159])
 // Lay one unbroken bevel across the whole blade. It lifts away at the
 // break, exposing both jagged surfaces under the flash.
 const bridge=cel(g,6.4,[409,-75,524,308],c=>{
  c.save()
  c.clip(new Path2D('M427 159L916 -31 925 22 455 226 Q450 185 427 159Z'))
  const steel=c.createLinearGradient(525,120,548,176)
  for(const [u,v] of [[0,'#ffefd4'],[.03,'#dfaca0'],[.46,'#dcae92'],[.61,'#f6c89d'],[.63,'#935b54'],[1,'#613846']])steel.addColorStop(u,v)
  c.fillStyle=steel;c.fillRect(411,-66,520,305)
  // Fine diagonal highlights follow the polish across the entire steel.
  for(let i=0;i<230;i++){
   const x=420+((i*121.17)%498),y=160-(x-428)*.389+(i*37.762)%39
   c.globalAlpha=.045+(i%8)*.017
   path(c,'M'+x+' '+y+'l7 -16 -5 12Z','#fff7ad')
  }
  c.restore()
  c.save()
  c.clip(new Path2D('M427 159L916 -31 925 22 455 226 Q450 185 427 159Z'))
  const tint=c.createLinearGradient(440,178,707,313)
  for(const [u,v] of [[0,'#53294280'],[.25,'#ffbc670c'],[.31,'#fffcd466'],[.34,'#ffdeac05'],[.55,'#fff2a133'],[.56,'#ffaaa303'],[1,'#632f4a59']])tint.addColorStop(u,v)
  c.fillStyle=tint;c.fillRect(411,-66,520,305)
  path(c,'M427 159L916 -31 427 161Z','#fffedc');c.restore()
 })
 const bolt=shaft(g,7).mesh,crack=spray(g,551,139,true,44)
 return t=>{
  const k=t-.34,a=Math.max(0,k)
  position(fist,260-18*ease(a,0,.22),754+52*ease(a,.2,1.92),-.053*ease(a,0,.27)-.08*ease(a,.27,2.16))
  position(splinter,604+294*a+37*ease(a,0,.22),120-166*a+129*a*a,-1.7*a)
  bolt.position.set(544-1266*k+1890*a,139+815*k+401*a,0)
  bolt.rotation.z=-.572-.99*a
  bolt.visible=k<.34;bridge.mesh.visible=k<0;splinter.pivot.visible=k>=0
  crack(k)
  return [1.34+ease(t,0,.47)*.12-.29*ease(a,.46,2.1),157-175*ease(a,.13,1.98),-87+141*ease(a,.11,2.07)]
 }
}
function fallPair(world,art){
 sky(world,art)
 const prince=joint(panel(world,38),206,216),son=joint(panel(world,-29),606,217)
 cut(prince.content,4,art.echo,2,'M4 141Q20 117 82 135Q67 110 31 111Q84 69 111 137L124 161Q139 130 156 158L170 163 207 145 221 141 238 119 253 138 240 142 212 170 195 180 228 209 291 185Q315 176 322 204L359 237 392 241 352 255 304 211 270 234 266 241Q304 239 318 275L370 333 337 324 291 274 264 267 247 285 238 273Q218 286 206 264L211 236 159 212 114 253 106 270 79 265 89 255 81 249 104 245 131 207Q91 228 69 204Q37 194 13 224Q28 159 88 177L122 181Q81 160 57 146Z',[1,82,395,263])
 cut(son.content,5,art.echo,2,'M434 304L467 264 496 206 526 193 587 190 609 166 547 141 512 130 523 105 543 124 595 135 647 141 622 112 614 101 628 94 641 114 667 126Q699 94 714 133L702 153Q710 187 646 216L649 228Q720 205 769 240Q709 255 738 304Q696 282 674 274Q638 317 604 265L557 275 510 339 475 359 517 292 544 239 516 239 482 275 475 297Z',[425,87,354,284])
 const flash=glow(panel(world,175),11,439,147,627,'#fff6c7')
 const dirt=plume(world,630,455),dust=plume(world,196,455)
 return t=>{
  const a=t-.5
  position(prince,224-207*a,183+360*(a+.11)**2,-.57*a-.12,.91)
  position(son,601+189*a,196+357*(a+.087)**2,.62*a+.093,.93)
  flash.material.opacity=1-ease(t,0,.23)
  dirt(t-.81);dust(t-.78)
  return [1.37-.334*ease(t,0,.41)+.099*ease(t,.71,1.12),0,-83+83*ease(t,0,.39)+46*ease(t,.75,1.1)]
 }
}
export const actionShot=(name,art)=>shot(world=>({release,pierce,catchSon,axle,overturnCart,leap,blade,fallPair,cutFlight,guard})[name](world,art))

// Follow Karna's arrow away from his cheek, then rack towards the bow.
function cutFlight(world,art){
 const back=panel(world,-224)
 cel(back,0,frame,c=>c.drawImage(art.intercept,838,472,832,466,...frame))
 const g=panel(world,0),missile=shaft(g,6).mesh
 const stave=joint(g,313,231)
 cel(stave.content,3,[100,-35,311,539],c=>{
  path(c,'M230 -31Q340 65 318 223Q334 403 222 502L194 502Q286 396 276 223Q296 74 197 -31Z','#55291d')
  path(c,'M237 -24Q334 65 318 223L307 226Q332 84 227 -24Z','#cb8141')
  path(c,'M233 475Q307 374 294 254L321 257Q324 377 241 475Z','#341420')
  path(c,'M280 169L322 169 322 185 281 185Z M274 272L322 270 320 288 273 291Z','#d39442')
  path(c,'M280 171L321 171 306 174 282 174Z M274 274L320 272 311 276 274 278Z','#ffe994')
  path(c,'M281 185L317 185 321 270 274 272Z','#2d1721')
  for(let i=0;i<6;i++)path(c,'M279 '+(199+12*i)+'l40 -10v3l-40 10Z','#8c5137')
 })
 const flecks=spray(g,302,219)
 const streak=glow(g,8,530,202,123,'#ffc3818e')
 return t=>{
  const k=t-.633
  const x=298-491*k-470*k*k*k
  position(stave,312+472*(1-ease(t,.16,.576))*-1-59*ease(t,.67,.76),231,.29)
  missile.position.set(x,217-(x-310)*.11,0)
  missile.rotation.z=-.11
  streak.mesh.position.copy(missile.position)
  streak.material.opacity=.67
  flecks(k)
  return [1.32+.23*t,186-291*ease(t,.09,.68),-16]
 }
}
function guard(world,art){
 const g=panel(world,0)
 const hit=[[604,214,-.75,.19],[639,345,-.55,.62]]
 // Hold back the two painted shafts until their separate contact times.
 // Restore a narrow strip of shield directly under each projectile.
 const base=cel(g,1,frame,c=>{
  paint(c,art.disarm,3)
  // Reconstruct just the narrow parts occluded by the two arrows.
  // Interpolate between the two neighbouring edges in shaft coordinates.
  const W=c.canvas.width,H=c.canvas.height
  const pixels=c.getImageData(0,0,W,H),out=pixels.data
  for(const [x,y,a] of hit){
   const src=out.slice(),u=cos(a),v=sin(a)
   const offset=(xp,yp)=>4*(Math.min(H-1,Math.max(0,Math.round(yp*H/470)))*W+Math.min(W-1,Math.max(0,Math.round(xp*W/836))))
   for(let j=0;j<H;j++)for(let i=Math.floor(558*W/836);i<W;i++){
    const xx=i*836/W,yy=j*470/H,l=(xx-x)*u+(yy-y)*v
    if(l< -7||l>345)continue
    const across=(yy-y)*u-(xx-x)*v
    const w=7+16*ease(l,x===604?206:121,x===604?248:147)
    if(Math.abs(across)>w)continue
    const m=(across+w)/(w*2),dx=x+u*l,dy=y+v*l
    const left=offset(dx+v*w,dy-u*w),right=offset(dx-v*w,dy+u*w)
    for(let n=0;n<3;n++)out[(j*W+i)*4+n]=mix(src[left+n],src[right+n],m)
   }
  }
  c.putImageData(pixels,0,0)
 },{segments:[92,54],density:1.46})
 const arrows=hit.map(([x,y,a,at],i)=>{
  const sprayHit=spray(g,x,y,true,17)
  const b=shaft(g,7+i,true).mesh
  b.scale.setScalar(i?.665:.83)
  return (t,dx,dy)=>{
   const k=t-at,r=Math.max(0,k),d=Math.max(0,-1650*k)
   b.position.set(x+cos(a)*(d-14)+dx,y+sin(a)*(d-14)+dy,0)
   b.rotation.z=a+.044*sin(60*r)*Math.exp(-6.8*r)
   sprayHit(k)
  }
 })
 const pos=base.points,rest=pos.array.slice()
 return t=>{
  const push=hit.reduce((v,[,,,at])=>v+curve(t-at,0,0,.091,1,.32,.21),0)
  const down=ease(t,1.24,2.13)
  const dx=-11*push+16*down,dy=5*push+37*down
  for(let j=0;j<rest.length;j+=3){
   const x=rest[j],y=rest[j+1]
   const w=ease(x,210,446)*ease(y,15,121)
   pos.array[j]=x+dx*w;pos.array[j+1]=y+dy*w
  }
  pos.needsUpdate=true
  arrows.forEach(f=>f(t,dx,dy))
  const pan=ease(t,.33,1.89)
  return [1.37-.20*pan+.036*push,67-108*pan+5*push,13-26*pan+4*push]
 }
}

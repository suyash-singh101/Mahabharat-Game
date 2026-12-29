// Coordinates in the painted half-frame. The airborne pose is the apex,
// not the point of impact. The two gadas travel on different arcs.
import {shot,panel,piece,cel,joint,silk,glow,mix,ease,sin,cos} from '../engine/cinema/tools.js'

export function clash(art,duration){
 return shot(world=>{
  const img=art.duel2
  cel(panel(world,-490),0,[0,0,836,470],c=>c.drawImage(art.ember,0,0,836,470),{density:2})
  const son=joint(panel(world,-52),600,217),prince=joint(panel(world,45),217,213)
  const place=(p,n,b,s)=>piece(p.content,n,b,img,s,{density:1.25,segments:n===6?[30,22]:undefined})
  const scarf=silk(prince.content,4,[10,109,216,135],img,
   'M222 155 C142 154 169 107 86 120 Q57 124 16 156 C98 129 84 183 150 173 C45 157 28 186 14 236 Q80 188 113 197 C160 221 182 185 220 162Z',
   {reverse:true,strength:.56})
  place(prince,5,[36,117,260,249],
   'M209 155 Q200 151 211 145 L203 149 Q205 135 214 139 L207 134 L215 135 L211 127 L222 131 Q224 122 231 127 Q241 121 248 130 L246 127 L254 135 L251 134 Q258 141 251 144 L255 150 L251 152 L250 158 L244 160 L245 184 L245 205 L234 220 L228 224 L232 234 Q260 228 284 246 Q304 268 265 281 L225 299 Q217 298 197 324 Q185 327 205 295 L210 282 Q212 278 226 285 L241 267 Q215 278 197 272 Q182 297 166 284 Q152 296 119 312 L79 332 C67 334 37 376 42 348 Q50 329 59 325 Q64 303 78 315 L105 289 Q111 283 129 283 L141 265 Q120 269 128 251 L125 240 L156 238 Q164 237 189 219 L191 212 L195 211 L202 181 L217 159 Z')
  const arm=joint(prince.content,236,175)
  place(arm,6,[212,98,205,109],
   'M217 174 Q222 154 258 162 L286 159 L312 156 L326 152 L334 153 L357 140 Q354 103 382 101 Q403 99 411 119 Q419 150 386 155 Q373 156 362 150 L336 163 L333 170 L314 175 L295 190 Q279 204 267 201 L244 199 L237 185 Q212 195 217 174Z')
  const skirt=silk(son.content,5,[599,212,171,98],img,
   'M600 232 C648 214 659 222 673 230 Q719 212 742 223 L732 240 Q753 245 762 260 C741 255 748 280 723 274 Q682 291 651 293 L625 275Z',
   {strength:.24})
  place(son,4,[528,118,281,286],
   'M607 129 Q627 118 639 134 L646 149 L642 148 L643 159 L636 160 Q679 162 657 217 L663 227 L673 231 L696 247 L724 276 L731 299 Q751 299 764 327 L777 342 Q792 338 793 351 L800 387 Q796 410 781 381 L770 363 L735 342 L719 327 Q696 328 674 310 L648 301 L631 286 Q612 290 600 286 L618 304 Q636 298 632 321 C642 348 625 365 622 341 L605 321 L567 303 Q514 279 549 251 L575 242 L566 239 L600 233 L590 221 L584 192 L597 157 L602 150 L600 143 L606 137Z')
  const forearms=place(son,6,[514,114,109,88],
   'M613 167 L593 160 L574 162 L576 137 L559 130 L553 143 L559 162 L543 155 L538 144 L518 149 L527 164 L535 178 L556 187 Q610 211 613 167Z')
  const weapon=joint(son.content,544,134)
  place(weapon,7,[505,41,201,124],
   'M508 145 L515 141 L516 136 L530 128 L537 130 L556 119 L561 113 L572 108 L579 110 L637 84 Q637 41 673 46 Q701 50 700 78 Q695 113 657 106 L642 98 L583 123 L583 132 L561 144 L555 134 L541 142 L532 160 L519 155 Q508 157 508 145Z')
  // Constrain both wrists to the haft, easing the rotation out at the
  // two elbows. Transform from bind coordinates on every seek.
  const vertices=forearms.points,rest=vertices.array.slice()
  const sleeves=[]
  for(let j=0;j<rest.length;j+=3){
   const x=rest[j],y=rest[j+1]
   const w=(1-ease(y,149,185))*(1-ease(x,574,602))
   if(w>0)sleeves.push([j,x-544,y-134,w])
  }
  const dust=[-1,1].map(sign=>glow(panel(world,162),8,418+sign*376,424,157,'#ffaa6eb8'))
  const flash=glow(panel(world,175),9,419,173,586,'#fff7c8')
  const flint=glow(panel(world,100),10,437,155,123,'#fffff6')
  return t=>{
   const u=Math.min(1,t/duration)
   // Keep a forward velocity through the apex. The strike accelerates
   // independently so the bodies don't lurch forward with the weapons.
   const strike=ease(u,.605,1.056)
   const a=.72*u+.19*ease(u,-.12,.34)+.09*strike
   const x=mix(-86,116,a), y=402*(a-.595)**2-3
   prince.pivot.position.set(217+x,213+y,0)
   son.pivot.position.set(600-x,217+y*1.03,0)
   prince.pivot.rotation.z=mix(-.23,.115,a)
   son.pivot.rotation.z=mix(.21,-.14,a)
   arm.pivot.rotation.z=-.08-.21*sin(3.14*a)+.24*strike
   weapon.pivot.rotation.z=.14-.48*ease(u,.17,.81)-2.39*strike
   weapon.pivot.rotation.y=.87*strike
   const {z:rz,y:ry}=weapon.pivot.rotation
   for(const [j,x,y,w] of sleeves){
    const tx=cos(rz)*x-sin(rz)*y,ty=sin(rz)*x+cos(rz)*y
    vertices.setXYZ(j/3,544+mix(x,tx*cos(ry),w),134+mix(y,ty,w),-tx*sin(ry)*w)
   }
   vertices.needsUpdate=true
   scarf(.59*t,1.05);skirt(.76*t,.73)
   dust.forEach(({mesh,material})=>{
    mesh.scale.set(1+u,.62+u*.4,1);material.opacity=.87*(1-u)
   })
   flash.material.opacity=ease(u,.884,.98)
   flint.material.opacity=ease(u,.858,.94)
   return [1.08-.046*ease(u,0,.5)+.48*ease(u,.69,1.06),0,9-18*ease(u,0,.5)-83*ease(u,.67,.99)]
  }
 })
}

// The audience first sees the effort. Only after the second attempt can they
// make out who has risen. A shallow focus plane passes from eye to mace.
export function onTheGround(world,material,recall){
 const shift={value:0},jarring={value:0}
 Object.assign(material.uniforms,{shift,jarring})
 material.fragmentShader=`
  uniform float alpha,shift,jarring;
  uniform sampler2D sheet;
  varying vec2 q;
  void main(){
   float farPlane=smoothstep(.02,.12,q.x*.61+q.y*.69-.682);
   float r=abs(farPlane-shift)*mix(4.5,6.8,farPlane)+jarring;
   vec4 ink=texture2D(sheet,q);
   vec2 stepSize=r/vec2(1672.,940.);
   float amount=min(1.,r*.66);
   vec4 color=ink;
   for(int i=0;i<12;i++){
    float a=float(i)*2.399963;
    vec2 offset=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/12.);
    color+=texture2D(sheet,q+offset*stepSize);
   }
   gl_FragColor=mix(ink,color/13.,amount)*alpha;
  }`
 // Soil kicked up off his knuckles. Fixed ballistic paths also work when scrubbing.
 const grit=cel(panel(world,755),17,[-8,-10,864,510],null,{dynamic:true,density:1.5})
 const grains=Array.from({length:115},(_,i)=>{
  const rand=n=>Math.abs(sin((i+n)*137.455)*10637.23)%1
  const left=i%3===0
  return {x:left?35+rand(6)*209:305+rand(6)*211,y:393+rand(12)*40,
   vx:(rand(3)-.42)*422,vy:110+rand(9)*407,r:.62+2.5*rand(37)**3,
   lag:i<88?-.18+.17*rand(1):(i<111?1.46:3.51)+.16*rand(2)}
 })
 return t=>{
  shift.value=recall?0:ease(t,2.29,4.16)
  jarring.value=recall?0:7*(1-ease(t,.02,.31))
  grit.redraw(c=>{
   c.save()
   for(const g of grains){
    const a=t-g.lag, b=g.lag>0?.22:1
    if((recall&&g.lag<0)||a<0||a>g.vy*b/485)continue
    const x=g.x+a*g.vx,y=g.y-g.vy*b*a+485*a*a
    c.save();c.translate(x,y);c.rotate(g.x*.5+7*a)
    c.fillStyle='#391d21';c.fillRect(-g.r,-.65*g.r,g.r*2,1.5*g.r)
    c.fillStyle='#eb9957';c.fillRect(-g.r,-g.r,1.4*g.r,.4*g.r)
    c.restore()
   }
   c.restore()
  })
 }
}

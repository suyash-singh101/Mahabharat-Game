// Facial shapes only. Native head, neck and every other body joint are read-only.
export function perform(t,mode,morph,bone,eyes,turn,angles){
 const phase=t%17.46
 const pulse=(a,w)=>Math.exp(-(((phase-a)/w)**2))
 const blink=Math.max(pulse(1.457,.046),pulse(3.72,.055),pulse(7.33,.054),
   pulse(11.063,.049),pulse(11.348,.036)*.634,pulse(15.375,.059))
 const drive=1-.55*pulse(.27,.16)-.45*pulse(2.,.23)
 morph('Blink',blink);morph('BrowFurrow',.45+.16*drive)
 morph('Vigil',.32);morph('Guard',.15);morph('Squint',.16*drive)
 morph('Brace',0);morph('Release',0);morph('Cry',0);morph('Flinch',0);morph('Settle',0)
 morph('Breath',.04+.026*Math.sin(4.3*t))
 morph('Breeze',.53+.3*Math.sin(t*3.2)+.1*Math.sin(t*5.6))
 morph('Lift',.47+.28*Math.sin(t*2.1))
 turn.setFromEuler(angles.set(-.014+.012*Math.sin(1.5*t),.012*Math.cos(3*t),0,'YXZ'))
 for(const e of eyes)e.o.quaternion.copy(turn).multiply(e.base)
}

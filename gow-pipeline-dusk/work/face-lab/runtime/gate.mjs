// The conch, its echo and the closure of the breach are the three cuts in
// his attention. Preserve the unguarded instant when the game returns from
// the elephants to his face. This performance has no dialogue track.
import {arc,blink,bell,curve,ease,mix,step} from './math.mjs'

function timing(scene,name,fallback){
 return scene?.cues?.find(q=>q[1]===name)?.[0]??fallback
}
export function gate(p,s){
 const call=timing(s.scene,'conch',.09),echo=timing(s.scene,'echo',2.08)
 const gate=timing(s.scene,'gate',6.37)
 const t=s.age,u=t-gate
 const listen=arc(t,call+.041,call+.399,echo+.42,echo+1.14)
 const hope=arc(t,echo-.1,echo+.29,echo+1.17,echo+2.52)
 const doubt=arc(t,echo+1.013,echo+2.39,gate-.05,gate+.31)
 const answer=arc(t,echo+1.584,echo+2.084,echo+2.197,echo+2.654)
 const stop=arc(u,.021,.266,.564,1.37)
 const catchBreath=arc(u,.125,.711,1.26,1.97)
 const callBack=arc(u,.58,1.14,1.52,1.97)
 const abandon=arc(u,1.316,1.813,2.09,2.52)
 const loss=arc(u,.524,1.683,3.264,4.302)
 const ache=arc(u,1.628,2.514,3.236,3.76)
 const recognition=arc(u,2.222,2.951,3.244,3.617)
 const mask=arc(u,3.156,3.573,3.927,4.452)
 const road=step(u,3.514,4.31)
 const tremor=arc(u,1.49,1.844,2.817,3.441)
 const search=arc(t,call+.39,call+.692,echo+1.629,gate-.537)
 const hold=arc(t,gate-.358,gate+.062,gate+1.05,gate+1.556)
 const lift=blink(t,.747,.94,.081,.031,.171)
 const first=blink(t,echo+1.309,.46,.074,.008,.158)
 const slow=blink(u,1.864,.996,.106,.071,.225)
 const blinkBack=blink(u,3.387,1,.074,.023,.187)
 // Separate dwell times. The eyes make the turn first, briefly pick out
 // movement in the gap, then go back to exactly where they expected Bhima.
 const scan=curve(t,[
    0,.023,call+.252,.02,call+.322,.211,.61,.207,.744,.362,1.024,.294,
    1.62,.141,echo+.117,.139,echo+.191,.284,echo+.735,.277,echo+.796,.202,
    echo+1.318,.205,echo+1.415,-.114,echo+1.86,-.115,echo+1.949,.071,
    gate-1.612,.068,gate-1.536,.249,gate-.373,.244,gate-.299,.151,
    gate+.131,.152,gate+.211,.042,gate+.763,.043,gate+.854,.222,
    gate+1.397,.224,gate+1.469,.166,gate+1.942,.169,gate+2.055,.096,
    gate+2.442,.089,gate+2.521,.251,gate+3.142,.242,gate+3.205,.189,
    gate+3.384,.187,gate+3.48,-.139,gate+3.74,-.144,gate+4.157,-.045,gate+4.421,-.007])
 const pitch=curve(t,[0,-.006,.47,-.021,.709,-.048,1.27,-.022,echo+.117,-.011,
   echo+.19,-.063,3.36,-.058,3.466,.046,3.952,.035,4.054,-.007,4.83,-.011,
   4.92,-.069,gate-.32,-.059,gate-.24,-.012,
   gate+.19,-.01,gate+.28,.017,gate+1.38,.028,gate+1.499,.073,gate+1.94,.076,
   gate+2.046,.14,gate+2.47,.139,gate+2.543,.011,gate+3.14,.006,
   gate+3.24,.035,gate+3.42,.043,gate+3.518,.142,gate+4.058,.112,gate+4.17,.017])
 p.gaze=[scan,pitch];p.depth=9.6-6.71*abandon
 p.focus=1
 p.blink=Math.max(lift,first,slow,blinkBack,blink(t,gate-1.67,.77,.077,.008,.158))
 p.inner=.082+.122*listen+.136*hope+.188*doubt+.247*stop+.545*loss+.196*ache
 p.insideL=p.inner+.102*hope+.093*answer-.086*abandon+.025*recognition
 p.insideR=p.inner-.043*listen+.078*abandon+.033*ache
 p.outer=.077+.149*listen+.133*hope+.228*stop+.055*loss-.071*ache
 p.outsideR=p.outer+.077*search+.067*stop
 p.outsideL=p.outer-.078*doubt
 p.furrow=.183+.18*doubt-.119*stop+.168*loss+.197*ache+.257*mask+.32*road
 p.knit=.129+.336*doubt+.18*loss+.311*ache+.269*mask
 p.lower=.118+.213*doubt-.12*stop-.126*loss+.258*road
 p.wide=.04+.122*listen+.148*hope+.45*stop+.124*catchBreath+.145*recognition
 p.tight=.08+.18*doubt+.25*abandon+.15*loss+.226*mask+.16*road
 p.squeezeL=p.tight+.074*answer+.081*ache
 p.squeezeR=p.tight+.067*doubt+.09*loss
 p.cheek=.044+.079*hope+.094*doubt+.117*abandon+.127*ache+.113*mask
 p.nose=.043+.107*doubt+.138*abandon+.128*mask
 p.flare=.13+.083*listen+.271*catchBreath+.279*abandon+.138*ache+.281*mask
 p.jaw=.095+.048*listen+.046*hope+.169*answer+.08*doubt+.107*stop+.208*catchBreath+
   .166*callBack-.081*abandon+.107*loss+.131*recognition-.072*mask+.037*road
 p.round=.044+.074*hope+.135*answer+.259*callBack-.037*road
 p.liftLip=.047*answer+.063*stop+.077*callBack
 p.dropLip=.066*catchBreath+.07*recognition
 p.rollIn=.358*abandon+.513*mask
 p.chin=.064+.13*doubt+.44*abandon+.305*loss+.124*ache+.294*mask
 p.forward=.084*answer+.134*callBack+.106*ache+.16*mask
 p.jawSide=.032*search-.037*catchBreath+.15*abandon+.097*loss-.21*mask
 p.press=.164*doubt+.604*abandon+.783*mask+.19*road
 p.seal=.31*abandon+.44*mask
 p.clench=.127*doubt+.283*abandon+.534*mask+.41*road
 p.pullL=.239*hope+.081*listen
 p.pullR=.167*hope+.038*listen+.064*mask
 p.downL=.049*doubt+.208*abandon+.381*loss+.272*ache
 p.downR=.082*doubt+.142*abandon+.264*loss+.35*ache
 p.quiver=tremor*(.324*Math.sin(40*u)+.216*Math.sin(57.3*u))+.47*bell(u-3.116,.061)
 p.dimpleL=.117*hope+.196*mask
 p.throat=arc(u,1.736,1.977,2.074,2.371)+.401*arc(u,3.39,3.59,3.783,4.091)
 p.strap=.29*hold+.466*abandon+.344*mask
 p.wet=.12+.077*doubt+.76*ease(u,.562,3.18)
 p.flush=.076+.174*catchBreath+.251*loss
 p.pupil=.35+.16*hope+.49*ease(u,.19,1.14)-.22*road
 p.still=hold+.62*recognition
 p.breath=1-.93*hold-.73*mask
}

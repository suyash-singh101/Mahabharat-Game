import {shapes,speakTrack} from '../engine/cinema/dialogue.mjs'

// Contact times are milliseconds on the edited dry recording, independent
// of the panel and caption. A dash is a breath or a rest. M includes
// both sides of a lip seal for प, ब, भ and म. V is a lighter contact for व.
// The acoustic energy informs the stress of a vowel, never its identity.
const script={
 // कुमार! वे रास्ता बंद कर रहे हैं!
 warn2:'0k 73U 137M 183M 260A 345A 422R 502- 749- 809V 884E 987R 1080A 1180S 1246T 1370A 1447M 1491M 1565a 1640N 1710T 1790k 1870a 1960R 2040a 2120h 2200E 2310e 2420-',
 // रथ मत रोकना सुमित्र
 steady:'0R 85a 142T 184M 222M 260a 310T 371R 438o 512k 562N 652A 732S 798U 861M 898M 951I 1014T 1080R 1180a 1310-',
 // भीम काका पीछे हैं। मैं मार्ग खोलता हूँ।
 ahead2:'0M 45M 106I 181M 225M 276k 346A 409k 471A 545M 602M 699I 793J 871E 929h 1002E 1124- 1470- 1510M 1551M 1612E 1660M 1701M 1769A 1846R 1900k 1980- 2049k 2120o 2185L 2244T 2314A 2386h 2460U 2556-',
 // मैं तुम्हारे पीछे हूँ, अभिमन्यु!
 follow3:'0M 42M 111E 193T 250U 314M 357M 419h 502A 575R 640E 707M 751M 814I 894J 997E 1067h 1180U 1314U 1410- 1777- 1860a 1945M 1990M 2057I 2130M 2172M 2245a 2314N 2393Y 2490U 2580U 2680-',
 // अब तो रथ धीमा कर दूँ, कुमार?
 rein:'0a 77M 127M 181T 292o 378R 465a 555T 668T 764I 872M 919M 1009A 1122k 1217a 1282R 1354T 1435U 1534k 1622U 1690M 1742M 1820A 1942R 2020-',
 bowhome:'34M 85M 137I 201T 258A 334J 393R 454I 518S 580E 662M 700M 755a 820h 872L 927E 982M 1028M 1100a 1162U 1222J 1287N 1350A 1400h 1480E 1570-',
 concern:'0S 111a 213N 308J 412E 512- 815- 874M 931M 1046I 1138M 1194M 1305k 1390a 1450h 1540A 1630- 1714T 1814A 1950- 2200- 2260k 2340I 2412S 2474N 2530E 2600U 2670S 2745E 2810a 2870k 2931E 3022L 3090A 3160J 3265o 3340R 3420T 3492I 3580Y 3650A 3790-',
 cry:'0a 93A 185M 238M 321I 410M 487M 595a 679N 788Y 904U 1080U 1235-',
 again:'0S 103U 167N 238A 298I 357N 433I 509T 578I 630Y 705A 767h 833o 935k 1002A 1130- 1600- 1734E 1805k 1862M 1903M 1989A 2068R 2195O 2301R 2420-',
 truth:'0V 108o 210A 296E 364T 466E 561- 922- 1012k 1102U 1176M 1219M 1304A 1404R 1515- 1830- 1888M 1930M 2024E 2114N 2180E 2256T 2338E 2446k 2517A 2617T 2721A 2850-',
 know:'0J 104A 231N 329T 402A 512h 654U 771U 876-',
 // थोड़ी देर और … उनकी राह देख लेते हैं। Hold through the recorded pause.
 longer:'0T 103o 171R 238I 310T 401E 522R 615O 747O 863R 1009- 1252- 1346U 1427N 1508k 1604I 1698R 1786A 1887A 1966h 2026T 2112E 2208k 2275L 2357E 2446T 2527E 2611h 2705E 2810h 2916-',
 // पिताश्री, देखिए! Both the insert in the campaign and the call across
 // the battlefield are the same reading.
 watch:'0M 55M 106I 173T 262A 352J 420R 546I 692I 789- 998- 1063T 1167E 1276k 1415I 1512Y 1632E 1790-',
 return:'0L 109a 189k 275J 350M 391M 487a 603N 735- 1020- 1099L 1211O 1392O 1539T 1654A 1788A 1930o 2094-',
 // नहीं! The short unvoiced intake as he reaches for his son is on this take.
 anguish:'0N 62N 137a 191A 228a 273h 359E 445E 553I 704- 1052- 1214h 1377h 1570-',
 surround:'0U 110U 193S 286E 375E 461k 573E 703R 808L 920o 1033o 1136-',
 iron:'0a 89A 191J 307A 395R 460Y 535a 612- 1051- 1145a 1297a 1376U 1466S 1554k 1615E 1692M 1741M 1819A 1939N 2006M 2057M 2108E 2181R 2257A 2363k 2481a 2553V 2640a 2779J 2911J 3007I 3092R 3174a 3251h 3355E 3478h 3560-',
 circlebow:'0T 128E 223k 320o 449- 489k 574a 682R 790N 923- 1247- 1346U 1439S 1535k 1644A 1780T 1851a 1936N 2031U 2145J 2250T 2340E 2465k 2601o 2760-',
 equal:'0T 148I 295k 430- 548- 650a 768R 855J 944U 1041N 1142k 1214I 1294T 1377a 1460R 1547a 1651-',
 demand:'0T 83o 137M 183M 240a 302T 393A 477I 563E 638A 722J 820A 920R 971Y 1070a 1152- 1549- 1644a 1775a 1906U 1972S 2040E 2116k 2200E 2336S 2446E 2515R 2681o 2771k 2860U 3018U 3150-',
 armour:'0k 78a 138V 223a 328J 398M 447M 565A 666N 741T 837N 974A 1127- 1523- 1598M 1643M 1723E 1817N 1895E 1951U 2043S 2111k 2180E 2243M 2294M 2377I 2444T 2511A 2569k 2649o 2750S 2821I 2914k 3020A 3107Y 3208A 3325T 3450A 3609a 3738-',
 sumitra:'0S 144S 252U 294U 335M 389M 457I 534T 609R 712A 829A 939a 1061-',
 master:'0a 120A 236J 349A 469A 560R 683Y 803E 972E 1085e 1213-',
 // The audible exhale is acted as a quiet open breath, not a fresh vowel.
 last:'0M 51M 129a 214h 315A 431R 507A 620J 747- 1357- 1451a 1512M 1555M 1640I 1694M 1738M 1808a 1887N 1935Y 1999U 2097U 2191T 2270N 2360E 2438k 2531A 2612M 2654M 2717R 2792a 2864Y 2941a 3033T 3096N 3198k 3283a 3364R 3444R 3516a 3588h 3664A 3763T 3923A 4117- 4658- 4873h 5186h 5481- 5667- 5757M 5800M 5894a 5986R 6095I 6173S 6261M 6306M 6431A 6574R 6726- 6911- 6992V 7108o 7247U 7334T 7440N 7524a 7609h 7688I 7781M 7828M 7923A 8032Y 8150A 8320-',
 father:'0- 146O 280O 423R 541- 1271- 1364J 1436a 1503M 1556M 1631a 1734R 1833J 1974U 2112N 2247L 2396O 2572T 2742A 2888A 3039-',
 late:'0- 126A 239J 357F 456I 574R 685T 780E 874R 985k 1073a 1152R 1222T 1302I 1409- 1811- 1899M 1947M 2010U 2111T 2185R 2305a 2440-',
 call:'0- 114a 193M 238M 301I 361M 404M 475a 542N 603Y 703U 804-'
}
export const readings=Object.fromEntries(Object.entries(script).map(([key,text])=>{
 let previous=-Infinity
 const track=text.split(' ').map(token=>{
  const t=parseInt(token,10)*.001,code=token.at(-1),values=shapes[code==='-'?'_':code]
  if(!values||!(t>previous))throw Error('Invalid articulation '+key+' '+token)
  previous=t
  return {t,values,code}
 })
 if(track[0].t>=0)track.unshift({t:-.062,values:shapes._,code:'-'})
 return [key,track]
}))

const rest=Object.freeze({jaw:0,press:0,open:0,round:0,tuck:0,width:1,teeth:0,tongue:0})
const effort={warn2:.98,follow3:1,cry:1,watch:1,return:.97,anguish:1,surround:.99,master:1,sumitra:1,truth:.69,late:.66,call:.58,last:.72,father:.72,know:.69,longer:.69}
// A gesture can be shorter than two film exposures. Integrate the nearby
// poses, then reapply hard contacts. This has no frame history, so
// resetting, scrubbing and the 60 Hz live renderer see the same movement.
function articulate(track,u){
 const p=speakTrack(track,u)
 const keys=['jaw','open','teeth','tongue','round','width','tuck']
 const sides=[-.058,-.029,.029,.058].map(dt=>speakTrack(track,u+dt))
 for(const key of keys){
  const [a,b,c,d]=sides.map(q=>q[key])
  const avg=.34*p[key]+.24*(b+c)+.09*(a+d)
  p[key]=avg
 }
 // Close ahead of a bilabial and release progressively on the following
 // vowel. A short vowel after M must still pass through intermediate poses.
 for(let i=1;i<track.length;i++){
  const a=track[i-1],b=track[i]
  if(a.code!=='M'||b.code!=='M')continue
  const distance=Math.max(a.t-u-.022,u+.022-b.t,0)
  p.open=Math.min(p.open,8.9*Math.max(0,distance-.007))
 }
 return p
}
export function voice(takes,t){
 const take=takes.find(x=>t>=x.at-.078&&t<x.at+x.duration)
 return {speech(role){
  if(take?.role!==role||!readings[take.id])return rest
  const {id,bands}=take,u=t-take.at
  const pose=articulate(readings[id],u)
  const f=Math.round(50*u),rms=bands[0]
  const power=((rms[f-2]||0)+2*(rms[f]||0)+(rms[f+2]||0))*.0025
  const strength=effort[id]??.83
  pose.open*=strength*(.88+.16*power)
  // The intake following नहीं barely parts his lips.
  if(id==='anguish'&&u>.8){pose.open*=.39;pose.jaw*=.39;pose.teeth=0}
  pose.jaw*=strength*.70
  pose.teeth*=.52
  pose.width=1+.51*(pose.width-1)
  pose.round*=.74
  return pose
 }}
}

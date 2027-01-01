// Small strokes are outlined in CSS pixels so the inlaid designs survive
// at both HUD and title size. All marks share the same forty-eight unit die.
const radians=Math.PI/180
const rotate=(n,draw,start=0)=>Array.from({length:n},(_,i)=>'<g transform="rotate('+(start+i*360/n)+')">'+draw+'</g>').join('')
const svg=(d,c='')=>`<svg viewBox="-24 -24 48 48" class="${c}" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
export const sun=svg(
  '<circle r="17.25" stroke-width=".43"/><circle r="16.1" stroke-width=".88"/>'+
  rotate(16,'<path d="M-1.58 -16.9 0 -22.51 1.58 -16.9 0 -18.1Z" fill="currentColor" stroke-width=".15"/>')+
  rotate(16,'<circle r=".41" cy="-18.94" fill="currentColor" stroke-width="0"/>',11.25)+
  rotate(8,'<path d="M-1.84 -4 Q-6 -9 0 -15.62 Q6 -9 1.84 -4 L0 -11.77Z" stroke-width=".63"/><path d="M0 -5.21 V-12.48" stroke-width=".47"/>')+
  rotate(8,'<path d="M0 -4.81 C-3 -6 -1 -8.73 0 -10.71 C1 -8.73 3 -6 0 -4.81" stroke-width=".46"/>',22.5)+
  '<circle r="4.63" stroke-width=".84"/><circle r="3.21" stroke-width=".46"/><circle r="1.71" fill="currentColor" stroke-width="0"/>','sun')
export const flower=svg(
  rotate(8,'<path d="M0 -21 Q-10 -8 0 -5 Q10 -8 0 -21 M0 -15 V-9" stroke-width="1.2"/>')+
  '<circle r="3" fill="currentColor"/>','flower')
export const point=svg('<path d="M-20 0H6M-7 -3 1 0 -7 3 M2 0 9 -5 22 0 9 5Z" stroke-width="1.3"/><path d="M22 0 9 -2 11 0 9 2Z" fill="currentColor"/>','point')
export const knot=svg('<path d="M0 -15 8 0 0 15 -8 0ZM0 -6 2 0 0 6 -2 0Z M-16 0H-8 M8 0H16"/><path d="M-9 0 -4 3 -4 -3Z M9 0 4 3 4 -3Z" fill="currentColor"/>','knot')
const kit={
  spear:'<path d="M-15 17 9 -9M3 -10 18 -19 11 -5 6 -5Z" stroke-width="2.4"/><path d="M0 -5 6 1M-3 -2 3 4" stroke-width="1.7"/>',
  bow:'<path stroke-width="2.2" d="M-16 -15 Q-13 -14 -7 -15 C0 -17 1 -13 6 -9 L10 -5 C14 0 17 0 15 8 Q14 13 16 16"/><path d="M-15 -14 -5 5 15 16 M-15 15 14 -14 M-11 11 -17 11 -20 14 -15 15 -14 20 -11 17Z M10 -15 18 -18 15 -10 13 -13Z" stroke-width="1.5"/><path stroke-width="2.8" d="M-3 3 4 -4"/>',
  sword:'<circle cx="-6" cy="-2" r="11" stroke-width="2"/><circle cx="-6" cy="-2" r="8.5"/><circle cx="-6" cy="-2" r="2" fill="currentColor"/><path d="M-7 8Q6 0 16 -19Q17 -4 -3 11Z" fill="currentColor"/><path d="M-10 5 0 14M-5 9 -12 16M-15 14 -10 19" stroke-width="2.4"/>',
  wheel:'<circle r="17" stroke-width="2.3"/><circle r="14.47"/><circle r="4.16" stroke-width="1.8"/><circle r="1.6"/>'+rotate(12,'<path d="M0 4 V14" stroke-width="1.54"/>'),
  mace:'<g transform="rotate(39)"><path d="M0 21V-5 M-2 19H2M-4 -2H4" stroke-width="2.8"/><path d="M0 -22 2 -18 Q10 -16 10 -10 Q10 -5 5 -3H-5Q-10 -5 -10 -10Q-10 -16 -2 -18Z" stroke-width="1.5"/><path d="M-3 -17 Q-8 -9 -3 -4 M3 -17 Q8 -9 3 -4 M0 -18V-3 M-10 -11H10" stroke-width="1.34"/></g>',
  pause:'<path d="M-5 -9V9 M5 -9V9" stroke-width="3.2" />',
  volume:'<path d="M-15 -4H-10L-3 -11V11L-10 4H-15ZM3 -5 Q8 0 3 5 M7 -9 Q16 0 7 9" stroke-width="2.1"/>',
  mute:'<path d="M-15 -4H-10L-3 -11V11L-10 4H-15Z M4 -5 14 5M4 5 14 -5" stroke-width="2.1"/>',
  full:'<path d="M-11 -5V-9H-6 M6 -9H11V-5 M11 5V9H6M-6 9H-11V5" stroke-width="2.4"/>',
  guard:'<path d="M0 -16 13 -11 V-3 Q13 9 0 16 Q-13 9 -13 -3 V-11Z M0 -11V10" stroke-width="2.8"/>',
  dodge:'<path d="M-15 8 -5 0 -15 -8 M-4 10 8 0 -4 -10M7 8 17 0 7 -8" stroke-width="3.5"/>',
  target:'<circle r="10" stroke-width="1.8"/><circle r="3" fill="currentColor"/><path d="M-15 0H-7M15 0H7M0 -15V-7M0 15V7" stroke-width="2"/>',
  finish:'<path d="M0 -17 14 0 0 17 -14 0Z" stroke-width="2"/><path fill="currentColor" d="M0 -9 5 0 0 9 -5 0Z"/>',
  heavy:'<path d="M-6 -13 11 4 M-9 -6 4 9M-13 -1 -2 10 M4 -16 16 -4 11 4 -6 -13Z" stroke-width="3.3"/>'
}
export const icon=name=>svg(kit[name]||kit.bow,'icon')
export const sequence=ring=>svg(Array.from({length:7},(_,i)=>{
  const angle=194+i*360/7
  const a=[angle,angle+311].map(t=>[Math.cos(t*radians),Math.sin(t*radians)])
  const r=4.812+i*2.383
  return `<path d="M${a[0][0]*r} ${a[0][1]*r} A${r} ${r} 0 1 1 ${a[1][0]*r} ${a[1][1]*r}" stroke-width="${i===7-ring?1.7:1.1}" opacity="${i>7-ring?.59:i===7-ring?1:.28}"/>`
}).join('')+'<circle r="1.3" fill="currentColor"/>','formation')
export const finial=`<div class="finial"><i></i>${sun}<i></i></div>`
export const divide=`<div class="finial minor"><i></i>${knot}<i></i></div>`

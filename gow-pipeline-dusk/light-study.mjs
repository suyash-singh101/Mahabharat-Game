// Look-development and regression harness. Sample the same 60 Hz control
// sequence as the movie export, with every intervening draw preserved.
import {mkdirSync,writeFileSync} from 'node:fs'
import {test} from './browser.mjs'
import {pilot,replayInputs} from './native-rig/pilot.mjs'
import {frames} from './survey.mjs'

const out=process.env.OUT||'work/akash/latest'
const w=+(process.env.W||1440),h=+(process.env.H||Math.round(w*9/16))
const names=(process.env.VIEWS??'Captain,Valley,Ground,Flanks').split(',')
const poses=frames.concat([
 ...Array.from({length:12},(_,i)=>{
  const t=1.22+i*.045,a=-2.048+.433*t
  const pose=(x,y,z)=>[Math.sin(a)*(20.45-x)-Math.cos(a)*z,y,-Math.cos(a)*(20.45-x)-Math.sin(a)*z]
  return ['Horse'+i,t,pose(4.23,1.18,-3.15),pose(0,1.064,-3.35)]
 }),
 ...[[1.7,7,1.33,-.83,1.53,-1.86],[2.6,2.53,1.49,-8.61,1.48,-2.46],[1.24,3.26,2.12,1.66,1.97,-.45],[.726,7.82,.71,-5.53,1.38,-2]].map(([t,x,y,z,h,d],i)=>{
  const a=-2.048+.433*t
  const pose=(x,y,z)=>[Math.sin(a)*(20.45-x)-Math.cos(a)*z,y,-Math.cos(a)*(20.45-x)-Math.sin(a)*z]
  return ['Ride'+i,t,pose(x,y,z),pose(0,h,d)]
 }),
 ['Weave',.12,[3.43,2.11,10.21],[1.21,3.56,13.83]],
 ['Arches',.12,[.9,.88,11.73],[2.4,5.21,13.73]],
 ['Prop',.12,[2.62,1.12,10.36],[2.02,.73,13.51]],
 ['Fringe',.16,[5.13,4.36,6.92],[1.13,4.67,13.52]],
 ['Hedge',.16,[-5.66,2.64,-3.2],[-11.82,4.83,-6.66]],
 ['Avenue',.12,[6.82,1.56,17.91],[1.71,2.5,13.74]],
 ['Road',.12,[-15,1.49,-16.31],[-17.44,2.2,3.2]],
 ['Wheel',.12,[18.3,1.8,-10.3],[20.7,2.1,2.01]],
 ['Roots',.12,[2.52,1.66,10.91],[1.74,2.11,15.18]],
 ['Leaves',.12,[3.91,5.32,9.21],[1.2,6.34,13.3]],
 ['Banyan',.12,[0,1.46,4.6],[1.27,3.68,16.2]],
 ['Understory',.12,[-4.45,7.18,4.8],[-.74,3.31,12.91]],
 ['Procession',1.26,[4.2,2.71,-15.8],[8.3,2.22,-22.35]],
 ['Gilt',.17,[6.1637,2.146,-3.6024],[9.4856,2.282,-6.0361]],
 ['Banner',.3,[4.6307,3.546,-6.2283],[10.8817,3.5,-7.9239]],
 ['Relief',.17,[7.2427,3.109,-5.1474],[9.3589,2.566,-6.2828]],
 ['Ash',.55,[7.74,.767,-.204],[8.33,.617,-2.86]],
 ['Burn',1.78,[7.74,.767,-.204],[8.33,.617,-2.86]],
 ['Wake',3.09,[2.41,1.431,2.17],[9.55,1.39,-2.97]],
 ['Fires',2.96,[-2.7,1.188,-3.5],[-6.4,2.96,-19.5]],
 ['Smoke',2.13,[2.77,.78,1.9],[6,1.58,-1]],
 ['Trunk',.1,[7.4715,2.25,-4.4053],[10.4639,2.154,-7.0139]],
 ['Neck',.1,[7.6174,2.744,-7.5723],[10.3899,2.26,-7.1184]],
 ['Flank',.15,[6.5175,2.57,-10.1881],[10.603,2.13,-8.004]],
 ['Crew',.1,[8.1273,4.215,-6.0418],[10.0962,3.887,-7.2549]],
 ['Camp',.1,[4.9564,1.676,-6.5686],[10.6634,2.293,-7.997]],
 ['Gaja',.4,[5.1542,1.4,-3.3485],[10.8513,2.59,-7.8181]],
 ['Tusks',.4,[8.6285,2.22,-6.0225],[10.9898,2.36,-7.6847]],
 ['Mahout',.4,[9.445,3.71,-6.4016],[10.9969,3.65,-7.8179]],
 ['Spiral',.2,[13,358,9],[0,0,-1]],
 ['CrossingPlain',.2,[-46,192,126],[58,1.2,-133]],
 ['Overlook',.2,[43,74,-118],[23,3,-282]],
 ['Bend',.2,[56,21,-183],[99,5,-256]],
 ['Levee',.2,[23,2.9,7.4],[20,3.47,-92]],
 ['FirstLeaves',.2,[-3.75,4.86,6.3],[1.7,2.03,-8.18]],
 ['Outer',.2,[-18,8.6,29],[6.3,4.45,-26]],
 ["Pillar",0.242,[4.93,3.26,-9.71],[3.43,3.879,-13.54]],
 ["Wing",1.863,[5.67,3.99,-10.96],[6.88,4.53,-15.14]],
 ["Tusk",2.03,[11.28,3.43,-8.34],[10.372,3.947,-11.55]],
 ["Madder",1.072,[-5.23,3.854,-10.622],[-5.912,3.909,-13.98]],
 ["Harness",2.889,[-8,4.633,-11.42],[-9.875,4.745,-15.512]],
 ["Bole",4.21,[-10.34,4.77,-7.14],[-12.59,4.48,-11.172]],
 ["Pass",3.51,[6.66,4.72,-33.1],[10.32,6.43,-40.37]],
 ["Reed",0.792,[-10.33,1.974,2.13],[-12.722,3.832,-12.15]],
 ["Lance",0.672,[1.11,1.413,1.71],[4.64,3.342,-12.028]],
 ["Cross",4.131,[-5.13,4.61,-17.88],[-6.41,4.535,-13.192]],
 ['OuterCamp',.2,[-108,13,119],[-126,5,187]],
 ...[
 ['Flare',8.41,21.76,8.95,49,9.97,.298,.14],
 ['Thunder',7.828,31.6,1.746,52,7.69,.119,4.16],
 ['Cadence',8.11,50,3.74,42.5,2.12,.147,.749],
 ['Drawdown',9.28,51.18,1.12,45.7,1.51,.158,1.23],
 ['EastArc',8.857,96.2,12.81,129,23.72,.137,121],
 ['Bright',9.332,40.55,6.58,95,14.64,.36,23],
 ['Flight',10.317,81.52,19.161,125,27.4,.315,89],
 ['Night',11.682,138,14.37,172,23,.48,-21.64],
 ['Drop',12.067,86.74,12.64,121,13.281,.132,-61.55],
 ['Watch',7.268,12.3,9.44,96,15.312,.313,-3.18],
 ['Door',.113,18.6,3.74,59,4.1,.301,.44],
 ['Rush',2.06,35.3,1.581,46.7,1.67,.127,-.72],
 ['Quivers',.163,44.21,1.54,35.5,1.6,.136,-1.5],
 ['Sons',.128,114.5,4.1,95,3,.235,-12],
 ['Draw',.245,45.3,1.1,38.4,1.41,.14,2.33],
 ['OuterGuard',.648,135.7,3.63,119,2,.32,3.3],
 ['Outbound',1.63,36.6,1.96,72,12,.38,.69],
 ['Volleys',.27,3.8,1.97,120,17.92,.301,.0],
 ['Salvo',.62,62,6.16,107,19,.192,47],
 ['Volley',2.43,91,1.84,153,19.8,.723,-49],
 ['North',1.48,195.871,8.76,142,1.92,.312,3.41],
 ['Rally',2.814,15.76,14.76,71,5.72,.324,.41],
 ['Press',.122,20.452,1.637,28,1.38,.973,0],
 ['Turn',2.321,20.45,2.369,27,1.75,.873,5],
 ['Column',3.823,20.45,1.234,32,1.57,2.59,-.847],
 ['Banners',1.93,23.5,2.164,39.9,4.25,3.69,7.1],
 ['Line',3.913,37.8,2.924,50,1.13,1.67,1.52],
 ['Push',4.42,41.16,1.745,48,1.41,1.81,1.929],
 ['Breach',1.56,56.15,1.657,74,1.827,5.31,4.81],
 ['Guardwall',.25,116.67,3.28,138.16,1.48,2.234,9.71],
 ['Retreat',3.42,23.4,8.81,37,1.38,1.412,-9],
 ['Command',1.15,64.6,7.84,85,2.91,6.189,26.43],
 ['Silhouette',1.263,16.7,4.34,41,4.81,.41,1.68],
 ['Dust',1.58,18.4,.736,40,1.75,.831,-9.34],
 ['Orders',.73,2,1.13,13,1.36,2.04,1.46],
 ['Rampart',1.178,4.4,.914,18,1.67,4.431,1]
 ].map(([title,t,r,h,d,H,a,b])=>[title,t,[r*Math.sin(a),h,-r*Math.cos(a)],[d*Math.sin(a)+b*Math.cos(a),H,-d*Math.cos(a)+b*Math.sin(a)]]),
 ['Ascend',.2,[-10,60,74],[4,.4,.08]],
 ['Falcon',.2,[0,114,132],[0,1.2,-12]],
 ['RanksAbove',.2,[-28,9,16],[1,2,-55]],
 ['Daybreak',0,[0,20,0],[29.7,34.9,-95]],
 ['Golden',7.6,[0,20,0],[29.7,34.9,-95]],
 ['Dust',.3,[1,36,-2],[-9,26.3,-106]],
 ['Clearing',.3,[3,8.7,12],[30.,10.9,-91]],
 ['Lining',.3,[5,50,-41],[84,71,11]],
 ['Scud',.3,[7,18,4],[-20,39,97]],
 ['Monsoon',.3,[6,19,3],[-92,43,-13]],
 ['Canopy',.3,[0,78,0],[.01,116,1]],
 ['Freshet',.3,[-68,18,71],[51,9,-162]],
 ['Penumbra',.3,[10,99,236],[-7,17,65]],
 ['Ford',.3,[-25,21,19],[4,13,-70]],
 ['Rings',.2,[-16,18,36],[36,4,-62]],
 ['East',.2,[-2,6,4.5],[39,3.2,-18]],
 ['South',.2,[3,4,-9],[-14,2.2,38]],
 ['Horizon',.2,[-1.25,1.32,4.51],[.25,2.38,-6.75]],
 ['Plains',1.5,[-1.68,5.23,7.02],[.24,2.33,-11.4]],
 ['Armour',.44,[-.24,1.34,.53],[-1.13,1.22,.06]],
 ['Earth',.32,[-1.93,.21,1.31],[.36,.14,-2.2]],
 ['Crown',.26,[.24,1.61,.25],[-1.54,1.57,.08]],
 ['Sky',.61,[-1.26,2.74,7.2],[1.60,5.47,-6.75]],
]).filter(([key])=>names.includes(key))
const picks=(process.env.FIGHT??'36,60,95,127,195,245,336,407,434,474,610,652,683,758')
 .split(',').filter(Boolean).map(Number).sort((a,b)=>a-b)
const options=JSON.parse(process.env.TOGGLES||'{}')
const hud=!!process.env.HUD
mkdirSync(out,{recursive:true})
const report={}
await test(async page=>{
 await page.evaluate(({opts,hide})=>{
  Object.assign(__GOW__.toggles,opts)
  if(hide)__GOW__.studyRoot().parent.traverse(o=>{if(o.name&&new RegExp(hide).test(o.name))o.visible=false})
 },{opts:options,hide:process.env.HIDE})
 if(w*h>2048*1152)await page.keyboard.press('n')
 async function save(key,metadata){
  const path=out+'/'+key+'.jpg'
  const {data,...entry}=metadata
  writeFileSync(path, data?Buffer.from(data,'base64'):await page.screenshot({type:'jpeg',quality:96}))
  report[key]=entry
 }
 if(process.env.DIRECT)await page.evaluate(pilot,replayInputs)
 const looks=JSON.parse(process.env.LOOKS||'{"":{}}')
 const samples=+(process.env.SAMPLES||19)
 for(const shot of poses)for(const [suffix,params] of Object.entries(looks)){
  await save(shot[0]+suffix,await page.evaluate(async([[key,t,a,b],params,samples,direct])=>{
   const g=window.__GOW__
   Object.assign(g.toggles,params)
   if(params.leaf)g.studyRoot().traverse(o=>o.material?.userData?.leafResponse?.fromArray(params.leaf))
   if(params.grove!=null)g.studyRoot().traverse(o=>{const u=o.material?.userData?.groveFlux;if(u)u.value=params.grove})
   if(params.bark)g.studyRoot().traverse(o=>o.material?.userData?.barkResponse?.fromArray(params.bark))
   g.setTime(t)
   if(direct){
    if(params.ground){
      const height=g.studyRoot().parent.userData.footing
      a[1]+=height(a[0],a[2]); b[1]+=height(b[0],b[2])
    }
    g.resetHistory()
    for(let j=0;j<samples;j++)g.bossFrame(0,{pos:a,target:b,fov:params.angle??43})
   }else{
    if(typeof a==='string')g.setPreset(a)
    else g.setCamera(a,b)
    g.resetHistory()
    await g.waitFrames(samples)
   }
   return {camera:g.getCamera(),stats:g.getStats(),data:document.querySelector('#viewport').toDataURL('image/jpeg',.977).split(',')[1]}
  },[shot,params,samples,!!process.env.DIRECT]))
 }
 if(picks.length){
  await page.evaluate(pilot,replayInputs)
  let frame=0
  for(const end of picks){
   while(frame<=end){
    const count=Math.min(end-frame+1,48)
    const res=await page.evaluate(({count,save,clean})=>{
      let row
      for(let i=0;i<count;i++)row=window.fightStep()
      const g=window.__GOW__
      if(save)return {s:row.s,camera:g.getCamera(),stats:g.getStats(),
       data:clean?document.querySelector('#viewport').toDataURL('image/jpeg',.977).split(',')[1]:null}
    },{count,save:frame+count>end,clean:!hud})
    frame+=count
    if(res)await save('Fight'+String(end).padStart(3,'0'),res)
   }
  }
 }
 console.log(out,w,h,Object.keys(report).length,'views')
 writeFileSync(out+'/shots.json',JSON.stringify(report,null,2)+'\n')
},{w,h})

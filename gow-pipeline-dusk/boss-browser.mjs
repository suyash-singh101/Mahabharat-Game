import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {test,work} from './browser.mjs'

const out=work+'/Bosses'
mkdirSync(out,{recursive:true})
const result={}

await test(async(page,browser)=>{
  page.setDefaultTimeout(8000)
  const state=()=>page.evaluate(()=>__GOW__.boss())
  const frames=n=>page.evaluate(n=>__GOW__.waitFrames(n),n)
  const snap=async name=>page.screenshot({path:out+'/'+name+'.jpg',quality:94})
  const wait=async (fn,timeout=7000)=>page.waitForFunction(fn,null,{timeout})
  async function activeRig(){
    const r=await page.evaluate(()=>{
      const {pose,grips}=__GOW__.report()
      return [pose?.id,grips.sword.wrist,grips.shield.wrist]
    })
    assert.deepEqual(r,['0569','JORightWrist1','JOLeftWrist1'])
  }
  result.browser=browser.version()
  assert.equal((await state()).state,'ready')
  await activeRig()
  await snap('Spear-Captain')
  await page.click('#switch-enemy')
  await frames(18)
  assert.equal((await state()).index,1)
  await activeRig()
  await snap('Vajra-Guard')
  await page.click('#switch-enemy')
  await frames(18)
  assert.equal((await state()).index,2)
  await activeRig()
  await snap('Kritavarma')
  await page.click('#technique')
  await page.click('#steady')
  assert.equal(await page.locator('#steady').getAttribute('aria-pressed'),'true')
  await page.click('#steady')
  await page.click('#battle-resume')
  await page.click('#switch-enemy')
  await page.click('#challenge')
  await page.mouse.click(512,342)
  await wait(()=>__GOW__.boss().total===1)
  await page.keyboard.press('j')
  await wait(()=>__GOW__.boss().total===2)
  await page.mouse.click(512,342,{button:'right'})
  await wait(()=>__GOW__.boss().broken)
  result.ram=await state()
  assert.equal(result.ram.best,3)
  assert.equal(result.ram.action,'ram')
  assert.equal(result.ram.pose.id,'0051')
  await snap('Ram')
  await page.keyboard.press('p')
  const paused=await state()
  await page.keyboard.press('j')
  await frames(9)
  assert.deepEqual(await state(),paused)
  await page.keyboard.press('m')
  assert.equal(await page.evaluate(()=>__GOW__.getStats().sound),false)
  await page.keyboard.press('m')
  assert.equal(await page.evaluate(()=>__GOW__.getStats().sound),true)
  await page.keyboard.press('p')
  await wait(()=>__GOW__.boss().state==='lost',28000)
  await wait(()=>!document.querySelector('#bout-title').hidden)
  assert.equal((await state()).hp,0)
  assert.equal((await state()).pose.id,'0200')
  assert(await page.evaluate(()=>__GOW__.report().head[1]<.45))
  await wait(()=>__GOW__.boss().age>=2.05)
  assert(await page.evaluate(()=>{
    const {tip,player}=__GOW__.report()
    return Math.abs(tip[1]-player[1])<.18
  }))
  await snap('Loss')
  await page.keyboard.press('r')
  assert.equal((await state()).hp,100)
  assert.equal((await state()).guard,90)
  assert.equal((await state()).broken,false)
  await frames(3)
  await activeRig()
  // The group encounter borrows the same actor. Switching back must reset
  // the skeleton, materials, input and opponent without reloading the page.
  await page.click('#join-vanguard')
  await frames(5)
  assert.equal((await state()).index,3)
  await page.keyboard.press('1')
  await frames(5)
  await activeRig()

  // Replay three complete fights through actual key handlers. Trigger defense
  // from the displayed wind-up and use only normal player inputs.
  const rounds=[]
  for(let index=0;index<3;index++){
    assert.equal((await state()).index,index)
    await page.click('#challenge')
    const record=await page.evaluate(async()=>{
      const g=window.__GOW__
      let next=0, step=0, start=performance.now(), last=-1, previous='',defended=0, arrows=0
      const strokes=[],reads=[],errors=[],guards=[],grips=[],clock=[],clips=new Set()
      function press(key){
        for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}))
      }
      const sequence=['j','j','l','j','l','l','j','l','j']
      while(performance.now()-start<65000){
        const s=g.boss()
        if(s.pose)clips.add(s.pose.id)
        arrows=Math.max(arrows,s.arrows)
        if(s.incoming&&previous!==s.incoming)reads.push(s.incoming)
        previous=s.incoming
        if(s.total>last&&s.lastHit){
          errors.push(s.lastHit.errorMm)
          strokes.push(s.lastHit.id)
          const {sword,shield}=g.report().grips
          grips.push(Math.max(sword.cuffErrorMm,shield.cuffErrorMm,sword.socketErrorMm,shield.socketErrorMm))
        }
        last=s.total
        if(s.defended>defended){guards.push(s.parryErrorMm);defended=s.defended}
        if(s.state!=='fighting')break
        if(s.until>0&&s.until<.183&&s.action!=='dodge'&&s.action!=='guard')press(s.red?' ':'k')
        else if(s.canFinish)press('e')
        else if(!(s.until>0&&s.until<.53) && s.time>=next &&
          (s.until<0||s.index!==2&&s.time<1.2||['Shattered guard','Staggered','The charge'].includes(s.cue))){
          if(!s.action||s.link&&s.age>=s.link-.07||s.reply){
            press(s.charge===100?'u':sequence[step++%sequence.length])
            next=s.time+.19
          }
        }
        clock.push(performance.now())
        await g.waitFrames(1)
      }
      const delta=clock.slice(1).map((t,i)=>t-clock[i]).sort((a,b)=>a-b)
      return {final:g.boss(),strokes,reads,clips:[...clips],errors,guards,grips,arrows,ms:Math.round(performance.now()-start),frames:clock.length,
        observedFPS:1000*(clock.length-1)/(clock.at(-1)-clock[0]),p99:delta[Math.floor(delta.length*.99)]}
    })
    console.log('Boss',index+1,record.final.state,record.reads,record.frames,'frames',record.observedFPS.toFixed(1),'fps')
    assert.equal(record.final.state,'won')
    assert(record.clips.includes('0035')&&record.clips.includes('0053'))
    assert.equal(record.final.phase,2)
    assert(record.final.defended>0 && record.final.evaded>0)
    assert(record.strokes.includes('burst') && record.strokes.at(-1)==='finish')
    assert(record.final.best>=3)
    assert(record.errors.every(x=>x<1))
    assert(record.guards.every(x=>x<1))
    assert(record.grips.every(x=>x<1))
    if(index===2){
      assert(record.reads.includes('shot')&&record.reads.includes('volley'))
      assert(record.arrows>=8&&record.arrows<=28)
    }
    else if(index)assert(record.reads.includes('elephant')&&record.reads.includes('slam'))
    else assert(record.final.broken)
    rounds.push(record)
    await wait(()=>!document.querySelector('#bout-title').hidden)
    await snap(['Advance','Breach','Victory'][index])
    await page.click('#challenge')
  }
  result.rounds=rounds
  assert.equal((await state()).index,0)
  await page.keyboard.press('b')
  await frames(3)
  assert.equal((await state()).active,false)
  assert.equal(await page.evaluate(()=>__GOW__.preset),'Vista')
  await page.click('#boss-enter')
  await page.keyboard.press('2')
  await frames(3)
  assert.equal((await state()).index,1)
  await page.keyboard.press('Enter')
  await frames(7)
  assert.equal((await state()).state,'fighting')
  await page.keyboard.press('Escape')
  await page.click('#quit-boss')
  await page.keyboard.press('d')
  await frames(3)
  assert.equal(await page.evaluate(()=>__GOW__.drill().active),true)
  await page.keyboard.press('Escape')
  await page.keyboard.press('1')
  result.resources=await page.evaluate(async()=>{
    const g=__GOW__
    g.setPaused(true);g.setTime(1.45);await g.waitFrames(8)
    const {shield,speartips}=g.report()
    return {error:Math.hypot(...shield.map((k,i)=>k-speartips[0][i]))*1e3,
      network:performance.getEntriesByType('resource').filter(o=>o.name.startsWith('http')).length}
  })
  if(process.env.OFFLINE)assert.equal(result.resources.network,0)
  assert(result.resources.error<1)
},{w:1440,h:810,boss:true})

await test(async page=>{
  const state=()=>page.evaluate(()=>__GOW__.boss())
  const frames=n=>page.evaluate(n=>__GOW__.waitFrames(n),n)
  await page.tap('#challenge')
  await frames(10)
  await page.tap('[data-act="light"]')
  await page.waitForFunction(()=>__GOW__.boss().total===1)
  await page.tap('[data-act="light"]')
  await page.waitForFunction(()=>__GOW__.boss().total===2)
  await page.tap('[data-act="heavy"]')
  await page.waitForFunction(()=>__GOW__.boss().broken)
  await page.screenshot({path:out+'/Touch.jpg',quality:94})
  assert.equal((await state()).action,'ram')
  await page.tap('#boss-pause')
  result.layout=[]
  for(const [width,height] of [[320,640],[390,844],[724,800],[820,1180],[844,390],[1280,720]]){
    await page.setViewportSize({width,height})
    await frames(2)
    const layout=await page.evaluate(()=>{
      const query=s=>[...document.querySelectorAll(s)].map(o=>o.getBoundingClientRect()).filter(b=>b.width)
      const contained=b=>b.left>=-1&&b.right<=innerWidth+1
      const panels=query('#bars,.guide,.guide-controls button')
      return {viewport:[innerWidth,innerHeight],fit:panels.every(contained)}
    })
    assert(layout.fit)
    result.layout.push(layout)
  }
  await page.tap('#restart')
  await page.tap('#challenge')
  await page.tap('[data-act="dodge"]')
  assert.equal((await state()).action,'dodge')
  await page.tap('#boss-exit')
  assert.equal((await state()).active,false)
},{w:390,h:844,touch:true,boss:true})
writeFileSync(out+'/checks.json',JSON.stringify(result,null,2)+'\n')
console.log('Boss inputs, transitions, outcome, contacts, touch, layout and film restore passed')

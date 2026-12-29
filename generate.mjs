import {roles,roundTwo,readings,kingVoices} from './cast.mjs'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
const key=process.env.SARVAM_API_KEY
if(!key)throw Error('Set SARVAM_API_KEY before generating auditions')
mkdirSync('public/auditions',{recursive:true})
for(const [index,role] of roles.entries())for(const speaker of [...role.voices,...roundTwo[index]])for(const tag of ['neutral',role.emotion]){
 const text=tag==='neutral'?role.line:'<'+tag+'>'+role.line+'</'+tag+'>'
 await generate(speaker,tag,text,roundTwo[index].includes(speaker)?{pace:[.9,.86,.97][index],pitch:[-.05,-.14,.03][index]}:{})
}
for(const take of readings)await generate('mukul_hi_suspense',take.id,take.text,{pace:take.pace,pitch:-.05})
for(const speaker of kingVoices){
 const line=roles[1].line
 await generate(speaker,'king-neutral',line,{pace:.89,pitch:-.10})
 await generate(speaker,'king-fear','<fear>'+line+'</fear>',{pace:.96,pitch:-.10})
}
async function generate(speaker,tag,text,options){
 const path='public/auditions/'+speaker+'-'+tag+'.wav'
 if(existsSync(path))return
 const response=await fetch('https://api.sarvam.ai/text-to-speech',{method:'POST',headers:{'api-subscription-key':key,'Content-Type':'application/json'},body:JSON.stringify({text,speaker,...options,model:'bulbul:v4-pro',language_code:'hi-IN',output_audio_codec:'wav'}),signal:AbortSignal.timeout(90000)})
 console.log(path,response.status)
 if(!response.ok){console.log((await response.text()).replaceAll(key,'[hidden]').slice(0,260));process.exit(1)}
 const bytes=Buffer.from((await response.json()).audios[0],'base64')
 if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.length<1000)throw Error('Invalid audio')
 writeFileSync(path,bytes)
}

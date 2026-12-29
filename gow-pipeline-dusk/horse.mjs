import { detail } from './horse-detail.mjs'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const $ = s => document.querySelector(s)
const stage = $('main'), slider = $('input')
const scene = new T.Scene(), camera = new T.PerspectiveCamera(34,1,.02,100)
const renderer = new T.WebGLRenderer({alpha:true,antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
stage.append(renderer.domElement)
const controls = new OrbitControls(camera,renderer.domElement)
controls.maxPolarAngle = Math.PI/2
controls.enableDamping = true
controls.minDistance = .45
controls.maxDistance = 18
let rear=false, closeUp=false
function reset(){
  closeUp=false
  controls.target.set(0,rear?1.56:1.13,0)
  camera.position.set(1,.14,.42).normalize().multiplyScalar(Math.max(rear?6.15:4.65,6.25/camera.aspect)).add(controls.target)
  controls.update()
}
$('#reset').onclick = reset
new ResizeObserver(()=>{
  const w=stage.clientWidth,h=Math.max(1,stage.clientHeight)
  camera.aspect=w/h
  camera.updateProjectionMatrix()
  renderer.setSize(w,h,false)
  reset()
}).observe(stage)
scene.add(new T.HemisphereLight(0xfffaff,0xdbc3b2,1.55))
function light(x,y,z,color,power){
  const l=new T.DirectionalLight(color,power)
  l.position.set(x,y,z)
  scene.add(l)
  return l
}
const sun=light(4,7,4,0xffebd2,2.3)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3})
sun.shadow.normalBias=.008
light(-3,4,-2,0xffe1bd,3)
light(1,2,-4,0xcce3ff,.75)
const floor=new T.Mesh(new T.PlaneGeometry(100,100),new T.ShadowMaterial({opacity:.48}))
floor.rotation.x=-Math.PI/2
floor.receiveShadow=true
scene.add(floor)

const url=new URL('./assets/horses/arabian-horse.glb',import.meta.url).href
new GLTFLoader().load(url,({scene:model,animations})=>{
  $('#status').remove()
  model.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false}})
  scene.add(model)
  const enhance=detail(model)
  function compare(on){
    enhance(on)
    $('#original').setAttribute('aria-pressed',String(!on))
    $('#enhanced').setAttribute('aria-pressed',String(on))
  }
  $('#original').onclick=()=>compare(false)
  $('#enhanced').onclick=()=>compare(true)
  compare(true)
  const head=model.getObjectByName('Head'), center=new T.Vector3(), offset=new T.Vector3()
  function focus(){
    center.set(0,1.76,1.12).applyMatrix4(headInverse).applyMatrix4(head.matrixWorld)
    offset.subVectors(center,controls.target)
    controls.target.copy(center)
    camera.position.add(offset)
  }
  const skin=model.getObjectByProperty('isSkinnedMesh',true).skeleton
  const headInverse=skin.boneInverses[skin.bones.indexOf(head)]
  $('#face').onclick=()=>{
    closeUp=true
    focus()
    camera.position.set(1,.09,.52).normalize().multiplyScalar(Math.max(1.64,1.65/camera.aspect)).add(center)
    controls.update()
  }
  const mixer=new T.AnimationMixer(model)
  let action,playing=true
  function playback(on){
    playing=on
    $('#play').textContent=on?'Pause':'Play'
  }
  for(const clip of animations){
    const button=document.createElement('button')
    button.textContent=clip.name
    button.onclick=()=>{
      if(rear !== (clip.name==='Rear')){
        rear=!rear
        if(!closeUp){
        const shift=rear ? .43 : -.43
        controls.target.y+=shift
        camera.position.y+=shift
        const factor=Math.max(rear?6.15:4.65,6.25/camera.aspect)/Math.max(rear?4.65:6.15,6.25/camera.aspect)
        camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
        }
      }
      mixer.stopAllAction()
      action=mixer.clipAction(clip).reset().play()
      playback(true)
      for(const b of $('nav').children)b.setAttribute('aria-pressed',String(b===button))
    }
    $('nav').append(button)
  }
  $('nav button').click()
  $('#play').onclick=()=>playback(!playing)
  slider.oninput=()=>{
    playback(false)
    action.time=Number(slider.value)*action.getClip().duration
    mixer.update(0)
  }
  let last=performance.now()
  renderer.setAnimationLoop(now=>{
    const dt=Math.min(.1,Math.max(0,(now-last)/1000))
    last=now
    if(playing)mixer.update(dt*Number($('select').value))
    const duration=action.getClip().duration
    slider.value=action.time/duration
    $('output').value=action.time.toFixed(2)+' / '+duration.toFixed(2)+' s'
    if(closeUp){model.updateMatrixWorld();focus()}
    controls.update()
    renderer.render(scene,camera)
  })
},undefined,error=>{
  console.error(error)
  $('#status').textContent='Could not load the horse. Check the GLB path.'
})

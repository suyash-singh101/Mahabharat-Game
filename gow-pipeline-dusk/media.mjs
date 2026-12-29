// Runtime URLs shared by Vite and the serverless classic-script packer.
// Large sources (staging .blend, original films and work renders) stay local.
import {fileFor,soundNames} from '../combat-sounds.mjs'
const dusk='/gow-pipeline-dusk/'
export const battleMedia={
  CombatPrince:[dusk+'assets/Abhimanyu-Grip.glb'],
  Vanguard:[dusk+'assets/Enemies/Vanguard-Einherjar.glb'],
  Abhimanyu:[dusk+'assets/Abhimanyu.glb'],
  Enemies:['Spearman-A','Spearman-B','Archer-A','Archer-B','Elephant-A','Elephant-B'].map(name=>dusk+'assets/Enemies/'+name+'.glb'),
  Wreckage:['Coals','Rail'].map(name=>dusk+'assets/Dusk/'+name+'.glb'),
  Field:['boughs','soot','dust','cinder'].map(name=>dusk+'assets/Dusk/'+name+'.ktx2'),
  Basis:[dusk+'assets/basis/basis_transcoder.js',dusk+'assets/basis/basis_transcoder.wasm'],
  Colour:['D65','P3'].map(name=>dusk+'assets/Akasha/'+name+'.bin'),
  Cavity:[dusk+'assets/Akasha/Banyan.bin',dusk+'assets/Akasha/Squall.bin',dusk+'assets/Akasha/Nali.bin',dusk+'assets/Akasha/Indices.bin',dusk+'assets/Akasha/Visibility.bin',dusk+'assets/Akasha/Agni.bin',dusk+'assets/Akasha/Rain.bin',dusk+'assets/Akasha/Rajas.bin',dusk+'assets/Akasha/Retinue.bin',dusk+'assets/Akasha/Reserve.bin',dusk+'assets/Akasha/Vayu.bin',dusk+'assets/Akasha/Yutha.bin',dusk+'assets/Akasha/Ruts.bin',dusk+'assets/Akasha/Flex.bin',dusk+'assets/Akasha/Fist.bin',dusk+'assets/Akasha/Fascia.bin',dusk+'assets/Akasha/Arabian.bin'],
  Akasha:[
    ...['Monsoon','Loess','Star'].map(name=>dusk+'assets/Akasha/'+name+'.png'),
    ...['Loess-NRA','Forge','Hide','Callus','Dermis','Folds','Striae','Cortex','Patra','Teak','Scree','Scree-NH','Pile'].map(name=>dusk+'assets/Akasha/'+name+'.ktx2'),
  ],
  Soil:[dusk+'soil-loam.png',dusk+'soil-gravel.ktx2'],
  Foley:[dusk+'assets/Foley.m4a'],
}
// Existing Charge assets are already copied by Vite's public directory.
export const chariotMedia=['elephant_ultra.glb','chariot_kaurava.glb','warhorse_bay.glb',
 'sumitra_ultra.glb','sumitra_body_orm.ktx2','sumitra_body_bump.ktx2'].map(name=>'/charge-ultra/models/'+name)
export const combatSounds=soundNames.map(name=>'/combat/'+fileFor(name))

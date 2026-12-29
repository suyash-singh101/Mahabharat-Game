// Offline only. Build from the repository root with
// node gow-pipeline-dusk/akasha/bake-road.mjs
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const path='work/akash/road'
mkdirSync('work/akash',{recursive:true})
execFileSync(process.env.CXX??'clang++',['-std=c++17','-Wall','-O3','-ffast-math','akasha/road.cpp','-o',path])
const src=execFileSync(path,[],{maxBuffer:32<<20,stdio:['ignore','pipe','inherit']})
assert.equal(src.length,2048*2048*3)
const bin=gzipSync(src,{level:9})
writeFileSync('assets/Akasha/Ruts.bin',bin)
console.log('14.4 × 40.8 m · '+bin.length+' bytes')

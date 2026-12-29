// Offline only. Build from the repository root with
// node gow-pipeline-dusk/akasha/bake-silt.mjs
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const path='work/akash/rajas'
mkdirSync('work/akash',{recursive:true})
execFileSync(process.env.CXX??'clang++',['-std=c++17','-Wall','-O3','-ffast-math','akasha/rajas.cpp','-o',path])
const src=execFileSync(path,[],{maxBuffer:32<<20,stdio:['ignore','pipe','inherit']})
assert.equal(src.length,256*320*56)
const bin=gzipSync(src,{level:9})
writeFileSync('assets/Akasha/Rajas.bin',bin)
console.log('64 frames · '+bin.length+' bytes')

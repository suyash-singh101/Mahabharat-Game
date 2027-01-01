import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

export const digest = data => createHash('sha256').update(data).digest('hex')
const dir = resolve('node_modules/.cache/dusk-media')

// Content keys cover both the source bytes and the codec. Use a temporary
// file so an interrupted build cannot publish a partial cache entry.
export async function cached(codec, source, build) {
  const key = digest(codec + digest(source))
  const file = resolve(dir, key)
  if (existsSync(file)) {
    const entry = readFileSync(file)
    const body = entry.subarray(64)
    if (entry.toString('hex',0,32) === key && digest(body) === entry.toString('hex',32,64)) return body
  }
  const data = await build(source)
  mkdirSync(dir, { recursive:true })
  const temp = file+'.'+process.pid
  writeFileSync(temp, Buffer.concat([Buffer.from(key+digest(data),'hex'), data]))
  renameSync(temp, file)
  return data
}

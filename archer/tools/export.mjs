// A self-contained offline viewer. Only these assets are included, never
// the cinematic, development references, project files, or other trials.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { build } from 'vite'
const data = (name, mime) => 'data:' + mime + ';base64,' + readFileSync(name).toString('base64')
const files = {}
for (const file of ['suit.glb', 'head.glb', 'face.webp', 'head.webp', 'suit.webp', 'torso.webp']) {
  files[file] = data('archer/assets/' + file, file.endsWith('.glb') ? 'model/gltf-binary' : 'image/webp')
}
const compilation = await build({
  configFile: false,
  publicDir: false,
  base: './',
  build: {
    write: false,
    minify: true,
    assetsInlineLimit: 1e6,
    reportCompressedSize: false,
    rollupOptions: { input: 'archer.html', output: { codeSplitting: false } },
  },
})
const compiled = Array.isArray(compilation) ? compilation[0] : compilation
const entry = compiled.output.find((x) => x.isEntry)
const style = compiled.output.find((x) => x.fileName.endsWith('.css'))
let page = readFileSync('archer.html', 'utf8')
const credits = ['node_modules/three/LICENSE', 'node_modules/@fontsource/cinzel/LICENSE']
  .map((x) => readFileSync(x, 'utf8'))
  .concat(
    'Local character study. Geometry reconstructed with Hunyuan3D-2mv. Output use and distribution exclude the EU, UK and South Korea. Terms at https://huggingface.co/tencent/Hunyuan3D-2mv/blob/main/LICENSE',
  )
  .join('\n')
page = page
  .replace('./chakra.svg', data('public/chakra.svg', 'image/svg+xml'))
  .replace(/<link rel="stylesheet".*?>/, () => '<style>' + style.source + '</style>')
  .replace(
    /<script type="module".*?<\/script>/,
    () =>
      '<script id="bundle" type="application/json">' +
      JSON.stringify(files) +
      '</script>\n<script type="module">' +
      entry.code.replaceAll('</script', '<\\/script') +
      '</script>\n<!--\n' +
      credits +
      '\n-->',
  )
mkdirSync('output', { recursive: true })
writeFileSync('output/Abhimanyu-Archer.html', page)
console.log('output/Abhimanyu-Archer.html', Buffer.byteLength(page), 'bytes')

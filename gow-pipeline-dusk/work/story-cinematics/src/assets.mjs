// Vite resolves the same URLs for the game that tools/build.mjs inlines for file://.
// In portable file:// builds window.journeyAsset resolves local blobs; in Vite dist/
// builds vite.config.mjs emits story media under /story-media/.
export function asset(file) {
 if (typeof window !== 'undefined' && typeof window.journeyAsset === 'function') {
  return window.journeyAsset('/story-media/' + file)
 }
 if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.PROD) {
  return new URL('./story-media/' + file, document.baseURI).href
 }
 return new URL(`../media/${file}`,import.meta.url).href
}
export async function loadArt(names){
 const pairs=await Promise.all([...new Set(names)].map(async name=>{
  const img=new Image()
  img.src=asset(name+'.webp')
  await img.decode()
  return [name,img]
 }))
 return Object.fromEntries(pairs)
}
// Only approved cells are shipped from the revised storyboards.
export const individual=id=>/^(bhima|home|duel)\d$/.test(id)
export const sheet=id=>individual(id)?id:id.slice(0,-1)

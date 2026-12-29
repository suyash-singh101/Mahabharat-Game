import cast from './abhi-cast.json' with { type: 'json' }
import selected from '../selected-cast.json' with { type: 'json' }

const ids = Object.keys(cast)
export const lead = ids.find((id) => cast[id].speaker === selected.Abhimanyu)
if (!lead) throw new Error('The selected Abhimanyu voice has no opening mix')
export const voices = [lead, ...ids.filter((id) => id !== lead)]
export function selectVoice(id) {
  return voices.includes(id) ? id : lead
}
export function mixFor(id) {
  const voice = selectVoice(id)
  return voice === lead ? './prologue.m4a' : './prologue-' + voice + '.m4a'
}

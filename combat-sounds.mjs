// Leading silence in each local recording, in seconds.
export const offsets = { swing: 0, strike: .045, hit: .074, guard: 0, parry: .074, roll: .024, windup: .072 }
export const fileFor = name => name === 'ranks' ? 'ranks.mp3' : name + '.wav'
export const soundNames = ['ranks', ...Object.keys(offsets)]

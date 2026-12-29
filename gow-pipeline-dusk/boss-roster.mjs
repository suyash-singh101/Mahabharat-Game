// All durations are in combat seconds. The simulation freezes this clock on impact.
export const captains = [
  {
    name: 'Spear Captain', life: 365, guard: 90, scale: 1.04,
    title: 'The first breach', phase: 'Shattered guard',
    opening: 'Chain two light cuts into a heavy shield ram.',
    attacks: [['thrust', 'rush', 'thrust', 'feint'], ['double', 'sweep', 'feint', 'rush']],
  },
  {
    name: 'Vajra Guard', life: 505, guard: 155, scale: 1.15,
    title: 'The elephant line', phase: 'The charge',
    opening: 'Evade his ground strike. Punish the recovery.',
    attacks: [['slam', 'double', 'rush', 'feint'], ['elephant', 'sweep', 'double', 'slam', 'rush']],
  },
  {
    name: 'Kritavarma', life: 465, guard: 123, scale: 1.09, archer: true,
    title: 'A familiar bow', phase: 'Rain of arrows',
    opening: 'Deflect his arrow, then strike to close the gap.',
    attacks: [['shot', 'volley', 'pair', 'shot'], ['volley', 'fan', 'pair', 'shot']],
  },
]

import {fightingRadius} from './arena.mjs'

// An adaptation of Drona Parva XXXII–XLVII. The ring divisions and
// challenges are original to this game. A passage ends on a win,
// never because the music finished or the chariot passed a distance marker.
export const rings = [
  'The breach', 'The last answer', 'Beyond the gate', 'A father’s order',
  'On foot', 'The wheel', 'The last duel',
]
export const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

const line = (at, duration, speaker, text, voice) => ({ at, duration, speaker, text, voice })
const beat = (at, duration, key, label, effect, extra = {}) => ({ at, duration, key, label, effect, ...extra })
const rider = (name, hp, style, side, pace = 1) => ({name, hp, style, side, pace})
const foot = (i, name, hp, style, shield = 0, scale = 1) => ({i, name, hp, style, scale,
  shield:shield||(style==='mace'?0:style==='swift'?23:27),
  weapon:style==='mace'?'mace':style==='swift'?'sword':'spear'})
const exchange = (id, ring, weapon, duration, data) => ({id, ring, weapon, duration, kind:'scene', ...data})
const ride = (id, ring, objective, riders, data = {}) => ({id, ring, weapon:'bow', kind:'ride', objective, riders, ...data})
const fight = (id, ring, weapon, objective, unit, data = {}) => ({id, ring, weapon, kind:'fight', objective, unit, radius:fightingRadius(id), ...data})

// Only playable actions are on the simulation clock. "exit" identifies
// the sequence the presentation layer can play between checkpoints.
export const interludes = {
  opening: {title:'The thirteenth day'},
  gate:    {title:'The gate closes', caption:'Jayadratha holds Bhima at the breach.'},
  order:   {title:'The father’s order', caption:'Duryodhana sends six bowmen against his son’s killer.'},
  counsel: {title:'The bow', caption:'Drona signals Karna to strike from behind.'},
  silence: {title:'The last duel', caption:'Dushasana’s son steps into the circle.'},
  lament:  {title:'Abhimanyu', caption:'Kurukshetra   ·   The thirteenth day'},
}

export const scenes = [
  exchange('charge', 1, 'bow', 11.8, {
    title: true, checkpoint: true,
    lines: [line(.24, 3.55, 'Abhimanyu', 'Then follow me. I’ll clear a path.', 'resolve')],
    beats: [
      beat(3.8, 2.4, 'light', 'Cut the standard', 'pennant', {contact:.267,miss:.39}),
      beat(7.8, 2.3, 'dodge', 'Slip the spear wall', 'swerve', {contact:.342,miss:.941}),
    ],
    cues: [[.08,'conch'], [2.35,'draw'], [6.88,'warning'], [10.55,'answer']],
  }),
  ride('road', 1, 'Clear a path for Bhima', [
    rider('Prince of Ashmaka', 185, 'archer', 1, .84),
    rider('Shalya', 245, 'shield', -1, .85),
  ], {checkpoint:true, teach:'arrows', stagger:4.4, lines:[
    line(.4, 4.75, 'Sanjaya', 'Bhima had promised to follow close behind.', 'promise'),
  ]}),
  exchange('boarding', 1, 'bow', 8.28, {
    beats:[
      beat(1.45, 2.24, 'guard', 'Catch the shaft', 'bind', {contact:.136,miss:.155}),
      beat(4.38, 2.63, 'heavy', 'Drive him back', 'throw', {hold:.794,contact:.517,miss:.396}),
    ],
    cues:[[.18,'collision'], [3.93,'strain'], [7.72,'answer']],
  }),
  ride('pursuit', 2, 'Drive back the chariots', [
    rider('Dushasana', 285, 'volley', -1),
    rider('Karna', 360, 'bowman', 1, 1.09),
  ], {title:true, checkpoint:true, teach:'switch', stagger:3.6, hazard:'barrage', exit:'gate' }),
  ride('crossfire', 3, 'Silence both flanks', [
    rider('Vrishasena', 355, 'bowman', -1, 1.13),
    rider('Rukmaratha', 310, 'volley', 1, 1.12),
  ], {title:true, checkpoint:true, teach:'focus', hazard:'barrage', stagger:.55 }),
  exchange('bull', 3, 'bow', 7.8, {
    beats:[beat(1.18, 2.06, 'dodge', 'Pull the reins', 'swerve', {contact:.317,miss:.756}),
      beat(4.1, 2.02, 'light', 'Loose at the rider', 'mahout', {contact:.259,miss:.649})],
    cues:[[.1,'trumpet'], [3.24,'thunder'], [6.57,'crash']],
  }),
  ride('prince', 4, 'Break the prince’s escort', [
    rider('Royal escort', 205, 'shield', 1, 1.15),
    rider('Lakshmana', 446, 'prince', -1, 1.2),
  ], {title:true, checkpoint:true, stagger:3.672, hazard:'tusks', exit:'order' }),
  ride('six', 4, 'Break through the encirclement', [
    rider('Brihadbala', 468, 'prince', 1, 1.23),
    rider('Kritavarma', 366, 'volley', -1, 1.16),
    {...rider('Kripa', 212, 'bowman', -1, .94),mount:'howdah'},
    {...rider('Ashwatthama', 262, 'volley', 1, .96),mount:'howdah'},
  ], {checkpoint:true, stagger:0, hazard:'six', teach:'burst', exit:'counsel' }),
  exchange('wreck', 5, 'bow', 12.75, {
    checkpoint:true, title:true, startAt:3.524,
    beats:[beat(8.58, 2.38, 'dodge', 'Leap clear', 'leap', {contact:.27,missAt:10.695})],
    cues:[[3.618,'draw'], [5.15,'arrowClose'], [5.57,'snap'], [6.64,'rain'], [7.197,'crash'], [10.695,'ground'], [10.976,'steel'],[11.278,'land']],
  }),
  fight('vanguard', 5, 'sword', 'Shatter the spear line', [
    foot(0, 'Spearman', 112, 'jab'), foot(1, 'Flanker', 130, 'swift', 0, 1.02),
    foot(2, 'Spear captain', 238, 'captain', 63, 1.1),
  ], {checkpoint:true, teach:'blade', grace:1.82}),
  fight('chargeLane', 5, 'sword', 'Turn the elephant against its guard', [
    foot(1, 'Tusker guard', 213, 'swift', 42, 1.05),
    foot(0, 'Pikeman', 166, 'jab', 0, 1.06),
    foot(2, 'Vajra guard', 270, 'brute', 86, 1.14),
  ], {checkpoint:true, teach:'tusks', hazard:'elephant'}),
  fight('rain', 5, 'sword', 'Cut through the royal guard', [
    foot(0, 'Royal guard', 186, 'swift', 38),
    foot(1, 'Flanker', 191, 'jab', 0, 1.09),
    foot(2, 'Shield captain', 325, 'captain', 112, 1.13),
  ], {checkpoint:true, hazard:'rain', teach:'rain',relief:[
    foot(0, 'Royal pikeman', 139, 'jab', 30, 1.04),
    foot(1, 'Royal swordsman', 131, 'swift', 38),
  ]}),
  exchange('disarm', 6, 'sword', 10.55, {
    title:true, checkpoint:true,
    beats:[beat(3.454, 1.49, 'guard', 'Cover your face', 'cover', {contactAt:4.2,missAt:4.2}),
      beat(7, 1.52, 'finish', 'Lift the wheel', 'lift', {wait:true,hold:.668})],
    cues:[[1.52,'arrowClose'], [1.97,'steelBreak'], [3.5,'rain'], [4.2,'shieldBreak'], [6.28,'wood']],
  }),
  fight('wheel', 6, 'wheel', 'Drive the rim through their shields', [
    foot(0, 'Standard bearer', 192, 'jab', 75), foot(1, 'Vanguard', 237, 'swift', 60, 1.08),
    foot(2, 'Royal guard', 315, 'captain', 112, 1.13),
  ], {checkpoint:true, teach:'wheel', hazard:'shots'}),
  fight('drona', 6, 'wheel', 'Drive Drona’s guard back', [
    foot(2, 'Drona’s sentinel', 392, 'brute', 135, 1.15),
    foot(0, 'Retainer', 224, 'swift', 50, 1.06),
    foot(1, 'Retainer', 228, 'jab', 55, 1.08),
  ], {checkpoint:true, hazard:'cross',relief:[
    foot(1, 'Pursuer', 172, 'swift', 45, 1.08),
    foot(0, 'Drona’s pikeman', 187, 'jab', 72, 1.02),
  ]}),
  exchange('splinter', 7, 'wheel', 9.52, {
    title:true, checkpoint:true,
    beats:[beat(1.166, 2.02, 'guard', 'Brace the wheel', 'brace', {hold:.691,contactAt:2.32,missAt:2.32}),
      beat(5.97, 1.46, 'finish', 'Lift the gada', 'take', {wait:true,hold:.533})],
    cues:[[.37,'war'], [1.71,'rain'], [2.32,'wood'], [2.76,'rain'], [3.31,'wheelBreak'], [5.15,'ring']],
  }),
  fight('gada', 7, 'mace', 'Break Ashwatthama’s chariot', [
    foot(0, 'Gandhara spearman', 194, 'jab', 38),
    foot(1, 'Gandhara captain', 247, 'swift', 73, 1.08),
  ], {checkpoint:true, teach:'mace', hazard:'cart', cart:true}),
  fight('kalikeya', 7, 'mace', 'Defeat Kalikeya', [
    foot(1, 'Swordsman', 176, 'swift', 0, 1.03),
    foot(0, 'Spearman', 175, 'jab', 0, 1.05),
    foot(2, 'Kalikeya', 421, 'brute', 120, 1.15),
  ], {checkpoint:true, hazard:'cross', exit:'silence',relief:[
    foot(1, 'Gandhara pikeman', 152, 'jab', 42),
    foot(0, 'Gandhara swordsman', 164, 'swift', 51, 1.09),
  ]}),
  fight('duel', 7, 'mace', 'Bring him down', [
    foot(2, 'Dushasana’s son', 984, 'mace', 0, 1.13),
  ], {checkpoint:true, teach:'duel', grace:1.32, final:true}),
  exchange('fall', 7, 'mace', 7.62, {
    exit:'lament',
    beats:[beat(4.307,2.72,'heavy','Rise', 'rise', {hold:1.012,contactAt:5.304,missAt:5.304,harmless:true})],
    cues:[[.17,'mutual'], [1.13,'ground'], [2.23,'breath'], [4.71,'drag'], [6.33,'step'], [7.59,'lastBlow']],
  }),
]
export const sceneById = Object.fromEntries(scenes.map((s, i) => [s.id, {...s, index:i}]))
export const settings = {
  story:   { hurt:.55, pace:.85, window:.33, heal:34, floor:86, timing:1.32 },
  warrior: { hurt:1, pace:1, window:.235, heal:22, floor:63, timing:1 },
  heroic:  { hurt:1.35, pace:1.17, window:.174, heal:9, floor:45, timing:.8 },
}

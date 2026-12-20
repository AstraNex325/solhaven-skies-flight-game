// Solhaven Skies — catalogue data: modes, campaign, biomes, aircraft, achievements.
// Every count shown in the title, menu and README is derived from these tables.

export const GAME_TITLE = 'Solhaven Skies';

export const MODES = [
  { id: 'ring-circuit', name: 'Ring Circuit', icon: '◎', goal: 'Thread 12 amber rings over the coast town',
    detail: 'Centre hits build your combo. Miss a ring and it stays lit — circle back for it.',
    biome: 'solhaven-coast', aircraft: 'pipit', targets: 12, kind: 'ring' },
  { id: 'parcel-post', name: 'Parcel Post', icon: '▣', goal: 'Drop 6 mail crates onto harbour targets',
    detail: 'Read the wind ribbon, release early, and let each crate drift onto the bullseye.',
    biome: 'solhaven-coast', aircraft: 'packhorse', targets: 6, kind: 'cargo' },
  { id: 'canyon-gates', name: 'Canyon Gates', icon: '⛰', goal: 'Slalom 10 gates down the Copper Canyon river',
    detail: 'Bank hard between the mesas. The river is your racing line; the walls are not.',
    biome: 'copper-canyon', aircraft: 'dragonfly', targets: 10, kind: 'ring' },
  { id: 'harbour-approach', name: 'Harbour Approach', icon: '🛬', goal: 'Land on runway 27 at dusk, scored out of 1000',
    detail: 'Gear, flaps, PAPI lights and a gentle flare. Touchdown zone and sink rate decide.',
    biome: 'emberlight-harbour', aircraft: 'pipit', targets: 1, kind: 'landing' },
  { id: 'tempest-run', name: 'Tempest Run', icon: '⚡', goal: 'Chase 8 beacon gates through the storm',
    detail: 'Rain, lightning and a gusting crosswind over the Tempest Isles. Keep the wings level.',
    biome: 'tempest-isles', aircraft: 'falconet', targets: 8, kind: 'ring' },
  { id: 'orb-drift', name: 'Orb Drift', icon: '✦', goal: 'Gather 14 sky orbs in free flight',
    detail: 'No clock, no course: drift the thermals of the Frostpeak Alps and collect every orb.',
    biome: 'frostpeak-alps', aircraft: 'condor', targets: 14, kind: 'orb' },
];

export const BIOMES = [
  { id: 'solhaven-coast', name: 'Solhaven Coast', blurb: 'Whitewashed harbour town, striped lighthouse, turquoise bay',
    skyTop: [0.16, 0.45, 0.86], skyHorizon: [0.78, 0.90, 0.98], sun: [1.0, 0.96, 0.86], sunDir: [-0.55, 0.72, -0.42],
    fog: [0.74, 0.87, 0.96], fogNear: 900, fogFar: 5200, sea: 0, hills: 55, mountains: 150, town: true, trees: 260,
    palette: { sand: [0.93, 0.84, 0.60], grass: [0.30, 0.66, 0.30], field: [0.62, 0.78, 0.32], forest: [0.13, 0.42, 0.24],
      rock: [0.55, 0.50, 0.46], snow: [0.97, 0.98, 1.0], water: [0.08, 0.55, 0.72] } },
  { id: 'copper-canyon', name: 'Copper Canyon', blurb: 'Layered red mesas and a turquoise river at golden hour',
    skyTop: [0.18, 0.46, 0.90], skyHorizon: [1.0, 0.76, 0.50], sun: [1.0, 0.78, 0.50], sunDir: [-0.78, 0.34, -0.30],
    fog: [0.96, 0.78, 0.58], fogNear: 800, fogFar: 4800, sea: -40, hills: 30, mountains: 210, town: false, trees: 70,
    palette: { sand: [0.92, 0.66, 0.40], grass: [0.78, 0.48, 0.28], field: [0.88, 0.58, 0.32], forest: [0.45, 0.42, 0.22],
      rock: [0.72, 0.36, 0.22], snow: [0.98, 0.88, 0.74], water: [0.08, 0.72, 0.72] } },
  { id: 'emberlight-harbour', name: 'Emberlight Harbour', blurb: 'Dusk approach over a lamplit port, runway 27 ahead',
    skyTop: [0.16, 0.20, 0.48], skyHorizon: [1.0, 0.55, 0.32], sun: [1.0, 0.55, 0.30], sunDir: [-0.85, 0.10, -0.35],
    fog: [0.62, 0.42, 0.48], fogNear: 700, fogFar: 4600, sea: 0, hills: 50, mountains: 140, town: true, trees: 200, dusk: true,
    palette: { sand: [0.80, 0.66, 0.48], grass: [0.22, 0.48, 0.28], field: [0.42, 0.58, 0.26], forest: [0.10, 0.32, 0.20],
      rock: [0.45, 0.40, 0.42], snow: [0.92, 0.88, 0.92], water: [0.10, 0.32, 0.58] } },
  { id: 'frostpeak-alps', name: 'Frostpeak Alps', blurb: 'Snowline ridges, pine valleys and a lakeside village',
    skyTop: [0.20, 0.48, 0.90], skyHorizon: [0.85, 0.93, 1.0], sun: [1.0, 0.98, 0.92], sunDir: [0.45, 0.75, -0.48],
    fog: [0.82, 0.90, 0.98], fogNear: 900, fogFar: 5600, sea: -30, hills: 70, mountains: 330, town: true, trees: 340,
    palette: { sand: [0.88, 0.82, 0.66], grass: [0.34, 0.64, 0.34], field: [0.58, 0.76, 0.38], forest: [0.10, 0.38, 0.26],
      rock: [0.52, 0.54, 0.58], snow: [0.98, 0.99, 1.0], water: [0.16, 0.58, 0.78] } },
  { id: 'tempest-isles', name: 'Tempest Isles', blurb: 'Rain squalls and lightning over a slate-grey archipelago',
    skyTop: [0.22, 0.30, 0.44], skyHorizon: [0.62, 0.70, 0.78], sun: [0.85, 0.88, 0.92], sunDir: [-0.40, 0.55, -0.60],
    fog: [0.58, 0.66, 0.74], fogNear: 450, fogFar: 3200, sea: 0, hills: 65, mountains: 170, town: true, trees: 180, storm: true,
    palette: { sand: [0.78, 0.74, 0.60], grass: [0.26, 0.52, 0.32], field: [0.44, 0.62, 0.34], forest: [0.12, 0.36, 0.24],
      rock: [0.44, 0.46, 0.50], snow: [0.90, 0.92, 0.96], water: [0.12, 0.40, 0.56] } },
  { id: 'verdant-vale', name: 'Verdant Vale', blurb: 'Patchwork fields, a winding river and one grass strip',
    skyTop: [0.22, 0.52, 0.90], skyHorizon: [0.82, 0.93, 0.97], sun: [1.0, 0.97, 0.88], sunDir: [0.30, 0.80, -0.40],
    fog: [0.78, 0.90, 0.95], fogNear: 900, fogFar: 5400, sea: -25, hills: 42, mountains: 120, town: true, trees: 300,
    palette: { sand: [0.90, 0.82, 0.58], grass: [0.32, 0.68, 0.30], field: [0.78, 0.80, 0.34], forest: [0.14, 0.44, 0.24],
      rock: [0.56, 0.52, 0.48], snow: [0.97, 0.98, 1.0], water: [0.14, 0.60, 0.74] } },
];

export const AIRCRAFT = [
  { id: 'pipit', name: 'Pipit Trainer', kind: 'prop', blurb: 'Forgiving two-seat trainer, white and tangerine',
    cruise: 52, maxSpeed: 78, stall: 24, climb: 11, turn: 1.0, fuel: 100, burn: 0.55,
    body: [0.97, 0.96, 0.94], accent: [0.96, 0.45, 0.10], wing: [0.97, 0.96, 0.94] },
  { id: 'falconet', name: 'Falconet Jet', kind: 'jet', blurb: 'Sleek sport jet with a glowing tailpipe',
    cruise: 88, maxSpeed: 132, stall: 38, climb: 22, turn: 0.82, fuel: 100, burn: 1.05,
    body: [0.85, 0.88, 0.92], accent: [0.10, 0.35, 0.85], wing: [0.75, 0.80, 0.88] },
  { id: 'condor', name: 'Condor Glider', kind: 'glider', blurb: 'Long-wing sailplane that sips thermals',
    cruise: 40, maxSpeed: 66, stall: 17, climb: 6, turn: 0.9, fuel: 100, burn: 0.0,
    body: [0.96, 0.97, 0.98], accent: [0.05, 0.62, 0.66], wing: [0.96, 0.97, 0.98] },
  { id: 'packhorse', name: 'Packhorse Twin', kind: 'twin', blurb: 'Sturdy cargo twin built for parcel work',
    cruise: 58, maxSpeed: 84, stall: 27, climb: 10, turn: 0.78, fuel: 120, burn: 0.8,
    body: [0.92, 0.90, 0.84], accent: [0.75, 0.16, 0.14], wing: [0.88, 0.86, 0.80] },
  { id: 'dragonfly', name: 'Dragonfly Biplane', kind: 'biplane', blurb: 'Golden aerobatic biplane, turns on a wingtip',
    cruise: 48, maxSpeed: 72, stall: 21, climb: 12, turn: 1.25, fuel: 90, burn: 0.6,
    body: [0.98, 0.72, 0.12], accent: [0.65, 0.12, 0.10], wing: [0.98, 0.72, 0.12] },
];

export const MISSIONS = [
  { id: 'm01', name: 'First Circuit', mode: 'ring-circuit', biome: 'solhaven-coast', aircraft: 'pipit', par: 4200, brief: 'Twelve rings over Solhaven. Learn the combo.' },
  { id: 'm02', name: 'Harbour Post', mode: 'parcel-post', biome: 'solhaven-coast', aircraft: 'packhorse', par: 3000, brief: 'Six crates to the quayside bullseyes.' },
  { id: 'm03', name: 'Copper Slalom', mode: 'canyon-gates', biome: 'copper-canyon', aircraft: 'dragonfly', par: 3800, brief: 'Ten gates down the river bends.' },
  { id: 'm04', name: 'Dusk Arrival', mode: 'harbour-approach', biome: 'emberlight-harbour', aircraft: 'pipit', par: 750, brief: 'Runway 27 at last light. Grease it.' },
  { id: 'm05', name: 'Vale Wanderer', mode: 'orb-drift', biome: 'verdant-vale', aircraft: 'condor', par: 2600, brief: 'Fourteen orbs over the patchwork fields.' },
  { id: 'm06', name: 'Storm Chaser', mode: 'tempest-run', biome: 'tempest-isles', aircraft: 'falconet', par: 3400, brief: 'Eight beacons through the squall line.' },
  { id: 'm07', name: 'Alpine Post', mode: 'parcel-post', biome: 'frostpeak-alps', aircraft: 'packhorse', par: 3200, brief: 'Crates for the lakeside village.' },
  { id: 'm08', name: 'Jet Circuit', mode: 'ring-circuit', biome: 'verdant-vale', aircraft: 'falconet', par: 4600, brief: 'The ring course at jet speed.' },
  { id: 'm09', name: 'Canyon Mail', mode: 'parcel-post', biome: 'copper-canyon', aircraft: 'dragonfly', par: 3100, brief: 'Drop crates on the canyon floor camps.' },
  { id: 'm10', name: 'Night Freight', mode: 'harbour-approach', biome: 'emberlight-harbour', aircraft: 'packhorse', par: 700, brief: 'A heavy twin on the dusk approach.' },
  { id: 'm11', name: 'Frostpeak Gates', mode: 'canyon-gates', biome: 'frostpeak-alps', aircraft: 'condor', par: 3600, brief: 'Gates threaded between snow ridges.' },
  { id: 'm12', name: 'Grand Tour', mode: 'ring-circuit', biome: 'tempest-isles', aircraft: 'falconet', par: 5000, brief: 'The full circuit in the teeth of the storm.' },
];

export const ACHIEVEMENTS = [
  { id: 'first-flight', name: 'First Flight', hint: 'Complete any sortie' },
  { id: 'centre-ace', name: 'Centre Ace', hint: 'Hit 5 ring centres in one sortie' },
  { id: 'combo-five', name: 'Combo ×5', hint: 'Reach a five-target combo' },
  { id: 'combo-ten', name: 'Combo ×10', hint: 'Reach a ten-target combo' },
  { id: 'bullseye', name: 'Bullseye', hint: 'Land a crate in the inner ring' },
  { id: 'postmaster', name: 'Postmaster', hint: 'Deliver all 6 crates in Parcel Post' },
  { id: 'greased', name: 'Greased It', hint: 'Score 900+ on a landing' },
  { id: 'papi-perfect', name: 'On the Lights', hint: 'Fly the whole final on glide slope' },
  { id: 'storm-rider', name: 'Storm Rider', hint: 'Finish Tempest Run' },
  { id: 'orb-collector', name: 'Orb Collector', hint: 'Gather all 14 sky orbs' },
  { id: 'stall-recovery', name: 'Stall Recovery', hint: 'Recover from a full stall' },
  { id: 'deadstick', name: 'Deadstick', hint: 'Land with an empty tank' },
  { id: 'campaign-star', name: 'Campaign Star', hint: 'Earn 3 stars on any mission' },
  { id: 'grand-tour', name: 'Grand Tourist', hint: 'Unlock the final campaign mission' },
  { id: 'logbook-ten', name: 'Logbook Regular', hint: 'Log 10 sorties' },
];

export const COUNTS = {
  modes: MODES.length, missions: MISSIONS.length, biomes: BIOMES.length,
  aircraft: AIRCRAFT.length, achievements: ACHIEVEMENTS.length,
};

export function entryTitle() {
  return `${GAME_TITLE} — ${COUNTS.modes} modes · ${COUNTS.missions} campaign missions · ` +
    `${COUNTS.biomes} biomes · ${COUNTS.aircraft} aircraft · ${COUNTS.achievements} achievements`;
}

export const biomeById = (id) => BIOMES.find((b) => b.id === id) || BIOMES[0];
export const aircraftById = (id) => AIRCRAFT.find((a) => a.id === id) || AIRCRAFT[0];
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[0];

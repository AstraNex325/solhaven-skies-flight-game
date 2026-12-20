// Solhaven Skies — procedural world: heightfields, landmarks and course layouts.
// Pure functions (no DOM), so Node tests can verify terrain clearance for every course.

import { clamp, lerp } from './flight-model.js';

export const WORLD_RADIUS = 2600;
export const TOWN = { x: -430, z: 270, y: 15, radius: 330 };
export const AIRFIELD = { x: 520, z: 390, y: 19, length: 560, width: 44, heading: -Math.PI / 2 };
export const LIGHTHOUSE = { x: -1010, z: 150 };
export const HARBOUR = { x: -820, z: 270 };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth trig noise: layered sines read as rolling low-poly relief.
export function trigNoise(x, z, scale) {
  return (
    Math.sin(x * scale + Math.sin(z * scale * 0.83) * 1.9) * 0.55 +
    Math.sin(z * scale * 1.31 + Math.sin(x * scale * 0.71) * 1.6) * 0.30 +
    Math.sin((x + z) * scale * 2.17) * 0.15
  );
}

function flatten(h, x, z, cx, cz, radius, targetY) {
  const d = Math.hypot(x - cx, z - cz);
  if (d >= radius) return h;
  const t = clamp(1 - d / radius, 0, 1);
  const s = t * t * (3 - 2 * t);
  return lerp(h, targetY, Math.min(1, s * 2.8));
}

// Elliptical flattening for the airfield and its approach corridor, so the
// runway and the 3-degree glide path stay clear of the surrounding hills.
function flattenEllipse(h, x, z, cx, cz, radiusX, radiusZ, targetY) {
  const d = Math.hypot((x - cx) / radiusX, (z - cz) / radiusZ);
  if (d >= 1) return h;
  const t = clamp(1 - d, 0, 1);
  const s = t * t * (3 - 2 * t);
  return lerp(h, targetY, Math.min(1, s * 3.2));
}

function flattenAirfield(h, x, z, targetY) {
  h = flattenEllipse(h, x, z, AIRFIELD.x, AIRFIELD.z, 640, 360, targetY);
  h = flattenEllipse(h, x, z, AIRFIELD.x + 820, AIRFIELD.z, 780, 270, targetY + 4);
  return h;
}

export const riverX = (z) => 330 * Math.sin(z / 640) + 90 * Math.sin(z / 233);
export const shorelineX = (z) => -760 + 170 * Math.sin(z / 720) + 60 * Math.sin(z / 311);

function coastHeight(biome, x, z) {
  const shore = shorelineX(z);
  const inland = clamp((x - shore) / 900, -1, 2.2);
  let h = -16 + Math.max(0, inland) * 46;
  h += trigNoise(x, z, 0.0016) * biome.hills * clamp(inland + 0.25, 0, 1);
  const east = clamp((x - 900) / 1500, 0, 1);
  const northSouth = clamp((Math.abs(z) - 1200) / 1300, 0, 1);
  h += Math.max(east, northSouth) ** 2 * biome.mountains * (0.75 + 0.45 * Math.abs(trigNoise(x, z, 0.0028)));
  if (x < shore) h = Math.min(h, -6 - (shore - x) * 0.02);
  h = flatten(h, x, z, TOWN.x, TOWN.z, 430, TOWN.y);
  h = flattenAirfield(h, x, z, AIRFIELD.y);
  const rock = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z);
  if (rock < 130) h = Math.max(h, lerp(26, -8, rock / 130));
  return h;
}

function canyonHeight(biome, x, z) {
  const river = riverX(z);
  const fromRiver = Math.abs(x - river);
  const mesa = 118 + trigNoise(x, z, 0.0011) * 34 + clamp((Math.abs(x) - 500) / 1600, 0, 1) * biome.mountains;
  const channel = clamp(fromRiver / 330, 0, 1);
  const carved = channel * channel * (3 - 2 * channel);
  let h = lerp(4, mesa, carved);
  h += trigNoise(x, z, 0.006) * 7 * carved;
  // Stepped strata ledges on the canyon walls.
  if (carved > 0.15 && carved < 0.95) h = Math.round(h / 17) * 17 + (h % 17) * 0.35;
  h = flatten(h, x, z, AIRFIELD.x + 700, AIRFIELD.z - 900, 380, 128);
  return h;
}

function alpineHeight(biome, x, z) {
  let h = 34 + trigNoise(x, z, 0.0013) * biome.hills;
  const ridge = Math.abs(trigNoise(x + 900, z - 400, 0.00085));
  h += ridge ** 1.6 * biome.mountains;
  const edge = clamp((Math.hypot(x, z) - 1300) / 1200, 0, 1);
  h += edge * edge * 190;
  // Lake basin west of the village.
  const lake = Math.hypot(x + 820, z - 470);
  if (lake < 520) h = lerp(2, h, clamp(lake / 520, 0, 1) ** 1.5);
  h = flatten(h, x, z, -330, 430, 340, 30);
  h = flattenAirfield(h, x, z, 42);
  return h;
}

function tempestHeight(biome, x, z) {
  let h = -18 + trigNoise(x, z, 0.0011) * 26;
  const islands = [[-500, -500, 150], [350, -750, 185], [800, 250, 160], [-150, 650, 140], [-950, 350, 120], [150, -80, 105]];
  for (const [ix, iz, peak] of islands) {
    const d = Math.hypot(x - ix, z - iz);
    if (d < 760) h = Math.max(h, lerp(peak, -14, (d / 760) ** 1.35) + trigNoise(x, z, 0.004) * 16);
  }
  h = flatten(h, x, z, TOWN.x, TOWN.z, 300, 16);
  h = flattenAirfield(h, x, z, AIRFIELD.y);
  return h;
}

function valeHeight(biome, x, z) {
  let h = 26 + trigNoise(x, z, 0.0015) * biome.hills;
  const river = riverX(z) - 350;
  const fromRiver = Math.abs(x - river);
  if (fromRiver < 150) h = lerp(9, h, clamp(fromRiver / 150, 0, 1));
  const edge = clamp((Math.hypot(x, z) - 1500) / 1100, 0, 1);
  h += edge * edge * biome.mountains * (0.7 + 0.5 * Math.abs(trigNoise(x, z, 0.0024)));
  h = flatten(h, x, z, TOWN.x + 250, TOWN.z, 320, 24);
  h = flattenAirfield(h, x, z, AIRFIELD.y);
  return h;
}

export function heightAt(biome, x, z) {
  switch (biome.id) {
    case 'copper-canyon': return canyonHeight(biome, x, z);
    case 'frostpeak-alps': return alpineHeight(biome, x, z);
    case 'tempest-isles': return tempestHeight(biome, x, z);
    case 'verdant-vale': return valeHeight(biome, x, z);
    default: return coastHeight(biome, x, z);
  }
}

export function surfaceKind(biome, x, z, h, slope) {
  const p = biome.palette;
  if (h < biome.sea + 2.2) return p.sand;
  if (biome.id === 'copper-canyon') {
    const band = Math.floor((h + 8) / 19) % 3;
    if (slope > 0.55) return band === 0 ? p.rock : band === 1 ? p.field : p.grass;
    return h < 16 ? p.sand : band === 0 ? p.grass : p.field;
  }
  const snowLine = biome.id === 'frostpeak-alps' ? 212 : 265;
  if (h > snowLine && slope < 1.15) return p.snow;
  if (slope > 1.05) return p.rock;
  const patch = trigNoise(x + 4000, z - 2500, 0.0021);
  if (patch > 0.42) return p.field;
  if (patch < -0.38) return p.forest;
  return p.grass;
}

function ringCourse(biome, count, centre, radiusX, radiusZ, baseAlt, seed) {
  const rand = mulberry32(seed);
  const targets = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.35;
    const x = centre.x + Math.cos(a) * radiusX * (0.86 + rand() * 0.26);
    const z = centre.z + Math.sin(a) * radiusZ * (0.86 + rand() * 0.26);
    const ground = Math.max(heightAt(biome, x, z), biome.sea);
    const y = Math.max(baseAlt + Math.sin(i * 1.7) * 34, ground + 68);
    const nextA = ((i + 1) / count) * Math.PI * 2 + 0.35;
    const nx = centre.x + Math.cos(nextA) * radiusX;
    const nz = centre.z + Math.sin(nextA) * radiusZ;
    targets.push({ x, y, z, heading: Math.atan2(nx - x, -(nz - z)), radius: 26, kind: 'ring' });
  }
  return targets;
}

function cargoCourse(biome, spots) {
  return spots.map(([x, z]) => ({
    x, z, y: Math.max(heightAt(biome, x, z), biome.sea) + 1, heading: 0, radius: 70, kind: 'cargo',
  }));
}

// Build the target list + start pose for a mode in a biome. Deterministic.
export function buildCourse(mode, biome) {
  const seed = [...(mode.id + biome.id)].reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7);
  if (mode.id === 'canyon-gates' || (mode.kind === 'ring' && biome.id === 'copper-canyon')) {
    const targets = [];
    for (let i = 0; i < mode.targets; i++) {
      const z = 1350 - i * (2700 / Math.max(1, mode.targets - 1));
      const x = riverX(z);
      const ground = Math.max(heightAt(biome, x, z), biome.sea);
      const aheadZ = z - 160;
      targets.push({
        x, z, y: Math.max(ground + 62, 78 + Math.sin(i * 2.1) * 16),
        heading: Math.atan2(riverX(aheadZ) - x, -(aheadZ - z)), radius: 30, kind: 'ring',
      });
    }
    const startZ = 1750;
    return { targets, start: { x: riverX(startZ), y: 150, z: startZ, heading: Math.PI } };
  }
  if (mode.kind === 'landing') {
    const threshold = { x: AIRFIELD.x + AIRFIELD.length / 2 - 60, y: AIRFIELD.y, z: AIRFIELD.z, heading: AIRFIELD.heading, radius: 60, kind: 'landing' };
    return {
      targets: [threshold],
      start: { x: AIRFIELD.x + 1250, y: AIRFIELD.y + 118, z: AIRFIELD.z, heading: AIRFIELD.heading },
    };
  }
  if (mode.kind === 'cargo') {
    const spots = biome.id === 'copper-canyon'
      ? [[riverX(900), 900], [riverX(420), 420], [riverX(-80), -80], [riverX(-560), -560], [riverX(-980), -980], [riverX(-1350), -1350]]
      : biome.id === 'frostpeak-alps'
        ? [[-330, 430], [-520, 300], [-160, 560], [-430, 640], [-90, 330], [-640, 520]]
        : [[-560, 180], [-300, 380], [-650, 420], [-210, 140], [AIRFIELD.x - 260, AIRFIELD.z + 190], [-470, 560]];
    const targets = cargoCourse(biome, spots.slice(0, mode.targets));
    return { targets, start: { x: 950, y: 190, z: 760, heading: -2.25 } };
  }
  if (mode.kind === 'orb') {
    const rand = mulberry32(seed);
    const targets = [];
    for (let i = 0; i < mode.targets; i++) {
      const a = (i / mode.targets) * Math.PI * 2;
      const r = 520 + rand() * 780;
      const x = Math.cos(a) * r - 120;
      const z = Math.sin(a) * r * 0.82 + 160;
      const ground = Math.max(heightAt(biome, x, z), biome.sea);
      targets.push({ x, z, y: ground + 74 + rand() * 46, heading: a + Math.PI / 2, radius: 30, kind: 'orb' });
    }
    return { targets, start: { x: 780, y: 300, z: 900, heading: -2.5 } };
  }
  // Ring-style circuit (also Tempest Run beacons).
  const centre = biome.id === 'tempest-isles' ? { x: 60, z: -60 } : { x: -160, z: 240 };
  const targets = ringCourse(biome, mode.targets, centre, 880, 700, biome.id === 'tempest-isles' ? 185 : 165, seed);
  const first = targets[0];
  const back = 430;
  return {
    targets,
    start: {
      x: first.x - Math.sin(first.heading) * back,
      y: first.y + 12,
      z: first.z + Math.cos(first.heading) * back,
      heading: first.heading,
    },
  };
}

export function windForBiome(biome, timeSec) {
  if (biome.storm) {
    return { x: 9 + Math.sin(timeSec * 0.7) * 5, z: 4 + Math.cos(timeSec * 0.53) * 4, gust: Math.sin(timeSec * 2.3) * 3.2 };
  }
  if (biome.id === 'copper-canyon') return { x: 2.5, z: -1.5, gust: Math.sin(timeSec * 0.9) * 0.8 };
  return { x: 3.2, z: 1.2, gust: 0 };
}

// Solhaven Skies — procedural aircraft models, one builder per airframe type.
// Local space: nose toward -z, wings along x, up is +y. Length about 9 units,
// so the chase camera frames a large, readable aircraft with lit details.

import { MeshBuilder, shade, rotateEuler } from './renderer-webgl.js';
import { clamp } from './flight-model.js';

const GLASS = [0.10, 0.22, 0.34];
const DARK = [0.16, 0.17, 0.20];
const TYRE = [0.10, 0.10, 0.11];

// Tapered fuselage as a lathe of elliptical sections from nose to tail.
function fuselage(b, aircraft, length, radius, yOff = 0) {
  const sections = [
    [-0.50, 0.16], [-0.44, 0.62], [-0.34, 0.92], [-0.18, 1.0],
    [0.02, 0.97], [0.20, 0.78], [0.36, 0.52], [0.48, 0.30], [0.52, 0.14],
  ];
  const seg = 14;
  const pt = (s, a) => [
    Math.cos(a) * radius * s[1],
    yOff + Math.sin(a) * radius * s[1] * 1.08,
    s[0] * length,
  ];
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      const belly = Math.sin(a0) < -0.35;
      const color = belly ? shade(aircraft.body, 0.88) : aircraft.body;
      b.quad(pt(sections[i], a0), pt(sections[i], a1), pt(sections[i+1], a1), pt(sections[i+1], a0),
        shade(color, 0.9 + 0.1 * Math.cos(a0 + 0.8)));
    }
  }
  // Accent cheatline stripe along each flank.
  for (const side of [-1, 1]) {
    b.box(side * radius * 0.96, yOff - radius * 0.12, length * 0.02, 0.16, radius * 0.42, length * 0.62,
      aircraft.accent, {}, 0.06);
  }
}

function canopy(b, z, y, scale = 1) {
  b.sphere(0, y, z, 0.78 * scale, 0.72 * scale, 1.85 * scale, GLASS, 0.38, 0.96, 12);
  b.box(0, y + 0.62 * scale, z, 0.18, 0.16, 2.6 * scale, DARK);
  for (const side of [-1, 1])
    b.box(side * 0.72 * scale, y + 0.18 * scale, z + 0.4 * scale, 0.14, 0.5 * scale, 2.2 * scale, DARK);
}

function wing(b, aircraft, span, chord, y, z, dihedral = 0.05, tipColor = null) {
  for (const side of [-1, 1]) {
    const half = span / 2;
    const root = [side * 0.4, y, z];
    const tip = [side * half, y + Math.sin(dihedral) * half, z + chord * 0.16];
    const t = 0.17;
    const quadTop = [
      [root[0], root[1] + t, root[2] - chord/2], [tip[0], tip[1] + t * 0.7, tip[2] - chord * 0.34],
      [tip[0], tip[1] + t * 0.7, tip[2] + chord * 0.34], [root[0], root[1] + t, root[2] + chord/2],
    ];
    const quadBot = quadTop.map((p) => [p[0], p[1] - t * 1.7, p[2]]);
    b.quad(quadTop[0], quadTop[1], quadTop[2], quadTop[3], aircraft.wing);
    b.quad(quadBot[3], quadBot[2], quadBot[1], quadBot[0], shade(aircraft.wing, 0.82));
    b.quad(quadTop[0], quadBot[0], quadBot[1], quadTop[1], shade(aircraft.wing, 0.9));
    b.quad(quadTop[3], quadTop[2], quadBot[2], quadBot[3], shade(aircraft.wing, 0.86));
    // Accent tip cap + navigation light (red left, green right).
    b.box(side * (half - span * 0.055), tip[1], tip[2], span * 0.11, t * 1.9, chord * 0.72,
      tipColor || aircraft.accent, { z: side * dihedral }, 0.05);
    b.sphere(side * half, tip[1], tip[2], 0.22, 0.22, 0.22,
      side < 0 ? [1, 0.12, 0.1] : [0.15, 1, 0.35], 1.7, 1, 7);
  }
}

function tail(b, aircraft, z, y, span = 4.6) {
  wing(b, aircraft, span, 1.5, y, z, 0.02);
  // Vertical fin with accent flash.
  const fin = [[0, y, z - 1.15], [0, y + 2.35, z + 0.55], [0, y + 2.35, z + 1.25], [0, y, z + 1.35]];
  for (const side of [-1, 1]) {
    const p = fin.map((v) => [v[0] + side * 0.11, v[1], v[2]]);
    if (side > 0) b.quad(p[0], p[1], p[2], p[3], aircraft.accent, 0.05);
    else b.quad(p[3], p[2], p[1], p[0], shade(aircraft.accent, 0.85), 0.05);
  }
  b.sphere(0, y + 0.25, z + 1.45, 0.2, 0.2, 0.2, [1, 1, 1], 1.8, 1, 7);
}

function landingGear(b, aircraft, deployed, noseZ = -2.6) {
  if (!deployed) return;
  for (const side of [-1, 1]) {
    b.cylinder(side * 1.55, -1.85, 0.35, 0.13, 1.9, DARK, 6, { z: side * 0.18 });
    b.cylinder(side * 1.78, -2.72, 0.35, 0.62, 0.42, TYRE, 12, { z: Math.PI / 2 });
    b.cylinder(side * 1.78, -2.72, 0.35, 0.30, 0.46, [0.85, 0.86, 0.88], 10, { z: Math.PI / 2 });
    b.box(side * 1.55, -1.55, 0.35, 0.14, 1.5, 1.5, aircraft.accent);
  }
  b.cylinder(0, -1.8, noseZ, 0.11, 1.8, DARK, 6);
  b.cylinder(0, -2.62, noseZ, 0.48, 0.34, TYRE, 12, { z: Math.PI / 2 });
  b.cylinder(0, -2.62, noseZ, 0.23, 0.38, [0.85, 0.86, 0.88], 10, { z: Math.PI / 2 });
}

function propeller(b, z, y, radius, angle, blurAlpha) {
  // Translucent blur disc plus two readable blades and a spinner cone.
  const seg = 26;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    b.tri([0, y, z],
      [Math.cos(a0) * radius, y + Math.sin(a0) * radius, z],
      [Math.cos(a1) * radius, y + Math.sin(a1) * radius, z],
      [0.25, 0.25, 0.28], 0, blurAlpha);
  }
  for (const flip of [0, Math.PI]) {
    const a = angle + flip;
    const tip = [Math.cos(a) * radius * 0.96, y + Math.sin(a) * radius * 0.96, z - 0.06];
    const root = [Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, z - 0.06];
    const perp = [-Math.sin(a) * 0.21, Math.cos(a) * 0.21, 0];
    b.quad(
      [root[0] - perp[0], root[1] - perp[1], root[2]],
      [root[0] + perp[0], root[1] + perp[1], root[2]],
      [tip[0] + perp[0] * 0.6, tip[1] + perp[1] * 0.6, tip[2]],
      [tip[0] - perp[0] * 0.6, tip[1] - perp[1] * 0.6, tip[2]],
      DARK, 0, 0.92);
    b.sphere(tip[0], tip[1], tip[2], 0.2, 0.2, 0.12, [0.98, 0.80, 0.15], 0.25, 1, 6);
  }
  b.cone(0, y, z - 0.55, 0.42, 1.1, [0.9, 0.9, 0.92], 10);
  // Rotate the spinner cone to point forward (-z) by rebuilding is overkill;
  // the cone cap reads as a hub from chase view.
}

export function buildAircraft(aircraft, state, timeSec) {
  const b = new MeshBuilder();
  const gearDown = state.gear || state.landed;
  const propAngle = timeSec * (6 + state.throttle * 46);
  const blur = 0.10 + state.throttle * 0.20;

  if (aircraft.kind === 'jet') {
    fuselage(b, aircraft, 10.5, 1.02);
    canopy(b, -1.9, 0.82, 0.92);
    wing(b, aircraft, 10.6, 2.5, -0.42, 0.9, 0.03);
    tail(b, aircraft, 4.55, 0.55, 4.4);
    for (const side of [-1, 1]) {
      b.cylinder(side * 1.35, -0.62, 1.6, 0.52, 3.4, shade(aircraft.body, 0.92), 12, { x: Math.PI / 2 });
      b.cylinder(side * 1.35, -0.62, -0.05, 0.46, 0.3, DARK, 12, { x: Math.PI / 2 });
    }
    // Glowing tailpipe and afterburner flame scaled by throttle.
    b.cylinder(0, 0.05, 5.35, 0.55, 0.7, [0.25, 0.26, 0.30], 12, { x: Math.PI / 2 });
    const flame = 0.8 + state.throttle * 3.4;
    b.cylinder(0, 0.05, 5.7 + flame / 2, 0.42, flame, [0.45, 0.75, 1.0], 10,
      { x: Math.PI / 2 }, 1.5, 0.55, 0.12);
    b.sphere(0, 0.05, 5.75, 0.4, 0.4, 0.4, [0.75, 0.9, 1.0], 1.8, 0.85, 9);
    landingGear(b, aircraft, gearDown, -3.4);
  } else if (aircraft.kind === 'glider') {
    fuselage(b, aircraft, 9.6, 0.82);
    canopy(b, -1.7, 0.62, 1.05);
    wing(b, aircraft, 19.5, 1.55, 0.42, -0.4, 0.075);
    tail(b, aircraft, 4.35, 0.35, 4.0);
    b.box(0, -1.15, 0.2, 0.35, 0.5, 3.4, aircraft.accent);
    if (gearDown) {
      b.cylinder(0, -1.7, 0.2, 0.5, 0.36, TYRE, 12, { z: Math.PI / 2 });
      b.cylinder(0, -1.15, 0.2, 0.11, 1.0, DARK, 6);
    }
  } else if (aircraft.kind === 'twin') {
    fuselage(b, aircraft, 10.8, 1.28);
    canopy(b, -2.5, 0.95, 1.12);
    wing(b, aircraft, 14.6, 2.7, 0.78, -0.2, 0.045);
    tail(b, aircraft, 4.8, 0.7, 5.4);
    for (const side of [-1, 1]) {
      b.cylinder(side * 3.1, 0.55, -0.5, 0.72, 4.6, shade(aircraft.body, 0.94), 12, { x: Math.PI / 2 });
      b.box(side * 3.1, 0.55, -0.5, 1.5, 0.5, 4.4, aircraft.accent);
      const sub = new MeshBuilder();
      propeller(sub, 0, 0, 1.95, propAngle + side, blur);
      mergeTranslated(b, sub, side * 3.1, 0.55, -2.95);
    }
    b.box(0, -1.35, 1.4, 1.7, 0.5, 3.6, shade(aircraft.body, 0.85));
    landingGear(b, aircraft, gearDown, -3.6);
  } else if (aircraft.kind === 'biplane') {
    fuselage(b, aircraft, 8.6, 0.95);
    canopy(b, 0.55, 0.78, 0.85);
    wing(b, aircraft, 11.8, 2.1, 1.72, -1.15, 0.02);
    wing(b, aircraft, 11.2, 2.0, -0.55, -1.0, 0.035);
    for (const side of [-1, 1]) for (const sx of [1.7, 3.9]) {
      b.cylinder(side * sx, 0.58, -1.75, 0.09, 2.35, DARK, 5, { x: 0.1 });
      b.cylinder(side * sx, 0.58, -0.45, 0.09, 2.35, DARK, 5, { x: -0.1 });
    }
    tail(b, aircraft, 3.95, 0.45, 4.2);
    propeller(b, -4.55, 0.1, 2.25, propAngle, blur);
    landingGear(b, aircraft, true, -2.2);
  } else {
    // Pipit trainer: high wing, struts, tangerine tips.
    fuselage(b, aircraft, 9.2, 1.05);
    canopy(b, -0.65, 0.85, 1.0);
    wing(b, aircraft, 13.4, 2.25, 1.28, -0.75, 0.045);
    for (const side of [-1, 1])
      b.cylinder(side * 2.5, 0.45, -0.75, 0.1, 3.1, DARK, 5, { z: side * 0.72 });
    tail(b, aircraft, 4.15, 0.5, 4.7);
    propeller(b, -4.85, 0.12, 2.35, propAngle, blur);
    landingGear(b, aircraft, gearDown, -2.9);
  }
  // Beacon strobe on the spine.
  const strobe = (timeSec % 1.1) < 0.09 ? 2.2 : 0.5;
  b.sphere(0, 1.25, 1.9, 0.17, 0.17, 0.17, [1, 0.25, 0.2], strobe, 1, 7);
  return b;
}

function mergeTranslated(target, source, dx, dy, dz) {
  for (let i = 0; i < source.pos.length; i += 3) {
    target.pos.push(source.pos[i] + dx, source.pos[i+1] + dy, source.pos[i+2] + dz);
    target.normal.push(source.normal[i], source.normal[i+1], source.normal[i+2]);
    target.color.push(source.color[i], source.color[i+1], source.color[i+2]);
    target.glow.push(source.glow[i/3]);
    target.alpha.push(source.alpha[i/3]);
  }
}

// Soft elliptical ground shadow, scaled by height above terrain.
export function buildShadow(x, groundY, z, heading, heightAbove) {
  const b = new MeshBuilder();
  const scale = 1 + clamp(heightAbove / 220, 0, 1.6);
  const alpha = clamp(0.42 - heightAbove / 900, 0.08, 0.42);
  const seg = 22;
  const right = [Math.cos(heading), Math.sin(heading)];
  const fwd = [Math.sin(heading), -Math.cos(heading)];
  for (let i = 0; i < seg; i++) {
    const a0 = (i/seg)*Math.PI*2, a1 = ((i+1)/seg)*Math.PI*2;
    const pt = (a) => [
      x + (right[0]*Math.cos(a)*6.4 + fwd[0]*Math.sin(a)*5.2) * scale,
      groundY + 0.55,
      z + (right[1]*Math.cos(a)*6.4 + fwd[1]*Math.sin(a)*5.2) * scale,
    ];
    b.tri([x, groundY + 0.55, z], pt(a0), pt(a1), [0.05, 0.10, 0.08], 0, alpha);
  }
  return b;
}

export { rotateEuler };

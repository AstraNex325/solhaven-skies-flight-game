// Solhaven Skies — flight model and scoring rules (pure, unit-tested in Node).
// State: position x/y/z (y up, metres), heading/pitch/roll radians, speed m/s,
// throttle 0..1, fuel, hull. Heading 0 = north (-z), increasing clockwise.

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const headingDeg = (h) => ((h * 180 / Math.PI) % 360 + 360) % 360;

export function newFlightState(aircraft, start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading || 0, pitch: 0, roll: 0,
    speed: aircraft.cruise, throttle: 0.62,
    fuel: aircraft.fuel, hull: 100,
    gear: false, flaps: 0, brake: false,
    stalled: false, airborne: true, landed: false, crashed: false,
    verticalSpeed: 0, gForce: 1, distance: 0,
  };
}

// One physics step. input: {pitch -1..1, roll -1..1, throttleDelta, brake}
// env: {windX, windZ, gust, groundY, thermal}
export function stepFlight(s, input, aircraft, dt, env = {}) {
  const windX = env.windX || 0, windZ = env.windZ || 0;
  s.throttle = clamp(s.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  if (s.fuel <= 0) s.throttle = 0;
  else s.fuel = Math.max(0, s.fuel - aircraft.burn * s.throttle * dt);

  const stallSpeed = aircraft.stall * (1 - 0.18 * s.flaps);
  const authority = clamp(s.speed / Math.max(stallSpeed, 1), 0.25, 1.15);

  // Roll toward commanded bank; banked flight turns the heading.
  const targetRoll = clamp(input.roll || 0, -1, 1) * 1.05;
  s.roll = lerp(s.roll, targetRoll, clamp(dt * 3.2 * authority, 0, 1));
  const turnRate = Math.tan(clamp(s.roll, -1.2, 1.2)) * 9.81 / Math.max(s.speed, 12) * aircraft.turn;
  s.heading = wrapAngle(s.heading + turnRate * dt);
  s.gForce = 1 / Math.max(0.35, Math.cos(s.roll));

  // Pitch follows the stick, but a stall drops the nose on its own.
  s.stalled = s.speed < stallSpeed && s.airborne;
  const targetPitch = s.stalled ? -0.42 : clamp(input.pitch || 0, -1, 1) * 0.52;
  s.pitch = lerp(s.pitch, targetPitch, clamp(dt * (s.stalled ? 1.6 : 2.6) * authority, 0, 1));

  // Energy: thrust vs drag, climb bleeds speed, diving gains it.
  const thrust = s.throttle * aircraft.maxSpeed * 0.16;
  const dragK = 0.16 + (s.gear ? 0.035 : 0) + s.flaps * 0.05 + (s.brake ? 0.22 : 0);
  const drag = dragK * s.speed * (s.speed / aircraft.maxSpeed);
  const gravityAlongPath = -Math.sin(s.pitch) * 9.81 * 0.92;
  s.speed = clamp(s.speed + (thrust - drag + gravityAlongPath) * dt, 0, aircraft.maxSpeed * 1.25);

  const liftSink = s.stalled ? -7.5 : 0;
  const thermal = env.thermal || 0;
  s.verticalSpeed = Math.sin(s.pitch) * s.speed * (s.stalled ? 0.45 : 1) + liftSink + thermal;
  if (s.pitch > 0 && s.speed < stallSpeed * 1.25) {
    s.verticalSpeed = Math.min(s.verticalSpeed, aircraft.climb * (s.speed / stallSpeed - 0.7));
  }

  const fwdX = Math.sin(s.heading), fwdZ = -Math.cos(s.heading);
  const gust = env.gust || 0;
  s.x += (fwdX * Math.cos(s.pitch) * s.speed + windX + gust) * dt;
  s.z += (fwdZ * Math.cos(s.pitch) * s.speed + windZ) * dt;
  s.y += s.verticalSpeed * dt;
  s.distance += s.speed * dt;

  const groundY = env.groundY ?? 0;
  if (s.y <= groundY + 1.2 && s.verticalSpeed <= 0.5) {
    s.y = groundY + 1.2;
    if (s.airborne) {
      s.airborne = false;
      const hard = s.verticalSpeed < -6.5 || Math.abs(s.roll) > 0.55 || (!s.gear && aircraft.kind !== 'glider');
      if (s.verticalSpeed < -11 || Math.abs(s.roll) > 0.9) { s.crashed = true; s.hull = Math.min(s.hull, 25); }
      else if (hard) s.hull = Math.max(0, s.hull - 28);
      s.landed = !s.crashed;
    }
    s.verticalSpeed = 0;
    s.pitch = lerp(s.pitch, 0, clamp(dt * 4, 0, 1));
    s.roll = lerp(s.roll, 0, clamp(dt * 4, 0, 1));
    const rollingDrag = (s.brake ? 14 : 3.2) + (s.gear ? 0 : 9);
    s.speed = Math.max(0, s.speed - rollingDrag * dt);
  } else if (s.y > groundY + 2.2) {
    s.airborne = true;
    s.landed = false;
  }
  return s;
}

// Ring crossing test: previous and current position against a ring plane.
// ring: {x,y,z,heading,radius}. Returns 'centre' | 'rim' | 'miss' | null.
export function ringCrossing(prev, cur, ring) {
  const nx = Math.sin(ring.heading), nz = -Math.cos(ring.heading);
  const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const dCur = (cur.x - ring.x) * nx + (cur.z - ring.z) * nz;
  if ((dPrev < 0 && dCur >= 0) || (dPrev > 0 && dCur <= 0)) {
    const t = Math.abs(dPrev) / (Math.abs(dPrev) + Math.abs(dCur) || 1);
    const px = lerp(prev.x, cur.x, t), py = lerp(prev.y, cur.y, t), pz = lerp(prev.z, cur.z, t);
    const off = Math.hypot(px - ring.x, py - ring.y, pz - ring.z);
    if (off <= ring.radius * 0.45) return 'centre';
    if (off <= ring.radius) return 'rim';
    return 'miss';
  }
  return null;
}

export function ringPoints(result, combo) {
  if (result === 'centre') return 300 + combo * 35;
  if (result === 'rim') return 150 + combo * 20;
  return 0;
}

// Cargo crate ballistic step with wind drift; returns landed distance band.
export function stepCrate(crate, dt, wind, groundY) {
  crate.vy -= 9.81 * dt;
  crate.vx = lerp(crate.vx, wind.x, clamp(dt * 0.55, 0, 1));
  crate.vz = lerp(crate.vz, wind.z, clamp(dt * 0.55, 0, 1));
  crate.x += crate.vx * dt;
  crate.y += crate.vy * dt;
  crate.z += crate.vz * dt;
  if (crate.y <= groundY + 0.6) { crate.y = groundY + 0.6; crate.landed = true; }
  return crate;
}

export function cargoPoints(distance) {
  if (distance <= 14) return { band: 'bullseye', points: 600 };
  if (distance <= 34) return { band: 'inner ring', points: 400 };
  if (distance <= 70) return { band: 'outer ring', points: 200 };
  if (distance <= 130) return { band: 'near miss', points: 60 };
  return { band: 'lost', points: 0 };
}

// Landing score out of 1000: touchdown zone, sink rate, centreline, speed, config.
export function landingScore(touch) {
  const notes = [];
  let score = 1000;
  const zoneOff = Math.abs(touch.zoneOffset); // metres from ideal touchdown point
  score -= clamp(zoneOff * 1.15, 0, 320);
  if (zoneOff > 160) notes.push(touch.zoneOffset > 0 ? 'Floated long' : 'Touched down short');
  else notes.push('In the touchdown zone');
  const sink = Math.abs(touch.sinkRate);
  score -= clamp((sink - 0.8) * 95, 0, 330);
  notes.push(sink <= 1.2 ? 'Feather-soft arrival' : sink <= 2.6 ? 'Firm but fair' : 'Heavy arrival');
  score -= clamp(Math.abs(touch.centreline) * 7, 0, 170);
  if (Math.abs(touch.centreline) > 9) notes.push('Off the centreline');
  else notes.push('Right on the centreline');
  score -= clamp(Math.abs(touch.speed - touch.targetSpeed) * 4.5, 0, 140);
  if (!touch.gearDown) { score -= 420; notes.push('Gear was up!'); }
  if (touch.flaps < 0.5) { score -= 60; notes.push('Landed without full flaps'); }
  if (Math.abs(touch.roll) > 0.18) { score -= 90; notes.push('Wing down at touchdown'); }
  score = Math.round(clamp(score, 0, 1000));
  const grade = score >= 900 ? 'S' : score >= 780 ? 'A' : score >= 620 ? 'B' : score >= 450 ? 'C' : 'D';
  return { score, grade, notes };
}

export function starGrade(score, par) {
  if (score >= par) return 3;
  if (score >= par * 0.68) return 2;
  if (score >= par * 0.38) return 1;
  return 0;
}

// Glide-slope deviation for PAPI lights: degrees above/below the 3° path.
export function glideDeviation(altAboveRunway, distanceToThreshold) {
  if (distanceToThreshold <= 1) return 0;
  const angle = Math.atan2(altAboveRunway, distanceToThreshold) * 180 / Math.PI;
  return angle - 3;
}

export function papiLights(deviation) {
  // Four lamps: white = above path, red = below. On slope is two and two.
  if (deviation > 0.9) return ['W', 'W', 'W', 'W'];
  if (deviation > 0.35) return ['W', 'W', 'W', 'R'];
  if (deviation >= -0.35) return ['W', 'W', 'R', 'R'];
  if (deviation >= -0.9) return ['W', 'R', 'R', 'R'];
  return ['R', 'R', 'R', 'R'];
}

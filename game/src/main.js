// Solhaven Skies — game shell: menu, sortie loop, cameras, targets, scoring,
// campaign stars, achievements and the localStorage logbook.

import {
  MODES, MISSIONS, BIOMES, AIRCRAFT, ACHIEVEMENTS, COUNTS, GAME_TITLE,
  biomeById, aircraftById, modeById, entryTitle,
} from './data.js';
import {
  newFlightState, stepFlight, ringCrossing, ringPoints, stepCrate, cargoPoints,
  landingScore, starGrade, glideDeviation, papiLights, clamp, lerp, headingDeg, wrapAngle,
} from './flight-model.js';
import { buildCourse, heightAt, windForBiome, AIRFIELD, TOWN, LIGHTHOUSE } from './world-gen.js';
import {
  SkyRenderer, MeshBuilder, mat4Identity, mat4Multiply, mat4Translate,
  mat4RotateX, mat4RotateY, mat4RotateZ, shade,
} from './renderer-webgl.js';
import { buildAircraft, buildShadow } from './aircraft-model.js';
import { drawHud } from './hud.js';
import { FlightAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const glCanvas = $('gl');
const hudCanvas = $('hud');
const hudCtx = hudCanvas.getContext('2d');
const renderer = new SkyRenderer(glCanvas);
const audio = new FlightAudio();

const save = loadSave();
function loadSave() {
  try {
    const raw = localStorage.getItem('solhaven-skies-v1');
    if (raw) return { sorties: 0, stars: {}, achievements: [], best: {}, ...JSON.parse(raw) };
  } catch (err) { /* fresh logbook */ }
  return { sorties: 0, stars: {}, achievements: [], best: {} };
}
function persistSave() {
  try { localStorage.setItem('solhaven-skies-v1', JSON.stringify(save)); } catch (err) { /* private mode */ }
}

const game = {
  screen: 'menu', // menu | flying | paused | results
  mode: MODES[0], biome: BIOMES[0], aircraft: AIRCRAFT[0], mission: null,
  state: null, targets: [], targetIndex: 0, crates: [], cratesLeft: 0,
  score: 0, combo: 0, bestCombo: 0, centreHits: 0, elapsed: 0,
  popup: null, warning: null, cameraMode: 'chase',
  camEye: [0, 240, 900], camCentre: [0, 120, 0],
  trail: [], trailTimer: 0, lightningTimer: 4, stallRecovered: false, wasStalled: false,
  glideSamples: 0, glideGood: 0, finished: false, shotFrozen: false, shotName: null,
  selectedAircraft: AIRCRAFT[0].id, selectedBiome: BIOMES[0].id,
  aircraftPicked: false, biomePicked: false,
};
const keys = new Set();
const mouse = { x: 0, y: 0, active: false };
let lastTime = performance.now();
let elapsedTotal = 0;

function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add('hidden'), 3400);
}

function unlockAchievement(id) {
  if (save.achievements.includes(id)) return;
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def) return;
  save.achievements.push(id);
  persistSave();
  toast(`🏆 Achievement — ${def.name}`);
  renderAchievements();
}

function showPopup(text, sub, color) {
  game.popup = { text, sub, color, age: 0 };
}

// ---------- Menu ----------
function renderMenu() {
  $('counts-line').textContent =
    `${COUNTS.modes} modes · ${COUNTS.missions} campaign missions · ${COUNTS.biomes} biomes · ` +
    `${COUNTS.aircraft} aircraft · ${COUNTS.achievements} achievements`;
  document.title = entryTitle();

  const modeGrid = $('mode-grid');
  modeGrid.innerHTML = '';
  for (const mode of MODES) {
    const card = document.createElement('button');
    card.className = 'mode-card';
    card.dataset.mode = mode.id;
    card.innerHTML = `<div class="icon">${mode.icon}</div><h3>${mode.name}</h3>` +
      `<div class="goal">${mode.goal}</div><div class="detail">${mode.detail}</div>` +
      `<div class="meta">${biomeById(mode.biome).name} · ${aircraftById(mode.aircraft).name}</div>`;
    card.addEventListener('click', () => {
      audio.ensureStarted(); audio.click();
      const biome = game.biomePicked && (mode.id === 'ring-circuit' || mode.id === 'orb-drift')
        ? biomeById(game.selectedBiome) : biomeById(mode.biome);
      const aircraft = game.aircraftPicked ? aircraftById(game.selectedAircraft) : aircraftById(mode.aircraft);
      startSortie(mode, biome, aircraft, null);
    });
    modeGrid.appendChild(card);
  }

  const campaign = $('campaign-grid');
  campaign.innerHTML = '';
  MISSIONS.forEach((mission, i) => {
    const unlocked = i === 0 || (save.stars[MISSIONS[i - 1].id] || 0) > 0;
    const stars = save.stars[mission.id] || 0;
    const card = document.createElement('button');
    card.className = 'mission-card' + (unlocked ? '' : ' locked');
    card.dataset.mission = mission.id;
    card.innerHTML = `<h4>${i + 1}. ${mission.name} ${unlocked ? '' : '🔒'}</h4>` +
      `<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` +
      `<div class="brief">${mission.brief}</div>`;
    if (unlocked) card.addEventListener('click', () => {
      audio.ensureStarted(); audio.click();
      startSortie(modeById(mission.mode), biomeById(mission.biome), aircraftById(mission.aircraft), mission);
    });
    campaign.appendChild(card);
  });

  renderChips();
  renderAchievements();
  const totalStars = Object.values(save.stars).reduce((a, b) => a + b, 0);
  $('logbook-line').textContent =
    `Logbook: ${save.sorties} sorties flown · ${totalStars}/${MISSIONS.length * 3} campaign stars · ` +
    `${save.achievements.length}/${ACHIEVEMENTS.length} achievements. Progress saves on this device.`;
}

function renderChips() {
  const aircraftRow = $('aircraft-row');
  aircraftRow.innerHTML = '';
  for (const aircraft of AIRCRAFT) {
    const chip = document.createElement('button');
    chip.className = 'chip' + (game.selectedAircraft === aircraft.id ? ' selected' : '');
    chip.dataset.aircraft = aircraft.id;
    chip.textContent = `${aircraft.name} — ${aircraft.blurb}`;
    chip.addEventListener('click', () => {
      game.selectedAircraft = aircraft.id; game.aircraftPicked = true; renderChips();
    });
    aircraftRow.appendChild(chip);
  }
  const biomeRow = $('biome-row');
  biomeRow.innerHTML = '';
  for (const biome of BIOMES) {
    const chip = document.createElement('button');
    chip.className = 'chip' + (game.selectedBiome === biome.id ? ' selected' : '');
    chip.dataset.biome = biome.id;
    chip.textContent = `${biome.name} — ${biome.blurb}`;
    chip.addEventListener('click', () => {
      game.selectedBiome = biome.id; game.biomePicked = true; renderChips();
    });
    biomeRow.appendChild(chip);
  }
}

function renderAchievements() {
  const row = $('achievement-row');
  row.innerHTML = '';
  for (const def of ACHIEVEMENTS) {
    const badge = document.createElement('span');
    const earned = save.achievements.includes(def.id);
    badge.className = 'badge' + (earned ? ' earned' : '');
    badge.textContent = `${earned ? '★' : '☆'} ${def.name}`;
    badge.title = def.hint;
    row.appendChild(badge);
  }
}

// ---------- Sortie lifecycle ----------
function startSortie(mode, biome, aircraft, mission) {
  game.mode = mode; game.biome = biome; game.aircraft = aircraft; game.mission = mission;
  game.selectedAircraft = aircraft.id; game.selectedBiome = biome.id;
  const course = buildCourse(mode, biome);
  game.targets = course.targets.map((t) => ({ ...t, done: false }));
  game.targetIndex = 0;
  game.state = newFlightState(aircraft, course.start);
  if (mode.kind === 'landing') { game.state.gear = true; game.state.flaps = 0.5; game.state.throttle = 0.34; game.state.speed = 36; }
  game.crates = [];
  game.cratesLeft = mode.kind === 'cargo' ? mode.targets : 0;
  game.score = 0; game.combo = 0; game.bestCombo = 0; game.centreHits = 0;
  game.elapsed = 0; game.popup = null; game.warning = null;
  game.trail = []; game.finished = false; game.wasStalled = false; game.stallRecovered = false;
  game.glideSamples = 0; game.glideGood = 0;
  game.cameraMode = 'chase';
  renderer.buildWorld(biome);
  snapCamera();
  game.screen = 'flying';
  $('menu').classList.add('hidden');
  $('results').classList.add('hidden');
  $('pause').classList.add('hidden');
  showPopup(mode.name.toUpperCase(), mode.goal, '#ffe27a');
}

function currentTarget() { return game.targets[game.targetIndex] || null; }

function finishSortie(title, summary, notes = []) {
  if (game.finished) return;
  game.finished = true;
  game.screen = 'results';
  save.sorties += 1;
  if (save.sorties >= 10) unlockAchievement('logbook-ten');
  unlockAchievement('first-flight');
  const bestKey = game.mode.id;
  if (!save.best[bestKey] || game.score > save.best[bestKey]) save.best[bestKey] = game.score;
  let stars = 0;
  if (game.mission) {
    stars = starGrade(game.score, game.mission.par);
    if (stars > (save.stars[game.mission.id] || 0)) save.stars[game.mission.id] = stars;
    if (stars === 3) unlockAchievement('campaign-star');
    const idx = MISSIONS.findIndex((m) => m.id === game.mission.id);
    if (idx === MISSIONS.length - 2 && stars > 0) unlockAchievement('grand-tour');
  }
  persistSave();
  $('results-title').textContent = title;
  $('results-stars').textContent = game.mission ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '';
  $('results-score').textContent = `${game.score.toLocaleString('en-US')} pts`;
  $('results-summary').textContent = summary;
  $('results-notes').innerHTML = notes.map((n) => `<div>• ${n}</div>`).join('');
  $('results').classList.remove('hidden');
  audio.fanfare();
  renderMenu();
}

function completeObjective(points, headline, sub) {
  game.score += points;
  game.combo += 1;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  if (game.combo >= 5) unlockAchievement('combo-five');
  if (game.combo >= 10) unlockAchievement('combo-ten');
  const target = currentTarget();
  if (target) target.done = true;
  game.targetIndex += 1;
  showPopup(headline, sub, '#ffe27a');
  if (game.targetIndex >= game.targets.length) {
    const mins = Math.floor(game.elapsed / 60), secs = Math.round(game.elapsed % 60);
    if (game.mode.id === 'tempest-run') unlockAchievement('storm-rider');
    if (game.mode.id === 'orb-drift') unlockAchievement('orb-collector');
    if (game.mode.id === 'parcel-post') unlockAchievement('postmaster');
    finishSortie('Sortie complete!',
      `${game.mode.name} finished in ${mins}:${String(secs).padStart(2, '0')} with a best combo of ×${game.bestCombo}.`,
      [`Best combo ×${game.bestCombo}`, `Centre hits ${game.centreHits}`, `Hull ${Math.round(game.state.hull)}% · Fuel ${Math.round(game.state.fuel)}%`]);
  }
}

// ---------- Input ----------
window.addEventListener('keydown', (e) => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  audio.ensureStarted();
  if (game.screen === 'flying') {
    if (e.code === 'KeyG') { game.state.gear = !game.state.gear; showPopup(game.state.gear ? 'GEAR DOWN' : 'GEAR UP', '', '#cfe6ff'); }
    if (e.code === 'KeyF') {
      game.state.flaps = game.state.flaps >= 1 ? 0 : game.state.flaps + 0.5;
      showPopup(`FLAPS ${Math.round(game.state.flaps * 100)}%`, '', '#cfe6ff');
    }
    if (e.code === 'KeyC') {
      game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : 'chase';
      showPopup(game.cameraMode === 'cockpit' ? 'COCKPIT VIEW' : 'CHASE VIEW', '', '#cfe6ff');
    }
    if (e.code === 'KeyM') { audio.setMuted(!audio.muted); toast(audio.muted ? 'Sound muted' : 'Sound on'); }
    if (e.code === 'Space') dropCrate();
    if (e.code === 'KeyP' || e.code === 'Escape') pauseGame();
  } else if (game.screen === 'paused' && (e.code === 'KeyP' || e.code === 'Escape')) {
    resumeGame();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('mousemove', (e) => {
  mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
  mouse.y = (e.clientY / window.innerHeight - 0.5) * 2;
  mouse.active = true;
});
glCanvas.addEventListener('pointerdown', () => { audio.ensureStarted(); dropCrate(); });

function readInput(dt) {
  const input = { pitch: 0, roll: 0, throttleDelta: 0 };
  if (keys.has('ArrowUp') || keys.has('KeyW')) input.pitch -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) input.pitch += 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) input.roll -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) input.roll += 1;
  if (input.pitch === 0 && input.roll === 0 && mouse.active && game.screen === 'flying') {
    input.roll = clamp(mouse.x * 1.15, -1, 1);
    input.pitch = clamp(-mouse.y * 0.9, -1, 1);
    if (Math.abs(input.roll) < 0.08) input.roll = 0;
    if (Math.abs(input.pitch) < 0.08) input.pitch = 0;
  }
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) input.throttleDelta += 0.55;
  if (keys.has('ControlLeft') || keys.has('ControlRight')) input.throttleDelta -= 0.55;
  game.state.brake = keys.has('Space') && game.mode.kind !== 'cargo';
  void dt;
  return input;
}

function dropCrate() {
  if (game.screen !== 'flying' || game.mode.kind !== 'cargo' || game.cratesLeft <= 0) return;
  const s = game.state;
  game.cratesLeft -= 1;
  game.crates.push({
    x: s.x, y: s.y - 2, z: s.z,
    vx: Math.sin(s.heading) * s.speed * 0.92, vy: s.verticalSpeed - 1,
    vz: -Math.cos(s.heading) * s.speed * 0.92, landed: false, scored: false,
  });
  showPopup('CRATE AWAY', `${game.cratesLeft} crates left`, '#cfe6ff');
}

function pauseGame() {
  if (game.screen !== 'flying') return;
  game.screen = 'paused';
  $('pause-summary').textContent =
    `${game.mode.name} · ${game.score.toLocaleString('en-US')} pts · ` +
    `objective ${Math.min(game.targetIndex + 1, game.targets.length)}/${game.targets.length}`;
  $('pause').classList.remove('hidden');
}
function resumeGame() {
  game.screen = 'flying';
  $('pause').classList.add('hidden');
}

// ---------- Simulation ----------
function simulate(dt) {
  const s = game.state;
  const prev = { x: s.x, y: s.y, z: s.z };
  const prevSink = s.verticalSpeed;
  const wasAirborne = s.airborne;
  const wind = windForBiome(game.biome, elapsedTotal);
  const groundY = Math.max(heightAt(game.biome, s.x, s.z), game.biome.sea);
  let thermal = 0;
  if (game.aircraft.kind === 'glider') {
    thermal = Math.max(0, Math.sin(s.x / 420) * Math.cos(s.z / 380)) * 2.6;
  }
  const input = readInput(dt);
  stepFlight(s, input, game.aircraft, dt, {
    windX: wind.x, windZ: wind.z, gust: wind.gust, groundY, thermal,
  });
  game.elapsed += dt;

  if (s.stalled) { game.wasStalled = true; audio.warningBeep(); }
  if (game.wasStalled && !s.stalled && s.airborne) {
    game.wasStalled = false;
    if (!game.stallRecovered) { game.stallRecovered = true; unlockAchievement('stall-recovery'); }
  }

  // Touchdown handling.
  if (wasAirborne && !s.airborne && !game.finished) {
    if (s.crashed) {
      finishSortie('Hard arrival', 'The airframe took the worst of it. The harbour crew will tow you in.',
        [`Hull ${Math.round(s.hull)}%`, 'Tip: flare gently and keep the wings level.']);
    } else if (game.mode.kind === 'landing') {
      const onRunway = Math.abs(s.z - AIRFIELD.z) < AIRFIELD.width && Math.abs(s.x - AIRFIELD.x) < AIRFIELD.length / 2 + 60;
      if (onRunway) {
        const thresholdX = AIRFIELD.x + AIRFIELD.length / 2 - 60;
        const result = landingScore({
          zoneOffset: (thresholdX - 180) - s.x,
          sinkRate: prevSink, centreline: s.z - AIRFIELD.z,
          speed: s.speed, targetSpeed: 33, gearDown: s.gear, flaps: s.flaps, roll: s.roll,
        });
        game.score = result.score;
        if (result.score >= 900) unlockAchievement('greased');
        if (game.glideSamples > 20 && game.glideGood / game.glideSamples > 0.8) unlockAchievement('papi-perfect');
        if (s.fuel <= 0.5) unlockAchievement('deadstick');
        const target = currentTarget(); if (target) target.done = true;
        finishSortie(`Landing grade ${result.grade}`,
          `Runway 27 at Emberlight Harbour — scored out of 1000.`, result.notes);
      } else {
        finishSortie('Off-field landing', 'You put her down safely, just not on runway 27.',
          ['Line up early: the PAPI lights want two white, two red.']);
      }
    } else if (s.speed < 4) {
      finishSortie('Sortie ended', 'You landed short of the objective. The logbook still counts it.',
        [`Objectives ${game.targetIndex}/${game.targets.length}`]);
    }
  }

  // Glide-slope sampling on final approach.
  if (game.mode.kind === 'landing' && s.airborne) {
    const dist = s.x - (AIRFIELD.x + AIRFIELD.length / 2);
    if (dist > 60 && dist < 1100 && Math.abs(s.z - AIRFIELD.z) < 160) {
      game.glideSamples += 1;
      if (Math.abs(glideDeviation(s.y - AIRFIELD.y, dist)) <= 0.35) game.glideGood += 1;
    }
  }

  // Target logic.
  const target = currentTarget();
  if (target && !game.finished) {
    if (target.kind === 'ring') {
      const result = ringCrossing(prev, s, target);
      if (result === 'centre' || result === 'rim') {
        if (result === 'centre') {
          game.centreHits += 1;
          if (game.centreHits >= 5) unlockAchievement('centre-ace');
        }
        const points = ringPoints(result, game.combo);
        audio.ringChime(result === 'centre', game.combo + 1);
        const label = game.mode.id === 'canyon-gates' ? 'GATE' : game.mode.id === 'tempest-run' ? 'BEACON' : 'RING';
        completeObjective(points,
          `${result === 'centre' ? 'CENTRE HIT' : 'THROUGH'} +${points}`,
          `${label} ${game.targetIndex}/${game.targets.length} · COMBO ×${game.combo}`);
      } else if (result === 'miss') {
        game.combo = 0;
        showPopup('MISSED THE RING', 'Circle back — it stays lit', '#ff9d8a');
      }
    } else if (target.kind === 'orb') {
      const d = Math.hypot(s.x - target.x, s.y - target.y, s.z - target.z);
      if (d < target.radius + 8) {
        const points = 220 + game.combo * 30;
        audio.ringChime(true, game.combo + 1);
        completeObjective(points, `SKY ORB +${points}`,
          `ORB ${game.targetIndex}/${game.targets.length} · COMBO ×${game.combo}`);
      }
    }
  }

  // Cargo crates.
  for (const crate of game.crates) {
    if (crate.landed) continue;
    const crateGround = Math.max(heightAt(game.biome, crate.x, crate.z), game.biome.sea);
    stepCrate(crate, dt, { x: wind.x, z: wind.z }, crateGround);
    if (crate.landed && !crate.scored) {
      crate.scored = true;
      const t = currentTarget();
      if (t && t.kind === 'cargo') {
        const distance = Math.hypot(crate.x - t.x, crate.z - t.z);
        const result = cargoPoints(distance);
        audio.cargoThud(result.band);
        if (result.band === 'bullseye') unlockAchievement('bullseye');
        completeObjective(result.points,
          `${result.band.toUpperCase()} +${result.points}`,
          `${Math.round(distance)} m from the bullseye · COMBO ×${game.combo}`);
      }
    }
  }

  // Warnings.
  const heightAbove = s.y - groundY;
  if (s.stalled) game.warning = '⚠ STALL — NOSE DOWN';
  else if (s.airborne && heightAbove < 34 && s.verticalSpeed < -4) game.warning = '⚠ PULL UP';
  else if (game.mode.kind === 'landing' && s.airborne && heightAbove < 90 && !s.gear) game.warning = '⚠ GEAR UP';
  else if (s.fuel < 12 && game.aircraft.kind !== 'glider') game.warning = '⚠ LOW FUEL';
  else game.warning = null;

  // Contrail trail.
  game.trailTimer -= dt;
  if (game.trailTimer <= 0 && s.airborne) {
    game.trailTimer = 0.09;
    game.trail.push({ x: s.x, y: s.y - 0.4, z: s.z, age: 0 });
    if (game.trail.length > 42) game.trail.shift();
  }
  for (const p of game.trail) p.age += dt;

  audio.update(s.throttle, s.speed, game.aircraft.kind);
}

// ---------- Camera ----------
function forwardVector(s) {
  return [Math.sin(s.heading) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.heading) * Math.cos(s.pitch)];
}
function snapCamera() {
  const s = game.state;
  if (!s) return;
  const fwd = forwardVector(s);
  game.camEye = [s.x - fwd[0] * 27, s.y + 8.5, s.z - fwd[2] * 27];
  game.camCentre = [s.x + fwd[0] * 55, s.y + 2, s.z + fwd[2] * 55];
}
function updateCamera(dt) {
  const s = game.state;
  const fwd = forwardVector(s);
  const right = [Math.cos(s.heading), 0, Math.sin(s.heading)];
  let eye, centre, up = [0, 1, 0];
  if (game.cameraMode === 'cockpit') {
    eye = [s.x + fwd[0] * 1.2, s.y + 1.7, s.z + fwd[2] * 1.2];
    centre = [eye[0] + fwd[0] * 120, eye[1] + fwd[1] * 120 - 4, eye[2] + fwd[2] * 120];
    const rollUp = rotateUp(-s.roll * 0.85, s.heading);
    up = rollUp;
    game.camEye = eye; game.camCentre = centre; game.camUp = up;
    return;
  }
  const side = game.shotFrozen ? 6.5 : 0;
  const dist = game.shotFrozen ? 24 : 27;
  eye = [
    s.x - fwd[0] * dist + right[0] * side,
    s.y + (game.shotFrozen ? 5.6 : 8.2) - fwd[1] * 6,
    s.z - fwd[2] * dist + right[2] * side,
  ];
  centre = [s.x + fwd[0] * (game.shotFrozen ? 50 : 62), s.y + 1.5 + fwd[1] * 30, s.z + fwd[2] * (game.shotFrozen ? 50 : 62)];
  const blend = game.shotFrozen ? 1 : clamp(dt * 4.2, 0, 1);
  game.camEye = game.camEye.map((v, i) => lerp(v, eye[i], blend));
  game.camCentre = game.camCentre.map((v, i) => lerp(v, centre[i], blend));
  game.camUp = rotateUp(-s.roll * 0.32, s.heading);
}
function rotateUp(roll, heading) {
  const right = [Math.cos(heading), 0, Math.sin(heading)];
  return [right[0] * Math.sin(roll), Math.cos(roll), right[2] * Math.sin(roll)];
}

// ---------- Dynamic scene ----------
function buildDynamic() {
  const items = [];
  const s = game.state;
  const b = new MeshBuilder();
  const target = currentTarget();

  game.targets.forEach((t, i) => {
    const isNext = i === game.targetIndex;
    if (t.kind === 'ring') {
      const pulse = isNext ? 1 + Math.sin(elapsedTotal * 4) * 0.045 : 1;
      const color = t.done ? [0.30, 0.85, 0.45] : isNext ? [1.0, 0.66, 0.10] : [1.0, 0.78, 0.35];
      b.ring(t.x, t.y, t.z, t.radius * pulse, isNext ? 2.5 : 1.9, t.heading, color, t.done ? 0.05 : isNext ? 0.95 : 0.45, t.done ? 0.10 : isNext ? 1 : 0.6);
      if (isNext) {
        // Translucent disc + chevrons so the gate reads at a glance.
        const seg = 26;
        const right = [Math.cos(t.heading), Math.sin(t.heading)];
        for (let k = 0; k < seg; k++) {
          const a0 = (k/seg)*Math.PI*2, a1 = ((k+1)/seg)*Math.PI*2;
          const pt = (a) => [t.x + right[0]*Math.cos(a)*t.radius*0.92, t.y + Math.sin(a)*t.radius*0.92, t.z + right[1]*Math.cos(a)*t.radius*0.92];
          b.tri([t.x, t.y, t.z], pt(a0), pt(a1), [1.0, 0.72, 0.25], 0.35, 0.13);
        }
      }
    } else if (t.kind === 'orb') {
      const bob = Math.sin(elapsedTotal * 1.8 + i) * 2.2;
      const color = t.done ? [0.4, 0.9, 0.55] : [0.35, 0.95, 1.0];
      b.sphere(t.x, t.y + bob, t.z, 9.0, 9.0, 9.0, color, isNext ? 1.5 : 0.9, t.done ? 0.18 : 0.95, 12);
      b.sphere(t.x, t.y + bob, t.z, 15.5, 15.5, 15.5, color, 0.7, 0.20, 10);
      b.ring(t.x, t.y + bob, t.z, 16.5, 1.0, elapsedTotal * 0.7 + i, [1.0, 0.85, 0.4], 0.9, 0.9);
    } else if (t.kind === 'cargo') {
      const y = t.y + 0.8;
      b.disc(t.x, y, t.z, 70, [0.92, 0.30, 0.22], isNext ? 0.35 : 0.12, 0.85, 30);
      b.disc(t.x, y + 0.25, t.z, 46, [0.98, 0.97, 0.94], isNext ? 0.3 : 0.1, 0.9, 30);
      b.disc(t.x, y + 0.5, t.z, 24, [0.92, 0.30, 0.22], isNext ? 0.45 : 0.15, 0.95, 26);
      b.disc(t.x, y + 0.75, t.z, 11, [1.0, 0.78, 0.25], 0.6, 1, 20);
      b.cylinder(t.x + 16, y + 11, t.z, 0.5, 22, [0.9, 0.9, 0.9], 6);
      b.tri([t.x + 16, y + 22, t.z], [t.x + 16, y + 16, t.z], [t.x + 27, y + 19, t.z],
        [1.0, 0.55, 0.12], 0.5);
    }
  });

  if (game.mode.kind === 'landing') {
    // Approach light row + PAPI lamps beside the threshold.
    const thresholdX = AIRFIELD.x + AIRFIELD.length / 2;
    for (let i = 1; i <= 7; i++) {
      b.sphere(thresholdX + i * 52, AIRFIELD.y + 3.2, AIRFIELD.z, 1.5, 1.5, 1.5,
        [1.0, 0.95, 0.8], 1.6, 1, 7);
      b.cylinder(thresholdX + i * 52, AIRFIELD.y + 1.4, AIRFIELD.z, 0.35, 3, [0.5,0.5,0.55], 5);
    }
    const dist = Math.max(1, s.x - thresholdX);
    const lamps = papiLights(glideDeviation(s.y - AIRFIELD.y, dist));
    lamps.forEach((lamp, i) => {
      const color = lamp === 'W' ? [1, 1, 0.95] : [1, 0.14, 0.1];
      b.box(thresholdX - 26, AIRFIELD.y + 2.4, AIRFIELD.z - AIRFIELD.width/2 - 12 - i * 7,
        4.6, 2.6, 3.4, color, {}, 1.7);
    });
  }

  // Falling crates with parachutes.
  for (const crate of game.crates) {
    b.box(crate.x, crate.y, crate.z, 3.4, 3.0, 3.4, [0.72, 0.52, 0.30], { y: crate.x * 0.01 });
    b.box(crate.x, crate.y, crate.z, 3.6, 0.7, 3.6, [0.85, 0.20, 0.16]);
    if (!crate.landed) b.cone(crate.x, crate.y + 5.4, crate.z, 4.6, 2.6, [0.98, 0.60, 0.16], 10, 0.15, 0.95);
  }

  // Contrail puffs.
  for (const p of game.trail) {
    const alpha = clamp(0.34 - p.age * 0.09, 0, 0.34);
    if (alpha <= 0) continue;
    const r = 1.1 + p.age * 2.4;
    b.sphere(p.x, p.y, p.z, r, r * 0.7, r, [1, 1, 1], 0.1, alpha, 7);
  }

  // Lighthouse beam at dusk / in the storm.
  if ((game.biome.dusk || game.biome.storm) && renderer.lighthouseLamp) {
    const lamp = renderer.lighthouseLamp;
    const a = elapsedTotal * 0.45;
    const dir = [Math.cos(a), -0.03, Math.sin(a)];
    const end = [lamp[0] + dir[0] * 460, lamp[1] + dir[1] * 460, lamp[2] + dir[2] * 460];
    const seg = 12;
    for (let i = 0; i < seg; i++) {
      const t0 = (i/seg)*Math.PI*2, t1 = ((i+1)/seg)*Math.PI*2;
      const rim = (t) => [end[0] + Math.cos(t) * 52, end[1] + Math.sin(t) * 52, end[2] + Math.sin(t + 1.3) * 30];
      b.tri(lamp, rim(t0), rim(t1), [1.0, 0.88, 0.55], 0.9, 0.13);
    }
    b.sphere(lamp[0], lamp[1], lamp[2], 4.5, 4.5, 4.5, [1.0, 0.88, 0.5], 1.9, 0.9, 9);
  }

  // Rain streaks around the aircraft in the storm.
  if (game.biome.storm) {
    for (let i = 0; i < 240; i++) {
      const seed = i * 127.1;
      const rx = s.x + ((seed * 37) % 260) - 130;
      const rz = s.z + ((seed * 91) % 260) - 130;
      const fall = ((elapsedTotal * 95 + seed * 13) % 150);
      const ry = s.y + 75 - fall;
      b.box(rx, ry, rz, 0.14, 5.2, 0.14, [0.82, 0.90, 1.0], { z: 0.16 }, 0.25, 0.5);
    }
  }
  items.push({ builder: b, model: mat4Identity() });

  // Ground shadow.
  const groundY = Math.max(heightAt(game.biome, s.x, s.z), game.biome.sea);
  items.push({ builder: buildShadow(s.x, groundY, s.z, s.heading, s.y - groundY), model: mat4Identity() });

  // The aircraft itself (hidden in cockpit view).
  if (game.cameraMode !== 'cockpit') {
    const model = mat4Multiply(
      mat4Translate(s.x, s.y, s.z),
      mat4Multiply(mat4RotateY(-s.heading),
        mat4Multiply(mat4RotateX(s.pitch), mat4RotateZ(-s.roll))));
    items.push({ builder: buildAircraft(game.aircraft, s, elapsedTotal), model });
  }
  void target;
  return items;
}

// ---------- HUD view ----------
function objectiveText() {
  const target = currentTarget();
  const total = game.targets.length;
  const done = game.targetIndex;
  if (game.mode.kind === 'landing') {
    const s = game.state;
    const dist = s.x - (AIRFIELD.x + AIRFIELD.length / 2);
    if (dist > 40) {
      const dev = glideDeviation(s.y - AIRFIELD.y, dist);
      const slope = Math.abs(dev) <= 0.35 ? 'ON GLIDE SLOPE — two white, two red'
        : dev > 0 ? 'HIGH — ease the nose down' : 'LOW — add a touch of power';
      return { title: 'FINAL APPROACH · RWY 27', sub: slope, done: 0, total: 1 };
    }
    return { title: 'OVER THE THRESHOLD', sub: 'Flare gently…', done: 0, total: 1 };
  }
  const label = { 'ring-circuit': 'RING', 'canyon-gates': 'GATE', 'tempest-run': 'BEACON',
    'parcel-post': 'CRATE DROP', 'orb-drift': 'SKY ORB' }[game.mode.id] || 'TARGET';
  const dist = target ? Math.round(Math.hypot(game.state.x - target.x, game.state.z - target.z)) : 0;
  return {
    title: `${label} ${Math.min(done + 1, total)}/${total}`,
    sub: game.mode.kind === 'cargo'
      ? `${dist} m to the bullseye · Space to drop · mind the wind`
      : game.mode.kind === 'orb'
        ? `${dist} m ahead · drift through the glowing orb`
        : `${dist} m ahead · centre hits build the combo`,
    done, total,
  };
}

function renderHud() {
  const w = hudCanvas.clientWidth, h = hudCanvas.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (hudCanvas.width !== Math.floor(w * dpr)) {
    hudCanvas.width = Math.floor(w * dpr);
    hudCanvas.height = Math.floor(h * dpr);
  }
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (game.screen === 'menu' || !game.state) { hudCtx.clearRect(0, 0, w, h); return; }
  const s = game.state;
  const target = currentTarget();
  let targetMarker = null, targetBearingDeg = null;
  if (target) {
    const p = renderer.project([target.x, target.y + (target.kind === 'cargo' ? 16 : 0), target.z]);
    const distance = Math.hypot(s.x - target.x, s.y - target.y, s.z - target.z);
    targetMarker = { x: p.x, y: p.y, distance, label: target.kind === 'landing' ? 'RWY 27' : 'TARGET' };
    targetBearingDeg = ((Math.atan2(target.x - s.x, -(target.z - s.z)) * 180 / Math.PI) + 360) % 360;
  }
  const objective = objectiveText();
  const wind = windForBiome(game.biome, elapsedTotal);
  const windKt = Math.round(Math.hypot(wind.x, wind.z) * 1.944);
  const windFrom = Math.round(((Math.atan2(-wind.x, wind.z) * 180 / Math.PI) + 360) % 360);
  drawHud(hudCtx, w, h, {
    objectiveTitle: objective.title, objectiveSub: objective.sub,
    progressDone: objective.done, progressTotal: objective.total,
    modeName: game.mode.name, aircraftName: `${game.aircraft.name} · ${game.biome.name}`,
    score: game.score, combo: game.combo,
    speedKt: s.speed * 1.944, altFt: Math.max(0, s.y) * 3.281,
    headingDeg: headingDeg(s.heading), headingRad: s.heading,
    pitch: s.pitch, roll: s.roll, verticalSpeed: s.verticalSpeed,
    throttle: s.throttle, isGlider: game.aircraft.kind === 'glider',
    fuelFraction: s.fuel / game.aircraft.fuel, hull: s.hull,
    gear: s.gear, flaps: s.flaps, brake: s.brake,
    targetMarker, targetBearingDeg,
    popup: game.popup, warning: game.warning, timeSec: elapsedTotal,
    windText: `WIND ${String(windFrom).padStart(3, '0')}° / ${windKt} kt${game.biome.storm ? ' · GUSTING' : ''}`,
    planeX: s.x, planeZ: s.z,
    mapSea: '#2e7fb8', mapLand: '#57a75a',
    mapTargets: game.targets.map((t, i) => ({ x: t.x, z: t.z, done: t.done, next: i === game.targetIndex })),
  });
}

// ---------- Screenshot staging (?shot=coast|canyon|dusk|alpine) ----------
function stageShot(name) {
  const shots = {
    coast: () => {
      startSortie(modeById('ring-circuit'), biomeById('solhaven-coast'), aircraftById('pipit'), null);
      const s = game.state;
      Object.assign(s, { x: -705, y: 182, z: 610, heading: 0.14, pitch: 0.02, roll: -0.20, speed: 54, throttle: 0.68 });
      game.targetIndex = 3;
      placeTargetAhead(310, 42, 14);
      game.targets.forEach((t, i) => { t.done = i < 3; });
      game.score = 2850; game.combo = 5;
      showPopup('CENTRE HIT +475', 'COMBO ×5', '#ffe27a');
    },
    canyon: () => {
      startSortie(modeById('canyon-gates'), biomeById('copper-canyon'), aircraftById('dragonfly'), null);
      const s = game.state;
      Object.assign(s, { x: 318, y: 118, z: 690, heading: -0.28, pitch: 0.0, roll: 0.30, speed: 49, throttle: 0.72 });
      game.targetIndex = 4;
      placeTargetAhead(300, -30, 6);
      game.targets.forEach((t, i) => { t.done = i < 4; });
      game.score = 2340; game.combo = 6;
      showPopup('CENTRE HIT +510', 'COMBO ×6', '#ffe27a');
    },
    dusk: () => {
      startSortie(modeById('harbour-approach'), biomeById('emberlight-harbour'), aircraftById('pipit'), null);
      const s = game.state;
      Object.assign(s, { x: AIRFIELD.x + 620, y: AIRFIELD.y + 18, z: AIRFIELD.z + 4, heading: -Math.PI / 2,
        pitch: -0.045, roll: 0.05, speed: 35, throttle: 0.36, gear: true, flaps: 1 });
      game.score = 0; game.combo = 0;
      showPopup('ON GLIDE SLOPE', 'PAPI two white · two red', '#a8ffc4');
    },
    alpine: () => {
      startSortie(modeById('orb-drift'), biomeById('frostpeak-alps'), aircraftById('condor'), null);
      const s = game.state;
      Object.assign(s, { x: -765, y: 218, z: 625, heading: 0.95, pitch: 0.01, roll: -0.20, speed: 42, throttle: 0 });
      game.targetIndex = 6;
      placeTargetAhead(218, 30, 8);
      game.targets.forEach((t, i) => { t.done = i < 6; });
      game.score = 1980; game.combo = 4;
      showPopup('SKY ORB +310', 'COMBO ×4', '#a8f2ff');
    },
  };
  if (!shots[name]) return false;
  game.shotFrozen = true;
  game.shotName = name;
  shots[name]();
  if (game.popup) game.popup.age = 0.45;
  snapCamera();
  updateCamera(1);
  return true;
}

function placeTargetAhead(distance, rightOffset, upOffset) {
  const s = game.state;
  const fwd = [Math.sin(s.heading), -Math.cos(s.heading)];
  const right = [Math.cos(s.heading), Math.sin(s.heading)];
  const idx = game.targetIndex;
  const t = game.targets[idx] || game.targets[0];
  t.x = s.x + fwd[0] * distance + right[0] * rightOffset;
  t.z = s.z + fwd[1] * distance + right[1] * rightOffset;
  t.y = s.y + upOffset;
  t.heading = s.heading;
}

// ---------- Main loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastTime) / 1000, 0, 0.05);
  lastTime = now;
  elapsedTotal += dt;

  if (game.screen === 'menu') {
    // Slow orbital backdrop behind the hangar menu.
    if (!renderer.biome) renderer.buildWorld(BIOMES[0]);
    const a = elapsedTotal * 0.045;
    const eye = [TOWN.x + Math.cos(a) * 980, 330, TOWN.z + Math.sin(a) * 980];
    renderer.render({ eye, centre: [TOWN.x - 120, 60, TOWN.z], up: [0, 1, 0], fov: 0.95 }, [], elapsedTotal);
    renderHud();
    return;
  }
  if (!game.state) return;

  if (game.screen === 'flying' && !game.shotFrozen) simulate(dt);
  if (game.popup && !game.shotFrozen) {
    game.popup.age += dt;
    if (game.popup.age > 2.1) game.popup = null;
  }
  if (game.biome.storm && game.screen === 'flying') {
    game.lightningTimer -= dt;
    if (game.lightningTimer <= 0) {
      game.lightningTimer = 3 + Math.random() * 6;
      renderer.flash = 0.85;
      audio.thunder();
    }
  }
  renderer.flash = Math.max(0, renderer.flash - dt * 3.2);
  updateCamera(dt);
  renderer.render(
    { eye: game.camEye, centre: game.camCentre, up: game.camUp || [0, 1, 0], fov: 0.98 },
    buildDynamic(), elapsedTotal);
  renderHud();
}

// ---------- Wire up ----------
$('quick-fly').addEventListener('click', () => {
  audio.ensureStarted(); audio.click();
  startSortie(modeById('ring-circuit'), biomeById(game.selectedBiome), aircraftById(game.selectedAircraft), null);
});
$('resume').addEventListener('click', resumeGame);
$('restart').addEventListener('click', () => startSortie(game.mode, game.biome, game.aircraft, game.mission));
$('quit-to-menu').addEventListener('click', () => {
  game.screen = 'menu';
  $('pause').classList.add('hidden');
  $('menu').classList.remove('hidden');
  renderMenu();
});
$('fly-again').addEventListener('click', () => startSortie(game.mode, game.biome, game.aircraft, game.mission));
$('results-menu').addEventListener('click', () => {
  game.screen = 'menu';
  $('results').classList.add('hidden');
  $('menu').classList.remove('hidden');
  renderMenu();
});

renderMenu();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);

// Test / automation surface (also handy for curious pilots in devtools).
window.__solhaven = {
  title: entryTitle(), counts: COUNTS, game,
  startMode: (modeId) => {
    const mode = modeById(modeId);
    startSortie(mode, biomeById(mode.biome), aircraftById(mode.aircraft), null);
    return game.screen;
  },
  stageShot,
  rendererInfo: () => ({
    biome: renderer.biome?.id, staticVertices: renderer.staticVertexCount,
    townBuildings: renderer.townBuildingCount, trees: renderer.treeCount,
  }),
};
void GAME_TITLE; void shade; void wrapAngle; void LIGHTHOUSE;

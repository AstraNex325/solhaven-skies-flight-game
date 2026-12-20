// Solhaven Skies — flight instruments HUD: objective banner, compass tape,
// round analog gauges, digital readouts, minimap and score popups.

import { clamp } from './flight-model.js';

const INK = '#f4f8ff';
const AMBER = '#ffb02e';
const PANEL = 'rgba(8, 20, 38, 0.72)';
const PANEL_EDGE = 'rgba(150, 200, 255, 0.45)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, r = 14) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
}

export function drawObjectiveBanner(ctx, w, view) {
  const bw = Math.min(452, w * 0.44), bh = 74;
  const x = (w - bw) / 2, y = 16;
  panel(ctx, x, y, bw, bh, 16);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText(view.objectiveTitle, w / 2, y + 33);
  ctx.fillStyle = INK;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(view.objectiveSub, w / 2, y + 58);
  // Progress pips under the banner.
  if (view.progressTotal > 1) {
    const pipW = Math.min(26, (bw - 60) / view.progressTotal);
    const totalW = pipW * view.progressTotal;
    for (let i = 0; i < view.progressTotal; i++) {
      ctx.fillStyle = i < view.progressDone ? '#39e07a' : i === view.progressDone ? AMBER : 'rgba(255,255,255,0.35)';
      roundRect(ctx, w/2 - totalW/2 + i * pipW + 2, y + bh + 8, pipW - 4, 7, 3);
      ctx.fill();
    }
  }
}

export function drawCompassTape(ctx, w, headingDegValue, targetBearingDeg) {
  const tw = 380, x = (w - tw) / 2, y = 108;
  panel(ctx, x, y, tw, 34, 10);
  ctx.save();
  roundRect(ctx, x, y, tw, 34, 10); ctx.clip();
  ctx.textAlign = 'center';
  const pxPerDeg = tw / 90;
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(headingDegValue / 5) * 5 + d) % 360 + 360) % 360;
    const offset = ((deg - headingDegValue + 540) % 360) - 180;
    const tx = w / 2 + offset * pxPerDeg;
    if (tx < x + 8 || tx > x + tw - 8) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(tx, y + 22); ctx.lineTo(tx, y + (major ? 12 : 17)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || String(deg / 10).padStart(2, '0');
      ctx.fillStyle = deg === 0 ? AMBER : INK;
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText(label, tx, y + 12 + 2);
    }
  }
  if (targetBearingDeg !== null && targetBearingDeg !== undefined) {
    const offset = ((targetBearingDeg - headingDegValue + 540) % 360) - 180;
    const tx = clamp(w / 2 + offset * pxPerDeg, x + 12, x + tw - 12);
    ctx.fillStyle = '#39e07a';
    ctx.beginPath();
    ctx.moveTo(tx, y + 26); ctx.lineTo(tx - 7, y + 16); ctx.lineTo(tx + 7, y + 16);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w/2, y + 34); ctx.lineTo(w/2 - 8, y + 24); ctx.lineTo(w/2 + 8, y + 24);
  ctx.closePath(); ctx.fill();
}

export function drawDigitalReadouts(ctx, w, view) {
  const items = [
    ['SPD', `${Math.round(view.speedKt)}`, 'kt'],
    ['ALT', `${Math.round(view.altFt).toLocaleString('en-US')}`, 'ft'],
    ['HDG', `${String(Math.round(view.headingDeg) % 360).padStart(3, '0')}°`, ''],
  ];
  const bw = 104, bh = 62, gap = 9;
  items.forEach(([label, value, unit], i) => {
    const x = w - 18 - bw - i * (bw + gap) - 0; // right-aligned stack reversed below
    const rx = w - 18 - (items.length - i) * bw - (items.length - 1 - i) * gap;
    void x;
    panel(ctx, rx, 16, bw, bh, 12);
    ctx.textAlign = 'center';
    ctx.fillStyle = AMBER;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(label, rx + bw/2, 36);
    ctx.fillStyle = INK;
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText(unit ? `${value}` : value, rx + bw/2, 66);
  });
  // Score chip, top left.
  panel(ctx, 18, 16, 196, 62, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(view.modeName.toUpperCase(), 34, 36);
  ctx.fillStyle = INK;
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText(`${view.score.toLocaleString('en-US')} pts`, 34, 66);
  if (view.combo > 1) {
    ctx.fillStyle = '#39e07a';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText(`COMBO ×${view.combo}`, 34, 98);
  }
  ctx.fillStyle = 'rgba(244,248,255,0.92)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(view.aircraftName, 34, view.combo > 1 ? 120 : 98);
}

function gaugeFace(ctx, cx, cy, r, label) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0b1830'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(170,210,255,0.8)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, Math.PI * 2);
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,176,46,0.5)'; ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.font = `800 ${Math.round(r * 0.26)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.62);
}

function gaugeNeedle(ctx, cx, cy, r, fraction, color = '#ffdf6b') {
  const a = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * r * 0.18, cy - Math.sin(a) * r * 0.18);
  ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#e8f2ff'; ctx.fill();
}

function gaugeTicks(ctx, cx, cy, r, labels) {
  ctx.fillStyle = INK;
  ctx.font = `700 ${Math.round(r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  labels.forEach((label, i) => {
    const a = Math.PI * 0.75 + (i / (labels.length - 1)) * Math.PI * 1.5;
    ctx.fillText(label, cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  });
  ctx.textBaseline = 'alphabetic';
}

export function drawAttitudeGauge(ctx, cx, cy, r, pitch, roll) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-roll);
  const horizonY = clamp(pitch, -0.6, 0.6) * r * 1.15;
  ctx.fillStyle = '#2f7fd0';
  ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 1.5 + horizonY);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-r * 1.5, horizonY, r * 3, r * 1.5);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-r * 1.5, horizonY); ctx.lineTo(r * 1.5, horizonY); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx, cy + r * 0.16);
  ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  gaugeFaceRing(ctx, cx, cy, r, 'ATT');
}

function gaugeFaceRing(ctx, cx, cy, r, label) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(170,210,255,0.85)'; ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.font = `800 ${Math.round(r * 0.26)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.66);
}

export function drawGaugeCluster(ctx, h, view) {
  const r = 46, gap = 12;
  const gauges = 5;
  const pw = gauges * (r * 2) + (gauges + 1) * gap;
  const ph = r * 2 + 34;
  const x = 18, y = h - ph - 16;
  panel(ctx, x, y, pw, ph, 16);
  const cy = y + 14 + r;
  const cx = (i) => x + gap + r + i * (r * 2 + gap);

  gaugeFace(ctx, cx(0), cy, r, 'SPD');
  gaugeTicks(ctx, cx(0), cy, r, ['0', '60', '120', '180', '240']);
  gaugeNeedle(ctx, cx(0), cy, r, view.speedKt / 240);

  drawAttitudeGauge(ctx, cx(1), cy, r, view.pitch, view.roll);

  gaugeFace(ctx, cx(2), cy, r, 'ALT');
  gaugeTicks(ctx, cx(2), cy, r, ['0', '1k', '2k', '3k', '4k']);
  gaugeNeedle(ctx, cx(2), cy, r, (view.altFt % 4000) / 4000);

  gaugeFace(ctx, cx(3), cy, r, 'VSI');
  gaugeTicks(ctx, cx(3), cy, r, ['-2', '-1', '0', '1', '2']);
  gaugeNeedle(ctx, cx(3), cy, r, 0.5 + clamp(view.verticalSpeed / 22, -0.5, 0.5), '#7be495');

  gaugeFace(ctx, cx(4), cy, r, view.isGlider ? 'VARIO' : 'THR');
  gaugeTicks(ctx, cx(4), cy, r, ['0', '25', '50', '75', '100']);
  gaugeNeedle(ctx, cx(4), cy, r, view.throttle, '#ff9d5c');
}

export function drawMinimapAndBars(ctx, w, h, view) {
  const size = 168;
  const x = w - size - 18, y = h - size - 96;
  panel(ctx, x - 8, y - 8, size + 16, size + 16, 16);
  ctx.save();
  ctx.beginPath(); ctx.arc(x + size/2, y + size/2, size/2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = view.mapSea; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = view.mapLand;
  ctx.beginPath();
  ctx.moveTo(x + size * 0.34, y);
  ctx.bezierCurveTo(x + size * 0.5, y + size * 0.3, x + size * 0.36, y + size * 0.62, x + size * 0.52, y + size);
  ctx.lineTo(x + size, y + size); ctx.lineTo(x + size, y);
  ctx.closePath(); ctx.fill();
  const toMap = (wx, wz) => [
    x + size/2 + clamp(wx / 2600, -1, 1) * size * 0.46,
    y + size/2 + clamp(wz / 2600, -1, 1) * size * 0.46,
  ];
  for (const t of view.mapTargets) {
    const [mx, my] = toMap(t.x, t.z);
    ctx.fillStyle = t.done ? 'rgba(120,255,160,0.55)' : '#ffb02e';
    ctx.beginPath(); ctx.arc(mx, my, t.next ? 5.5 : 3.5, 0, Math.PI * 2); ctx.fill();
    if (t.next) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.stroke();
    }
  }
  const [px, py] = toMap(view.planeX, view.planeZ);
  ctx.save();
  ctx.translate(px, py); ctx.rotate(view.headingRad);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6.5, 8); ctx.lineTo(0, 4); ctx.lineTo(-6.5, 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#123'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CHART', x + size/2, y + 16);

  // Fuel / hull / throttle bars under the chart.
  const bars = [
    ['FUEL', view.fuelFraction, '#39e07a'],
    ['HULL', view.hull / 100, '#5cc8ff'],
    ['THR', view.throttle, '#ffb02e'],
  ];
  bars.forEach(([label, frac, color], i) => {
    const by = h - 84 + i * 24;
    ctx.fillStyle = INK;
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, by + 11);
    roundRect(ctx, x + 44, by, size - 44, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fill();
    roundRect(ctx, x + 44, by, (size - 44) * clamp(frac, 0, 1), 12, 6);
    ctx.fillStyle = frac < 0.22 && label !== 'THR' ? '#ff5348' : color; ctx.fill();
  });
  // Gear / flap chips.
  const chips = [
    [view.gear ? 'GEAR ▼' : 'GEAR ▲', view.gear],
    [view.flaps > 0 ? `FLAP ${Math.round(view.flaps * 100)}%` : 'FLAP UP', view.flaps > 0],
    [view.brake ? 'BRAKE' : '—', view.brake],
  ];
  chips.forEach(([label, on], i) => {
    const cxp = x + i * 62;
    roundRect(ctx, cxp, h - 84 - 34, 58, 24, 8);
    ctx.fillStyle = on ? 'rgba(57,224,122,0.85)' : PANEL; ctx.fill();
    ctx.strokeStyle = PANEL_EDGE; ctx.stroke();
    ctx.fillStyle = on ? '#06240f' : INK;
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cxp + 29, h - 84 - 18);
  });
}

export function drawCentreMarks(ctx, w, h, view) {
  // Flight-path marker.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(w/2, h/2, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w/2 - 30, h/2); ctx.lineTo(w/2 - 14, h/2);
  ctx.moveTo(w/2 + 14, h/2); ctx.lineTo(w/2 + 30, h/2);
  ctx.moveTo(w/2, h/2 - 14); ctx.lineTo(w/2, h/2 - 24);
  ctx.stroke();

  if (view.targetMarker) {
    const { x, y, distance, label } = view.targetMarker;
    const cxp = clamp(x, 60, w - 60), cyp = clamp(y, 170, h - 170);
    ctx.save();
    ctx.translate(cxp, cyp); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 3.5;
    ctx.strokeRect(-15, -15, 30, 30);
    ctx.restore();
    ctx.fillStyle = AMBER;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,24,44,0.8)';
    ctx.strokeText(`${label} · ${Math.round(distance)} m`, cxp, cyp + 58);
    ctx.fillText(`${label} · ${Math.round(distance)} m`, cxp, cyp + 58);
  }

  if (view.popup) {
    const alpha = clamp(view.popup.age < 0.15 ? view.popup.age / 0.15 : 1 - (view.popup.age - 1.4) / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(6,24,44,0.75)';
    const py = h * 0.30 - view.popup.age * 26;
    ctx.strokeText(view.popup.text, w/2, py);
    ctx.fillStyle = view.popup.color || '#ffe27a';
    ctx.fillText(view.popup.text, w/2, py);
    if (view.popup.sub) {
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.strokeText(view.popup.sub, w/2, py + 32);
      ctx.fillStyle = INK;
      ctx.fillText(view.popup.sub, w/2, py + 32);
    }
    ctx.restore();
  }

  if (view.warning) {
    const blink = Math.floor(view.timeSec * 3) % 2 === 0;
    if (blink) {
      ctx.textAlign = 'center';
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(60,0,0,0.8)';
      ctx.strokeText(view.warning, w/2, h * 0.62);
      ctx.fillStyle = '#ff5348';
      ctx.fillText(view.warning, w/2, h * 0.62);
    }
  }

  if (view.windText) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(244,248,255,0.95)';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(view.windText, 34, 146);
  }
}

export function drawHud(ctx, w, h, view) {
  ctx.clearRect(0, 0, w, h);
  drawObjectiveBanner(ctx, w, view);
  drawCompassTape(ctx, w, view.headingDeg, view.targetBearingDeg);
  drawDigitalReadouts(ctx, w, view);
  drawGaugeCluster(ctx, h, view);
  drawMinimapAndBars(ctx, w, h, view);
  drawCentreMarks(ctx, w, h, view);
}

// Solhaven Skies — WebGL renderer: shaded low-poly terrain, harbour town,
// runway, lighthouse, rings and weather, all procedural (no assets, no network).

import { heightAt, surfaceKind, mulberry32, TOWN, AIRFIELD, LIGHTHOUSE, riverX } from './world-gen.js';
import { clamp, lerp } from './flight-model.js';

const VERT = `
attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor;
attribute float aGlow; attribute float aAlpha;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vColor; varying vec3 vNormal; varying vec3 vWorld;
varying float vGlow; varying float vAlpha;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vColor = aColor; vGlow = aGlow; vAlpha = aAlpha;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const FRAG = `
precision mediump float;
uniform vec3 uSunDir; uniform vec3 uSunColor;
uniform vec3 uSkyAmbient; uniform vec3 uGroundAmbient;
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
uniform vec3 uCamPos; uniform float uFlash; uniform float uFogScale;
varying vec3 vColor; varying vec3 vNormal; varying vec3 vWorld;
varying float vGlow; varying float vAlpha;
void main() {
  vec3 n = normalize(vNormal);
  float diff = max(dot(n, normalize(uSunDir)), 0.0);
  vec3 ambient = mix(uGroundAmbient, uSkyAmbient, n.y * 0.5 + 0.5);
  vec3 lit = vColor * (ambient + uSunColor * diff * 0.85);
  lit += vColor * vGlow;
  lit += uFlash * 0.35;
  float dist = length(vWorld - uCamPos);
  float fog = smoothstep(uFogNear, uFogFar, dist) * uFogScale;
  gl_FragColor = vec4(mix(lit, uFogColor, fog), vAlpha);
}`;

export function mat4Identity() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; }

export function mat4Multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  return [f / aspect,0,0,0, 0,f,0,0, 0,0,(far + near) / (near - far),-1, 0,0,(2 * far * near) / (near - far),0];
}

export function mat4LookAt(eye, centre, up) {
  const z = norm3(sub3(eye, centre));
  const x = norm3(cross3(up, z));
  const y = cross3(z, x);
  return [
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1,
  ];
}

export function mat4Translate(x, y, z) { const m = mat4Identity(); m[12] = x; m[13] = y; m[14] = z; return m; }
export function mat4RotateY(a) { const c = Math.cos(a), s = Math.sin(a); return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]; }
export function mat4RotateX(a) { const c = Math.cos(a), s = Math.sin(a); return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]; }
export function mat4RotateZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]; }

export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross3 = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const dot3 = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
export function norm3(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
export function transformPoint(m, p) {
  const w = m[3]*p[0] + m[7]*p[1] + m[11]*p[2] + m[15];
  return [
    (m[0]*p[0] + m[4]*p[1] + m[8]*p[2] + m[12]) / w,
    (m[1]*p[0] + m[5]*p[1] + m[9]*p[2] + m[13]) / w,
    (m[2]*p[0] + m[6]*p[1] + m[10]*p[2] + m[14]) / w,
  ];
}

// Accumulates coloured triangles; one builder = one draw call.
export class MeshBuilder {
  constructor() { this.pos = []; this.normal = []; this.color = []; this.glow = []; this.alpha = []; }
  get vertexCount() { return this.pos.length / 3; }
  tri(a, b, c, color, glow = 0, alpha = 1) {
    const n = norm3(cross3(sub3(b, a), sub3(c, a)));
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.normal.push(n[0], n[1], n[2]);
      this.color.push(color[0], color[1], color[2]);
      this.glow.push(glow); this.alpha.push(alpha);
    }
  }
  quad(a, b, c, d, color, glow = 0, alpha = 1) {
    this.tri(a, b, c, color, glow, alpha);
    this.tri(a, c, d, color, glow, alpha);
  }
  // Quad with a forced normal, for the sky dome (no facet banding).
  quadFlat(a, b, c, d, color, glow = 0, alpha = 1) {
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p[0], p[1], p[2]);
      this.normal.push(0, 1, 0);
      this.color.push(color[0], color[1], color[2]);
      this.glow.push(glow); this.alpha.push(alpha);
    }
  }
  // Box centred at (cx,cy,cz), sizes sx/sy/sz, Euler rotation applied Z then X then Y.
  box(cx, cy, cz, sx, sy, sz, color, rot = {}, glow = 0, alpha = 1) {
    const hx = sx/2, hy = sy/2, hz = sz/2;
    const corners = [];
    for (const [x, y, z] of [[-hx,-hy,-hz],[hx,-hy,-hz],[hx,hy,-hz],[-hx,hy,-hz],
                             [-hx,-hy,hz],[hx,-hy,hz],[hx,hy,hz],[-hx,hy,hz]]) {
      corners.push(rotateEuler([x, y, z], rot));
    }
    const faces = [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
    const shades = [0.82, 0.9, 0.72, 0.78, 1.0, 0.55];
    faces.forEach((f, i) => {
      const c = shade(color, shades[i]);
      const p = f.map((idx) => [corners[idx][0]+cx, corners[idx][1]+cy, corners[idx][2]+cz]);
      this.quad(p[0], p[1], p[2], p[3], c, glow, alpha);
    });
  }
  // Pitched roof prism: ridge along local z.
  roof(cx, cy, cz, sx, sy, sz, color, rotY = 0) {
    const hx = sx/2, hz = sz/2;
    const local = [[-hx,0,-hz],[hx,0,-hz],[0,sy,-hz],[-hx,0,hz],[hx,0,hz],[0,sy,hz]];
    const p = local.map((v) => { const r = rotateEuler(v, { y: rotY }); return [r[0]+cx, r[1]+cy, r[2]+cz]; });
    this.quad(p[0], p[2], p[5], p[3], shade(color, 0.85));
    this.quad(p[2], p[1], p[4], p[5], shade(color, 1.0));
    this.tri(p[0], p[1], p[2], shade(color, 0.7));
    this.tri(p[4], p[3], p[5], shade(color, 0.75));
  }
  cylinder(cx, cy, cz, radius, height, color, segments = 12, rot = {}, glow = 0, alpha = 1, taper = 1) {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2, a1 = ((i + 1) / segments) * Math.PI * 2;
      const pt = (a, y, r) => {
        const v = rotateEuler([Math.cos(a) * r, y, Math.sin(a) * r], rot);
        return [v[0]+cx, v[1]+cy, v[2]+cz];
      };
      const shadeF = 0.78 + 0.22 * Math.cos(a0 + 0.7);
      this.quad(pt(a0,-height/2,radius), pt(a1,-height/2,radius),
        pt(a1,height/2,radius*taper), pt(a0,height/2,radius*taper), shade(color, shadeF), glow, alpha);
      const top = rotateEuler([0, height/2, 0], rot);
      this.tri([top[0]+cx, top[1]+cy, top[2]+cz], pt(a0,height/2,radius*taper), pt(a1,height/2,radius*taper), shade(color, 1.02), glow, alpha);
    }
  }
  cone(cx, cy, cz, radius, height, color, segments = 10, glow = 0, alpha = 1) {
    this.cylinder(cx, cy, cz, radius, height, color, segments, {}, glow, alpha, 0.02);
  }
  sphere(cx, cy, cz, rx, ry, rz, color, glow = 0, alpha = 1, seg = 10) {
    for (let i = 0; i < seg; i++) {
      const t0 = (i / seg) * Math.PI, t1 = ((i + 1) / seg) * Math.PI;
      for (let j = 0; j < seg; j++) {
        const p0 = (j / seg) * Math.PI * 2, p1 = ((j + 1) / seg) * Math.PI * 2;
        const pt = (t, p) => [cx + rx*Math.sin(t)*Math.cos(p), cy + ry*Math.cos(t), cz + rz*Math.sin(t)*Math.sin(p)];
        const shadeF = 0.82 + 0.18 * Math.cos(p0 + 0.6);
        this.quad(pt(t0,p0), pt(t0,p1), pt(t1,p1), pt(t1,p0), shade(color, shadeF), glow, alpha);
      }
    }
  }
  // Torus ring facing heading (plane normal along flight direction).
  ring(cx, cy, cz, radius, tube, heading, color, glow = 0.55, alpha = 1) {
    const seg = 30, tubeSeg = 8;
    const right = [Math.cos(heading), 0, Math.sin(heading)];
    const pt = (a, b) => {
      const ringR = radius + Math.cos(b) * tube;
      const along = Math.sin(b) * tube;
      return [
        cx + right[0] * Math.cos(a) * ringR + Math.sin(heading) * along,
        cy + Math.sin(a) * ringR,
        cz + right[2] * Math.cos(a) * ringR - Math.cos(heading) * along,
      ];
    };
    for (let i = 0; i < seg; i++) {
      const a0 = (i/seg)*Math.PI*2, a1 = ((i+1)/seg)*Math.PI*2;
      for (let j = 0; j < tubeSeg; j++) {
        const b0 = (j/tubeSeg)*Math.PI*2, b1 = ((j+1)/tubeSeg)*Math.PI*2;
        this.quad(pt(a0,b0), pt(a1,b0), pt(a1,b1), pt(a0,b1), color, glow, alpha);
      }
    }
  }
  disc(cx, cy, cz, radius, color, glow = 0, alpha = 1, seg = 26) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i/seg)*Math.PI*2, a1 = ((i+1)/seg)*Math.PI*2;
      this.tri([cx,cy,cz], [cx+Math.cos(a0)*radius, cy, cz+Math.sin(a0)*radius],
        [cx+Math.cos(a1)*radius, cy, cz+Math.sin(a1)*radius], color, glow, alpha);
    }
  }
}

export function rotateEuler(v, rot) {
  let [x, y, z] = v;
  if (rot.z) { const c = Math.cos(rot.z), s = Math.sin(rot.z); [x, y] = [x*c - y*s, x*s + y*c]; }
  if (rot.x) { const c = Math.cos(rot.x), s = Math.sin(rot.x); [y, z] = [y*c - z*s, y*s + z*c]; }
  if (rot.y) { const c = Math.cos(rot.y), s = Math.sin(rot.y); [x, z] = [x*c + z*s, -x*s + z*c]; }
  return [x, y, z];
}

export const shade = (color, f) => [clamp(color[0]*f,0,1), clamp(color[1]*f,0,1), clamp(color[2]*f,0,1)];
export const mixColor = (a, b, t) => [lerp(a[0],b[0],t), lerp(a[1],b[1],t), lerp(a[2],b[2],t)];

const PASTEL_WALLS = [
  [0.98,0.94,0.86],[0.99,0.85,0.66],[0.96,0.72,0.58],[0.78,0.88,0.94],
  [0.98,0.90,0.72],[0.88,0.94,0.82],[0.97,0.80,0.78],[0.92,0.92,0.95],
];
const ROOF_COLORS = [[0.78,0.30,0.16],[0.62,0.22,0.14],[0.16,0.48,0.52],[0.32,0.36,0.44],[0.85,0.42,0.20]];

export class SkyRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!this.gl) throw new Error('WebGL unavailable');
    const gl = this.gl;
    this.program = this.makeProgram(VERT, FRAG);
    this.loc = {};
    for (const name of ['aPos','aNormal','aColor','aGlow','aAlpha']) this.loc[name] = gl.getAttribLocation(this.program, name);
    for (const name of ['uMVP','uModel','uSunDir','uSunColor','uSkyAmbient','uGroundAmbient','uFogColor','uFogNear','uFogFar','uCamPos','uFlash','uFogScale'])
      this.loc[name] = gl.getUniformLocation(this.program, name);
    this.staticMesh = null; this.cloudMesh = null; this.biome = null;
    this.viewProj = mat4Identity(); this.camPos = [0, 200, 600]; this.flash = 0;
  }

  makeProgram(vs, fs) {
    const gl = this.gl;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    return prog;
  }

  upload(builder) {
    const gl = this.gl;
    const make = (data) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return buf;
    };
    return {
      count: builder.vertexCount,
      pos: make(builder.pos), normal: make(builder.normal), color: make(builder.color),
      glow: make(builder.glow), alpha: make(builder.alpha),
    };
  }

  drawMesh(mesh, model) {
    if (!mesh || mesh.count === 0) return;
    const gl = this.gl;
    const mvp = mat4Multiply(this.viewProj, model);
    gl.uniformMatrix4fv(this.loc.uMVP, false, mvp);
    gl.uniformMatrix4fv(this.loc.uModel, false, model);
    const bind = (buf, loc, size) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    bind(mesh.pos, this.loc.aPos, 3);
    bind(mesh.normal, this.loc.aNormal, 3);
    bind(mesh.color, this.loc.aColor, 3);
    bind(mesh.glow, this.loc.aGlow, 1);
    bind(mesh.alpha, this.loc.aAlpha, 1);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  buildWorld(biome) {
    this.biome = biome;
    const b = new MeshBuilder();
    this.buildTerrain(b, biome);
    this.buildWater(b, biome);
    if (biome.town) this.buildTown(b, biome);
    if (biome.id !== 'copper-canyon') this.buildAirfield(b, biome);
    this.buildTrees(b, biome);
    if (biome.id === 'solhaven-coast' || biome.id === 'emberlight-harbour' || biome.id === 'tempest-isles')
      this.buildHarbour(b, biome);
    this.staticMesh = this.upload(b);
    const clouds = new MeshBuilder();
    this.buildClouds(clouds, biome);
    this.cloudMesh = this.upload(clouds);
    this.staticVertexCount = b.vertexCount;
  }

  buildTerrain(b, biome) {
    const N = 132, size = 5600, step = size / N;
    const heights = [];
    for (let j = 0; j <= N; j++) {
      heights.push([]);
      for (let i = 0; i <= N; i++) {
        heights[j].push(heightAt(biome, -size/2 + i*step, -size/2 + j*step));
      }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -size/2 + i*step, z = -size/2 + j*step;
      const h00 = heights[j][i], h10 = heights[j][i+1], h01 = heights[j+1][i], h11 = heights[j+1][i+1];
      const slope = Math.max(Math.abs(h10-h00), Math.abs(h01-h00)) / step;
      const avg = (h00+h10+h01+h11)/4;
      const color = surfaceKind(biome, x + step/2, z + step/2, avg, slope);
      const jitter = 0.96 + ((i * 73856093 ^ j * 19349663) % 100) / 100 * 0.08;
      const c = shade(color, jitter);
      b.tri([x,h00,z], [x,h01,z+step], [x+step,h11,z+step], c);
      b.tri([x,h00,z], [x+step,h11,z+step], [x+step,h10,z], shade(c, 0.97));
    }
  }

  buildWater(b, biome) {
    const water = biome.palette.water;
    if (biome.sea > -5) {
      const y = biome.sea + 0.4, S = 2900;
      b.quad([-S,y,-S], [-S,y,S], [S,y,S], [S,y,-S], water, 0.06, 0.94);
      // Sun glitter: small bright flecks scattered on the surface.
      const rand = mulberry32(4242);
      for (let i = 0; i < 420; i++) {
        const x = -2600 + rand() * 3400, z = -2400 + rand() * 4800;
        if (heightAt(biome, x, z) > biome.sea + 1) continue;
        const s = 5 + rand() * 13;
        b.quad([x-s,y+0.25,z], [x,y+0.25,z+s*0.4], [x+s,y+0.25,z], [x,y+0.25,z-s*0.4],
          [0.85,0.95,1.0], biome.dusk ? 0.25 : 0.5, 0.55);
      }
    }
    if (biome.id === 'copper-canyon' || biome.id === 'verdant-vale') {
      const off = biome.id === 'verdant-vale' ? -350 : 0;
      const width = biome.id === 'copper-canyon' ? 156 : 96;
      for (let z = -2600; z < 2600; z += 90) {
        const x0 = riverX(z) + off, x1 = riverX(z + 90) + off;
        const y = biome.id === 'copper-canyon' ? 6.5 : 10.5;
        b.quad([x0-width/2,y,z], [x0+width/2,y,z], [x1+width/2,y,z+90], [x1-width/2,y,z+90],
          biome.palette.water, 0.30, 0.97);
      }
    }
    if (biome.id === 'frostpeak-alps') {
      b.disc(-820, 5.5, 470, 470, biome.palette.water, 0.1, 0.96, 40);
    }
  }

  buildTown(b, biome) {
    const rand = mulberry32(biome.id.length * 977 + 13);
    const centre = biome.id === 'verdant-vale' ? { x: TOWN.x + 250, z: TOWN.z } : TOWN;
    const baseY = biome.id === 'frostpeak-alps' ? 30 : biome.id === 'verdant-vale' ? 24 : TOWN.y;
    const cx = biome.id === 'frostpeak-alps' ? -330 : centre.x;
    const cz = biome.id === 'frostpeak-alps' ? 430 : centre.z;
    // Streets: a grid of dark strips under the blocks.
    for (let i = -3; i <= 3; i++) {
      b.box(cx + i * 78, baseY + 0.35, cz, 15, 0.7, 470, [0.30,0.31,0.34]);
      b.box(cx, baseY + 0.35, cz + i * 78, 470, 0.7, 15, [0.30,0.31,0.34]);
    }
    let built = 0;
    for (let gx = -3; gx <= 3; gx++) for (let gz = -3; gz <= 3; gz++) {
      const perBlock = 3 + Math.floor(rand() * 3);
      for (let k = 0; k < perBlock; k++) {
        const x = cx + gx * 78 + (rand() - 0.5) * 46;
        const z = cz + gz * 78 + (rand() - 0.5) * 46;
        if (Math.hypot(x - cx, z - cz) > 300) continue;
        const w = 14 + rand() * 13, d = 14 + rand() * 13;
        const tall = Math.hypot(x - cx, z - cz) < 120 ? 1.7 : 1;
        const h = (10 + rand() * 17) * tall;
        const wall = PASTEL_WALLS[Math.floor(rand() * PASTEL_WALLS.length)];
        const roofC = ROOF_COLORS[Math.floor(rand() * ROOF_COLORS.length)];
        const rotY = rand() < 0.5 ? 0 : Math.PI / 2;
        b.box(x, baseY + h/2, z, w, h, d, wall, { y: rotY });
        b.roof(x, baseY + h, z, w + 2.4, 6 + rand() * 5, d + 2.4, roofC, rotY);
        // Lit windows: warm at dusk, glassy by day.
        const winColor = biome.dusk || biome.storm ? [1.0, 0.78, 0.38] : [0.55, 0.75, 0.90];
        const winGlow = biome.dusk || biome.storm ? 0.95 : 0.22;
        const rows = Math.max(1, Math.floor(h / 11));
        for (let r = 0; r < rows; r++) for (let cix = -1; cix <= 1; cix++) {
          if (rand() < 0.35) continue;
          const wy = baseY + 6 + r * 10;
          b.box(x + cix * w * 0.28, wy, z + d/2 + 0.35, 2.6, 3.6, 0.5, winColor, {}, winGlow);
          b.box(x + cix * w * 0.28, wy, z - d/2 - 0.35, 2.6, 3.6, 0.5, winColor, {}, winGlow);
          b.box(x + w/2 + 0.35, wy, z + cix * d * 0.28, 0.5, 3.6, 2.6, winColor, {}, winGlow);
          b.box(x - w/2 - 0.35, wy, z + cix * d * 0.28, 0.5, 3.6, 2.6, winColor, {}, winGlow);
        }
        built++;
      }
    }
    // Clock tower at the town heart.
    b.box(cx, baseY + 34, cz, 17, 68, 17, [0.97,0.93,0.85]);
    b.cone(cx, baseY + 80, cz, 14, 26, [0.16,0.48,0.52], 4);
    b.disc(cx, baseY + 58, cz + 8.8, 5.2, [0.99,0.97,0.90], 0.35);
    this.townBuildingCount = built;
  }

  buildAirfield(b, biome) {
    const { x, z, y, length, width } = AIRFIELD;
    const groundY = biome.id === 'frostpeak-alps' ? 42 : y;
    b.box(x, groundY + 0.5, z, length + 130, 1, width + 74, [0.42,0.62,0.34]);
    b.box(x, groundY + 1.1, z, length, 1.2, width, [0.23,0.24,0.27]);
    // Threshold piano keys at both ends.
    for (const endX of [x - length/2 + 16, x + length/2 - 16]) {
      for (let i = -3; i <= 3; i++)
        b.box(endX, groundY + 1.85, z + i * 5.4, 26, 0.35, 2.6, [0.97,0.97,0.97], {}, 0.18);
    }
    for (let dx = -length/2 + 60; dx < length/2 - 50; dx += 46)
      b.box(x + dx, groundY + 1.85, z, 24, 0.35, 1.7, [0.97,0.97,0.97], {}, 0.15);
    // Edge lights and threshold greens.
    for (let dx = -length/2; dx <= length/2; dx += 40) {
      for (const side of [-1, 1])
        b.sphere(x + dx, groundY + 2.6, z + side * (width/2 + 3), 1.15, 1.15, 1.15,
          [1.0,0.92,0.62], biome.dusk ? 1.5 : 0.7, 1, 6);
    }
    for (let i = -3; i <= 3; i++)
      b.sphere(x + length/2 + 3, groundY + 2.6, z + i * 6, 1.2, 1.2, 1.2, [0.2,1.0,0.45], 1.4, 1, 6);
    // Tower, hangars, windsock.
    const tx = x - 90, tz = z - 105;
    b.box(tx, groundY + 26, tz, 15, 52, 15, [0.94,0.92,0.88]);
    b.box(tx, groundY + 56, tz, 21, 9, 21, [0.20,0.42,0.58], {}, biome.dusk ? 0.8 : 0.25);
    b.roof(tx, groundY + 60.5, tz, 23, 6, 23, [0.32,0.36,0.44]);
    for (let i = 0; i < 3; i++) {
      const hx = x + 40 + i * 95, hz = z + 108;
      b.box(hx, groundY + 11, hz, 62, 22, 44, [0.72,0.76,0.80]);
      b.roof(hx, groundY + 22, hz, 66, 13, 48, [0.16,0.48,0.52], Math.PI/2);
      b.box(hx, groundY + 9, hz - 22.4, 44, 17, 0.8, [0.30,0.34,0.40]);
    }
    b.cylinder(x + 190, groundY + 11, z - 70, 0.7, 22, [0.9,0.9,0.9], 6);
    b.cone(x + 198, groundY + 21, z - 70, 3.4, 15, [0.98,0.50,0.10], 8);
    this.runwayY = groundY;
  }

  buildHarbour(b, biome) {
    // Pier reaching into the bay, moored sailboats, striped lighthouse.
    b.box(-855, 4, TOWN.z, 330, 7, 30, [0.55,0.50,0.46]);
    b.box(-855, 8, TOWN.z, 330, 1.4, 34, [0.68,0.62,0.55]);
    const rand = mulberry32(777);
    for (let i = 0; i < 14; i++) {
      const x = -760 - rand() * 260, z = TOWN.z - 190 + rand() * 380;
      if (Math.abs(z - TOWN.z) < 34) continue;
      const hull = PASTEL_WALLS[i % PASTEL_WALLS.length];
      b.box(x, 2.2, z, 17, 4.4, 5.4, hull, { y: rand() * Math.PI });
      b.cylinder(x, 13, z, 0.45, 21, [0.45,0.36,0.28], 5);
      b.tri([x, 4.5, z], [x, 23, z], [x + 8.5, 5.2, z], [0.99,0.98,0.95], 0.08);
      b.tri([x, 4.5, z], [x - 6.5, 5.2, z], [x, 20, z], [0.94,0.96,0.99], 0.08);
    }
    const { x, z } = LIGHTHOUSE;
    const baseY = 24;
    const stripes = [[0.97,0.96,0.94],[0.85,0.16,0.14],[0.97,0.96,0.94],[0.85,0.16,0.14],[0.97,0.96,0.94]];
    stripes.forEach((c, i) => b.cylinder(x, baseY + 11 + i * 17, z, 10.5 - i * 0.9, 17.5, c, 14));
    b.cylinder(x, baseY + 99, z, 9.5, 4, [0.25,0.27,0.32], 14);
    b.cylinder(x, baseY + 106, z, 6.2, 10, [1.0,0.85,0.45], 10, {}, biome.dusk || biome.storm ? 1.6 : 0.8);
    b.cone(x, baseY + 118, z, 8.5, 13, [0.25,0.27,0.32], 12);
    b.box(x + 26, baseY + 7, z + 10, 26, 14, 20, [0.98,0.94,0.86]);
    b.roof(x + 26, baseY + 14, z + 10, 29, 8, 23, [0.78,0.30,0.16]);
    this.lighthouseLamp = [x, baseY + 106, z];
  }

  buildTrees(b, biome) {
    const rand = mulberry32(31337 + biome.id.length);
    const pine = biome.id === 'copper-canyon' ? [0.36,0.48,0.24] : [0.10,0.40,0.22];
    let placed = 0, guard = 0;
    while (placed < biome.trees && guard++ < biome.trees * 14) {
      const x = (rand() - 0.5) * 4400, z = (rand() - 0.5) * 4400;
      const h = heightAt(biome, x, z);
      if (h < biome.sea + 4 || h > 240) continue;
      if (Math.hypot(x - TOWN.x, z - TOWN.z) < 320) continue;
      if (Math.hypot(x - AIRFIELD.x, z - AIRFIELD.z) < 360) continue;
      const slope = Math.abs(heightAt(biome, x + 24, z) - h) / 24;
      if (slope > 0.75) continue;
      const s = 0.8 + rand() * 0.9;
      if (biome.id === 'copper-canyon' && rand() < 0.6) {
        b.cylinder(x, h + 6*s, z, 1.7*s, 12*s, [0.22,0.52,0.30], 7);
        b.cylinder(x + 3.4*s, h + 7*s, z, 1.1*s, 6*s, [0.22,0.52,0.30], 6);
      } else {
        b.cylinder(x, h + 3*s, z, 1.1*s, 6*s, [0.42,0.30,0.20], 5);
        b.cone(x, h + 11*s, z, 6.4*s, 17*s, shade(pine, 0.85 + rand() * 0.35), 8);
        b.cone(x, h + 18*s, z, 4.4*s, 13*s, shade(pine, 0.95 + rand() * 0.35), 8);
      }
      placed++;
    }
    this.treeCount = placed;
  }

  buildClouds(b, biome) {
    const rand = mulberry32(2026);
    const tint = biome.storm ? [0.52,0.56,0.64] : biome.dusk ? [0.98,0.72,0.62] : [1.0,0.99,0.98];
    const count = biome.storm ? 40 : 26;
    for (let i = 0; i < count; i++) {
      const cx = (rand() - 0.5) * 5200, cz = (rand() - 0.5) * 5200;
      const cy = (biome.storm ? 300 : 380) + rand() * 190;
      const puffs = 4 + Math.floor(rand() * 4);
      for (let p = 0; p < puffs; p++) {
        const r = 42 + rand() * 62;
        b.sphere(cx + (rand() - 0.5) * 190, cy + (rand() - 0.5) * 26, cz + (rand() - 0.5) * 90,
          r * 1.45, r * 0.66, r, shade(tint, 0.97 + rand() * 0.05), biome.storm ? 0.12 : 0.62, biome.storm ? 0.94 : 0.92, 9);
      }
    }
  }

  // Sky dome + sun/moon disc, rebuilt per frame into the dynamic builder.
  buildSky(b, biome, camPos) {
    const R = 6800, seg = 36, rings = 22;
    for (let j = 0; j < rings; j++) {
      const t0 = (j / rings) * Math.PI * 0.55, t1 = ((j + 1) / rings) * Math.PI * 0.55;
      for (let i = 0; i < seg; i++) {
        const p0 = (i / seg) * Math.PI * 2, p1 = ((i + 1) / seg) * Math.PI * 2;
        const pt = (t, p) => [camPos[0] + R*Math.cos(t)*Math.cos(p), camPos[1] + R*Math.sin(t) - 500, camPos[2] + R*Math.cos(t)*Math.sin(p)];
        const mix = clamp(Math.sin((t0 + t1) / 2) * 1.9, 0, 1);
        const color = mixColor(biome.skyHorizon, biome.skyTop, mix ** 0.75);
        // Winding flipped so faces point inward toward the camera.
        b.quadFlat(pt(t0,p1), pt(t0,p0), pt(t1,p0), pt(t1,p1), color, 0.55);
      }
    }
    const sun = norm3(biome.sunDir);
    const sx = camPos[0] + sun[0] * 6200, sy = camPos[1] + sun[1] * 6200, sz = camPos[2] + sun[2] * 6200;
    b.sphere(sx, sy, sz, 175, 175, 175, biome.sun, 1.5, 1, 12);
    b.sphere(sx, sy, sz, 310, 310, 310, biome.sun, 0.55, 0.16, 12);
    if (biome.dusk) {
      const mx = camPos[0] + 3800, my = camPos[1] + 2900, mz = camPos[2] - 4200;
      b.sphere(mx, my, mz, 210, 210, 210, [0.94,0.96,1.0], 0.9, 1, 12);
    }
    if (biome.dusk || biome.storm) {
      const rand = mulberry32(99);
      for (let i = 0; i < 130; i++) {
        const a = rand() * Math.PI * 2, e = 0.25 + rand() * 1.1;
        const x = camPos[0] + Math.cos(a) * Math.cos(e) * 6300;
        const y = camPos[1] + Math.sin(e) * 6300;
        const z = camPos[2] + Math.sin(a) * Math.cos(e) * 6300;
        b.sphere(x, y, z, 13, 13, 13, [1,1,1], 1.2, 0.9, 4);
      }
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    return this.canvas.width / Math.max(1, this.canvas.height);
  }

  // dynamicBuilders: [{builder, model}] drawn after the static world.
  render(camera, dynamicBuilders, timeSec) {
    const gl = this.gl;
    const biome = this.biome;
    const aspect = this.resize();
    this.camPos = camera.eye;
    const proj = mat4Perspective(camera.fov || 0.98, aspect, 0.6, 15000);
    const view = mat4LookAt(camera.eye, camera.centre, camera.up || [0, 1, 0]);
    this.viewProj = mat4Multiply(proj, view);
    this.projView = this.viewProj;

    gl.useProgram(this.program);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(biome.skyHorizon[0], biome.skyHorizon[1], biome.skyHorizon[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.uniform3fv(this.loc.uSunDir, norm3(biome.sunDir));
    gl.uniform3fv(this.loc.uSunColor, biome.sun);
    const amb = biome.dusk ? 0.44 : biome.storm ? 0.42 : 0.52;
    gl.uniform3f(this.loc.uSkyAmbient, amb * 0.92, amb * 0.98, amb * 1.1);
    gl.uniform3f(this.loc.uGroundAmbient, amb * 0.62, amb * 0.58, amb * 0.5);
    gl.uniform3fv(this.loc.uFogColor, biome.fog);
    gl.uniform1f(this.loc.uFogNear, biome.fogNear);
    gl.uniform1f(this.loc.uFogFar, biome.fogFar);
    gl.uniform3fv(this.loc.uCamPos, camera.eye);
    gl.uniform1f(this.loc.uFlash, this.flash);

    // Sky first, without depth writes.
    const sky = new MeshBuilder();
    this.buildSky(sky, biome, camera.eye);
    gl.uniform1f(this.loc.uFogScale, 0);
    gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const skyMesh = this.upload(sky);
    this.drawMesh(skyMesh, mat4Identity());
    for (const key of ['pos','normal','color','glow','alpha']) gl.deleteBuffer(skyMesh[key]);
    gl.depthMask(true);
    gl.uniform1f(this.loc.uFogScale, 1);

    this.drawMesh(this.staticMesh, mat4Identity());
    const drift = ((timeSec * 7) % 5600) - 0;
    this.drawMesh(this.cloudMesh, mat4Translate(drift > 2800 ? drift - 5600 : drift, 0, 0));

    for (const item of dynamicBuilders) {
      const mesh = this.upload(item.builder);
      this.drawMesh(mesh, item.model || mat4Identity());
      for (const key of ['pos','normal','color','glow','alpha']) gl.deleteBuffer(mesh[key]);
    }
    gl.disable(gl.BLEND);
  }

  project(point) {
    const ndc = transformPoint(this.viewProj, point);
    return {
      x: (ndc[0] * 0.5 + 0.5) * this.canvas.clientWidth,
      y: (0.5 - ndc[1] * 0.5) * this.canvas.clientHeight,
      behind: ndc[2] > 1 || ndc[2] < -1,
      ndc,
    };
  }
}

'use strict';
/* Cinder Coast Courier — an original offline flight game.
   A mail plane, six parcel rings, one volcanic archipelago, one runway home. */
const cv = document.getElementById('sky');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const brief = document.getElementById('brief');
const toast = document.getElementById('toast');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function angNorm(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
function hash2(x, z) { let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); }

/* ---------- world: islands, volcano, runway, rings ---------- */
const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 95, name: 'Lantern Isle' },
  { x: -2100, z: 2400, r: 1250, h: 210, name: 'Cinder Peak' },
  { x: 1900, z: 3100, r: 1050, h: 130, name: 'Turtle Cay' },
  { x: 3300, z: 900, r: 900, h: 105, name: 'Palm Hook' },
  { x: -3300, z: 600, r: 950, h: 120, name: 'Gull Rock' },
  { x: 500, z: 5200, r: 1350, h: 165, name: 'Ember Crown' },
  { x: -1500, z: -2300, r: 1000, h: 90, name: 'South Shoal' },
  { x: 2600, z: -1900, r: 850, h: 80, name: 'Mango Strand' }
];
const RUNWAY = { x: 0, z0: -520, z1: 620, half: 27 };
const RINGS = [
  { x: 0, y: 150, z: 1250, r: 58 },
  { x: -850, y: 235, z: 2250, r: 56 },
  { x: -1850, y: 330, z: 3050, r: 54 },
  { x: -250, y: 390, z: 4050, r: 54 },
  { x: 1450, y: 320, z: 3450, r: 56 },
  { x: 1750, y: 205, z: 1850, r: 58 }
];
function terrainHeight(x, z) {
  let h = -14;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 < 2.6) {
      const dome = Math.exp(-d2 * 1.65) * isle.h;
      const ridge = Math.sin(x * 0.004 + z * 0.0027) * 9 + Math.sin(z * 0.006 - x * 0.0018) * 7;
      h = Math.max(h, dome + ridge * clamp(dome / 70, 0, 1) - 16);
    }
  }
  // Flatten Lantern Field so the runway sits on a grass apron.
  const rx = Math.abs(x), rz = z;
  if (rx < 260 && rz > -760 && rz < 900) {
    const fx = clamp((260 - rx) / 190, 0, 1), fz = clamp(Math.min(rz + 760, 900 - rz) / 220, 0, 1);
    h = lerp(h, 7, Math.min(fx, fz));
  }
  return h;
}
const onRunway = (x, z) => Math.abs(x - RUNWAY.x) <= RUNWAY.half && z >= RUNWAY.z0 && z <= RUNWAY.z1;

/* ---------- state ---------- */
const S = {};
function reset(mode) {
  Object.assign(S, {
    mode: mode || 'menu', x: 0, z: -430, y: 9, heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, vy: 0, airborne: false, ring: 0, score: 0,
    time: 0, fuel: 100, view: 'chase', paused: false, message: '', msgT: 0,
    best: Number(localStorage.getItem('cinder-coast-best') || 0), shake: 0
  });
}
reset('menu');
const keys = new Set();
let mouse = { x: 0.5, y: 0.5, active: false };
let shotMode = 0;

function say(text, seconds) {
  S.message = text; S.msgT = seconds || 3;
  toast.textContent = text; toast.classList.add('show');
}
function startFlight() {
  reset('flying'); brief.style.display = 'none';
  say('Throttle up with W — rotate near 75 kt', 4); startAudio();
}
document.getElementById('launch').addEventListener('click', startFlight);
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if (k === 'enter' && S.mode === 'menu') startFlight();
  if (k === 'r') startFlight();
  if (k === 'c') { S.view = S.view === 'chase' ? 'cockpit' : 'chase'; say(S.view === 'cockpit' ? 'Cockpit view' : 'Chase view', 1.6); }
  if (k === 'p' && S.mode === 'flying') { S.paused = !S.paused; say(S.paused ? 'Paused — P to resume' : 'Flying', 1.6); }
  if (k === 'm') toggleAudio();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
cv.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) / r.width; mouse.y = (e.clientY - r.top) / r.height; mouse.active = true;
});
cv.addEventListener('wheel', e => { e.preventDefault(); S.throttle = clamp(S.throttle - Math.sign(e.deltaY) * 0.06, 0, 1); }, { passive: false });
cv.addEventListener('click', () => { if (S.mode === 'menu') startFlight(); });

/* ---------- tiny engine sound, generated locally ---------- */
let audio = null, osc = null, gain = null, muted = false;
function startAudio() {
  if (audio || muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    osc = audio.createOscillator(); gain = audio.createGain();
    osc.type = 'sawtooth'; osc.frequency.value = 55; gain.gain.value = 0.015;
    const filter = audio.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    osc.connect(filter).connect(gain).connect(audio.destination); osc.start();
  } catch (err) { audio = null; }
}
function toggleAudio() {
  muted = !muted;
  if (gain) gain.gain.value = muted ? 0 : 0.015;
  say(muted ? 'Engine sound off' : 'Engine sound on', 1.4);
}
function beep(freq, dur) {
  if (!audio || muted) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.08, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
}

/* ---------- flight model ---------- */
function step(dt) {
  if (S.mode !== 'flying' || S.paused || shotMode) return;
  S.time += dt;
  if (keys.has('w') || keys.has('shift')) S.throttle = clamp(S.throttle + dt * 0.55, 0, 1);
  if (keys.has('s') || keys.has('control')) S.throttle = clamp(S.throttle - dt * 0.65, 0, 1);
  let rollTarget = 0, pitchTarget = 0;
  if (keys.has('a') || keys.has('arrowleft')) rollTarget -= 0.85;
  if (keys.has('d') || keys.has('arrowright')) rollTarget += 0.85;
  if (keys.has('arrowup')) pitchTarget += 0.34;
  if (keys.has('arrowdown')) pitchTarget -= 0.34;
  if (mouse.active && !keys.size) {
    rollTarget = clamp((mouse.x - 0.5) * 2.1, -0.95, 0.95);
    pitchTarget = clamp((0.5 - mouse.y) * 0.85, -0.38, 0.38);
  }
  S.roll = lerp(S.roll, rollTarget, 1 - Math.exp(-dt * 3.2));
  S.pitch = lerp(S.pitch, pitchTarget, 1 - Math.exp(-dt * 2.6));
  const ground = terrainHeight(S.x, S.z);
  const drag = 0.00042 * S.speed * S.speed + (S.airborne ? 0 : 1.4);
  const thrust = S.throttle * 17 * (S.fuel > 0 ? 1 : 0);
  S.speed = clamp(S.speed + (thrust - drag - Math.sin(S.pitch) * 9.5) * dt, 0, 92);
  S.fuel = clamp(S.fuel - dt * (0.22 + S.throttle * 0.85), 0, 100);
  if (S.airborne) {
    S.heading += Math.tan(S.roll) * 9.81 / Math.max(S.speed, 24) * dt * 1.35;
    const lift = clamp((S.speed - 27) / 34, 0, 1.25);
    S.vy = lerp(S.vy, Math.sin(S.pitch) * S.speed * 0.72 * lift - (S.speed < 30 ? (30 - S.speed) * 0.55 : 0), 1 - Math.exp(-dt * 2.2));
    S.y += S.vy * dt;
  } else {
    S.heading += S.roll * dt * clamp(S.speed / 42, 0, 0.55);
    S.y = ground + 2.2; S.vy = 0;
    if (S.speed > 39 && S.pitch > 0.07) {
      S.airborne = true; S.vy = 3.2; say('Airborne — follow the amber ring beacon', 3.2); beep(660, 0.18);
    }
  }
  S.x += Math.sin(S.heading) * S.speed * dt;
  S.z += Math.cos(S.heading) * S.speed * dt;
  S.x = clamp(S.x, -6500, 6500); S.z = clamp(S.z, -6500, 8000);
  S.y = Math.min(S.y, 1250);
  if (S.msgT > 0) { S.msgT -= dt; if (S.msgT <= 0) toast.classList.remove('show'); }
  if (osc && !muted) osc.frequency.value = 48 + S.throttle * 92 + S.speed * 0.35;

  // Ring capture: close enough to the hoop centre, in order.
  const ring = RINGS[S.ring];
  if (ring && S.airborne) {
    const d = Math.hypot(S.x - ring.x, S.y - ring.y, S.z - ring.z);
    if (d < ring.r) {
      S.ring++; S.score += 1000 + Math.max(0, Math.round(500 - S.time * 2));
      beep(880 + S.ring * 70, 0.25);
      say(S.ring >= RINGS.length ? 'All parcels threaded — land on Lantern Field!' : `Ring ${S.ring} of ${RINGS.length} — parcel away!`, 3.4);
    }
  }
  // Touchdown, ditching and terrain strike.
  if (S.airborne && S.y <= ground + 2.3) {
    const gentle = S.vy > -7.5, slowEnough = S.speed < 58, wingsLevel = Math.abs(S.roll) < 0.42;
    if (ground < 1) return finish(false, 'Ditched in the lagoon. The parcels are soggy, the pilot is fine.');
    if (onRunway(S.x, S.z) && gentle && slowEnough && wingsLevel) {
      S.airborne = false; S.y = ground + 2.2; S.pitch = 0;
      if (S.ring >= RINGS.length) {
        S.score += Math.round(S.fuel) * 12 + Math.max(0, 2400 - Math.round(S.time) * 8);
        return finish(true, 'Home before dark. Every parcel delivered.');
      }
      say('Touchdown on Lantern Field — throttle up to continue the route', 3.5);
    } else if (!onRunway(S.x, S.z) && gentle && S.speed < 42 && ground > 8) {
      S.airborne = false; S.y = ground + 2.2; say('Rough-field landing. Roll out and take off again.', 3.5);
    } else {
      return finish(false, 'Hard arrival. Press R and fly the circuit again.');
    }
  }
  if (S.fuel <= 0 && !S.airborne && S.speed < 2) finish(false, 'Out of fuel on the field. Press R to refuel.');
}
function finish(won, text) {
  S.mode = won ? 'landed' : 'crashed'; S.shake = won ? 0 : 14;
  if (S.score > S.best) { S.best = S.score; localStorage.setItem('cinder-coast-best', String(S.best)); }
  say((won ? 'DELIVERED · ' : 'FLIGHT OVER · ') + text + '  Score ' + S.score + ' · R to fly again', 9);
  beep(won ? 1046 : 196, 0.5);
}

/* ---------- projection ---------- */
function camera() {
  const back = S.view === 'cockpit' ? 4 : 46;
  const up = S.view === 'cockpit' ? 4.5 : 15;
  return {
    x: S.x - Math.sin(S.heading) * back,
    z: S.z - Math.cos(S.heading) * back,
    y: S.y + up
  };
}
function project(x, y, z, cam) {
  const dx = x - cam.x, dz = z - cam.z;
  const fwdX = Math.sin(S.heading), fwdZ = Math.cos(S.heading);
  const rightX = fwdZ, rightZ = -fwdX;
  const depth = dx * fwdX + dz * fwdZ;
  const side = dx * rightX + dz * rightZ;
  if (depth < 8) return null;
  const focal = 980;
  let sx = W / 2 + side / depth * focal;
  let sy = H * 0.475 - (y - cam.y) / depth * focal + S.pitch * 210;
  // Bank the world a little around the view centre.
  const bank = -S.roll * 0.55, cx = W / 2, cy = H * 0.52;
  const px = sx - cx, py = sy - cy;
  sx = cx + px * Math.cos(bank) - py * Math.sin(bank);
  sy = cy + px * Math.sin(bank) + py * Math.cos(bank);
  return { x: sx, y: sy, depth, scale: focal / depth };
}
function poly(points, fill, stroke) {
  if (points.some(p => !p)) return;
  ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function line(a, b, color, width) {
  if (!a || !b) return;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color; ctx.lineWidth = width || 2; ctx.stroke();
}

/* ---------- scenery ---------- */
function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2c3e70'); g.addColorStop(0.34, '#7d6aa8');
  g.addColorStop(0.52, '#f2a65a'); g.addColorStop(0.62, '#ffd98a'); g.addColorStop(1, '#1d6f7a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Low sun, fixed over the western sea.
  const sunX = W * 0.72 - Math.sin(S.heading) * 260, sunY = H * 0.43 + S.pitch * 180;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  glow.addColorStop(0, 'rgba(255,244,190,.98)'); glow.addColorStop(0.18, 'rgba(255,190,90,.72)');
  glow.addColorStop(1, 'rgba(255,140,70,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, TAU); ctx.fillStyle = '#fff3c4'; ctx.fill();
  // Drifting cloud banks.
  ctx.fillStyle = 'rgba(255,226,205,.48)';
  for (let i = 0; i < 16; i++) {
    const cx = ((i * 263 + t * (4 + i % 3)) % (W + 360)) - 180 - Math.sin(S.heading) * 90;
    const cy = 42 + (i * 37) % 150 + S.pitch * 130;
    const s = 0.42 + (i % 4) * 0.15;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 78 * s, 17 * s, 0, 0, TAU);
    ctx.ellipse(cx + 48 * s, cy + 5, 58 * s, 14 * s, 0, 0, TAU);
    ctx.ellipse(cx - 52 * s, cy + 7, 52 * s, 12 * s, 0, 0, TAU);
    ctx.fill();
  }
  // Distant island silhouettes on the horizon.
  ctx.fillStyle = 'rgba(74,55,104,.55)';
  ctx.beginPath(); ctx.moveTo(0, H * 0.56);
  for (let x = 0; x <= W; x += 64) {
    const y = H * 0.56 - Math.max(0, Math.sin(x * 0.008 + 2.2)) * 74 - Math.max(0, Math.sin(x * 0.021)) * 24;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H * 0.60); ctx.lineTo(0, H * 0.60); ctx.closePath(); ctx.fill();
}
function terrainColor(h, x, z) {
  const n = hash2(Math.round(x / 130), Math.round(z / 130));
  if (h < 0.5) return n > 0.55 ? '#1b7f8c' : '#176f82';
  if (h < 5) return n > 0.5 ? '#e8cf8f' : '#dfc07e';
  if (h < 34) return n > 0.52 ? '#4e9a52' : '#438c4b';
  if (h < 78) return n > 0.5 ? '#35794a' : '#2e6d45';
  if (h < 145) return n > 0.5 ? '#6d7a52' : '#5f6d4c';
  return n > 0.45 ? '#8a6a58' : '#77594d';
}
function drawTerrain(cam) {
  const step = 130, radius = 2500;
  const cells = [];
  const gx0 = Math.floor((S.x - radius) / step), gx1 = Math.ceil((S.x + radius) / step);
  const gz0 = Math.floor((S.z - radius) / step), gz1 = Math.ceil((S.z + radius) / step);
  for (let gx = gx0; gx < gx1; gx++) for (let gz = gz0; gz < gz1; gz++) {
    const x = gx * step, z = gz * step;
    const cx = x + step / 2, cz = z + step / 2;
    if (Math.hypot(cx - S.x, cz - S.z) > radius) continue;
    const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]]
      .map(([px, pz]) => project(px, Math.max(terrainHeight(px, pz), -1), pz, cam));
    if (corners.some(p => !p)) continue;
    const depth = corners.reduce((a, p) => a + p.depth, 0) / 4;
    cells.push({ corners, depth, h: terrainHeight(cx, cz), cx, cz });
  }
  ctx.fillStyle = terrainHeight(S.x, S.z) > 1 ? '#3f7d49' : '#176f82';
  ctx.fillRect(0, H * 0.52, W, H * 0.48);
  cells.sort((a, b) => b.depth - a.depth);
  for (const c of cells) {
    poly(c.corners, terrainColor(c.h, c.cx, c.cz), c.h > 1 ? 'rgba(30,70,45,.14)' : 'rgba(190,240,235,.05)');
  }
  // Volcano smoke over Cinder Peak.
  const peak = project(-2100, 245, 2400, cam);
  if (peak && peak.depth < 5200) {
    ctx.fillStyle = 'rgba(245,235,230,.55)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(peak.x + i * 13 * peak.scale * 8, peak.y - i * 17 * peak.scale * 8,
        (18 + i * 9) * peak.scale * 8, (9 + i * 4) * peak.scale * 8, -0.25, 0, TAU);
      ctx.fill();
    }
  }
  return cells;
}
function drawObjects(cam, cells) {
  // Palms and pines sprinkled by a deterministic hash; harbour houses near shore.
  const items = [];
  for (const c of cells) {
    if (c.depth > 1750 || c.h < 4) continue;
    const n = hash2(Math.round(c.cx / 130) * 3, Math.round(c.cz / 130) * 7);
    if (n > 0.38) items.push({ x: c.cx + (n - 0.5) * 70, z: c.cz + (hash2(c.cz, c.cx) - 0.5) * 70, h: c.h, n });
  }
  items.sort((a, b) => Math.hypot(b.x - S.x, b.z - S.z) - Math.hypot(a.x - S.x, a.z - S.z));
  for (const it of items.slice(0, 260)) {
    const base = project(it.x, it.h, it.z, cam);
    if (!base) continue;
    const s = clamp(base.scale * 13, 1.5, 26);
    if (it.n > 0.93 && it.h < 42) { // cottage with a lit window
      ctx.fillStyle = '#f3e2c2'; ctx.fillRect(base.x - s * 0.55, base.y - s * 0.62, s * 1.1, s * 0.62);
      ctx.beginPath(); ctx.moveTo(base.x - s * 0.68, base.y - s * 0.62);
      ctx.lineTo(base.x, base.y - s * 1.08); ctx.lineTo(base.x + s * 0.68, base.y - s * 0.62);
      ctx.closePath(); ctx.fillStyle = '#b84a3c'; ctx.fill();
      ctx.fillStyle = '#ffd76a'; ctx.fillRect(base.x - s * 0.13, base.y - s * 0.42, s * 0.26, s * 0.26);
    } else {
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = Math.max(1, s * 0.12);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - s); ctx.stroke();
      ctx.fillStyle = it.n > 0.72 ? '#1f7a4d' : '#2c8a52';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - s * 1.75); ctx.lineTo(base.x - s * 0.62, base.y - s * 0.72);
      ctx.lineTo(base.x + s * 0.62, base.y - s * 0.72); ctx.closePath(); ctx.fill();
    }
  }
  // Lighthouse on Gull Rock.
  const lhBase = project(-3050, terrainHeight(-3050, 850), 850, cam);
  const lhTop = project(-3050, terrainHeight(-3050, 850) + 72, 850, cam);
  if (lhBase && lhTop) {
    const w = clamp(lhBase.scale * 18, 2, 18);
    ctx.fillStyle = '#f7efe0';
    ctx.beginPath(); ctx.moveTo(lhBase.x - w, lhBase.y); ctx.lineTo(lhTop.x - w * 0.55, lhTop.y);
    ctx.lineTo(lhTop.x + w * 0.55, lhTop.y); ctx.lineTo(lhBase.x + w, lhBase.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d94f3d'; ctx.fillRect(lhTop.x - w * 0.62, lhTop.y - w * 0.55, w * 1.24, w * 0.55);
    ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(lhTop.x, lhTop.y - w * 0.28, w * 0.34, 0, TAU); ctx.fill();
  }
}
function drawRunway(cam, t) {
  const y = 7.4;
  for (let z = RUNWAY.z0; z < RUNWAY.z1; z += 76) {
    poly([project(-RUNWAY.half, y, z, cam), project(RUNWAY.half, y, z, cam),
          project(RUNWAY.half, y, z + 76, cam), project(-RUNWAY.half, y, z + 76, cam)], '#3c414d');
    poly([project(-150, 7.2, z, cam), project(-42, 7.2, z, cam),
          project(-42, 7.2, z + 76, cam), project(-150, 7.2, z + 76, cam)],
         z < -180 ? '#8d9299' : 'rgba(141,146,153,0)');
  }
  for (let i = 0; i < 3; i++) {
    const hz = -470 + i * 105;
    const a = project(-138, 7, hz, cam), b = project(-58, 7, hz, cam);
    const top = project(-98, 34, hz, cam);
    if (a && b && top) {
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(top.x, top.y); ctx.lineTo(b.x, b.y);
      ctx.closePath(); ctx.fillStyle = ['#c65a41', '#39748a', '#d99a3d'][i]; ctx.fill();
      ctx.strokeStyle = '#fff2d5'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  // Centreline dashes, threshold bars and edge lights.
  for (let z = RUNWAY.z0 + 45; z < RUNWAY.z1 - 30; z += 92) {
    line(project(0, y + 0.25, z, cam), project(0, y + 0.25, z + 46, cam), '#ffffff', 3);
  }
  for (const z of [RUNWAY.z0 + 18, RUNWAY.z1 - 18]) {
    for (let i = -3; i <= 3; i++) {
      if (!i) continue;
      line(project(i * 6.5, y + 0.25, z, cam), project(i * 6.5, y + 0.25, z + (z < 0 ? 34 : -34), cam), '#ffffff', 3);
    }
  }
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 76) {
    for (const sx of [-RUNWAY.half - 3, RUNWAY.half + 3]) {
      const p = project(sx, y + 1.2, z, cam);
      if (!p) continue;
      const blink = 0.65 + 0.35 * Math.sin(t * 4 + z * 0.05);
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2.4, 1.2, 5), 0, TAU);
      ctx.fillStyle = `rgba(255,214,92,${blink})`; ctx.fill();
    }
  }
}
function drawRings(cam, t) {
  RINGS.forEach((ring, i) => {
    const p = project(ring.x, ring.y, ring.z, cam);
    if (!p) return;
    const r = ring.r * p.scale;
    if (r < 3) return;
    const active = i === S.ring, done = i < S.ring;
    ctx.save();
    ctx.globalAlpha = done ? 0.22 : active ? 1 : 0.55;
    ctx.shadowColor = active ? '#ffb84d' : '#67e8d8'; ctx.shadowBlur = active ? 26 : 10;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.strokeStyle = active ? '#ffb84d' : '#67e8d8'; ctx.lineWidth = clamp(r * 0.085, 2, 13); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.86, 0, TAU);
    ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = clamp(r * 0.028, 1, 4); ctx.stroke();
    // Orbiting parcel lights make the active hoop read at a distance.
    for (let k = 0; k < 8; k++) {
      const a = t * (active ? 1.6 : 0.5) + k * TAU / 8;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, clamp(r * 0.045, 1.4, 6), 0, TAU);
      ctx.fillStyle = '#fff7d6'; ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff'; ctx.font = `700 ${clamp(r * 0.34, 11, 44)}px Verdana`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(done ? '✓' : String(i + 1), p.x, p.y);
    ctx.restore();
    if (active) { // beacon column down to the sea/land
      const foot = project(ring.x, Math.max(terrainHeight(ring.x, ring.z), 0), ring.z, cam);
      if (foot) line({ x: p.x, y: p.y + r }, foot, 'rgba(255,184,77,.34)', 3);
    }
  });
}

/* ---------- the mail plane ---------- */
function drawPlane(t) {
  if (S.view === 'cockpit') return drawCockpit(t);
  const cx = W / 2, cy = H * 0.705 + Math.sin(t * 7) * (S.airborne ? 2.2 : 0.7);
  const bank = S.roll * 0.82;
  // Soft shadow far below, shrinking with height.
  const ground = terrainHeight(S.x, S.z);
  const sh = clamp(1 - (S.y - ground) / 650, 0.12, 0.72);
  ctx.beginPath(); ctx.ellipse(cx + 26, H * 0.86, 150 * sh + 30, 17 * sh + 4, 0, 0, TAU);
  ctx.fillStyle = 'rgba(10,35,45,.28)'; ctx.fill();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(bank);
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 24, -34); ctx.lineTo(side * 196, 26); ctx.lineTo(side * 212, 48);
    ctx.lineTo(side * 42, 30); ctx.closePath();
    const g = ctx.createLinearGradient(0, -40, 0, 55);
    g.addColorStop(0, '#ffb84d'); g.addColorStop(1, '#e4572e');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#7c2d3e'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 150, 12); ctx.lineTo(side * 196, 26); ctx.lineTo(side * 212, 48); ctx.lineTo(side * 158, 34);
    ctx.closePath(); ctx.fillStyle = '#fff1d6'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 205, 43, 6, 0, TAU);
    ctx.fillStyle = side < 0 ? '#ff4757' : '#2ee66b'; ctx.fill(); // nav lights
  };
  wing(-1); wing(1);
  // Tailplane and fin, nearest the camera.
  ctx.beginPath(); ctx.moveTo(-78, 86); ctx.lineTo(78, 86); ctx.lineTo(58, 112); ctx.lineTo(-58, 112); ctx.closePath();
  ctx.fillStyle = '#f0643c'; ctx.fill(); ctx.strokeStyle = '#7c2d3e'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, 104); ctx.lineTo(0, 34); ctx.lineTo(15, 104); ctx.closePath();
  ctx.fillStyle = '#ffe3ae'; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#b83a48'; ctx.font = '700 17px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('✉', 1, 88);
  // Fuselage tapering to the nose and spinning prop disc.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#d94f3d'); body.addColorStop(0.42, '#fff1d6'); body.addColorStop(1, '#c94a3a');
  ctx.beginPath();
  ctx.moveTo(0, -118); ctx.quadraticCurveTo(27, -82, 30, -8); ctx.quadraticCurveTo(28, 66, 13, 108);
  ctx.lineTo(-13, 108); ctx.quadraticCurveTo(-28, 66, -30, -8); ctx.quadraticCurveTo(-27, -82, 0, -118);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill(); ctx.strokeStyle = '#7c2d3e'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -48, 19, 34, 0, 0, TAU);
  const glass = ctx.createLinearGradient(-18, -80, 18, -16);
  glass.addColorStop(0, '#bff6ff'); glass.addColorStop(0.55, '#2d7fa8'); glass.addColorStop(1, '#173d63');
  ctx.fillStyle = glass; ctx.fill(); ctx.strokeStyle = '#fff7e8'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-6, -62, 6, 15, -0.35, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.fill();
  ctx.save(); ctx.translate(0, -116); ctx.rotate(t * (8 + S.throttle * 46));
  ctx.beginPath(); ctx.ellipse(0, 0, 58, 7, 0, 0, TAU); ctx.fillStyle = 'rgba(52,38,48,.55)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 7, 34, 0, 0, TAU); ctx.fillStyle = 'rgba(52,38,48,.38)'; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, -116, 9, 0, TAU); ctx.fillStyle = '#ffd76a'; ctx.fill(); ctx.stroke();
  ctx.restore();
}
function gauge(x, y, r, label, value, min, max, unit, color) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = '#141b2d'; ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r - 5, 0, TAU); ctx.strokeStyle = 'rgba(140,240,225,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    line({ x: x + Math.cos(a) * (r - 9), y: y + Math.sin(a) * (r - 9) },
         { x: x + Math.cos(a) * (r - 15), y: y + Math.sin(a) * (r - 15) }, '#ffe9b8', i % 5 ? 1.2 : 2.4);
  }
  const a = Math.PI * 0.75 + clamp((value - min) / (max - min), 0, 1) * Math.PI * 1.5;
  line({ x, y }, { x: x + Math.cos(a) * (r - 13), y: y + Math.sin(a) * (r - 13) }, color || '#ffcf5c', 3.4);
  ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fillStyle = '#fff3cf'; ctx.fill();
  ctx.fillStyle = '#bff6ff'; ctx.font = '700 10px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.48);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 13px Verdana';
  ctx.fillText(Math.round(value) + unit, x, y + r * 0.72);
}
function drawCockpit(t) {
  // Nose and prop ahead of the windscreen.
  ctx.save(); ctx.translate(W / 2, H * 0.76); ctx.rotate(S.roll * 0.25);
  ctx.beginPath(); ctx.moveTo(-58, 90); ctx.quadraticCurveTo(-34, -44, 0, -78);
  ctx.quadraticCurveTo(34, -44, 58, 90); ctx.closePath();
  ctx.fillStyle = '#e4572e'; ctx.fill(); ctx.strokeStyle = '#7c2d3e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save(); ctx.translate(0, -78); ctx.rotate(t * (8 + S.throttle * 46));
  ctx.beginPath(); ctx.ellipse(0, 0, 92, 9, 0, 0, TAU); ctx.fillStyle = 'rgba(52,38,48,.5)'; ctx.fill(); ctx.restore();
  ctx.restore();
  // Windscreen pillars and glareshield.
  ctx.fillStyle = '#241832';
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 128); ctx.lineTo(150, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, H); ctx.lineTo(W, 128); ctx.lineTo(W - 150, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H - 118);
  ctx.quadraticCurveTo(W / 2, H - 178, W, H - 118); ctx.lineTo(W, H); ctx.closePath();
  const panel = ctx.createLinearGradient(0, H - 170, 0, H);
  panel.addColorStop(0, '#3a2a4a'); panel.addColorStop(1, '#171126');
  ctx.fillStyle = panel; ctx.fill(); ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2; ctx.stroke();
  gauge(W / 2 - 252, H - 78, 56, 'AIRSPEED', S.speed * 1.944, 0, 180, ' kt');
  gauge(W / 2 - 126, H - 88, 62, 'ALTITUDE', S.y * 3.281, 0, 4000, ' ft', '#8ff3e2');
  gauge(W / 2, H - 92, 66, 'HEADING', (S.heading * 180 / Math.PI + 360) % 360, 0, 360, '°', '#ffb84d');
  gauge(W / 2 + 126, H - 88, 62, 'VERT SPEED', S.vy * 197, -1500, 1500, '', '#b8ff9e');
  gauge(W / 2 + 252, H - 78, 56, 'FUEL', S.fuel, 0, 100, '%', S.fuel < 22 ? '#ff4757' : '#ffcf5c');
  // Artificial horizon.
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2 - 378, H - 82, 48, 0, TAU); ctx.clip();
  ctx.translate(W / 2 - 378, H - 82); ctx.rotate(-S.roll);
  ctx.fillStyle = '#5db9e8'; ctx.fillRect(-60, -60 + S.pitch * 70, 120, 60);
  ctx.fillStyle = '#8a5a3b'; ctx.fillRect(-60, S.pitch * 70, 120, 60);
  ctx.restore();
  ctx.beginPath(); ctx.arc(W / 2 - 378, H - 82, 48, 0, TAU); ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  line({ x: W / 2 - 404, y: H - 82 }, { x: W / 2 - 352, y: H - 82 }, '#ffe27a', 3.4);
  ctx.fillStyle = '#bff6ff'; ctx.font = '700 10px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', W / 2 - 378, H - 46);
  // Throttle quadrant.
  ctx.fillStyle = '#100b20'; ctx.fillRect(W / 2 + 344, H - 138, 24, 104);
  ctx.strokeStyle = '#ffd98a'; ctx.strokeRect(W / 2 + 344, H - 138, 24, 104);
  ctx.fillStyle = '#f0643c'; ctx.fillRect(W / 2 + 338, H - 42 - S.throttle * 88, 36, 14);
  ctx.fillStyle = '#bff6ff'; ctx.fillText('THR', W / 2 + 356, H - 18);
}

/* ---------- HUD ---------- */
function panelBox(x, y, w, h) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = 'rgba(18,13,38,.84)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,.72)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function drawHUD() {
  const kt = Math.round(S.speed * 1.944), ft = Math.round(S.y * 3.281);
  const hdg = Math.round((S.heading * 180 / Math.PI + 360) % 360);
  // Compass ribbon.
  panelBox(W / 2 - 230, 16, 460, 44);
  ctx.save(); ctx.beginPath(); ctx.roundRect(W / 2 - 222, 20, 444, 36, 9); ctx.clip();
  ctx.font = '700 14px Verdana'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg).padStart(3, '0');
    ctx.fillStyle = deg % 90 === 0 ? '#ffd76a' : '#d9f6ff';
    ctx.fillText(label, W / 2 + d * 3.4, 43);
    line({ x: W / 2 + d * 3.4, y: 48 }, { x: W / 2 + d * 3.4, y: 55 }, '#ffe9b8', 1.6);
  }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(W / 2 - 8, 16); ctx.lineTo(W / 2 + 8, 16); ctx.lineTo(W / 2, 29);
  ctx.closePath(); ctx.fillStyle = '#ffb84d'; ctx.fill();
  // Speed and altitude tapes.
  const tape = (x, title, value, unit, step, color) => {
    panelBox(x, 190, 104, 250);
    ctx.fillStyle = color; ctx.font = '700 12px Verdana'; ctx.textAlign = 'center';
    ctx.fillText(title, x + 52, 214);
    ctx.save(); ctx.beginPath(); ctx.rect(x + 6, 224, 92, 196); ctx.clip();
    ctx.font = '700 14px Verdana';
    const base = Math.round(value / step) * step;
    for (let i = -4; i <= 4; i++) {
      const v = base + i * step, y = 322 - (v - value) / step * 24;
      ctx.fillStyle = 'rgba(230,248,255,.82)'; ctx.fillText(String(v), x + 52, y + 5);
      line({ x: x + 12, y }, { x: x + 28, y }, '#ffe9b8', 1.6);
      line({ x: x + 76, y }, { x: x + 92, y }, '#ffe9b8', 1.6);
    }
    ctx.restore();
    ctx.beginPath(); ctx.roundRect(x + 14, 300, 76, 42, 9);
    ctx.fillStyle = '#ffb84d'; ctx.fill();
    ctx.fillStyle = '#2a1430'; ctx.font = '800 19px Verdana';
    ctx.fillText(value + unit, x + 52, 327);
  };
  tape(24, 'SPEED', kt, ' kt', 20, '#8ff3e2');
  tape(W - 128, 'ALTITUDE', ft, ' ft', 200, '#ffd76a');
  // Flight data card.
  panelBox(24, 24, 238, 118);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffc46b'; ctx.font = '700 12px Verdana';
  ctx.fillText('CINDER COAST COURIER', 42, 50);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 21px Verdana';
  ctx.fillText(`HDG ${String(hdg).padStart(3, '0')}°`, 42, 82);
  ctx.font = '600 14px Verdana'; ctx.fillStyle = '#d9f6ff';
  ctx.fillText(`V/S ${Math.round(S.vy * 197)} fpm · THR ${Math.round(S.throttle * 100)}%`, 42, 108);
  ctx.fillText(S.airborne ? (S.speed < 31 ? '⚠ STALL — nose down, add power' : 'Airborne') : 'On Lantern Field', 42, 130);
  // Route card + fuel.
  panelBox(W - 262, 24, 238, 118);
  ctx.fillStyle = '#ffc46b'; ctx.font = '700 12px Verdana';
  ctx.fillText('PARCEL ROUTE', W - 244, 50);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 21px Verdana';
  ctx.fillText(`Rings ${S.ring}/${RINGS.length} · ${S.score}`, W - 244, 82);
  ctx.font = '600 14px Verdana'; ctx.fillStyle = '#d9f6ff';
  const mm = String(Math.floor(S.time / 60)).padStart(2, '0'), ss = String(Math.floor(S.time % 60)).padStart(2, '0');
  ctx.fillText(`Time ${mm}:${ss} · Best ${S.best}`, W - 244, 108);
  ctx.fillStyle = '#2a2144'; ctx.fillRect(W - 244, 120, 198, 10);
  ctx.fillStyle = S.fuel < 22 ? '#ff4757' : '#8ff3e2';
  ctx.fillRect(W - 244, 120, 198 * S.fuel / 100, 10);
  // Next-ring guidance arrow.
  const ring = RINGS[S.ring];
  const target = ring || { x: 0, y: 30, z: 0 };
  const bearing = Math.atan2(target.x - S.x, target.z - S.z);
  const rel = angNorm(bearing - S.heading);
  const dist = Math.round(Math.hypot(target.x - S.x, target.z - S.z));
  ctx.save(); ctx.translate(W / 2, 104); ctx.rotate(rel);
  ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(13, 14); ctx.lineTo(0, 6); ctx.lineTo(-13, 14);
  ctx.closePath(); ctx.fillStyle = ring ? '#ffb84d' : '#8ff3e2'; ctx.fill();
  ctx.strokeStyle = '#7c2d3e'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 14px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(ring ? `Ring ${S.ring + 1} · ${dist} m` : `Lantern Field · ${dist} m — land`, W / 2, 146);
  drawMinimap();
  if (S.mode === 'landed' || S.mode === 'crashed') {
    panelBox(W / 2 - 300, H - 176, 600, 92);
    ctx.fillStyle = S.mode === 'landed' ? '#b8ff9e' : '#ffb3a7';
    ctx.font = '800 30px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(S.mode === 'landed' ? 'All parcels delivered' : 'Flight over', W / 2, H - 132);
    ctx.fillStyle = '#ffffff'; ctx.font = '600 16px Verdana';
    ctx.fillText(`Score ${S.score} · Best ${S.best} · Press R to fly again`, W / 2, H - 102);
  }
  if (S.paused) {
    ctx.fillStyle = 'rgba(16,11,32,.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 42px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2);
  }
}
function drawMinimap() {
  const x = W - 196, y = H - 196, w = 172, h = 172;
  panelBox(x, y, w, h);
  const map = (wx, wz) => [x + w / 2 + wx / 62, y + h / 2 - (wz - 1500) / 62];
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 10); ctx.clip();
  ctx.fillStyle = '#155e73'; ctx.fillRect(x, y, w, h);
  for (const isle of ISLANDS) {
    const [ix, iy] = map(isle.x, isle.z);
    ctx.beginPath(); ctx.ellipse(ix, iy, isle.r / 62, isle.r / 72, 0.4, 0, TAU);
    ctx.fillStyle = '#4e9a52'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(ix, iy, isle.r / 125, isle.r / 145, 0.4, 0, TAU);
    ctx.fillStyle = '#8a6a58'; ctx.fill();
  }
  const [rx, ry] = map(0, 50);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(rx - 2, ry - 10, 4, 20);
  RINGS.forEach((ring, i) => {
    const [px, py] = map(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(px, py, i === S.ring ? 7 : 5, 0, TAU);
    ctx.strokeStyle = i < S.ring ? '#67e8d8' : '#ffb84d'; ctx.lineWidth = 2.4; ctx.stroke();
  });
  const [px, py] = map(S.x, S.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(S.heading);
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#b83a48'; ctx.stroke();
  ctx.restore(); ctx.restore();
  ctx.fillStyle = '#ffe9b8'; ctx.font = '700 10px Verdana'; ctx.textAlign = 'left';
  ctx.fillText('EMBER ARCHIPELAGO', x + 12, y + 18);
}

/* ---------- frame ---------- */
function draw(t) {
  const cam = camera();
  ctx.save();
  if (S.shake > 0) { ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake); S.shake *= 0.88; }
  drawSky(t);
  const cells = drawTerrain(cam);
  drawRunway(cam, t);
  drawObjects(cam, cells);
  drawRings(cam, t);
  drawPlane(t);
  ctx.restore();
  if (S.mode !== 'menu') drawHUD();
  // Warm vignette to seat the sunset.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(24,10,38,.34)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  step(dt);
  draw(shotMode ? 2.4 + shotMode : now / 1000);
  requestAnimationFrame(frame);
}
/* Deterministic screenshot scenes: real gameplay states, posed for the camera. */
function poseShot(n) {
  shotMode = n; brief.style.display = 'none';
  reset('flying');
  if (n === 1) Object.assign(S, { x: 0, z: -300, y: 9.2, speed: 31, throttle: 0.92, pitch: 0.05, airborne: false, time: 9, fuel: 97 });
  if (n === 2) Object.assign(S, { x: -30, z: 620, y: 126, speed: 57, throttle: 0.78, pitch: 0.10, roll: -0.16, airborne: true, vy: 5.4, ring: 0, score: 0, time: 38, fuel: 91 });
  if (n === 3) Object.assign(S, { x: -1510, z: 2780, y: 318, heading: -0.88, speed: 64, throttle: 0.84, pitch: 0.06, roll: -0.48, airborne: true, vy: 2.8, ring: 2, score: 2900, time: 96, fuel: 78 });
  if (n === 4) Object.assign(S, { x: 40, z: 1150, y: 105, heading: Math.PI + 0.035, speed: 43, throttle: 0.42, pitch: -0.07, roll: 0.10, airborne: true, vy: -3.6, ring: 6, score: 8450, time: 214, fuel: 54, view: 'cockpit' });
}
const shotMatch = location.hash.match(/shot([1-4])/);
if (shotMatch) poseShot(Number(shotMatch[1]));
requestAnimationFrame(frame);

/* NEON RAIL RUSH — original 3-lane 3D endless runner (Three.js r160, no build step). */
(function () {
'use strict';

/* ------------------------------------------------------------------ utils */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const fmt = n => Math.floor(n).toLocaleString('en-US');

/* ------------------------------------------------------------------- data */
const LANES = [-2.6, 0, 2.6];
const SEG_LEN = 70;
const SEG_COUNT = 6;
const JUMP_V = 12.6, GRAV = 33;
const KEY = 'neonrail_rush_save_v1';

const SKINS = [
  { id: 'pulse',   name: 'Pulse',    desc: 'Kestrel’s original teal & amber rig.', price: 0,    suit: 0x1f6aa0, accent: 0x2ef2e0, trim: 0xffb829, glow: 1.0 },
  { id: 'night',   name: 'Nightfall',desc: 'Matte black with violet circuitry.',   price: 800,  suit: 0x3a3158, accent: 0x9a6bff, trim: 0x5a3bd0, glow: 1.2 },
  { id: 'solar',   name: 'Solar',    desc: 'White plating, molten-gold core.',     price: 1500, suit: 0xe9eef5, accent: 0xffb829, trim: 0xff7a1a, glow: 1.1 },
  { id: 'phantom', name: 'Phantom',  desc: 'Stealth grey. Barely glows.',          price: 2500, suit: 0x5a666e, accent: 0x6cff9a, trim: 0x1f6b44, glow: 0.45, ghost: true },
  { id: 'quantum', name: 'Quantum',  desc: 'Prismatic suit that shifts colour.',   price: 4000, suit: 0x4a2288, accent: 0xff3da8, trim: 0x2ef2e0, glow: 1.5, rainbow: true }
];

const POWERS = {
  glide:  { name: 'GRAPPLE GLIDE', icon: '🪝', color: '#2ef2e0', dur: 5.0 },
  dash:   { name: 'PULSE DASH',    icon: '⚡', color: '#ffb829', dur: 2.4 },
  shield: { name: 'SHIELD',        icon: '🛡️', color: '#6cb6ff', dur: 30 },
  magnet: { name: 'MAGNET',        icon: '🧲', color: '#ff3da8', dur: 9.0 },
  speed:  { name: 'OVERDRIVE',     icon: '🔥', color: '#ff7a1a', dur: 6.5 }
};

const MISSIONS = [
  { k: 'coins',  txt: n => `Collect ${fmt(n)} coins`,           T: [100, 300, 800, 2000, 5000],    R: [60, 150, 350, 800, 1800] },
  { k: 'dist',   txt: n => `Run ${fmt(n)} metres in total`,     T: [1500, 5000, 15000, 40000, 100000], R: [60, 150, 350, 800, 1800] },
  { k: 'jumps',  txt: n => `Jump ${fmt(n)} times`,              T: [30, 100, 300, 800, 2000],      R: [50, 120, 300, 700, 1500] },
  { k: 'slides', txt: n => `Slide ${fmt(n)} times`,             T: [20, 70, 200, 500, 1200],       R: [50, 120, 300, 700, 1500] },
  { k: 'powers', txt: n => `Grab ${fmt(n)} power-ups`,          T: [5, 20, 60, 150, 400],          R: [60, 150, 350, 800, 1800] },
  { k: 'single', txt: n => `Score ${fmt(n)} in a single run`,   T: [3000, 10000, 30000, 80000, 200000], R: [80, 200, 500, 1200, 3000] }
];

function defaults() {
  return { coins: 0, best: 0, owned: ['pulse'], skin: 'pulse', lastDaily: '', streak: 0,
    prog: { coins: 0, dist: 0, jumps: 0, slides: 0, powers: 0, single: 0 },
    tier: { coins: 0, dist: 0, jumps: 0, slides: 0, powers: 0, single: 0 },
    settings: { quality: 'med', sfx: true, music: true, touch: false } };
}
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    const d = defaults();
    if (!s) return d;
    return Object.assign(d, s, { prog: Object.assign(d.prog, s.prog), tier: Object.assign(d.tier, s.tier), settings: Object.assign(d.settings, s.settings) });
  } catch (e) { return defaults(); }
}
let save = loadSave();
function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }

/* ------------------------------------------------------------------ audio */
const Snd = {
  ctx: null, master: null, sfx: null, mus: null, seq: 0, next: 0, timer: null, intensity: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.connect(this.master);
    this.mus = this.ctx.createGain(); this.mus.connect(this.master);
    this.applySettings();
    const len = this.ctx.sampleRate; this.nbuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.nbuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.next = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.sched(), 90);
  },
  applySettings() { if (!this.ctx) return; this.sfx.gain.value = save.settings.sfx ? 0.9 : 0; this.mus.gain.value = save.settings.music ? 0.32 : 0; },
  tone(f, d, type = 'sine', v = 0.3, to = null, when = 0, bus = null) {
    if (!this.ctx) return; const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(bus || this.sfx); o.start(t); o.stop(t + d + 0.05);
  },
  noise(d, v = 0.3, f = 1200, type = 'lowpass', when = 0, bus = null, to = null) {
    if (!this.ctx) return; const t = this.ctx.currentTime + when;
    const s = this.ctx.createBufferSource(); s.buffer = this.nbuf; s.loop = true;
    const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + d);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(fl); fl.connect(g); g.connect(bus || this.sfx); s.start(t); s.stop(t + d + 0.05);
  },
  coin(n) { const b = 880 * Math.pow(1.0595, Math.min(n, 12)); this.tone(b, 0.09, 'square', 0.12); this.tone(b * 1.5, 0.16, 'square', 0.12, null, 0.07); },
  jump() { this.tone(260, 0.22, 'triangle', 0.3, 620); this.noise(0.12, 0.08, 1800, 'highpass'); },
  land() { this.noise(0.1, 0.18, 400); },
  slide() { this.noise(0.5, 0.2, 2600, 'bandpass', 0, null, 500); },
  whoosh() { this.noise(0.18, 0.1, 1400, 'bandpass', 0, null, 3000); },
  step() { this.noise(0.05, 0.07, 700 + Math.random() * 300, 'bandpass'); },
  zap() { this.tone(1400, 0.18, 'sawtooth', 0.14, 300); this.noise(0.2, 0.1, 5000, 'highpass'); },
  power() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.22, null, i * 0.06)); },
  shieldBreak() { this.tone(900, 0.35, 'sawtooth', 0.2, 120); this.noise(0.3, 0.25, 3000); },
  crash() { this.noise(0.7, 0.55, 1600, 'lowpass', 0, null, 120); this.tone(140, 0.6, 'sawtooth', 0.4, 38); },
  click() { this.tone(660, 0.07, 'square', 0.1); },
  buy() { [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.2, null, i * 0.07)); },
  horn() { this.tone(110, 0.55, 'sawtooth', 0.22); this.tone(138, 0.55, 'sawtooth', 0.2); this.noise(0.6, 0.12, 300); },
  // procedural original soundtrack (A minor, 16-step groove)
  sched() {
    if (!this.ctx || !save.settings.music || this.ctx.state !== 'running') { if (this.ctx) this.next = Math.max(this.next, this.ctx.currentTime); return; }
    const bpm = 112 + this.intensity * 28, sp = 60 / bpm / 4;
    const bass = [55, 55, 0, 55, 0, 55, 82.4, 0, 65.4, 65.4, 0, 65.4, 0, 49, 55, 0];
    const arp = [220, 262, 330, 262, 220, 262, 392, 330, 196, 247, 294, 247, 196, 247, 330, 294];
    while (this.next < this.ctx.currentTime + 0.35) {
      const s = this.seq % 16, w = this.next - this.ctx.currentTime;
      if (s % 4 === 0) { this.tone(120, 0.14, 'sine', 0.7, 38, w, this.mus); }
      if (s % 4 === 2) this.noise(0.05, 0.12, 7000, 'highpass', w, this.mus);
      if (s === 4 || s === 12) this.noise(0.14, 0.2, 2200, 'bandpass', w, this.mus);
      if (bass[s]) this.tone(bass[s], sp * 1.8, 'sawtooth', 0.22, null, w, this.mus);
      if (this.intensity > 0.12 || (this.seq >> 4) % 2) this.tone(arp[s] * ((this.seq >> 6) % 2 ? 1.5 : 1), sp * 1.4, 'square', 0.05, null, w, this.mus);
      this.seq++; this.next += sp;
    }
  }
};

/* --------------------------------------------------------------- renderer */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x120a2a);
scene.fog = new THREE.Fog(0x120a2a, 40, 190);
const camera = new THREE.PerspectiveCamera(64, 1, 0.1, 400);
scene.add(camera);

const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x3a2068, 1.25); scene.add(hemi);
const fill = new THREE.DirectionalLight(0x9fc4ff, 1.0); scene.add(fill); scene.add(fill.target);
const sun = new THREE.DirectionalLight(0xffe2c0, 1.15);
sun.position.set(-14, 26, 14); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 30, bottom: -30, near: 1, far: 80 }); sun.shadow.bias = -0.0006;
scene.add(sun); scene.add(sun.target);
const playerLight = new THREE.PointLight(0x2ef2e0, 1.6, 16); scene.add(playerLight);

function applyQuality() {
  const q = save.settings.quality, dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 1) : q === 'med' ? Math.min(dpr, 1.5) : Math.min(dpr, 2));
  sun.castShadow = q !== 'low';
  sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  viewDist = q === 'low' ? 130 : 190; scene.fog.far = viewDist; camera.far = viewDist + 60; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
}
let viewDist = 190;
function onResize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', onResize);

/* --------------------------------------------------------------- textures */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const texWindows = canvasTex(128, 256, (g, w, h) => {
  g.fillStyle = '#0b0a18'; g.fillRect(0, 0, w, h);
  for (let y = 6; y < h - 6; y += 16) for (let x = 6; x < w - 6; x += 14) {
    if (Math.random() < 0.55) { g.fillStyle = pick(['#ffd88a', '#7fe8ff', '#ff8ad8', '#fff2c8']); g.globalAlpha = rand(0.5, 1); g.fillRect(x, y, 8, 10); }
  } g.globalAlpha = 1;
});
const texHazard = canvasTex(128, 64, (g, w, h) => {
  g.fillStyle = '#ffc21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#17141f';
  for (let x = -h; x < w + h; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0); g.fill(); }
});
const texCrate = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#9a6a35'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#5f3d17'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.moveTo(w - 8, 8); g.lineTo(8, h - 8); g.stroke();
  g.strokeStyle = '#b98650'; g.lineWidth = 2; for (let y = 20; y < h; y += 24) { g.beginPath(); g.moveTo(10, y); g.lineTo(w - 10, y); g.stroke(); }
});
function adTex(txt, c1, c2) {
  return canvasTex(256, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.92)'; g.font = 'italic 900 46px Trebuchet MS, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#fff'; g.shadowBlur = 14; g.fillText(txt, w / 2, h / 2); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  });
}
const adTexs = [adTex('NOODLE+', '#ff3da8', '#7a1bd6'), adTex('RAILCO', '#18c6e8', '#1b4bd8'), adTex('SKYBANK', '#ffb829', '#ff5a1a'), adTex('ZEN-COLA', '#2ee89a', '#0a8a6a'), adTex('HOLO•TV', '#8a5cff', '#2ef2e0')];
const texSign = canvasTex(256, 96, (g, w, h) => {
  g.fillStyle = '#12142a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2ef2e0'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = '#2ef2e0'; g.font = '900 44px Trebuchet MS, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('▼ DUCK ▼', w / 2, h / 2 + 2);
});

/* --------------------------------------------------------------- materials */
const M = {
  ground: new THREE.MeshStandardMaterial({ color: 0x24203a, roughness: 0.55, metalness: 0.35 }),
  ballast: new THREE.MeshStandardMaterial({ color: 0x2a2630, roughness: 0.95 }),
  rail: new THREE.MeshStandardMaterial({ color: 0xb8c4d6, roughness: 0.25, metalness: 0.9 }),
  sleeper: new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.9 }),
  stripe: new THREE.MeshBasicMaterial({ color: 0x2ef2e0, transparent: true, opacity: 0.55 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x4a4a58, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x0e0d18, roughness: 0.8, metalness: 0.4 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x55607a, roughness: 0.4, metalness: 0.8 }),
  building: new THREE.MeshStandardMaterial({ color: 0x9a96b8, roughness: 0.8, map: texWindows, emissiveMap: texWindows, emissive: 0xffffff, emissiveIntensity: 0.85 }),
  lightStrip: new THREE.MeshBasicMaterial({ color: 0xcfe9ff }),
  red: new THREE.MeshBasicMaterial({ color: 0xff2a3a }), green: new THREE.MeshBasicMaterial({ color: 0x2aff8a }),
  hazard: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texHazard, roughness: 0.6 }),
  crate: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texCrate, roughness: 0.9 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.6, emissive: 0x401400 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 }),
  win: new THREE.MeshBasicMaterial({ color: 0xbfe9ff }),
  head: new THREE.MeshBasicMaterial({ color: 0xfff4c8 }),
  coin: new THREE.MeshStandardMaterial({ color: 0xffc21a, metalness: 1, roughness: 0.25, emissive: 0xaa6a00, emissiveIntensity: 0.8 }),
  sign: new THREE.MeshBasicMaterial({ map: texSign })
};
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  coin: new THREE.CylinderGeometry(0.4, 0.4, 0.09, 20).rotateX(Math.PI / 2),
  cone: new THREE.CylinderGeometry(0.1, 0.34, 1, 10)
};
function mesh(geo, mat, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, cast = false) {
  const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m;
}

/* ------------------------------------------------------------------- hero */
const skinMats = {};
function skinMat(name, color, emissive, ei, rough = 0.45, metal = 0.25) {
  const m = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: rough, metalness: metal });
  skinMats[name] = m; return m;
}
const hero = (function buildHero() {
  const suit = skinMat('suit', 0x1f6aa0, 0x000000, 0, 0.5, 0.3);
  const trim = skinMat('trim', 0xffb829, 0xffb829, 0.35, 0.4, 0.5);
  const glow = skinMat('glow', 0x2ef2e0, 0x2ef2e0, 1.4, 0.3, 0);
  const dark = new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.5, metalness: 0.5 });
  const visor = new THREE.MeshBasicMaterial({ color: 0x2ef2e0 }); skinMats.visor = visor;

  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = 0.98; root.add(body);   // pivot at hips
  const part = (geo, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; parent.add(m); return m; };
  const caps = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);

  part(caps(0.22, 0.3), suit, 0, 0.33, 0, body, 1, 1, 0.78);                    // torso
  part(new THREE.BoxGeometry(0.46, 0.14, 0.26), trim, 0, 0.1, 0, body);          // belt
  const emblem = part(new THREE.OctahedronGeometry(0.1), glow, 0, 0.42, -0.19, body, 1, 1.3, 0.35);
  part(new THREE.BoxGeometry(0.28, 0.34, 0.14), dark, 0, 0.4, 0.2, body);         // grapple pack
  part(new THREE.BoxGeometry(0.07, 0.07, 0.1), glow, 0, 0.5, 0.28, body);
  const head = new THREE.Group(); head.position.set(0, 0.88, 0); body.add(head);
  part(new THREE.SphereGeometry(0.19, 16, 14), suit, 0, 0, 0, head);
  part(new THREE.BoxGeometry(0.27, 0.075, 0.12), visor, 0, 0.01, -0.13, head);   // visor
  part(new THREE.BoxGeometry(0.05, 0.16, 0.2), trim, 0, 0.17, 0.0, head);        // crest
  // scarf
  const scarf = []; let prev = body; let px = 0, py = 0.7, pz = 0.12;
  for (let i = 0; i < 5; i++) { const g = new THREE.Group(); g.position.set(px, py, pz); prev.add(g); part(new THREE.BoxGeometry(0.15 - i * 0.015, 0.045, 0.15), trim, 0, 0, 0.075, g); scarf.push(g); prev = g; px = 0; py = 0; pz = 0.15; }

  function limb(sx, y, side, uLen, lLen, r, matU, matL, handFoot) {
    const hip = new THREE.Group(); hip.position.set(sx, y, 0); body.add(hip);
    part(caps(r, uLen - r * 2), matU, 0, -uLen / 2, 0, hip);
    const knee = new THREE.Group(); knee.position.y = -uLen; hip.add(knee);
    part(caps(r * 0.9, lLen - r * 2), matL, 0, -lLen / 2, 0, knee);
    part(handFoot.geo, handFoot.mat, 0, -lLen + handFoot.dy, handFoot.dz, knee);
    return { hip, knee };
  }
  const armL = limb(-0.33, 0.62, -1, 0.3, 0.3, 0.075, suit, trim, { geo: new THREE.SphereGeometry(0.085, 8, 8), mat: dark, dy: 0, dz: 0 });
  const armR = limb(0.33, 0.62, 1, 0.3, 0.3, 0.075, suit, trim, { geo: new THREE.SphereGeometry(0.085, 8, 8), mat: dark, dy: 0, dz: 0 });
  const legL = limb(-0.13, 0, -1, 0.46, 0.46, 0.1, suit, suit, { geo: new THREE.BoxGeometry(0.14, 0.09, 0.28), mat: trim, dy: 0.02, dz: -0.05 });
  const legR = limb(0.13, 0, 1, 0.46, 0.46, 0.1, suit, suit, { geo: new THREE.BoxGeometry(0.14, 0.09, 0.28), mat: trim, dy: 0.02, dz: -0.05 });
  root.scale.setScalar(1.12);
  scene.add(root);
  return { root, body, head, armL, armR, legL, legR, scarf, emblem };
})();

const tether = mesh(G.cyl, new THREE.MeshBasicMaterial({ color: 0x2ef2e0 }), 0.035, 1, 0.035); tether.visible = false; tether.receiveShadow = false; scene.add(tether);
const shieldBubble = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 16), new THREE.MeshBasicMaterial({ color: 0x6cb6ff, transparent: true, opacity: 0.22, wireframe: false, depthWrite: false }));
shieldBubble.visible = false; scene.add(shieldBubble);

function applySkin(id) {
  const s = SKINS.find(k => k.id === id) || SKINS[0];
  skinMats.suit.color.setHex(s.suit); skinMats.suit.transparent = !!s.ghost; skinMats.suit.opacity = s.ghost ? 0.82 : 1;
  skinMats.trim.color.setHex(s.trim); skinMats.trim.emissive.setHex(s.trim); skinMats.trim.emissiveIntensity = 0.3 * s.glow;
  skinMats.glow.color.setHex(s.accent); skinMats.glow.emissive.setHex(s.accent); skinMats.glow.emissiveIntensity = 1.4 * s.glow;
  skinMats.visor.color.setHex(s.accent); playerLight.color.setHex(s.accent); playerLight.intensity = 1.6 * Math.min(1, s.glow);
  tether.material.color.setHex(s.accent);
  hero.skinDef = s;
}

/* ------------------------------------------------------------ world: track */
const THEMES = [
  { id: 'city',    fog: 0x1a0d3a, hemi: 0.85 },
  { id: 'station', fog: 0x0c2036, hemi: 1.0 },
  { id: 'tunnel',  fog: 0x05060d, hemi: 0.5 },
  { id: 'bridge',  fog: 0x2a1450, hemi: 0.95 },
  { id: 'roof',    fog: 0x3a1442, hemi: 0.9 }
];
const segs = [];
const sleeperGeo = G.box;

function makeSegment(i) {
  const g = new THREE.Group(); g.userData = { idx: 0, theme: 0 };
  g.add(mesh(G.box, M.ballast, 10.2, 0.4, SEG_LEN, 0, -0.22, 0));
  const wide = mesh(G.box, M.ground, 90, 0.6, SEG_LEN, 0, -0.9, 0); g.add(wide); g.userData.wide = wide;
  LANES.forEach(x => {
    [-0.72, 0.72].forEach(o => g.add(mesh(G.box, M.rail, 0.1, 0.14, SEG_LEN, x + o, 0.03, 0)));
  });
  [-1.3, 1.3].forEach(x => g.add(mesh(G.box, M.stripe, 0.07, 0.02, SEG_LEN, x, 0.012, 0)));
  const sl = new THREE.InstancedMesh(sleeperGeo, M.sleeper, 58); const d = new THREE.Object3D();
  for (let k = 0; k < 58; k++) { d.position.set(0, -0.03, -SEG_LEN / 2 + k * (SEG_LEN / 58) + 0.5); d.scale.set(8.4, 0.1, 0.34); d.updateMatrix(); sl.setMatrixAt(k, d.matrix); }
  sl.receiveShadow = true; g.add(sl);
  // signals (all themes)
  [-1, 1].forEach(s => {
    const p = new THREE.Group(); p.position.set(s * 5.4, 0, -10 * s);
    p.add(mesh(G.cyl, M.metal, 0.06, 4.2, 0.06, 0, 2.1, 0)); p.add(mesh(G.box, M.dark, 0.4, 1.0, 0.25, 0, 4.1, 0));
    p.add(mesh(G.box, M.red, 0.22, 0.22, 0.05, 0, 4.3, -0.14)); p.add(mesh(G.box, M.green, 0.22, 0.22, 0.05, 0, 3.9, -0.14));
    g.add(p);
  });
  // lamps
  for (let k = 0; k < 4; k++) [-1, 1].forEach(s => {
    const lp = new THREE.Group(); lp.position.set(s * 5.6, 0, -SEG_LEN / 2 + 9 + k * 18);
    lp.add(mesh(G.cyl, M.metal, 0.05, 5, 0.05, 0, 2.5, 0)); lp.add(mesh(G.box, M.head, 0.9, 0.08, 0.3, -s * 0.45, 5.0, 0)); g.add(lp);
  });
  // theme groups
  const city = new THREE.Group(), station = new THREE.Group(), tunnel = new THREE.Group(), bridge = new THREE.Group(), roof = new THREE.Group();
  g.userData.groups = [city, station, tunnel, bridge, roof]; g.userData.blds = [];
  g.add(city, station, tunnel, bridge, roof);
  // city buildings
  for (let k = 0; k < 7; k++) [-1, 1].forEach(s => {
    const b = mesh(G.box, M.building, rand(5, 9), 1, rand(7, 11), s * (8.5 + rand(0, 3) + 8), 0, -SEG_LEN / 2 + 5 + k * 10.2, true);
    b.userData.s = s; b.userData.x0 = b.position.x; city.add(b); g.userData.blds.push(b);
  });
  // station: platforms, pillars, ads, roof
  [-1, 1].forEach(s => {
    station.add(mesh(G.box, M.concrete, 4.2, 1.0, SEG_LEN, s * 7.9, 0.0, 0, true));
    station.add(mesh(G.box, M.stripe, 0.2, 0.04, SEG_LEN, s * 5.95, 0.52, 0));
    for (let k = 0; k < 5; k++) {
      station.add(mesh(G.box, M.metal, 0.4, 6.5, 0.4, s * 9.2, 3.2, -SEG_LEN / 2 + 7 + k * 14, true));
      const ad = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.7), new THREE.MeshBasicMaterial({ map: adTexs[(k + (s > 0 ? 2 : 0)) % adTexs.length] }));
      ad.position.set(s * 12.4, 3.4, -SEG_LEN / 2 + 14 + k * 14); ad.rotation.y = -s * Math.PI / 2; station.add(ad);
      station.add(mesh(G.box, M.dark, 0.3, 3.0, 5.7, s * 12.45, 3.4, -SEG_LEN / 2 + 14 + k * 14));
    }
    station.add(mesh(G.box, M.dark, 6, 0.3, SEG_LEN, s * 9.4, 6.6, 0));
  });
  // tunnel
  tunnel.add(mesh(G.box, M.concrete, 1.6, 9, SEG_LEN, -7.4, 4.3, 0, true), mesh(G.box, M.concrete, 1.6, 9, SEG_LEN, 7.4, 4.3, 0, true), mesh(G.box, M.dark, 17, 1.4, SEG_LEN, 0, 8.6, 0));
  for (let k = 0; k < 7; k++) {
    tunnel.add(mesh(G.box, M.lightStrip, 6, 0.1, 0.4, 0, 7.85, -SEG_LEN / 2 + 5 + k * 10));
    [-1, 1].forEach(s => tunnel.add(mesh(G.box, M.dark, 0.5, 9, 0.7, s * 6.5, 4.3, -SEG_LEN / 2 + 10 + (k % 2) * 5 + k * 10 - 5)));
  }
  [-1, 1].forEach(s => { const ad = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.4), new THREE.MeshBasicMaterial({ map: adTexs[(s > 0 ? 1 : 4)] })); ad.position.set(s * 6.55, 3.4, -10); ad.rotation.y = -s * Math.PI / 2; tunnel.add(ad); });
  // bridge
  [-1, 1].forEach(s => {
    bridge.add(mesh(G.box, M.metal, 0.2, 0.2, SEG_LEN, s * 5.3, 1.6, 0), mesh(G.box, M.metal, 0.2, 0.2, SEG_LEN, s * 5.3, 0.7, 0));
    for (let k = 0; k < 14; k++) bridge.add(mesh(G.box, M.metal, 0.14, 1.7, 0.14, s * 5.3, 0.85, -SEG_LEN / 2 + 2.5 + k * 5));
    for (let k = 0; k < 4; k++) { bridge.add(mesh(G.box, M.metal, 0.5, 11, 0.5, s * 5.6, 5.2, -SEG_LEN / 2 + 9 + k * 17, true)); }
    bridge.add(mesh(G.box, M.metal, 0.3, 0.3, SEG_LEN, s * 5.6, 10.5, 0));
  });
  for (let k = 0; k < 8; k++) [-1, 1].forEach(s => { const b = mesh(G.box, M.building, rand(8, 14), rand(25, 60), rand(8, 14), s * rand(38, 70), 0, -SEG_LEN / 2 + 4 + k * 9, false); b.position.y = b.scale.y / 2 - 20; bridge.add(b); });
  // rooftop
  for (let k = 0; k < 6; k++) [-1, 1].forEach(s => {
    const t = rand(0, 1);
    if (t < 0.4) roof.add(mesh(G.box, M.metal, rand(2, 3.4), rand(1.2, 2.2), rand(2, 3.4), s * rand(8, 18), 0.9, -SEG_LEN / 2 + 4 + k * 11.5, true));
    else if (t < 0.75) roof.add(mesh(G.cyl, M.concrete, 1.6, 3.4, 1.6, s * rand(8, 18), 1.7, -SEG_LEN / 2 + 4 + k * 11.5, true));
    else { const a = mesh(G.box, M.metal, 0.12, rand(6, 10), 0.12, s * rand(8, 18), 4, -SEG_LEN / 2 + 4 + k * 11.5); roof.add(a); roof.add(mesh(G.box, M.red, 0.3, 0.3, 0.3, a.position.x, a.position.y + a.scale.y / 2, a.position.z)); }
  });
  [-1, 1].forEach(s => { const ad = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshBasicMaterial({ map: adTexs[(s > 0 ? 0 : 3) + i % 2] })); ad.position.set(s * 20, 7, -8 + (i % 3) * 6); ad.rotation.y = -s * Math.PI / 2 * 0.9; roof.add(ad); roof.add(mesh(G.box, M.dark, 0.4, 7, 0.4, s * 20.4, 3.5, ad.position.z - 4)); roof.add(mesh(G.box, M.dark, 0.4, 7, 0.4, s * 20.4, 3.5, ad.position.z + 4)); });
  scene.add(g); return g;
}
function themeOfSeg(idx) { return Math.floor(Math.max(0, idx) / 2) % THEMES.length; }
function configureSeg(g, idx) {
  g.userData.idx = idx; const th = themeOfSeg(idx); g.userData.theme = th;
  g.userData.groups.forEach((gr, i) => gr.visible = i === th);
  g.userData.wide.visible = th !== 3 && th !== 2;
  g.userData.blds.forEach(b => { const h = rand(14, 46); b.scale.y = h; b.position.y = h / 2 - 1; b.position.x = b.userData.x0 + b.userData.s * rand(-1, 3); });
  g.position.z = -idx * SEG_LEN;
}

/* ------------------------------------------------------------ obstacles etc */
const pools = { train: [], mover: [], barrier: [], crate: [], block: [], sign: [], cones: [] };
const obstacles = [], coins = [], pickups = [], parts = [], streaks = [];
const OB = {
  train:   { w: 2.3, h: 3.3, d: 14, y0: 0 },
  mover:   { w: 2.3, h: 3.3, d: 10, y0: 0 },
  barrier: { w: 2.3, h: 1.0, d: 0.7, y0: 0, low: true },
  crate:   { w: 1.8, h: 1.5, d: 1.8, y0: 0, low: true },
  block:   { w: 2.3, h: 2.9, d: 0.9, y0: 0 },
  sign:    { w: 2.3, h: 1.3, d: 0.6, y0: 1.25, over: true },
  cones:   { w: 2.3, h: 1.1, d: 1.2, y0: 0, low: true }
};
function trainMesh(len, col, mover) {
  const g = new THREE.Group();
  const bodyM = new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.6 });
  g.add(mesh(G.box, bodyM, 2.3, 2.7, len, 0, 1.95, 0, true));
  g.add(mesh(G.box, M.dark, 2.0, 0.6, len - 0.6, 0, 0.35, 0, true));
  g.add(mesh(G.box, new THREE.MeshStandardMaterial({ color: 0x1a1d2e, metalness: 0.7, roughness: 0.3 }), 2.2, 0.25, len, 0, 3.4, 0));
  const wm = new THREE.MeshBasicMaterial({ color: mover ? 0xffe9a8 : 0x9fdcff });
  for (let k = -len / 2 + 1.6; k < len / 2 - 1; k += 2.4) [-1, 1].forEach(s => g.add(mesh(G.box, wm, 0.05, 0.8, 1.3, s * 1.16, 2.3, k)));
  g.add(mesh(G.box, new THREE.MeshBasicMaterial({ color: 0xff3da8 }), 2.32, 0.1, len, 0, 1.55, 0));
  [-1, 1].forEach(e => { g.add(mesh(G.box, M.head, 1.4, 0.45, 0.06, 0, 2.2, e * (len / 2 + 0.02))); [-1, 1].forEach(s => g.add(mesh(G.box, mover ? M.head : M.red, 0.3, 0.3, 0.06, s * 0.8, 0.9, e * (len / 2 + 0.02)))); });
  return g;
}
function makeObstacle(type) {
  let g;
  switch (type) {
    case 'train': g = trainMesh(14, pick([0x2a5bd7, 0x1a8a7a, 0x7a2bd7, 0x2a7bd7]), false); break;
    case 'mover': g = trainMesh(10, pick([0xd7392a, 0xd7872a]), true); break;
    case 'barrier': g = new THREE.Group(); g.add(mesh(G.box, M.hazard, 2.2, 0.5, 0.25, 0, 0.75, 0, true)); [-0.9, 0.9].forEach(x => g.add(mesh(G.box, M.metal, 0.12, 0.75, 0.12, x, 0.37, 0, true))); break;
    case 'crate': g = new THREE.Group(); g.add(mesh(G.box, M.crate, 1.6, 1.5, 1.6, 0, 0.75, 0, true)); break;
    case 'block': g = new THREE.Group(); g.add(mesh(G.box, M.hazard, 2.2, 2.4, 0.5, 0, 1.5, 0, true)); [-0.95, 0.95].forEach(x => g.add(mesh(G.box, M.metal, 0.25, 2.9, 0.7, x, 1.45, 0, true))); g.add(mesh(G.box, M.red, 0.4, 0.2, 0.2, 0, 3.0, 0)); break;
    case 'sign': g = new THREE.Group(); [-1.15, 1.15].forEach(x => g.add(mesh(G.box, M.metal, 0.16, 4, 0.16, x, 2.0, 0, true))); g.add(mesh(G.box, M.dark, 2.5, 1.3, 0.2, 0, 1.9, 0, true));
      { const f = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.86), M.sign); f.position.set(0, 1.9, -0.11); g.add(f); const f2 = f.clone(); f2.position.z = 0.11; f2.rotation.y = Math.PI; g.add(f2); }
      g.add(mesh(G.box, M.red, 2.3, 0.05, 0.05, 0, 1.22, 0)); break;
    case 'cones': g = new THREE.Group(); [-0.8, 0, 0.8].forEach((x, i) => { g.add(mesh(G.cone, M.orange, 1, 1.0, 1, x, 0.5, (i - 1) * 0.1, true)); g.add(mesh(G.cyl, M.white, 0.28, 0.12, 0.28, x, 0.65, (i - 1) * 0.1)); }); g.add(mesh(G.box, M.hazard, 2.4, 0.2, 0.25, 0, 0.9, 0.5)); break;
  }
  g.visible = false; scene.add(g); return { mesh: g, type, lane: 0, z: 0, vz: 0, def: OB[type] };
}
function getObstacle(type) { const o = pools[type].pop() || makeObstacle(type); o.mesh.visible = true; obstacles.push(o); o.vz = 0; return o; }
function freeObstacle(o) { o.mesh.visible = false; pools[o.type].push(o); }

const coinMeshes = []; for (let i = 0; i < 240; i++) { const m = new THREE.Mesh(G.coin, M.coin); m.castShadow = false; m.visible = false; scene.add(m); coinMeshes.push(m); }
const freeCoins = coinMeshes.slice();
function spawnCoin(x, y, z) { const m = freeCoins.pop(); if (!m) return; m.visible = true; m.position.set(x, y, z); coins.push({ m, fly: false }); }
function freeCoin(c) { c.m.visible = false; freeCoins.push(c.m); }

const pickupMeshes = {};
Object.keys(POWERS).forEach(k => {
  const g = new THREE.Group(); const col = new THREE.Color(POWERS[k].color);
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2, roughness: 0.2 })));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 8, 28), new THREE.MeshBasicMaterial({ color: col })); g.add(ring); g.userData.ring = ring;
  g.visible = false; scene.add(g); pickupMeshes[k] = g;
});

// particles
const partGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
for (let i = 0; i < 160; i++) { const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true })); m.visible = false; scene.add(m); parts.push({ m, life: 0, v: new THREE.Vector3(), max: 1, grav: 0 }); }
let partIdx = 0;
function burst(pos, n, color, speed = 5, life = 0.6, grav = 12, size = 1) {
  for (let i = 0; i < n; i++) {
    const p = parts[partIdx++ % parts.length]; p.m.visible = true; p.m.position.copy(pos); p.m.scale.setScalar(size * rand(0.6, 1.4));
    p.m.material.color.setHex(color); p.m.material.opacity = 1;
    p.v.set(rand(-1, 1), rand(-0.2, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(speed * 0.4, speed)); p.life = p.max = life * rand(0.6, 1.1); p.grav = grav;
  }
}
const streakGeo = new THREE.BoxGeometry(0.04, 0.04, 1);
for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(streakGeo, new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0 })); m.userData.o = Math.random(); scene.add(m); streaks.push(m); }

/* ---------------------------------------------------------------- game state */
const P = { x: 0, y: 0, vy: 0, lane: 1, targetX: 0, z: 0, vx: 0, ground: true, slideT: 0, slidePending: false, h: 1.8 };
const S = {
  mode: 'menu', view: 'main', speed: 0, base: 16, dist: 0, score: 0, coins: 0, mult: 1, time: 0, nextRow: -60, rows: 0,
  jumps: 0, slides: 0, powers: 0, invuln: 0, shield: false, fx: {}, deadT: 0, slow: 1, shake: 0, runPhase: 0, stepT: 0, newBest: false,
  glideY: 0, hornT: 0, menuAng: 0, camLook: new THREE.Vector3(), prevGround: true, dashFlash: 0
};
function resetRun() {
  obstacles.splice(0).forEach(freeObstacle); coins.splice(0).forEach(freeCoin); pickups.splice(0).forEach(p => p.g.visible = false);
  Object.assign(P, { x: 0, y: 0, vy: 0, lane: 1, targetX: 0, z: 0, vx: 0, ground: true, slideT: 0, slidePending: false, h: 1.8 });
  Object.assign(S, { speed: 16, dist: 0, score: 0, coins: 0, mult: 1, time: 0, nextRow: -70, rows: 0, jumps: 0, slides: 0, powers: 0, invuln: 1.2, shield: false, fx: {}, deadT: 0, slow: 1, shake: 0, newBest: false, glideY: 0 });
  hero.root.rotation.set(0, 0, 0); hero.root.position.set(0, 0, 0); hero.body.rotation.set(0, 0, 0);
  segs.forEach((g, i) => configureSeg(g, i - 1));
  Snd.intensity = 0; updatePowerHUD();
}

/* ---- row generation */
function diff() { return S.dist / (S.dist + 2800); }
function spawnObstacleIn(type, lane, z) {
  const o = getObstacle(type); o.lane = lane; o.z = z; o.mesh.position.set(LANES[lane], 0, z);
  if (type === 'mover') { o.vz = 9 + diff() * 5; o.z = z - 30; if (Snd.ctx) { S.hornT = 0.01; } }
  return o;
}
function coinLine(lane, z0, n, step, y = 1.0) { for (let i = 0; i < n; i++) spawnCoin(LANES[lane], y, z0 - i * step); }
function coinArc(lane, z, n, step) { for (let i = 0; i < n; i++) { const t = i / (n - 1); spawnCoin(LANES[lane], 1.0 + Math.sin(t * Math.PI) * 1.9, z + (n / 2 - i) * step); } }
function spawnRow(z) {
  const d = diff(); S.rows++;
  const free = Math.floor(Math.random() * 3), blocked = shuffle([0, 1, 2].filter(l => l !== free));
  const r = Math.random(); const n = S.rows < 3 ? 1 : r < 0.18 ? 0 : r < 0.18 + (0.62 - 0.22 * d) ? 1 : 2;
  let extra = 0, lowLane = -1;
  for (let i = 0; i < n; i++) {
    const lane = blocked[i]; const t = Math.random();
    let type;
    const trainP = 0.14 + 0.2 * d, moverP = d > 0.12 ? 0.08 + 0.12 * d : 0;
    if (t < trainP) type = 'train'; else if (t < trainP + moverP) type = 'mover';
    else type = pick(['barrier', 'crate', 'cones', 'block', 'sign', 'barrier', 'sign']);
    spawnObstacleIn(type, lane, z); if (type === 'train') extra = Math.max(extra, 8);
    if (OB[type].low) lowLane = lane;
  }
  if (S.rows > 2 && Math.random() < 0.55) {
    if (lowLane >= 0 && Math.random() < 0.6) coinArc(lowLane, z, 7, 1.6); else coinLine(free, z + 6, 7, 2.2);
  } else if (n === 0) { coinLine(pick([0, 1, 2]), z + 8, 9, 2.0); }
  if (Math.random() < 0.075 && S.rows > 4) {
    const k = pick(Object.keys(POWERS)); const g = pickupMeshes[k]; g.visible = true; g.position.set(LANES[free], 1.3, z - 6); pickups.push({ g, k });
  }
  S.nextRow -= Math.max(17, S.speed * 0.82) + extra + 4;
}

/* ---- powers */
function activate(k) {
  const def = POWERS[k]; S.fx[k] = def.dur; S.powers++; save.prog.powers++; Snd.power();
  if (k === 'shield') S.shield = true;
  if (k === 'glide') { Snd.zap(); }
  if (k === 'dash') { Snd.zap(); S.dashFlash = 1; }
  toast(def.icon + ' ' + def.name); updatePowerHUD();
  burst(new THREE.Vector3(P.x, P.y + 1, P.z), 22, new THREE.Color(def.color).getHex(), 7, 0.7, 4, 1.3);
}
let toastT = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1300); }
function updatePowerHUD() {
  const box = $('powers'); const ks = Object.keys(S.fx).filter(k => S.fx[k] > 0);
  if (box._k === ks.join()) { ks.forEach(k => { const i = box.querySelector('[data-k=' + k + '] i'); if (i) i.style.width = (S.fx[k] / POWERS[k].dur * 100) + '%'; }); return; }
  box._k = ks.join(); box.innerHTML = ks.map(k => `<div class="pw" data-k="${k}" style="color:${POWERS[k].color}"><div class="ic" style="border-color:${POWERS[k].color}">${POWERS[k].icon}</div><div class="tb"><i style="width:${S.fx[k] / POWERS[k].dur * 100}%"></i></div></div>`).join('');
}

/* ------------------------------------------------------------------ input */
function steer(dir) {
  if (S.mode !== 'playing') return; const nl = clamp(P.lane + dir, 0, 2);
  if (nl !== P.lane) { P.lane = nl; P.targetX = LANES[nl]; Snd.whoosh(); } else { S.shake = Math.max(S.shake, 0.15); }
}
function jump() {
  if (S.mode !== 'playing' || S.fx.glide > 0) return;
  if (P.ground) { P.vy = JUMP_V; P.ground = false; P.slideT = 0; S.jumps++; save.prog.jumps++; Snd.jump(); burst(new THREE.Vector3(P.x, 0.1, P.z), 6, 0xaab4d0, 3, 0.35, 6, 0.8); }
}
function slide() {
  if (S.mode !== 'playing' || S.fx.glide > 0) return;
  if (!P.ground) { P.vy = Math.min(P.vy, -18); P.slidePending = true; return; }
  if (P.slideT <= 0) { S.slides++; save.prog.slides++; Snd.slide(); }
  P.slideT = 0.75;
}
addEventListener('keydown', e => {
  Snd.init();
  const k = e.key;
  if (k === 'p' || k === 'P' || k === 'Escape') { if (S.mode === 'playing') pauseGame(); else if (S.mode === 'paused') resumeGame(); return; }
  if (S.mode !== 'playing') { if ((k === 'Enter') && S.mode === 'menu' && S.view === 'main') startGame(); return; }
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') steer(-1);
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') steer(1);
  else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') { jump(); e.preventDefault(); }
  else if (k === 'ArrowDown' || k === 's' || k === 'S') { slide(); e.preventDefault(); }
});
let tStart = null;
canvas.addEventListener('touchstart', e => { Snd.init(); const t = e.changedTouches[0]; tStart = { x: t.clientX, y: t.clientY, done: false }; }, { passive: true });
canvas.addEventListener('touchmove', e => {
  if (!tStart || tStart.done) return; const t = e.changedTouches[0], dx = t.clientX - tStart.x, dy = t.clientY - tStart.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return; tStart.done = true;
  if (Math.abs(dx) > Math.abs(dy)) steer(dx > 0 ? 1 : -1); else if (dy < 0) jump(); else slide();
}, { passive: true });
canvas.addEventListener('touchend', () => { tStart = null; }, { passive: true });
document.querySelectorAll('#touchPad button').forEach(b => b.addEventListener('touchstart', e => { e.preventDefault(); Snd.init(); const a = b.dataset.act; if (a === 'left') steer(-1); if (a === 'right') steer(1); if (a === 'jump') jump(); if (a === 'slide') slide(); }, { passive: false }));
document.querySelectorAll('#touchPad button').forEach(b => b.addEventListener('mousedown', e => { const a = b.dataset.act; if (a === 'left') steer(-1); if (a === 'right') steer(1); if (a === 'jump') jump(); if (a === 'slide') slide(); }));
document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'playing') pauseGame(); });
addEventListener('blur', () => { if (S.mode === 'playing') pauseGame(); });

/* ------------------------------------------------------------- hero animation */
function animateHero(dt) {
  const h = hero, t = S.time, run = S.mode === 'playing' || S.mode === 'menu';
  const gl = S.fx.glide > 0 && S.mode === 'playing';
  const setLimb = (l, hx, kx, hz = 0) => { l.hip.rotation.x = hx; l.knee.rotation.x = kx; l.hip.rotation.z = hz; };
  let bodyRx = 0, bodyY = 0, headRx = 0;
  const dying = S.mode === 'dying' || S.mode === 'over';
  const idle = S.mode === 'menu' && S.view === 'select';
  if (dying) {
    const tt = S.deadT; h.root.rotation.x = -Math.min(tt * 5, Math.PI * 0.55); h.root.rotation.z = Math.sin(tt * 3) * 0.2;
    const f = Math.sin(tt * 18) * Math.max(0, 1 - tt);
    setLimb(h.armL, -2.4 + f, 0.5); setLimb(h.armR, -2.0 - f, 0.5); setLimb(h.legL, 0.6 + f * 0.5, -0.8); setLimb(h.legR, -0.3, -0.5);
  } else if (gl) {
    bodyRx = -0.35; setLimb(h.armL, 3.0, 0.2, 0.1); setLimb(h.armR, 0.4, 1.0); setLimb(h.legL, -0.5, -0.9); setLimb(h.legR, -0.2 + Math.sin(t * 6) * 0.15, -0.7);
    h.body.rotation.z = Math.sin(t * 2.5) * 0.12; headRx = 0.2;
  } else if (!P.ground) {
    const up = P.vy > 0; bodyRx = up ? -0.18 : 0.08;
    setLimb(h.legL, up ? 0.9 : 0.35, up ? -1.5 : -0.6); setLimb(h.legR, up ? -0.25 : -0.35, up ? -0.5 : -0.3);
    setLimb(h.armL, up ? 2.6 : 0.2, 0.4, up ? 0 : -0.9); setLimb(h.armR, up ? 2.4 : 0.2, 0.4, up ? 0 : 0.9);
    if (!up) { h.legL.hip.rotation.z = -0.25; h.legR.hip.rotation.z = 0.25; }
  } else if (P.slideT > 0) {
    bodyRx = 1.25; bodyY = -0.5; setLimb(h.legL, 0.1, 0), setLimb(h.legR, 0.05, -0.05); setLimb(h.armL, -0.5, 0.2, -0.3); setLimb(h.armR, -0.5, 0.2, 0.3); headRx = -0.8;
  } else if (idle) {
    const b = Math.sin(t * 2); setLimb(h.legL, 0.05, -0.05); setLimb(h.legR, -0.05, -0.1); setLimb(h.armL, 0.1 + b * 0.05, 0.25, -0.12); setLimb(h.armR, -0.05 - b * 0.05, 0.3, 0.12); bodyY = b * 0.012;
  } else {
    const p = S.runPhase, s1 = Math.sin(p), c1 = Math.cos(p), s2 = Math.sin(p + Math.PI), c2 = Math.cos(p + Math.PI);
    setLimb(h.legL, s1 * 1.0, -(0.25 + 1.15 * Math.max(0, c1))); setLimb(h.legR, s2 * 1.0, -(0.25 + 1.15 * Math.max(0, c2)));
    setLimb(h.armL, -s1 * 0.95, 1.0 + 0.4 * Math.max(0, -c1), -0.08); setLimb(h.armR, -s2 * 0.95, 1.0 + 0.4 * Math.max(0, -c2), 0.08);
    bodyRx = -0.22; bodyY = Math.abs(Math.cos(p)) * 0.07 - 0.03; h.body.rotation.y = Math.sin(p) * 0.1;
  }
  if (!gl && !dying) h.body.rotation.z = damp(h.body.rotation.z, clamp(-P.vx * 0.045, -0.55, 0.55), 14, dt);
  if (!gl && !dying && P.ground) h.body.rotation.y = damp(h.body.rotation.y, h.body.rotation.y + 0, 1, dt) + clamp(P.vx * 0.003, -0.05, 0.05);
  h.body.rotation.x = damp(h.body.rotation.x, bodyRx, 16, dt); h.body.position.y = damp(h.body.position.y, 0.98 + bodyY, 16, dt);
  h.head.rotation.x = damp(h.head.rotation.x, headRx, 12, dt);
  h.scarf.forEach((g, i) => { g.rotation.x = Math.sin(t * 9 - i * 0.7) * 0.18 + (S.speed - 16) * 0.004 + 0.1; g.rotation.y = Math.sin(t * 7 - i) * 0.25 - P.vx * 0.02; });
  h.emblem.rotation.y += dt * 2;
  if (h.skinDef && h.skinDef.rainbow) { const c = new THREE.Color().setHSL((t * 0.25) % 1, 0.9, 0.55); skinMats.glow.color.copy(c); skinMats.glow.emissive.copy(c); skinMats.visor.color.copy(c); skinMats.trim.color.setHSL(((t * 0.25) + 0.5) % 1, 0.9, 0.5); skinMats.trim.emissive.copy(skinMats.trim.color); playerLight.color.copy(c); }
}

/* ------------------------------------------------------------------- update */
function aabbHit(o) {
  const hw = 0.42, hd = 0.35; const px0 = P.x - hw, px1 = P.x + hw, pz0 = P.z - hd, pz1 = P.z + hd, py0 = P.y + 0.04, py1 = P.y + P.h;
  const d = o.def, ox = LANES[o.lane], ow = d.w / 2 - 0.12, od = d.d / 2;
  return px1 > ox - ow && px0 < ox + ow && pz1 > o.z - od && pz0 < o.z + od && py1 > d.y0 && py0 < d.y0 + d.h;
}
function crash() {
  if (S.shield) { S.shield = false; S.fx.shield = 0; S.invuln = 1.4; Snd.shieldBreak(); S.shake = 0.7; burst(new THREE.Vector3(P.x, 1, P.z), 30, 0x6cb6ff, 9, 0.8, 4, 1.4); toast('SHIELD BROKEN'); updatePowerHUD(); return; }
  S.mode = 'dying'; S.deadT = 0; S.slow = 0.35; S.shake = 1.1; Snd.crash(); burst(new THREE.Vector3(P.x, 1, P.z - 0.3), 40, 0xffb829, 10, 0.9, 14, 1.4); burst(new THREE.Vector3(P.x, 1, P.z - 0.3), 20, 0xffffff, 6, 0.6, 10, 1);
  Object.keys(S.fx).forEach(k => S.fx[k] = 0); updatePowerHUD(); tether.visible = false; shieldBubble.visible = false;
}
function addScoreCoin() { S.coins++; save.prog.coins++; S.score += 10 * S.mult; }

function update(dt) {
  S.time += dt;
  const playing = S.mode === 'playing';
  const dying = S.mode === 'dying';
  const dtw = dying ? dt * S.slow : dt;

  if (playing) {
    // speed & difficulty
    S.base = 16 + 22 * (1 - Math.exp(-S.dist / 2600));
    let v = S.base; if (S.fx.speed > 0) v *= 1.45; if (S.fx.dash > 0) v *= 2.5;
    S.speed = damp(S.speed, v, 4, dt);
    S.mult = 1 + Math.min(4, Math.floor(S.dist / 700)) + (S.fx.speed > 0 ? 1 : 0);
    S.invuln = Math.max(0, S.invuln - dt);
    Object.keys(S.fx).forEach(k => { if (S.fx[k] > 0) { S.fx[k] -= dt; if (S.fx[k] <= 0) { S.fx[k] = 0; if (k === 'shield') S.shield = false; if (k === 'glide') { S.invuln = 1.2; Snd.whoosh(); } updatePowerHUD(); } } });
    if (S.fx.dash > 0 || S.fx.glide > 0) S.invuln = Math.max(S.invuln, 0.3);
    updatePowerHUD();

    // lateral
    const dx = P.targetX - P.x, step = Math.sign(dx) * Math.min(Math.abs(dx), 24 * dt); P.x += step; P.vx = step / Math.max(dt, 1e-4);
    // vertical
    const gliding = S.fx.glide > 0;
    if (gliding) { S.glideY = damp(S.glideY, 5.4, 6, dt); P.y = S.glideY; P.vy = 0; P.ground = false; P.slideT = 0; }
    else {
      if (S.glideY > 0.05) { S.glideY = 0; P.vy = 0; P.ground = false; }
      if (!P.ground) { P.vy -= GRAV * dt; P.y += P.vy * dt; if (P.y <= 0) { P.y = 0; P.vy = 0; P.ground = true; Snd.land(); burst(new THREE.Vector3(P.x, 0.1, P.z), 8, 0xaab4d0, 3.5, 0.4, 6, 0.8); if (P.slidePending) { P.slidePending = false; P.slideT = 0.75; S.slides++; save.prog.slides++; Snd.slide(); } } }
      if (P.slideT > 0) { P.slideT -= dt; }
    }
    P.h = P.slideT > 0 ? 0.8 : 1.8;

    // move forward
    const mv = S.speed * dt; P.z -= mv; S.dist += mv; S.score += mv * S.mult * 0.5;
    S.runPhase += dt * (9 + S.speed * 0.28);
    S.stepT -= dt; if (P.ground && P.slideT <= 0 && S.stepT <= 0) { S.stepT = 0.5 - S.speed * 0.006; Snd.step(); }
    Snd.intensity = clamp((S.speed - 16) / 24, 0, 1);

    // spawn
    while (S.nextRow > P.z - 150) { spawnRow(S.nextRow); }
    if (S.hornT > 0) { S.hornT = 0; Snd.horn(); }

    // obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i]; if (o.vz) o.z += o.vz * dt; o.mesh.position.z = o.z;
      if (o.z - o.def.d / 2 > P.z + 16) { obstacles.splice(i, 1); freeObstacle(o); continue; }
      if (S.invuln <= 0 && S.mode === 'playing' && aabbHit(o)) { crash(); if (S.mode !== 'playing') break; else { /* shield absorbed */ o.mesh.visible = true; } }
    }
    // coins
    const mag = S.fx.magnet > 0;
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i], m = c.m; m.rotation.y += dt * 5;
      if (m.position.z > P.z + 14) { coins.splice(i, 1); freeCoin(c); continue; }
      const ddx = P.x - m.position.x, ddy = (P.y + 0.9) - m.position.y, ddz = P.z - m.position.z, d2 = ddx * ddx + ddy * ddy + ddz * ddz;
      if (mag && d2 < 100 || c.fly) { c.fly = true; const k = Math.min(1, dt * 14); m.position.x += ddx * k; m.position.y += ddy * k; m.position.z += ddz * k; }
      if (d2 < 1.1 || (Math.abs(ddx) < 0.9 && Math.abs(ddz) < 0.9 && m.position.y > P.y - 0.3 && m.position.y < P.y + P.h + 0.3)) {
        coins.splice(i, 1); freeCoin(c); addScoreCoin(); Snd.coin(S.coins % 12); S.coinSnd = S.time;
        burst(m.position, 3, 0xffd24a, 3, 0.3, 2, 0.7);
      }
    }
    // pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i]; p.g.rotation.y += dt * 2.4; p.g.userData.ring.rotation.x += dt * 3; p.g.position.y = 1.3 + Math.sin(S.time * 3 + i) * 0.15;
      if (p.g.position.z > P.z + 14) { p.g.visible = false; pickups.splice(i, 1); continue; }
      if (Math.abs(p.g.position.x - P.x) < 1.2 && Math.abs(p.g.position.z - P.z) < 1.2 && p.g.position.y > P.y - 0.4 && p.g.position.y < P.y + P.h + 0.5) { p.g.visible = false; pickups.splice(i, 1); activate(p.k); }
    }
  } else if (S.mode === 'menu') {
    S.speed = damp(S.speed, S.view === 'select' ? 0 : 11, 3, dt); P.z -= S.speed * dt; S.runPhase += dt * (9 + S.speed * 0.28); P.x = 0; P.y = 0; P.ground = true; P.slideT = 0; P.vx = 0;
  } else if (dying) {
    S.deadT += dtw; S.slow = damp(S.slow, 0.8, 1.2, dt); S.speed = damp(S.speed, 0, 2.2, dtw); P.z -= S.speed * dtw; P.y = Math.max(0, Math.sin(Math.min(S.deadT * 4, Math.PI)) * 1.1);
    obstacles.forEach(o => { if (o.vz) { o.z += o.vz * dtw; o.mesh.position.z = o.z; } });
    if (S.deadT > 1.5) endRun();
  } else if (S.mode === 'over') { S.deadT += dt; }

  // world recycling
  segs.forEach(g => {
    if (g.position.z - P.z > SEG_LEN * 1.6) { let min = Infinity; segs.forEach(s => min = Math.min(min, s.position.z)); const idx = Math.round(-(min - SEG_LEN) / SEG_LEN); configureSeg(g, idx); g.position.z = min - SEG_LEN; }
  });
  // theme fog blend
  const cur = segs.reduce((a, g) => Math.abs(g.position.z - P.z) < Math.abs(a.position.z - P.z) ? g : a, segs[0]);
  const th = THEMES[cur.userData.theme]; fill.position.set(P.x + 6, 9, P.z + 12); fill.target.position.set(P.x, 1, P.z); const tc = new THREE.Color(th.fog);
  scene.fog.color.lerp(tc, 1 - Math.exp(-1.5 * dt)); scene.background.copy(scene.fog.color); hemi.intensity = damp(hemi.intensity, th.hemi * 1.3, 1.5, dt);
  scene.fog.near = damp(scene.fog.near, cur.userData.theme === 2 ? 18 : 40, 1.5, dt);

  // hero transform
  const hr = hero.root; hr.position.x = P.x; hr.position.z = P.z; if (S.mode !== 'dying') { hr.position.y = P.y; } else hr.position.y = P.y;
  if (S.mode === 'menu' && S.view === 'select') hr.rotation.y = damp(hr.rotation.y, 0.5, 3, dt); else if (S.mode === 'menu') hr.rotation.y = damp(hr.rotation.y, 0, 5, dt); else if (S.mode === 'playing') hr.rotation.y = 0;
  hr.visible = !(S.invuln > 0 && S.mode === 'playing' && S.fx.glide <= 0 && S.fx.dash <= 0 && Math.floor(S.time * 14) % 2 === 0 && S.invuln < 1.1 && S.shield === false && S.invuln !== 1.2 && false);
  animateHero(dtw);
  playerLight.position.set(P.x, P.y + 2.2, P.z - 1.5);
  sun.position.set(P.x - 14, 26, P.z + 14); sun.target.position.set(P.x, 0, P.z - 8); sun.target.updateMatrixWorld();
  shieldBubble.visible = S.shield && playing; shieldBubble.position.set(P.x, P.y + 0.95, P.z); shieldBubble.scale.setScalar(1 + Math.sin(S.time * 8) * 0.04);
  // tether
  if (S.mode === 'playing' && S.fx.glide > 0) {
    const a = new THREE.Vector3(P.x - 0.3, P.y + 1.8, P.z - 0.1), b = new THREE.Vector3(P.x + Math.sin(S.time * 2.5) * 1.2, P.y + 9, P.z - 9);
    const dir = b.clone().sub(a), len = dir.length(); tether.visible = true; tether.position.copy(a).addScaledVector(dir, 0.5); tether.scale.set(0.035, len, 0.035); tether.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  } else tether.visible = false;

  // particles
  parts.forEach(p => { if (p.life <= 0) return; p.life -= dt; if (p.life <= 0) { p.m.visible = false; return; } p.v.y -= p.grav * dt; p.m.position.addScaledVector(p.v, dt); p.m.material.opacity = clamp(p.life / p.max * 1.5, 0, 1); });
  // speed streaks
  const sk = clamp((S.speed - 18) / 22, 0, 1) * (playing ? 1 : 0) + (S.fx.dash > 0 ? 0.6 : 0);
  streaks.forEach(m => {
    if (m.userData.z === undefined || m.position.z > P.z + 6) { m.position.set(rand(-9, 9), rand(0.2, 6), P.z - rand(5, 60)); m.userData.z = 1; }
    m.scale.z = 2 + S.speed * 0.25; m.material.opacity = sk * 0.5; m.position.z += S.speed * dt * 0.35;
  });

  camUpdate(dt);
}
function camUpdate(dt) {
  let tx, ty, tz, lx, ly, lz, fov = 64 + clamp((S.speed - 16) / 24, 0, 1) * 12 + (S.fx.dash > 0 ? 10 : 0);
  if (S.mode === 'menu' && S.view === 'select') {
    S.menuAng += dt * 0.35; const a = S.menuAng; tx = P.x + Math.sin(a) * 0.5 - 1.6; ty = 1.5; tz = P.z - 4.4 - Math.cos(a) * 0.3; lx = P.x + 0.9; ly = 1.15; lz = P.z; fov = 38;
    if (innerWidth < innerHeight) { tx = P.x; ty = 1.5; tz = P.z - 6; lx = P.x; lz = P.z; ly = 1.0; fov = 42; }
  } else if (S.mode === 'menu') {
    S.menuAng += dt * 0.25; tx = P.x + Math.sin(S.menuAng) * 2.4; ty = 2.2; tz = P.z + 6.8; lx = P.x; ly = 1.2; lz = P.z - 6; fov = 60;
  } else if (S.mode === 'dying' || S.mode === 'over') {
    const k = Math.min(S.deadT / 2, 1); const a = k * 1.1; tx = P.x + Math.sin(a) * 6; ty = lerp(3.8, 2.2, k); tz = P.z + Math.cos(a) * 6; lx = P.x; ly = 1.0; lz = P.z; fov = lerp(64, 44, k);
  } else {
    const glideLift = S.fx.glide > 0 ? 2.2 : 0;
    tx = P.x * 0.62; ty = 4.5 + P.y * 0.28 + glideLift * 0.4; tz = P.z + 7.4 + clamp((S.speed - 16) * 0.05, 0, 1.2); lx = P.x * 0.35; ly = 1.5 + P.y * 0.5; lz = P.z - 13;
  }
  const k = 1 - Math.exp(-(S.mode === 'playing' ? 9 : 4) * dt);
  camera.position.x += (tx - camera.position.x) * k; camera.position.y += (ty - camera.position.y) * k; camera.position.z += (tz - camera.position.z) * (S.mode === 'playing' ? 1 : k);
  if (S.shake > 0) { S.shake = Math.max(0, S.shake - dt * 2.2); camera.position.x += rand(-1, 1) * S.shake * 0.25; camera.position.y += rand(-1, 1) * S.shake * 0.2; }
  S.camLook.x += (lx - S.camLook.x) * k; S.camLook.y += (ly - S.camLook.y) * k; S.camLook.z = lz;
  camera.lookAt(S.camLook); camera.rotation.z += (S.mode === 'playing' ? -P.vx * 0.0016 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 5, dt); camera.updateProjectionMatrix(); }
}

/* ---------------------------------------------------------------- UI / flow */
const screens = ['loading', 'menu', 'chars', 'missions', 'settings', 'daily', 'hud', 'pause', 'over'];
function show(...ids) { screens.forEach(s => $(s).classList.toggle('show', ids.includes(s))); }
function refreshMenu() { $('menuCoins').textContent = fmt(save.coins); $('menuBest').textContent = fmt(save.best); $('missionDot').classList.toggle('hide', !MISSIONS.some(m => missionReady(m))); }
function missionTarget(m) { const t = Math.min(save.tier[m.k], m.T.length - 1); return m.T[t]; }
function missionDone(m) { return save.tier[m.k] >= m.T.length; }
function missionReady(m) { return !missionDone(m) && save.prog[m.k] >= m.T[save.tier[m.k]]; }
function renderMissions() {
  $('missionList').innerHTML = MISSIONS.map(m => {
    if (missionDone(m)) return `<div class="mission"><div class="mt"><span>${m.txt(m.T[m.T.length - 1])}</span><span>✔ MAX</span></div></div>`;
    const tier = save.tier[m.k], tg = m.T[tier], p = Math.min(save.prog[m.k], tg), rd = missionReady(m);
    return `<div class="mission"><div class="mt"><span>${m.txt(tg)}</span><span>${fmt(p)}/${fmt(tg)}</span></div><div class="mbar"><i style="width:${p / tg * 100}%"></i></div>${rd ? `<button class="btn primary" data-claim="${m.k}">CLAIM 🪙 ${m.R[tier]}</button>` : `<small style="opacity:.6">Reward: 🪙 ${m.R[tier]}</small>`}</div>`;
  }).join('');
  document.querySelectorAll('[data-claim]').forEach(b => b.onclick = () => { const m = MISSIONS.find(x => x.k === b.dataset.claim); if (!missionReady(m)) return; save.coins += m.R[save.tier[m.k]]; save.tier[m.k]++; persist(); Snd.buy(); renderMissions(); refreshMenu(); });
}
function renderSkins() {
  $('shopCoins').textContent = fmt(save.coins);
  $('skinList').innerHTML = SKINS.map(s => {
    const owned = save.owned.includes(s.id), sel = save.skin === s.id;
    const sw = `background:linear-gradient(135deg,#${s.suit.toString(16).padStart(6, '0')} 40%,#${s.accent.toString(16).padStart(6, '0')} 40% 70%,#${s.trim.toString(16).padStart(6, '0')} 70%)`;
    return `<div class="skin ${sel ? 'sel' : ''}" data-skin="${s.id}"><div class="swatch" style="${sw}"></div><div><div class="nm">${s.name}</div><div class="ds">${s.desc}</div></div>
      <div class="act">${sel ? '<b style="color:var(--cy)">EQUIPPED</b>' : owned ? '<button class="btn small">EQUIP</button>' : `<button class="btn small primary" ${save.coins < s.price ? 'disabled' : ''}>🪙 ${fmt(s.price)}</button>`}</div></div>`;
  }).join('');
  document.querySelectorAll('.skin').forEach(el => el.onclick = () => {
    const s = SKINS.find(k => k.id === el.dataset.skin); Snd.init();
    if (save.owned.includes(s.id)) { save.skin = s.id; applySkin(s.id); Snd.click(); }
    else if (save.coins >= s.price) { save.coins -= s.price; save.owned.push(s.id); save.skin = s.id; applySkin(s.id); Snd.buy(); }
    else { applySkin(s.id); }                                // preview only
    persist(); renderSkins(); if (!save.owned.includes(s.id)) { /* preview */ }
    if (!save.owned.includes(s.id)) applySkin(s.id); else applySkin(save.skin);
  });
}
function openMenu(view) {
  S.mode = 'menu'; S.view = view || 'main'; refreshMenu(); applySkin(save.skin);
  show(view === 'select' ? 'chars' : view === 'missions' ? 'missions' : view === 'settings' ? 'settings' : 'menu');
  if (view === 'select') renderSkins(); if (view === 'missions') renderMissions();
}
function startGame() {
  Snd.init(); Snd.click(); resetRun(); S.mode = 'playing'; show('hud'); applySkin(save.skin);
  $('touchPad').classList.toggle('hide', !save.settings.touch);
  camera.position.set(0, 4.1, P.z + 7.4); S.camLook.set(0, 1.5, -13);
  $('hudCoins').textContent = '0'; hudTick(true);
}
function pauseGame() { if (S.mode !== 'playing') return; S.mode = 'paused'; show('hud', 'pause'); }
function resumeGame() { if (S.mode !== 'paused') return; S.mode = 'playing'; show('hud'); }
function endRun() {
  S.mode = 'over'; S.deadT = 0;
  const score = Math.floor(S.score); save.coins += S.coins; save.prog.dist += Math.floor(S.dist); save.prog.single = Math.max(save.prog.single, score);
  S.newBest = score > save.best; if (S.newBest) save.best = score; persist();
  $('goScore').textContent = fmt(score); $('goDist').textContent = fmt(S.dist); $('goCoins').textContent = fmt(S.coins); $('goBest').textContent = fmt(save.best);
  $('goNew').classList.toggle('hide', !S.newBest);
  const ready = MISSIONS.filter(missionReady).length; $('goMissions').textContent = ready ? `🎯 ${ready} mission reward${ready > 1 ? 's' : ''} ready to claim in MISSIONS!` : '';
  show('over');
}
let hudAcc = 0;
function hudTick(force) {
  hudAcc += 1; if (!force && hudAcc % 3) return;
  $('hudScore').textContent = fmt(S.score); $('hudDist').textContent = fmt(S.dist); $('hudCoins').textContent = fmt(S.coins); $('hudMult').textContent = 'x' + S.mult;
}
// buttons
const on = (id, fn) => $(id).addEventListener('click', e => { Snd.init(); Snd.click(); fn(e); });
on('btnPlay', startGame);
on('btnChars', () => openMenu('select')); on('btnMissions', () => openMenu('missions')); on('btnSettings', () => openMenu('settings'));
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { Snd.init(); Snd.click(); applySkin(save.skin); openMenu('main'); }));
on('btnPause', pauseGame); on('btnResume', resumeGame);
on('btnPauseRestart', startGame); on('btnPauseMenu', () => openMenu('main'));
on('btnRestart', startGame); on('btnOverMenu', () => openMenu('main'));
$('setQuality').addEventListener('change', e => { save.settings.quality = e.target.value; persist(); applyQuality(); });
$('setSfx').addEventListener('change', e => { save.settings.sfx = e.target.checked; persist(); Snd.init(); Snd.applySettings(); Snd.click(); });
$('setMusic').addEventListener('change', e => { save.settings.music = e.target.checked; persist(); Snd.init(); Snd.applySettings(); });
$('setTouch').addEventListener('change', e => { save.settings.touch = e.target.checked; persist(); });
on('btnReset', () => { if (confirm('Erase all progress?')) { save = defaults(); persist(); syncSettingsUI(); applySkin('pulse'); applyQuality(); refreshMenu(); } });
function syncSettingsUI() { $('setQuality').value = save.settings.quality; $('setSfx').checked = save.settings.sfx; $('setMusic').checked = save.settings.music; $('setTouch').checked = save.settings.touch; }

// daily reward
function today() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function yesterday() { const d = new Date(Date.now() - 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
const DAILY = [50, 75, 100, 150, 200, 300, 500];
function maybeDaily() {
  if (save.lastDaily === today()) return false;
  const streak = save.lastDaily === yesterday() ? save.streak % 7 : 0; const day = streak;
  $('dailyTxt').textContent = `Day ${day + 1} streak reward: 🪙 ${DAILY[day]}`;
  $('dailyDays').innerHTML = DAILY.map((c, i) => `<div class="${i === day ? 'now' : i < day ? 'done' : ''}">D${i + 1}<br>${c}</div>`).join('');
  $('btnClaimDaily').onclick = () => { save.coins += DAILY[day]; save.streak = day + 1; save.lastDaily = today(); persist(); Snd.init(); Snd.buy(); openMenu('main'); };
  show('daily'); return true;
}

/* --------------------------------------------------------------------- loop */
let last = performance.now(), fpsAcc = 0, fpsN = 0;
let ready = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (!ready) return;
  let dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (window.__manual) return;
  if (S.mode === 'paused') { renderer.render(scene, camera); return; }
  update(dt);
  if (S.mode === 'playing' || S.mode === 'dying') hudTick();
  renderer.render(scene, camera);
}

/* --------------------------------------------------------------------- boot */
function boot() {
  const bar = $('loadBar'), txt = $('loadTxt'); const steps = [
    ['Laying track…', () => { for (let i = 0; i < SEG_COUNT; i++) segs.push(makeSegment(i)); }],
    ['Building trains…', () => { Object.keys(OB).forEach(t => { for (let i = 0; i < (t === 'train' || t === 'mover' ? 4 : 5); i++) { const o = makeObstacle(t); pools[t].push(o); } }); }],
    ['Lighting the city…', () => { syncSettingsUI(); applyQuality(); onResize(); applySkin(save.skin); resetRun(); S.mode = 'menu'; S.view = 'main'; camera.position.set(2, 2.2, 6.8); S.camLook.set(0, 1.2, -6); }],
    ['Ready!', () => { ready = true; }]
  ];
  let i = 0; (function next() {
    if (i >= steps.length) { setTimeout(() => { refreshMenu(); if (!maybeDaily()) openMenu('main'); }, 250); return; }
    txt.textContent = steps[i][0]; bar.style.width = ((i + 1) / steps.length * 100) + '%'; setTimeout(() => { steps[i][1](); i++; next(); }, 120);
  })();
  requestAnimationFrame(frame);
}
window.__game = { S, P, save, obstacles, coins, pickups, startGame, steer, jump, slide, activate, aabbHit, spawn: spawnObstacleIn, crash, spawnCoin, coinLine, update, hudTick };
boot();
})();

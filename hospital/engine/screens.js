// 병실 모니터와 인공호흡기 화면, 간호사실 중앙 감시 화면
import { THREE } from './render.js'
const F = '600 %px "Consolas","Menlo","Roboto Mono",monospace', f = (n) => F.replace('%', n)
const HR = { 301: 64, 302: 58, 303: 71, 304: 77, 305: 52, 306: 92, 307: 88 }
const vert = 'varying vec2 u; varying float D; uniform float uDecay; void main() { u = uv; vec4 p = modelViewMatrix * vec4(position, 1.); D = -p.z; gl_Position = projectionMatrix * p; if (uDecay > .66) gl_Position = vec4(0., 0., -9., 1.); }'
// st: 1 살아 있음, 2 기계만 움직임, 0 멈춤
const frag = /* glsl */`varying vec2 u; varying float D; uniform sampler2D map; uniform float uTime, st, hr, vent, seed;
float g(float x, float c, float w) { x = (x - c) / w; return exp(-x * x); }
float ecg(float t) { float p = fract(t); return g(p, .2, .028) * .14 - g(p, .285, .011) * .16 + g(p, .31, .013) - g(p, .338, .014) * .28 + g(p, .53, .05) * .24; }
float pul(float t) { float p = fract(t); return smoothstep(0., .14, p) * exp(-p * 3.2) * 1.5 + g(p, .42, .06) * .16; }
float air(float t) { float p = fract(t); return p < .36 ? 1. - exp(-p * 9.) : exp(-(p - .36) * 11.) * .96; }
float ln(float y, float v, float sl, float w) { return smoothstep(w, w * .25, abs(y - v) / sqrt(1. + sl * sl)); }
void main() {
  vec3 c = texture2D(map, u).rgb * (st > .5 ? 1.5 : .8); float W = vent > .5 ? 1. : .7, s = u.x / W, h = fract(uTime / 5. + seed), age = fract(h - s), t = uTime - age * 5. + seed * 40., k = smoothstep(1., .55, age) * step(age, .955) * step(s, 1.), px = max(.006, D * .0045), e = .004;
  if (vent > .5) { float a = st > .5 ? air(t / 3.6) : 0., b = st > .5 ? air((t + e) / 3.6) : 0.; c += vec3(1., .82, .2) * ln(u.y, .2 + a * .4, 0., px * 2.) * k * 1.3 + vec3(1., .82, .2) * step(.2, u.y) * step(u.y, .2 + a * .4) * k * .12; }
  else {
    float r = hr / 60., on = step(.5, st) * step(st, 1.5), a = ecg(t * r) * on, b = (ecg((t + .012) * r) * on - a) / .012 * .24 * .2; c += vec3(.15, 1., .42) * ln(u.y, .7 + a * .2, b * 5., px * 1.25) * k * 1.7;
    a = pul(t * r + .2) * on; c += vec3(.2, .8, 1.) * ln(u.y, .42 + a * .13, 0., px * 1.5) * k * 1.2; a = st > .5 ? air(t / 3.6) : 0.; c += vec3(1., .82, .2) * ln(u.y, .14 + a * .13, 0., px * 1.5) * k * 1.1;
  }
  c += vec3(.0008, .003, .0034); c *= .93 + .07 * sin(u.y * 460.); vec2 q = abs(u - .5) * 2.; c *= 1. - .35 * pow(max(q.x, q.y), 6.); gl_FragColor = vec4(c * 1.15, 1.);
}`
function face(id, st, vent) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 184; const x = c.getContext('2d'); x.fillStyle = '#010608'; x.fillRect(0, 0, 256, 184); const T = (s, px, py, n, col, al = 'left') => { x.font = f(n); x.textAlign = al; x.fillStyle = col; x.fillText(s, px, py) }
  if (vent) { x.strokeStyle = '#0d2226'; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(0, i * 30); x.lineTo(256, i * 30); x.stroke() } T('PAW', 8, 24, 17, '#9a7f22'); T(st ? '24' : '--', 120, 28, 26, '#e8c23a', 'right'); T('RR', 150, 24, 17, '#9a7f22'); T(st ? '16' : '--', 246, 28, 26, '#e8c23a', 'right'); if (!st) T('STANDBY', 128, 112, 30, '#7c3a26', 'center') } else {
    x.strokeStyle = '#0b1c20'; for (let i = 1; i < 9; i++) { x.beginPath(); x.moveTo(i * 20, 22); x.lineTo(i * 20, 184); x.stroke() } for (let i = 1; i < 9; i++) { x.beginPath(); x.moveTo(0, 22 + i * 20); x.lineTo(180, 22 + i * 20); x.stroke() }
    T(String(id), 6, 16, 16, '#7d8c8e'); const a = st === 1; T('HR', 186, 34, 13, '#1f8a48'); T(a ? HR[id] : '0', 250, 68, 40, a ? '#37ff86' : '#ff4a36', 'right'); T('SpO2', 186, 90, 13, '#267f94'); T(a ? '96' : '--', 250, 120, 34, '#4fd6f2', 'right'); T('RR', 186, 142, 13, '#9a7f22'); T(st ? '16' : '--', 250, 172, 34, '#f0c83c', 'right'); if (!a) { x.fillStyle = '#b3241a'; x.fillRect(60, 2, 112, 18); T('ASYSTOLE', 116, 16, 15, '#ffe9e2', 'center') }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
export class Screens {
  constructor(g) {
    this.g = g; this.s = []; this.tx = {}; const W = g.W, H = W.M.H, wards = { 301: 7.2, 302: 14.4, 303: 21.6, 304: 28.8, 305: 36, 306: 43.2 }; this.geo = [new THREE.PlaneGeometry(0.253, 0.183), new THREE.PlaneGeometry(0.203, 0.133)]
    for (const m of W.M.screens ?? []) this.add(m)
    const c = (this.cc = document.createElement('canvas')); c.width = 384; c.height = 288; this.ct = new THREE.CanvasTexture(c); this.ct.colorSpace = THREE.SRGBColorSpace; this.ct.anisotropy = 4
    const q = new THREE.Mesh(new THREE.PlaneGeometry(0.304, 0.234), new THREE.MeshBasicMaterial({ map: this.ct, color: new THREE.Color(1.7, 1.7, 1.7), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); q.position.set(19.6, 3 * H + 0.755 + 0.215, 3.55 + 0.1565); q.layers.set(1); W.L[3].G.add(q); this.cq = q; this.n = 0
  }
  add({ kind, l, x, y, z, rot, id }) {
    const v = kind === 'vent', u = this.g.R.u, m = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, uTime: u.uTime, uDecay: u.uDecay, st: { value: 1 }, hr: { value: HR[id] }, vent: { value: v ? 1 : 0 }, seed: { value: (id * 0.37) % 1 } }, vertexShader: vert, fragmentShader: frag, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), q = new THREE.Mesh(this.geo[v ? 1 : 0], m), a = rot * Math.PI / 180, [ox, oy, oz] = v ? [-0.05, 1.14, 0.1846] : [-0.02, 0.015, 0.0562]
    q.position.set(x + Math.cos(a) * ox + Math.sin(a) * oz, l * this.g.W.M.H + y + oy, z - Math.sin(a) * ox + Math.cos(a) * oz); q.rotation.y = a; q.layers.set(1); this.g.W.L[l].G.add(q); this.s.push({ q, m, id, v, st: -1, l })
  }
  /** 병상의 상태. 307은 처음부터 기계만 움직인다 */
  state(id, l) {
    const g = this.g, past = g.past, on = !!g.K.on[id]; if (id === 306 && l === 3 && (g.night === 7 || (g.night === 6 && g.beat > 0 && !g.isDay))) return 0; if (past && past !== true) return String(past) === String(id) || (past === 'surgery' && id === 306) ? 1 : 0
    if (g.chap?.end) return 0; if (g.isDay) return id === 307 ? (!g.night ? 1 : g.night > 4 ? 2 : 3) : on ? 1 : 0; if (id === 307) return g.ventOff ? 0 : 2; if (g.night >= 6) return on ? 1 : 0; return g.A.vents[id]?.on ? 1 : 0
  }
  tick(dt) {
    const g = this.g, lv = g.P.level(); if (Math.abs(lv - 3) > 1) return; for (const s of this.s) { if (s.l !== lv) continue; const st = this.state(s.id, s.l); if (st !== s.st) { s.st = st; s.m.uniforms.st.value = st; s.m.uniforms.map.value = this.tx[`${s.id}${st}${s.v}`] ??= face(s.id, st, s.v) } }
    this.n -= dt; if (this.n > 0 || lv !== 3) return; this.n = 0.12; const p = g.P.p, d = Math.hypot(p.x - 19.6, p.z - 3.6); if (d > 9) return; this.central()
  }
  central() {
    const g = this.g, x = this.cc.getContext('2d'), t = g.t, bad = g.decay > 0.66, bl = Math.floor(t * 1.7) % 2, T = (s, px, py, n, col, al = 'left') => { x.font = f(n); x.textAlign = al; x.fillStyle = col; x.fillText(s, px, py) }; x.globalAlpha = 1; x.fillStyle = '#020807'; x.fillRect(0, 0, 384, 288)
    if (bad) { x.globalAlpha = 0.7 + 0.3 * Math.sin(t * 31) * Math.sin(t * 7); if (bl || !g.flags.alarm) T('7', 192, 178, 170, g.flags.alarm ? '#ff5a3c' : '#4fbf7a', 'center'); T('03:17', 192, 252, 40, '#3f9a66', 'center'); x.globalAlpha = 0.5; x.fillStyle = '#0e2a1c'; for (let i = 0; i < 6; i++) x.fillRect(0, ((t * 37 + i * 61) % 288) | 0, 384, 2) } else {
      T('3F CENTRAL', 8, 22, 18, '#7d9c8e'); T(g.isDay ? '14:10' : '03:17', 376, 22, 18, '#d8b24a', 'right'); [301, 302, 303, 304, 305, 306, 307].forEach((id, i) => { const y = 42 + i * 34, st = this.state(id, 2), a = st === 1, col = a ? '#3dff8c' : st ? '#ffcf45' : '#6d3a30'; T(id, 8, y + 20, 17, '#8fa39a'); T(a ? HR[id] : st === 3 ? '전극 확인' : '0', 376, y + 21, st === 3 ? 13 : 22, a ? '#3dff8c' : st === 3 ? '#b09a4a' : bl || st !== 2 ? '#ff5a3c' : '#40140e', 'right'); x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); const h = (t * 46 + i * 33) % 262; for (let k = 0; k <= 262; k += 2) { if (Math.abs(k - h) < 6) { x.moveTo(56 + k + 2, y + 16); continue } const q = ((k + (k > h ? 60 : 0)) * HR[id] / 60 / 46) % 1, v = a ? Math.exp(-(((q - 0.3) / 0.025) ** 2)) * 15 + Math.exp(-(((q - 0.55) / 0.06) ** 2)) * 4 : 0; k ? x.lineTo(56 + k, y + 16 - v) : x.moveTo(56 + k, y + 16 - v) } x.stroke() })
    }
    x.globalAlpha = 0.16; x.fillStyle = '#000'; for (let y = 0; y < 288; y += 3) x.fillRect(0, y, 384, 1); x.globalAlpha = 1; this.ct.needsUpdate = true
  }
}

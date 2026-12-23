import * as rules from './rules.js'
import { run } from '../shared/app.js'
import { THREE, RoundedBoxGeometry, V, rng, canvas, clamp, ease, lerp, hex } from '../shared/stage.js'
import './style.css'
const { W, DX, N, STEP, SAMPLE, ARMS, FUEL, ground, drive, fly, encode, RULES } = rules, COLORS = { 1: 0xff4a3d, 2: 0x2f8dff }, Z = 1.5
const themes = {
  dusk: { name: '노을 사막', swatch: 'radial-gradient(circle at 60% 55%,#fff0b0 12%,#0000 13%),linear-gradient(#5a2a8a,#ff7a4a 60%,#7a2a1a 61%)', ui: '#1d0c22', sky: [0x3a1a6a, 0xff8a58, 0x7a2a3a], glint: 0xffe6b0, key: 3, keyColor: 0xffc890, sun: 0xffd890, bokeh: [0xffc080, 0xff8a60],
    env: { sky: 0x8a4a5a, lamp: 0xffe8c0, back: 0xff9a50, left: 0xff6a7a, right: 0xffc070, floor: 0x9a5a3a }, water: 0x5a2048, top: 0xffc56a, soil: ['#f2a04e', '#b3482e', '#5a1c30'], edge: 0xfff0b0, hill: [0xc2503e, 0x8a3048, 0x5a2050] },
  ice: { name: '오로라 빙하', swatch: 'linear-gradient(100deg,#0000 15%,#2dff9a99 35%,#0000 50%,#8a4dffaa 68%,#0000 85%),linear-gradient(#06243c,#a8e8f6)', ui: '#04182a', sky: [0x02101f, 0x0d4a66, 0x062438], stars: true, aurora: true, glint: 0xe0fff8, key: 2.4, bokeh: [0x7dffc8, 0x9b8bff],
    env: { sky: 0x0a2c44, lamp: 0xe0fff6, back: 0x3dffab, left: 0x9b5cff, right: 0x37d6ff, floor: 0x8ad0e0 }, water: 0x0a4a68, top: 0xf4ffff, soil: ['#d8f8ff', '#5ab6dc', '#174a86'], edge: 0xffffff, hill: [0x2a7a9a, 0x1a5478, 0x103a5a], ice: true },
  neon: { name: '네온 시티', swatch: 'repeating-linear-gradient(90deg,#19e6ff55 0 3px,#0000 3px 11px),linear-gradient(#0a0418,#7a1a8a)', ui: '#0a0418', sky: [0x05020f, 0x5a1470, 0x0a0420], stars: true, glint: 0xffc4f4, key: 1.9, city: true, bokeh: [0xff2fd0, 0x19e6ff, 0xfff36b],
    env: { sky: 0x1a0a34, lamp: 0xffb0f0, back: 0x19e6ff, left: 0xff2fd0, right: 0x7a4dff, floor: 0x3a2a78 }, water: 0x1a0a44, top: 0x3a2a8a, soil: ['#3a2a9a', '#1c1258', '#0a0628'], edge: 0x19e6ff, hill: [0x2a1a6a, 0x1c1050, 0x120a38], glow: true },
}
const X = (x) => x - W / 2

class View {
  constructor(api) {
    this.api = api; this.mode = 'idle'; this.a = { ang: { 1: 0.8, 2: Math.PI - 0.8 }, p: 55, w: 0, m: 0 }; this.peer = null; this.trails = []
    const { stage, $ } = api, el = stage.renderer.domElement
    $('fire').onclick = () => this.fire()
    $('arms').innerHTML = ARMS.map((q, i) => `<button data-w="${i}">${q.name}<small></small></button>`).join('')
    $('arms').onclick = (e) => { const b = e.target.closest('button'); if (b) { this.a.w = +b.dataset.w; this.sync() } }
    for (const [id, s] of [['goL', -1], ['goR', 1]]) { let t; const step = () => { if (this.mode === 'me') { this.step(s) } }, stop = () => clearInterval(t); $(id).onpointerdown = () => { step(); clearInterval(t); t = setInterval(step, 70) }; $(id).onpointerup = $(id).onpointerleave = $(id).onpointercancel = stop; $(id).onclick = (e) => { if (!e.detail) step() } }
    // 탱크에서 바깥으로 끌면 그 방향과 거리로 각도와 세기를 정한다
    let id = null
    const drag = (e) => { const g = stage.ground(e, 0, 'z'); if (!g) return; const p = this.muzzle(), dx = g.x - p.x, dy = g.y - p.y, d = Math.hypot(dx, dy); if (d < 0.25) return; this.a.ang[this.st.turn] = clamp(Math.atan2(dy, dx) < -Math.PI / 2 ? Math.PI : Math.atan2(dy, dx), 0, Math.PI); this.a.p = Math.round(clamp(d / 5.2, 0.05, 1) * 100); this.sync() }
    el.addEventListener('pointerdown', (e) => { if (this.mode !== 'me' || id !== null) return; id = e.pointerId; el.setPointerCapture(id); drag(e) })
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id && this.mode === 'me') drag(e) }); el.addEventListener('pointerup', () => { id = null }); el.addEventListener('pointercancel', () => { id = null })
    addEventListener('keydown', (e) => {
      if (this.mode !== 'me') return
      const s = e.shiftKey ? 5 : 1, c = this.st.turn
      if (e.key === 'ArrowLeft') this.a.ang[c] = clamp(this.a.ang[c] + (s * Math.PI) / 180, 0, Math.PI); else if (e.key === 'ArrowRight') this.a.ang[c] = clamp(this.a.ang[c] - (s * Math.PI) / 180, 0, Math.PI)
      else if (e.key === 'ArrowUp') this.a.p = Math.min(100, this.a.p + s); else if (e.key === 'ArrowDown') this.a.p = Math.max(5, this.a.p - s)
      else if (/^[aAㅁ]$/.test(e.key)) this.step(-1); else if (/^[dDㅇ]$/.test(e.key)) this.step(1); else if (/^[123]$/.test(e.key)) this.a.w = +e.key - 1
      else if (e.key === ' ' && !e.repeat && e.target.tagName !== 'BUTTON') this.fire(); else return
      e.preventDefault(); if (this.mode === 'me') this.sync()
    })
  }
  inset(narrow) { return narrow ? { left: 0, right: 0, top: 210, bottom: 216 } : { left: 0, right: 0, top: innerHeight < 480 ? 60 : 96, bottom: innerHeight < 480 ? 104 : 150 } }
  step(s) { this.a.m = clamp(this.a.m + s, -FUEL, FUEL); this.api.sfx.tick(0.4); this.sync() }
  at() { const st = this.st, t = st.tanks[st.turn]; return this.mode === 'me' ? drive(st.h, t.x, this.a.m, st.tanks[3 - st.turn].x) : t.x }
  muzzle() { const x = this.at(); return V(X(x), ground(this.st.h, x) + 0.45, 0) }
  fire() { if (this.mode !== 'me') return; const { p, w, m } = this.a; this.api.play(encode(this.a.ang[this.st.turn], p, this.st.ammo[this.st.turn][w] ? w : 0, m)) }
  live(d) { if (d.length === 4 && this.mode === 'peer') this.peer = { ang: d[0], p: d[1], x: clamp(d[2], 0, W) } }
  sync() {
    const { $ } = this.api, st = this.st, c = st.turn, A = this.a; if (this.mode !== 'me') return
    if (!st.ammo[c][A.w]) A.w = 0
    for (const b of $('arms').children) { const i = +b.dataset.w, n = st.ammo[c][i]; b.disabled = !n; b.classList.toggle('sel', i === A.w); b.querySelector('small').textContent = ARMS[i].ammo ? `${n}발` : '무제한' }
    const deg = Math.round((A.ang[c] * 180) / Math.PI); $('meter').innerHTML = `각도 <b>${deg > 90 ? 180 - deg : deg}°</b> 세기 <b>${A.p}</b>`
    this.api.live([A.ang[c], A.p, this.at(), A.w]); this.map()
  }
  build(T) {
    const { stage } = this.api, D = stage.deco; this.T = T
    stage.shadow(13, V(0, 2, 0), V(-0.45, 1, 0.8)); stage.bokeh(T.bokeh, { n: 60, r0: 22, r1: 40, y1: 16, size: 1.2 })
    stage.mirror(new THREE.PlaneGeometry(140, 70), 0, new THREE.MeshPhysicalMaterial({ color: T.water, roughness: 0.1, clearcoat: 1, opacity: 0.5 }))
    stage.glints(240, (r) => [(r() - 0.5) * 34, 0.03, 1.5 + r() * 8], T.glint, 0.45)
    if (T.sun) { const a = stage.sprite(stage.haze, T.sun, 1), b = stage.sprite(stage.soft, 0xfff4d0, 1); a.scale.setScalar(44); b.scale.setScalar(11); a.position.set(7, 9, -58); b.position.copy(a.position); D.add(a, b) }
    // 뒤쪽 산이나 도시
    ;[[-14, 5, 0], [-22, 8, 1], [-32, 11, 2]].forEach(([z, hh, k]) => {
      const r = rng(k * 7 + 3); r()
      if (T.city) { for (let i = 0; i < 26; i++) { const w = 1.2 + r() * 1.8, h = hh * (0.35 + r() * 0.9), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1), new THREE.MeshBasicMaterial({ fog: false, map: canvas(64, 128, (g, a, b) => { g.fillStyle = hex(T.hill[k]); g.fillRect(0, 0, a, b); for (let y = 6; y < b - 4; y += 9) for (let x = 6; x < a - 6; x += 10) if (r() < 0.45) { g.fillStyle = ['#ff2fd0', '#19e6ff', '#fff36b', '#8a5bff'][Math.floor(r() * 4)]; g.globalAlpha = 0.3 + r() * 0.7; g.fillRect(x, y, 5, 4); g.globalAlpha = 1 } }) })); m.position.set((i - 13) * 2.7 + r(), h / 2 - 0.1, z); D.add(m) } return }
      const s = new THREE.Shape(); s.moveTo(-60, -1); for (let x = -60; x <= 60; x += T.ice ? 3 : 2) s.lineTo(x, hh * (T.ice ? 0.25 + r() * 0.75 : 0.45 + 0.3 * Math.sin(x * 0.16 + k * 2) + r() * 0.12)); s.lineTo(60, -1); const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: T.hill[k], fog: false })); m.position.z = z; D.add(m)
    })
    if (T.aurora) { const time = { value: 0 }; stage.anim.push((t) => { time.value = t }); for (const [z, y, a, b] of [[-50, 17, 0x2dff9a, 0x8a4dff], [-56, 23, 0x29d8ff, 0xd04dff]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(130, 24, 120, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2, uniforms: { time, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) } }, vertexShader: 'uniform float time; varying vec2 u; void main(){ u=uv; vec3 p=position; p.z+=sin(p.x*.13+time*.25)*5.; p.y+=sin(p.x*.09-time*.2)*2.4; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }', fragmentShader: 'uniform float time; uniform vec3 a,b; varying vec2 u; void main(){ float x=u.x*110.; float ray=.55+.25*sin(x*1.7+time*.9)+.2*sin(x*3.9-time*1.3); float band=.5+.5*sin(x*.11+time*.17); float v=smoothstep(0.,.16,u.y)*pow(1.-u.y,1.5); gl_FragColor=vec4(mix(a,b,smoothstep(.15,.85,u.y))*v*ray*(.35+band),1.); }' })); m.position.set(0, y, z); D.add(m) } }
    // 지형: 앞면, 윗면, 빛나는 모서리
    const cols = N, idx = (rows) => { const o = []; for (let r = 0; r < rows - 1; r++) for (let i = 0; i < cols - 1; i++) { const a = r * cols + i, b = a + 1, c = a + cols, d = c + 1; o.push(a, c, b, b, c, d) } return o }, mk = (rows, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cols * rows * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cols * rows * 2), 2)); g.setIndex(idx(rows)); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; D.add(m); return m }
    const soil = canvas(1024, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); T.soil.forEach((c, i) => q.addColorStop(i / 2, c)); g.fillStyle = q; g.fillRect(0, 0, w, h); const r = rng(15); for (let i = 0; i < 26; i++) { const y = r() * h; g.strokeStyle = `rgba(255,255,255,${0.03 + r() * 0.1})`; g.lineWidth = 2 + r() * 8; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.0123 * (1 + (i % 3)) + i) * 9); g.stroke() } for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.5})`; const x = r() * w, y = r() * h, s = 1 + r() * (T.ice || T.glow ? 5 : 3); g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.fill() } }); soil.wrapS = THREE.RepeatWrapping
    this.front = mk(2, new THREE.MeshPhysicalMaterial({ map: soil, side: 2, roughness: T.ice || T.glow ? 0.12 : 0.5, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0xffffff, emissiveMap: soil, emissiveIntensity: T.glow ? 0.5 : 0.28 }))
    this.topm = mk(4, new THREE.MeshPhysicalMaterial({ color: T.top, side: 2, roughness: T.ice || T.glow ? 0.12 : 0.55, clearcoat: 0.8, clearcoatRoughness: 0.15, emissive: T.top, emissiveIntensity: 0.12 }))
    this.edge = mk(2, new THREE.MeshBasicMaterial({ color: T.edge, side: 2, toneMapped: false }))
    // 탱크
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x1a2030, roughness: 0.35, clearcoat: 1 }), chrome = new THREE.MeshPhysicalMaterial({ color: 0xe8f0f8, metalness: 1, roughness: 0.12, envMapIntensity: 1.6 }); this.tanks = {}
    for (const c of [1, 2]) {
      const g = new THREE.Group(), body = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color: COLORS[c], roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.3, emissive: COLORS[c], emissiveIntensity: T.glow ? 0.35 : 0.08 })
      for (const z of [-0.27, 0.27]) { const tr = new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.26, 0.2, 5, 0.12), dark); tr.position.set(0, 0.14, z); tr.castShadow = true; body.add(tr); for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 20).rotateX(Math.PI / 2), chrome); w.position.set(-0.33 + i * 0.22, 0.14, z + Math.sign(z) * 0.105); body.add(w) } }
      const hull = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.24, 0.5, 5, 0.09), paint), dome = new THREE.Mesh(new THREE.SphereGeometry(0.25, 28, 18, 0, 6.3, 0, Math.PI / 2), paint), band = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 10, 40).rotateX(Math.PI / 2), chrome), lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff6c0, toneMapped: false })); hull.position.y = 0.33; dome.position.y = band.position.y = 0.44; lamp.position.set(0, 0.72, 0); hull.castShadow = dome.castShadow = true
      const gun = new THREE.Group(), tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.62, 20).rotateZ(-Math.PI / 2).translate(0.42, 0, 0), chrome), tip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 20).rotateZ(-Math.PI / 2).translate(0.74, 0, 0), paint); tube.castShadow = true; gun.add(tube, tip); gun.position.y = 0.47
      const halo = stage.sprite(stage.haze, COLORS[c], 0.45); halo.scale.setScalar(2.6); halo.position.y = 0.35; body.add(hull, dome, band, lamp); g.add(halo, body, gun); g.scale.setScalar(1.15); D.add(g); this.tanks[c] = { g, body, gun, halo }; stage.sparkle.push({ m: g, r: 0.3, y: 0.55, s: 1.1 })
      const bar = new THREE.Group(), bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x05070f, opacity: 0.75, transparent: true, depthTest: false })), fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x5dff8a, toneMapped: false, depthTest: false })); bg.scale.set(1.36, 0.17, 1); fg.renderOrder = 9; bg.renderOrder = 8; fg.center.set(0, 0.5); bg.layers.set(1); fg.layers.set(1); bar.add(bg, fg); D.add(bar); this.tanks[c].bar = bar; this.tanks[c].fg = fg
    }
    const sg = new THREE.SphereGeometry(0.13, 20, 14); this.shells = [0, 1, 2].map(() => { const m = new THREE.Mesh(sg, chrome), h = stage.sprite(stage.haze, 0xffb040, 1); h.scale.setScalar(1.3); m.add(h); m.visible = false; D.add(m); return m })
    this.dots = Array.from({ length: 18 }, () => { const m = stage.sprite(stage.soft, 0xffffff, 0.9); m.visible = false; m.material.depthTest = false; D.add(m); return m })
    this.blasts = [0, 1, 2].map(() => { const g = new THREE.Group(), a = stage.sprite(stage.haze, 0xffa040, 1), b = stage.sprite(stage.star, 0xffffff, 1), r = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 60), stage.glowMat(null, 0xffe0a0, 1, THREE.MeshBasicMaterial)); r.material.side = 2; g.add(a, b, r); g.visible = false; g.userData = { t: 9 }; D.add(g); return g })
    this.flash = new THREE.PointLight(0xffa040, 0, 16); D.add(this.flash)
    if (T.ice || T.sun) { const n = 200, r = rng(8), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(r() - 0.5) * 40, r() * 14, (r() - 0.6) * 16], i * 3); const at = new THREE.BufferAttribute(p, 3), m = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', at), Object.assign(stage.glowMat(stage.soft, T.ice ? 0xffffff : 0xffc080, 0.75, THREE.PointsMaterial), { size: 0.13 })); m.frustumCulled = false; D.add(m); stage.anim.push((t, dt) => { const w = (this.st?.wind ?? 0) * 0.25; for (let i = 0; i < n; i++) { p[i * 3 + 1] = (p[i * 3 + 1] - dt * (T.ice ? 0.6 : 0.12) + 14) % 14; p[i * 3] = ((p[i * 3] + dt * w + 60) % 40) - 20 } at.needsUpdate = true }) }
    this.hk = null
  }
  terrain(h) {
    if (this.hk === h) return; this.hk = h
    const f = this.front.geometry.attributes, t = this.topm.geometry.attributes, e = this.edge.geometry.attributes, zs = [Z, Z * 0.35, -Z * 0.35, -Z]
    for (let i = 0; i < N; i++) {
      const x = X(i * DX), y = h[i], s = (h[Math.min(N - 1, i + 1)] - h[Math.max(0, i - 1)]) / (2 * DX), l = Math.sqrt(1 + s * s)
      f.position.setXYZ(i, x, y, Z); f.position.setXYZ(i + N, x, -0.3, Z); f.uv.setXY(i, i / N * 2, 1 - (9 - y) / 9.3); f.uv.setXY(i + N, i / N * 2, 0)
      zs.forEach((z, r) => t.position.setXYZ(i + r * N, x, y + (r === 1 || r === 2 ? 0.03 : 0), z))
      e.position.setXYZ(i, x, y + 0.02, Z + 0.012); e.position.setXYZ(i + N, x + (s / l) * 0.07, y + 0.02 - 0.07 / l, Z + 0.012)
    }
    for (const m of [this.front, this.topm, this.edge]) { for (const k of ['position', 'uv']) m.geometry.attributes[k].needsUpdate = true; m.geometry.computeVertexNormals() }
  }
  put(c, x, h, ang) {
    const T = this.tanks[c], y = ground(h, x), s = Math.atan2(ground(h, x + 0.4) - ground(h, x - 0.4), 0.8); T.x = x; T.y ??= y; T.ty = y; T.g.position.set(X(x), T.y, 0); T.body.rotation.z = s; if (ang !== undefined) T.gun.rotation.z = ang
    T.bar.position.set(X(x), T.y + 1.5, 0)
  }
  hp(st) { for (const c of [1, 2]) { const k = st.tanks[c].hp / Math.max(...[...Object.values(RULES)].filter((r) => r.hp >= st.tanks[c].hp).map(() => this.full ?? 100)); const f = this.tanks[c].fg, q = clamp(k, 0, 1); f.scale.set(Math.max(0.001, 1.28 * q), 0.11, 1); f.position.x = -0.64; f.material.color.setHSL(0.36 * q, 1, 0.6); this.tanks[c].g.visible = st.tanks[c].hp > 0; this.tanks[c].bar.visible = st.tanks[c].hp > 0 } }
  place(st, jump) { this.st = st; if (jump || !this.full) this.full = st.tanks[1].hp > 100 || st.tanks[2].hp > 100 ? 200 : this.full ?? 100; if (!st.last) this.full = st.tanks[1].hp; this.terrain(st.h); for (const c of [1, 2]) { if (jump) this.tanks[c].y = undefined; this.put(c, st.tanks[c].x, st.h, this.a.ang[c]) } this.hp(st); this.camera(jump); this.map() }
  resize() { this.camera(); this.map() }
  camera(jump, at) {
    const s = this.api.stage, st = this.st; if (!st || !s.deco) return
    const wide = s.vw > s.vh * 1.25, home = document.body.dataset.screen !== 'game', w = wide || home ? (home ? 17 : 25) : 13.5, d = s.fit(w, home ? 11 : 9.5)
    let x = 0; if (!wide || home) { const c = st.turn || 1; x = at ? at[0] : home ? 0 : X(this.mode === 'me' ? this.at() : st.tanks[c].x) + (c === 1 ? 3.6 : -3.6); x = home ? 0 : clamp(x, -W / 2 + 4.5, W / 2 - 4.5) }
    const y = at ? Math.max(3.9, at[1] * 0.75 + 1.2) : 3.9; s.cam(V(x, y + d * 0.13, d), V(x, y, 0), { jump, speed: at ? 5 : 3 })
  }
  play(prev, m, next, n) {
    const { stage, sfx, toast, who } = this.api, L = next.last, ang = Math.atan2(L.dy, L.dx), t1 = L.tm + 0.45; let fired = false; const done = L.shells.map(() => false); this.dots.forEach((d) => { d.visible = false }); this.a.ang[L.who] = ang; this.api.$('panel').hidden = true
    const g0 = this.tanks[L.who].gun.rotation.z; let h = prev.h
    return { dur: next.dur, update: (t, dt) => {
      const x = lerp(L.from, L.x, L.tm ? clamp(t / L.tm) : 1); this.put(L.who, x, h, lerp(g0, ang, ease(t / (L.tm + 0.3))))
      if (t < t1) return
      if (!fired) { fired = true; sfx.shoot(); const p = this.tanks[L.who].g.position; stage.spray(V(p.x + Math.cos(ang), p.y + 0.55 + Math.sin(ang), 0), { n: 14, up: 1.6, wide: 1.6, size: 0.3, life: 0.6, g: 2, colors: [0xffc060, 0xffffff, 0xff8040] }); stage.shake(0.07) }
      let lead = null; const u = t - t1
      L.shells.forEach((s, i) => {
        const f = u / (SAMPLE * STEP), k = Math.floor(f), P = s.pts, last = P.length / 2 - 1, b = this.shells[i]
        if (k < last) { const q = f - k; b.visible = true; b.position.set(X(lerp(P[k * 2], P[k * 2 + 2], q)), lerp(P[k * 2 + 1], P[k * 2 + 3], q), 0); lead ??= [b.position.x, b.position.y]; b.scale.setScalar(L.w === 2 ? 1.9 : L.w === 1 ? 0.8 : 1.15); if (Math.random() < dt * 45) stage.spray(b.position, { n: 1, up: 0.2, wide: 0.25, size: 0.24, life: 0.7, g: 0.4, colors: [0xffb050, 0xff7040, 0xffffff] }) }
        else if (!done[i]) {
          done[i] = true; b.visible = false
          if (!s.boom) { if (L.shells.every((q) => !q.boom)) toast('빗나갔어요'); return }
          h = s.h; this.terrain(h); const r = ARMS[L.w].r, p = V(X(s.x), s.y, 0), B = this.blasts[i]; B.visible = true; B.position.copy(p).setZ(0.3); B.userData = { t: 0, r }; this.flash.position.copy(p).setZ(2); this.flash.intensity = 60 * r
          sfx.boom(0.5 + r * 0.3); stage.shake(0.12 + r * 0.14); stage.spray(p, { n: Math.round(16 + r * 14), up: 5 + r * 2, wide: 3 + r * 1.4, size: 0.34, life: 1.2, g: 11, colors: [0xffd070, 0xff7a30, 0xffffff, this.T.top] })
          if (L.shells.filter((q, j) => q.boom && !done[j]).length === 0) { this.hp({ tanks: next.tanks }); const c = 3 - L.who, d = L.hurt[c], o = L.hurt[L.who]; toast(d ? `${d} 피해!${o ? ` 나도 ${o}` : ''}` : o ? `자기가 맞았어요. ${o} 피해` : '아슬아슬해요'); if (d >= 30) sfx.good(); for (const k of [1, 2]) if (!next.tanks[k].hp) { stage.spray(this.tanks[k].g.position, { n: 50, up: 8, wide: 5, size: 0.45, life: 1.6, colors: [COLORS[k], 0xffd070, 0xffffff] }); sfx.boom(1.2); stage.shake(0.5) } }
          for (const c of [1, 2]) this.put(c, c === L.who ? L.x : next.tanks[c].x, h)
        }
      })
      if (lead) { this.hold = lead; this.camera(false, lead) } else if (this.hold) this.camera(false, this.hold)
    }, end: () => { this.shells.forEach((b) => { b.visible = false }); this.hold = null; this.last = { who: L.who, pts: L.shells.map((s) => s.pts) } } }
  }
  turn(st, mode) {
    this.mode = mode; this.st = st; this.peer = null; const { $ } = this.api, me = mode === 'me'
    $('panel').hidden = !me; $('wind').hidden = mode === 'end'
    const w = st.wind; $('wind').innerHTML = w ? `<span>바람</span><svg viewBox="0 0 60 20" style="transform:scaleX(${Math.sign(w)})" aria-hidden="true"><path d="M4 10H${20 + Math.abs(w) * 3.4}m-9-7 9 7-9 7"/></svg><b>${w > 0 ? '오른쪽' : '왼쪽'} ${Math.abs(w)}</b>` : '<span>바람</span><b>없음</b>'
    if (me) { this.a.m = 0; this.sync() } if (mode !== 'busy') this.camera(); this.map()
  }
  tick(dt) {
    const st = this.st; if (!st || !this.tanks) return
    for (const c of [1, 2]) { const T = this.tanks[c]; if (T.y > T.ty) T.y = Math.max(T.ty, T.y - dt * 7); else T.y = lerp(T.y, T.ty, Math.min(1, dt * 20)); T.g.position.y = T.y; T.bar.position.y = T.y + 1.5; T.halo.material.opacity = st.turn === c && !this.api.busy ? 0.6 + Math.sin(this.api.stage.t * 4) * 0.2 : 0.3 }
    for (const B of this.blasts) if (B.visible) { const u = B.userData; u.t += dt / 0.7; if (u.t >= 1) { B.visible = false; continue } const [a, b, r] = B.children, e = 1 - (1 - u.t) ** 3; a.scale.setScalar(u.r * (2 + e * 4)); a.material.opacity = 1 - u.t; b.scale.setScalar(u.r * 5 * (1 - u.t)); b.material.rotation = u.t; r.scale.setScalar(u.r * (0.3 + e * 1.8)); r.material.opacity = (1 - u.t) * 0.8 }
    this.flash.intensity *= Math.exp(-dt * 7)
    const live = !this.api.busy && (this.mode === 'me' || (this.mode === 'peer' && this.peer)); this.dots.forEach((d) => { d.visible = false }); if (!live) return
    const c = st.turn, me = this.mode === 'me', x = me ? this.at() : this.peer.x, ang = me ? this.a.ang[c] : this.peer.ang, p = me ? this.a.p : this.peer.p; this.put(c, x, st.h, ang)
    const s = fly(st.h, { ...st.tanks, [c]: { ...st.tanks[c], x } }, c, Math.cos(ang), Math.sin(ang), p, st.wind, 6).pts
    this.dots.forEach((d, i) => { const k = i + 1; if (k * 2 + 1 >= s.length) return; d.visible = true; d.position.set(X(s[k * 2]), s[k * 2 + 1], 0.1); d.scale.setScalar(0.24 - i * 0.008); d.material.color.setHSL(0.33 - 0.33 * (p / 100), 1, 0.65); d.material.opacity = 1 - i / 19 })
    if (me && this.api.stage.vw <= this.api.stage.vh * 1.25) this.camera()
  }
  /** 전체 지형 미니맵 (좁은 화면) */
  map() {
    const el = this.api.$('radar'), st = this.st, w = el.clientWidth, H = el.clientHeight; if (!w || !st) return
    const d = Math.min(2, devicePixelRatio), g = el.getContext('2d'); el.width = w * d; el.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); const u = w / W, Y = (y) => H - 3 - y * (H / 11)
    g.fillStyle = this.T.soil[0]; g.beginPath(); g.moveTo(0, H); st.h.forEach((y, i) => g.lineTo(i * DX * u, Y(y))); g.lineTo(w, H); g.fill()
    if (this.last) for (const p of this.last.pts) { g.strokeStyle = hex(COLORS[this.last.who]); g.globalAlpha = 0.8; g.setLineDash([3, 3]); g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] * u, Y(p[i + 1])); g.stroke(); g.setLineDash([]); g.globalAlpha = 1 }
    for (const c of [1, 2]) { const t = st.tanks[c], x = c === st.turn && this.mode === 'me' ? this.at() : t.x; g.fillStyle = hex(COLORS[c]); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x * u, Y(ground(st.h, x)) - 3, 4.5, 0, 7); g.fill(); g.stroke() }
  }
  screen() { this.last = null; this.camera() }
  cheer(w) { const p = this.tanks[w]?.g.position; if (p) this.api.stage.cheer(p.clone(), 1) }
  plate(st, c) { return { score: st.tanks[c].hp, sub: '' } }
  status() { return '끌어서 조준하고 발사하세요' }
  result(st, me) { return st.why === 'limit' ? `포탄이 떨어졌어요. 체력 ${st.tanks[me].hp} 대 ${st.tanks[3 - me].hp}` : st.winner ? (st.winner === me ? `체력 ${st.tanks[me].hp} 남기고 이겼어요` : '탱크가 부서졌어요') : '둘 다 부서졌어요' }
}
run({ key: 'tank', title: '탱크 포격전', lead: '각도를 재고, 바람을 읽고, 쏘세요.', rules, themes, View, names: { 1: '빨강', 2: '파랑' }, colors: COLORS, turnMs: 60000,
  hud: '<div id="wind"></div><canvas id="radar" aria-hidden="true"></canvas><div id="panel" hidden><div class="mv"><button id="goL" aria-label="왼쪽으로 이동">◀</button><span>이동</span><button id="goR" aria-label="오른쪽으로 이동">▶</button></div><div id="arms"></div><div class="fr"><span id="meter"></span><button id="fire" class="primary big">발사</button></div></div>' })

import * as rules from './rules.js'
import { run } from '../shared/app.js'
import { THREE, RoundedBoxGeometry, V, rng, canvas, clamp, ease, lerp } from '../shared/stage.js'
import './style.css'
const { HOLES, RULES, BALL, CUP, STEP, SAMPLE, MAX, gateX, putt, encode, sum } = rules, COLORS = { 1: 0xff4d5e, 2: 0x38a0ff }
const themes = {
  field: { name: '초록 섬', swatch: 'radial-gradient(circle at 50% 70%,#fff 6%,#0000 7%),linear-gradient(#8fd8ff 45%,#57c84d 46%,#2f9e4a)', ui: '#0a2a4a', sky: [0x2f8fe8, 0xc6efff, 0x3aa0c8], glint: 0xffffff, key: 2.5, envK: 0.32, keyColor: 0xfff4dc, trees: [0x2fae5a, 0x57c84d, 0x1f8f58], clouds: true,
    env: { sky: 0x9ed8f8, lamp: 0xffffff, back: 0xe8f8ff, left: 0xfff0c0, right: 0xffffff, floor: 0x7ac87a }, water: 0x2aa8d8, turf: ['#54c653', '#46b64a'], wall: 0xfff6e4, base: 0x9a6a42, bump: 0xff7a4a, pool: 0x1f9fe0, sand: '#f3d999', rail: 0xc98a4a },
  candy: { name: '캔디', swatch: 'repeating-linear-gradient(45deg,#ff8ac4 0 8px,#fff 8px 16px)', ui: '#4a1240', sky: [0xff9ad8, 0xffe4f4, 0xffc0e0], glint: 0xffffff, key: 2.3, envK: 0.34, keyColor: 0xfff0f4, trees: [0xff7ab8, 0x8adfff, 0xffd86a], lolly: true, clouds: true,
    env: { sky: 0xffd0ec, lamp: 0xffffff, back: 0xffffff, left: 0xff8ad0, right: 0x9ae0ff, floor: 0xffc8e4 }, water: 0xff8ac8, turf: ['#7fe3bd', '#69d6ad'], wall: 0xffffff, base: 0xff8ac4, bump: 0xff4fa0, pool: 0x9a5ad8, sand: '#ffe9b0', rail: 0xff6ab0, stripe: true },
  neon: { name: '네온', swatch: 'linear-gradient(90deg,#0000 20%,#ff2fd0 21% 24%,#0000 25% 75%,#19e6ff 76% 79%,#0000 80%),linear-gradient(#0a0418,#2b1a66)', ui: '#0a0418', sky: [0x05020f, 0x2a1060, 0x08041a], stars: true, glint: 0xffc4f4, key: 1.8, glow: true, trees: [0xff2fd0, 0x19e6ff, 0x8a5bff], bokeh: [0xff2fd0, 0x19e6ff, 0xfff36b],
    env: { sky: 0x12082c, lamp: 0xffb0f0, back: 0x19e6ff, left: 0xff2fd0, right: 0x7a4dff, floor: 0x3a2a78 }, water: 0x120a3a, turf: ['#1c1450', '#231a62'], wall: 0x19e6ff, base: 0x160c3a, bump: 0xff2fd0, pool: 0x2a6aff, sand: '#6a4a18', rail: 0xff2fd0 },
}
const W3 = (x, y, h = 0) => V(x, h, -y), TERM = { 1: '홀인원!', '-2': '이글!', '-1': '버디!', 0: '파', par1: '보기' }

class View {
  constructor(api) {
    this.api = api; this.mode = 'idle'; this.clock = 0; this.full = false; this.drag = null; this.aim = null
    const { stage, $ } = api, el = stage.renderer.domElement
    $('whole').onclick = () => { this.full = !this.full; $('whole').textContent = this.full ? '가까이 보기' : '전체 보기'; this.camera() }
    el.addEventListener('pointerdown', (e) => { if (this.mode !== 'me' || this.drag) return; el.setPointerCapture(e.pointerId); this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, g: stage.ground(e) } })
    el.addEventListener('pointermove', (e) => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return
      const g = stage.ground(e), px = Math.hypot(e.clientX - d.x, e.clientY - d.y)
      this.aim = !g || !d.g || px < 14 ? null : { dx: d.g.x - g.x, dy: g.z - d.g.z, p: clamp((px - 10) / (Math.min(stage.w, stage.h) * 0.42), 0.03, 1) * 100 }
      this.api.live(this.aim ? [this.aim.dx, this.aim.dy, this.aim.p] : [0, 0, 0]); this.api.refresh()
    })
    const up = (fire) => (e) => { if (!this.drag || e.pointerId !== this.drag.id) return; const a = this.aim; this.drag = this.aim = null; if (fire && a && Math.hypot(a.dx, a.dy) > 1e-4) this.shoot(a) }
    el.addEventListener('pointerup', up(true)); el.addEventListener('pointercancel', up(false))
    addEventListener('keydown', (e) => {
      if (this.mode !== 'me' || e.target.tagName === 'BUTTON' && e.key === ' ') return
      const k = (this.kb ??= { a: Math.PI / 2, p: 40 }), s = e.shiftKey ? 0.12 : 0.02
      if (e.key === 'ArrowLeft') k.a += s; else if (e.key === 'ArrowRight') k.a -= s; else if (e.key === 'ArrowUp') k.p = Math.min(100, k.p + 2); else if (e.key === 'ArrowDown') k.p = Math.max(3, k.p - 2)
      else if (e.key === ' ' && !e.repeat && this.aim) { const a = this.aim; this.aim = null; e.preventDefault(); return this.shoot(a) } else if (e.key === 'Escape') { this.aim = this.drag = null; return } else return
      e.preventDefault(); this.aim = { dx: Math.cos(k.a), dy: Math.sin(k.a), p: k.p }; this.api.refresh()
    })
  }
  shoot(a) { this.api.play(encode(a.dx, a.dy, a.p, Math.floor((this.clock % 900) * 100))) }
  live(d) { this.aim = d[2] ? { dx: d[0], dy: d[1], p: clamp(d[2], 3, 100) } : null }
  build(T) {
    const { stage } = this.api, D = stage.deco
    this.T = T; stage.shadow(8, V(0, 0, -4.4)); if (T.bokeh) stage.bokeh(T.bokeh, { n: 60, r0: 20, r1: 40 })
    const [, cover] = stage.mirror(new THREE.CircleGeometry(90, 64), -0.55, new THREE.MeshPhysicalMaterial({ color: T.water, roughness: 0.12, clearcoat: 1, opacity: T.glow ? 0.6 : 0.62 }))
    const bump = canvas(512, 512, (g, w) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, w); const r = rng(6); for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * w, R = 14 + r() * 40, c = r() < 0.5 ? '255,255,255' : '0,0,0'; for (const ox of [-w, 0, w]) for (const oy of [-w, 0, w]) { const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, R); q.addColorStop(0, `rgba(${c},.22)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x + ox - R, y + oy - R, 2 * R, 2 * R) } } })
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(26, 26); cover.material.bumpMap = bump; cover.material.bumpScale = 2; stage.anim.push((t) => bump.offset.set(t * 0.012, t * 0.02))
    stage.glints(260, (r) => { const a = r() * 6.283, d = 3 + r() * 16; return [Math.cos(a) * d, -0.5, -4.5 + Math.sin(a) * d] }, T.glint, 0.4)
    if (T.clouds) for (let i = 0; i < 14; i++) { const r = rng(i * 31 + 7), g = new THREE.Group(); r(); for (let k = 0; k < 5; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1 + r() * 1.4, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: T.lolly ? 0xffc0e0 : 0xbfe4ff, emissiveIntensity: 0.4 })); m.position.set((k - 2) * 1.3, r() * 0.7, r()); m.scale.y = 0.7; g.add(m) } const a = Math.PI * (1.02 + (i / 14) * 0.96), d = 38 + r() * 18; g.position.set(Math.cos(a) * d, 6 + r() * 12, Math.sin(a) * d); D.add(g); stage.anim.push((t) => { g.position.x = Math.cos(a) * d + Math.sin(t * 0.05 + i) * 3 }) }
    // 섬 둘레의 나무, 막대사탕, 수정
    const r = rng(77); r()
    for (let i = 0; i < 26; i++) {
      const g = new THREE.Group(), c = T.trees[i % 3], side = i % 2 ? 1 : -1, x = side * (5.6 + r() * 9), z = 0.5 - r() * 19, k = 0.8 + r() * 0.9
      const isle = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.6, 0.5, 24), new THREE.MeshPhysicalMaterial({ color: T.turf[0], roughness: 0.7 })); isle.position.y = -0.1; g.add(isle)
      if (T.glow) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.6).scale(0.6, 1.7, 0.6), new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, clearcoat: 1, emissive: c, emissiveIntensity: 0.7, flatShading: true })); m.position.y = 1.1; g.add(m); stage.anim.push((t) => { m.rotation.y = t * 0.4 + i; m.position.y = 1.2 + Math.sin(t + i) * 0.12 }); stage.sparkle.push({ m, r: 0.3, y: 0.4, s: 1.6 }) }
      else { const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.2, 10), new THREE.MeshStandardMaterial({ color: T.lolly ? 0xffffff : 0x8a5a34 })); tr.position.y = 0.7; g.add(tr); if (T.lolly) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 36).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: canvas(256, 256, (q, w) => { q.fillStyle = '#fff'; q.fillRect(0, 0, w, w); q.strokeStyle = '#' + new THREE.Color(c).getHexString(); q.lineWidth = 22; q.beginPath(); for (let a = 0; a < 26; a += 0.1) q.lineTo(w / 2 + Math.cos(a) * a * 5, w / 2 + Math.sin(a) * a * 5); q.stroke() }), roughness: 0.08, clearcoat: 1 })); m.position.y = 1.7; g.add(m); stage.sparkle.push({ m, r: 0.4, y: 0.3, s: 1.3 }) } else for (const [y, R] of [[1.35, 0.62], [1.95, 0.44]]) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(R, 2), new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, flatShading: true })); m.position.y = y; g.add(m) } }
      g.position.set(x, -0.45, z); g.scale.setScalar(k); D.add(g)
    }
    this.balls = {}
    for (const c of [1, 2]) { const m = new THREE.Mesh(new THREE.SphereGeometry(BALL, 32, 20), new THREE.MeshPhysicalMaterial({ color: COLORS[c], roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4, emissive: COLORS[c], emissiveIntensity: T.glow ? 0.6 : 0.12 })), h = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2), stage.glowMat(stage.haze, COLORS[c], T.glow ? 0.8 : 0.35, THREE.MeshBasicMaterial)); m.castShadow = true; h.renderOrder = 3; D.add(m, h); m.userData.h = h; this.balls[c] = m; stage.sparkle.push({ m, r: 0.05, y: 0.08, s: 0.4 }) }
    this.dots = Array.from({ length: 26 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false, depthTest: false })); m.renderOrder = 6; m.visible = false; D.add(m); return m })
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.21, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false })); this.ring.renderOrder = 5; D.add(this.ring)
    this.hi = -1; this.holeG = null
  }
  /** 홀 하나를 짓는다 */
  course(hi) {
    if (this.hi === hi) return
    const { stage } = this.api, T = this.T, H = HOLES[hi]
    if (this.holeG) { stage.deco.remove(this.holeG); this.holeG.traverse((m) => { if (m.isSprite) return m.material.dispose(); m.geometry?.dispose(); if (m.material) { if (m.material.map && !stage.shared.has(m.material.map)) m.material.map.dispose(); m.material.dispose() } }) }
    this.hi = hi; const G = this.holeG = new THREE.Group(); stage.deco.add(G); this.gates = []; this.bumps = []; this.moving = []
    const shape = new THREE.Shape(H.walls[0].map(([x, y]) => new THREE.Vector2(x, y))), turf = canvas(256, 256, (g, w) => { g.fillStyle = T.turf[0]; g.fillRect(0, 0, w, w); g.fillStyle = T.turf[1]; g.fillRect(0, 0, w / 2, w / 2); g.fillRect(w / 2, w / 2, w / 2, w / 2); const r = rng(9); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${T.glow ? 0.03 : 0.06})`; g.fillRect(r() * w, r() * w, 1.5, 4) } if (T.glow) { g.strokeStyle = '#7a4dff'; g.lineWidth = 3; g.strokeRect(0, 0, w / 2, w / 2); g.strokeRect(w / 2, w / 2, w / 2, w / 2) } })
    turf.wrapS = turf.wrapT = THREE.RepeatWrapping; turf.repeat.set(0.62, 0.62)
    const base = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.06, bevelSegments: 3 }).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: T.base, roughness: 0.4, clearcoat: 0.6 })); base.position.y = -0.64; base.receiveShadow = true
    const top = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: turf, roughness: T.glow ? 0.15 : 0.65, clearcoat: T.glow ? 1 : 0.25, clearcoatRoughness: 0.2, sheen: T.glow ? 0 : 0.6, sheenColor: new THREE.Color(0xd8ffb0) })); top.position.y = 0; top.receiveShadow = true; G.add(base, top)
    const wallM = new THREE.MeshPhysicalMaterial({ color: T.glow ? 0x140a30 : T.wall, roughness: 0.18, clearcoat: 1 }), railM = new THREE.MeshPhysicalMaterial({ color: T.rail, roughness: 0.15, clearcoat: 1, ...(T.glow ? { emissive: T.rail, emissiveIntensity: 1.3 } : {}) }), post = new THREE.SphereGeometry(0.1, 20, 14)
    H.walls.forEach((w, wi) => {
      if (wi) { const s = new THREE.Shape(w.map(([x, y]) => new THREE.Vector2(x, y))), m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelSize: 0.02, bevelThickness: 0.02 }).rotateX(-Math.PI / 2), wallM); m.castShadow = true; G.add(m) }
      w.forEach((a, i) => {
        const b = w[(i + 1) % w.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), g = new THREE.Group(), m = new THREE.Mesh(new RoundedBoxGeometry(l + 0.12, 0.26, 0.13, 3, 0.05), wallM), t = new THREE.Mesh(new RoundedBoxGeometry(l + 0.12, 0.05, 0.08, 3, 0.02), railM); m.position.y = 0.1; t.position.y = 0.24; m.castShadow = m.receiveShadow = true; g.add(m, t)
        g.position.copy(W3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)); g.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); const out = wi ? 0 : 0.055; g.translateZ(out); G.add(g)
        const s = new THREE.Mesh(post, railM); s.position.copy(W3(a[0], a[1], 0.25)); G.add(s)
      })
    })
    const pad = (r, mat, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r[2] - r[0], r[3] - r[1]).rotateX(-Math.PI / 2), mat); m.position.copy(W3((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, y)); m.receiveShadow = true; G.add(m); return m }
    const blob = (r, mat, y) => { const [x0, y0, x1, y1] = r, q = Math.min(0.3, (x1 - x0) / 2.2), s = new THREE.Shape(); s.moveTo(x0 + q, y0); s.lineTo(x1 - q, y0); s.quadraticCurveTo(x1, y0, x1, y0 + q); s.lineTo(x1, y1 - q); s.quadraticCurveTo(x1, y1, x1 - q, y1); s.lineTo(x0 + q, y1); s.quadraticCurveTo(x0, y1, x0, y1 - q); s.lineTo(x0, y0 + q); s.quadraticCurveTo(x0, y0, x0 + q, y0); const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 12).rotateX(-Math.PI / 2), mat); m.position.y = y; m.receiveShadow = true; G.add(m); return m }
    for (const r of H.sand ?? []) { const t = canvas(256, 256, (g, w) => { g.fillStyle = T.sand; g.fillRect(0, 0, w, w); const q = rng(12); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${q() < 0.5 ? '255,255,255' : '90,50,10'},.18)`; g.fillRect(q() * w, q() * w, 2, 2) } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; blob(r, new THREE.MeshStandardMaterial({ map: t, roughness: 1 }), 0.006) }
    for (const r of H.water ?? []) { blob(r, new THREE.MeshPhysicalMaterial({ color: T.pool, roughness: 0.03, clearcoat: 1, metalness: 0.1, emissive: T.pool, emissiveIntensity: T.glow ? 0.8 : 0.15 }), 0.006); for (let i = 0; i < 5; i++) { const s = stage.sprite(stage.star, 0xffffff, 1); s.position.copy(W3(lerp(r[0], r[2], (i * 0.37 + 0.15) % 1), lerp(r[1], r[3], (i * 0.61 + 0.2) % 1), 0.03)); G.add(s); this.moving.push((t) => s.scale.setScalar(Math.max(0.001, Math.sin(t * 1.6 + i * 2)) * 0.35)) } }
    const arrows = (r, a, color) => { const t = canvas(128, 128, (g, w) => { g.strokeStyle = color; g.lineWidth = 20; g.lineJoin = 'round'; g.beginPath(); g.moveTo(24, 88); g.lineTo(64, 44); g.lineTo(104, 88); g.stroke() }); t.wrapS = t.wrapT = THREE.RepeatWrapping; const w = r[2] - r[0], h = r[3] - r[1], side = Math.abs(a[0]) > Math.abs(a[1]), m = pad(r, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.75, toneMapped: false }), 0.009); t.center.set(0.5, 0.5); t.rotation = side ? (a[0] > 0 ? Math.PI / 2 : -Math.PI / 2) : a[1] > 0 ? 0 : Math.PI; const n = 0.6; t.repeat.set(Math.round(w / n), Math.round(h / n)); this.moving.push((q) => { const k = (q * 0.8) % 1; t.offset.set(side ? -Math.sign(a[0]) * k : 0, side ? 0 : -Math.sign(a[1]) * k) }); return m }
    for (const s of H.slopes ?? []) { pad(s.r, new THREE.MeshPhysicalMaterial({ color: T.glow ? 0x3a2a90 : 0x000000, transparent: true, opacity: 0.16, roughness: 0.3 }), 0.005); arrows(s.r, s.a, 'rgba(255,255,255,.7)') }
    for (const s of H.boosts ?? []) { pad(s.r, new THREE.MeshPhysicalMaterial({ color: 0xffb020, emissive: 0xff8a00, emissiveIntensity: 0.6, roughness: 0.2, clearcoat: 1 }), 0.006); arrows(s.r, s.a, '#fff') }
    for (const b of H.bumpers ?? []) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(b[2], b[2] * 1.02, 0.26, 40), new THREE.MeshPhysicalMaterial({ color: T.bump, roughness: 0.12, clearcoat: 1, emissive: T.bump, emissiveIntensity: T.glow ? 0.9 : 0.15 })), c = new THREE.Mesh(new THREE.SphereGeometry(b[2] * 0.8, 32, 12, 0, 6.3, 0, Math.PI / 2).scale(1, 0.4, 1), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.08, clearcoat: 1 })), t = new THREE.Mesh(new THREE.TorusGeometry(b[2] * 0.92, 0.03, 10, 48).rotateX(Math.PI / 2), railM); m.position.y = 0.13; c.position.y = t.position.y = 0.26; m.castShadow = true; g.add(m, c, t); g.position.copy(W3(b[0], b[1])); g.userData.k = 0; G.add(g); this.bumps.push(g); stage.sparkle.push({ m: c, r: b[2] * 0.5, y: 0.12, s: 0.8 }) }
    for (const g of H.gates ?? []) { const m = new THREE.Group(), b = new THREE.Mesh(new RoundedBoxGeometry(g.h * 2 + 0.18, 0.34, 0.18, 4, 0.08), new THREE.MeshPhysicalMaterial({ color: 0xffd23a, roughness: 0.12, clearcoat: 1, emissive: 0xffa000, emissiveIntensity: T.glow ? 0.8 : 0.2 })), rail = new THREE.Mesh(new THREE.PlaneGeometry((g.travel + g.h) * 2 + 0.18, 0.07).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })); b.position.y = 0.18; b.castShadow = true; m.add(b); m.position.z = -g.y; rail.position.copy(W3(g.x, g.y, 0.008)); G.add(m, rail); this.gates.push([g, m]) }
    const cup = W3(...H.cup), hole = new THREE.Mesh(new THREE.CircleGeometry(CUP, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x05080a })), lip = new THREE.Mesh(new THREE.RingGeometry(CUP, CUP + 0.035, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), glow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), stage.glowMat(stage.haze, 0xffe27a, 0.3, THREE.MeshBasicMaterial))
    hole.position.copy(cup).setY(0.011); lip.position.copy(cup).setY(0.012); glow.position.copy(cup).setY(0.014)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 12), new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.15 })), fg = new THREE.PlaneGeometry(0.62, 0.38, 12, 1).translate(0.31, 0, 0), flag = new THREE.Mesh(fg, new THREE.MeshPhysicalMaterial({ color: 0xff3a4a, side: 2, roughness: 0.4, clearcoat: 0.6, emissive: 0xff3a4a, emissiveIntensity: 0.25 })); pole.position.copy(cup).setY(0.75); flag.position.copy(cup).setY(1.28); pole.castShadow = flag.castShadow = true
    G.add(hole, lip, glow, pole, flag); this.pole = [pole, flag]; const pa = fg.attributes.position; this.moving.push((t) => { for (let i = 0; i < pa.count; i++) { const x = pa.getX(i); pa.setZ(i, Math.sin(x * 9 - t * 6) * 0.07 * x * 1.6) } pa.needsUpdate = true; glow.material.opacity = (T.glow ? 0.5 : 0.28) + Math.sin(t * 2.4) * 0.12 })
    const xs = H.walls[0].map((p) => p[0]), ys = H.walls[0].map((p) => p[1]); this.box = [Math.min(...xs), Math.max(...xs), Math.max(...ys)]
  }
  put(c, x, y, h = 0) { const m = this.balls[c]; m.position.copy(W3(x, y, BALL + h)); m.userData.h.position.copy(W3(x, y, 0.016)) }
  place(st, jump) {
    this.st = st; const hi = st.winner || st.draw ? st.last.hole : st.hole, fresh = this.hi !== hi; this.course(hi)
    for (const c of [1, 2]) { const b = st.balls[c], m = this.balls[c]; m.visible = !b.done; m.userData.h.visible = m.visible; m.scale.setScalar(1); if (m.visible) this.put(c, b.x + (b.n || st.balls[3 - c].n || c === st.turn ? 0 : 0), b.y) }
    this.camera(jump)
    if (fresh && this.api.stage.deco && document.body.dataset.screen === 'game') this.api.toast(`${st.k + 1}번 홀 · ${HOLES[hi].name} · 파 ${HOLES[hi].par}`)
  }
  resize() { this.camera() }
  camera(jump, at) {
    const s = this.api.stage; if (!this.box || !s.deco) return
    const [x0, x1, y1] = this.box, home = document.body.dataset.screen !== 'game', b = this.st && !this.st.winner && !this.st.draw ? this.st.balls[this.st.turn] : null
    if (home || this.full || s.vw < s.vh || !(b || at)) return s.frameFlat(W3((x0 + x1) / 2, y1 / 2), x1 - x0 + 0.9, y1 + 0.8, home ? 0.8 : s.vw < s.vh ? 1.08 : 0.92, { jump })
    const x = at ? at[0] : b.x, y = at ? at[1] : b.y; s.frameFlat(W3((x0 + x1) / 2 * 0.6 + x * 0.4, clamp(y + 1.7, 2.6, y1 - 1.6)), 6, 5.6, 0.82, { jump, speed: at ? 2.4 : 3.2 })
  }
  play(prev, m, next) {
    const { stage, sfx, toast, who } = this.api, L = next.last, P = L.pts, T0 = this.time, run = (P.length / 2 - 1) * SAMPLE * STEP; let h = 0, ended = false
    this.aim = this.drag = null; this.course(L.hole); sfx.tick(1.6); stage.spray(W3(P[0], P[1], 0.05), { n: 7, up: 1.2, wide: 1, size: 0.14, life: 0.5 })
    return { dur: next.dur, update: (t, dt) => {
      const f = clamp(t / (SAMPLE * STEP), 0, P.length / 2 - 1), i = Math.min(P.length / 2 - 2, Math.floor(f)), u = f - i, x = lerp(P[i * 2], P[i * 2 + 2], u), y = lerp(P[i * 2 + 1], P[i * 2 + 3], u), b = this.balls[L.who]
      this.clock = L.ph + Math.min(t, 30)
      const vx = P[i * 2 + 2] - P[i * 2], vy = P[i * 2 + 3] - P[i * 2 + 1], v = Math.hypot(vx, vy) / (SAMPLE * STEP)
      if (t < run) { this.put(L.who, x, y); b.rotateOnWorldAxis(V(-vy, 0, -vx).normalize(), (-v * dt) / BALL); if (v > 1.5 && Math.random() < dt * v * 5) stage.spray(W3(x, y, 0.06), { n: 1, up: 0.5, wide: 0.3, size: 0.12, life: 0.6, colors: [COLORS[L.who], 0xffffff] }) }
      while (h < L.hits.length && L.hits[h][0] * STEP <= t) { const [n, kind, q] = L.hits[h++]; sfx[kind === 'bump' ? 'good' : 'wood'](Math.min(1, q / 3)); if (kind === 'bump') { let best = 0, d = 9; this.bumps.forEach((g, k) => { const e = Math.hypot(g.position.x - x, g.position.z + y); if (e < d) { d = e; best = k } }); this.bumps[best].userData.k = 1; stage.spray(W3(x, y, 0.2), { n: 9, up: 2, wide: 1.6, size: 0.2, life: 0.6, colors: [this.T.bump, 0xffffff] }) } }
      this.camera(false, [x, y])
      if (t >= run && !ended) {
        ended = true; const at = W3(x, y, 0.1)
        if (L.end === 'cup') { const n = L.ball.n, d = n - HOLES[L.hole].par; if (n === 1 || d < 0) { sfx.great(); stage.cheer(at, 0.7) } else sfx.good(); stage.spray(at, { n: 26, up: 4, wide: 1.4, size: 0.24, life: 1.1, colors: [0xffd95a, 0xffffff, COLORS[L.who]] }); toast(n === 1 ? '홀인원!' : TERM[d] ?? (d === 1 ? '보기' : `${n}타 만에 들어갔어요`)) }
        else if (L.end === 'water') { sfx.splash(); stage.spray(at, { n: 26, up: 3.4, wide: 1.4, size: 0.2, life: 0.9, colors: [this.T.pool, 0xffffff, 0xbfeaff] }); toast('물에 빠졌어요. 벌타 1') }
        else if (L.ball.out) toast(`${MAX}타를 넘겨서 ${MAX + 1}타로 적어요`)
      }
      if (ended && L.end !== 'stop') { const k = clamp((t - run) / 0.35); b.position.y = BALL - k * 0.3; b.scale.setScalar(1 - k * 0.6); if (k === 1) b.visible = b.userData.h.visible = false }
    } }
  }
  turn(st, mode) { this.mode = mode; this.st = st; this.aim = this.drag = null; this.api.$('whole').hidden = this.api.stage.vw < this.api.stage.vh; if (mode !== 'busy') this.camera() }
  tick(dt) {
    if (!this.api.busy) this.clock += dt
    const t = this.api.stage.t; for (const [g, m] of this.gates ?? []) m.position.x = gateX(g, this.clock); for (const f of this.moving ?? []) f(t)
    for (const g of this.bumps ?? []) { g.userData.k = Math.max(0, g.userData.k - dt * 4); g.scale.setScalar(1 + g.userData.k * 0.16) }
    const st = this.st, live = !this.api.busy && st && st.turn && (this.mode === 'me' || this.mode === 'peer') && !st.winner && !st.draw, b = live && st.balls[st.turn]; this.ring.visible = !!live
    if (live) { this.ring.position.copy(W3(b.x, b.y, 0.018)); this.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.12) }
    const a = live && this.aim; let pts = null
    if (a && Math.hypot(a.dx, a.dy) > 1e-4) { const key = [a.dx.toFixed(3), a.dy.toFixed(3), a.p | 0, st.hole, b.x].join(); if (this.pk !== key) { this.pk = key; this.pp = putt(st.hole, b.x, b.y, a.dx, a.dy, a.p, this.clock).pts } pts = this.pp }
    // 길은 앞부분만 보여 준다. 세게 칠수록 길다
    const len = a ? 0.7 + a.p * 0.022 : 0; let k = 1, run = 0, next = 0.2
    this.dots.forEach((d, i) => { d.visible = false; if (!pts) return; while (k * 2 < pts.length - 2 && run < next) { run += Math.hypot(pts[k * 2] - pts[k * 2 - 2], pts[k * 2 + 1] - pts[k * 2 - 1]); k++ } if (run < next || next > len) return; next += 0.115; d.visible = true; d.position.copy(W3(pts[k * 2 - 2], pts[k * 2 - 1], 0.02)); d.material.color.setHSL(0.33 - 0.33 * (a.p / 100), 1, 0.62); d.scale.setScalar(1.15 - i * 0.02) })
    const el = this.api.$('force'); el.hidden = !(a && this.mode === 'me'); if (a) { el.firstChild.style.transform = `scaleX(${a.p / 100})`; el.firstChild.style.background = `hsl(${120 - a.p * 1.2} 95% 58%)` }
  }
  cheer() { this.api.stage.cheer(W3(0, this.box[2] / 2, 0.4)) }
  plate(st, c) { return { score: sum(st, c), sub: st.winner || st.draw ? '' : st.balls[c].done ? '홀 끝' : st.balls[c].n ? `이번 홀 ${st.balls[c].n}타` : '' } }
  status(st) { return this.aim ? '놓으면 쳐요' : `${st.k + 1}번 홀, 파 ${HOLES[st.hole].par} · 뒤로 당겼다 놓으세요` }
  result(st, me) { const s = (c) => st.card[c].reduce((a, q) => a + q, 0); return `${s(me)}타 대 ${s(3 - me)}타 (적은 쪽이 승리)` }
}
run({ key: 'golf', title: '미니 골프', lead: '당겼다 놓아서 홀에 넣으세요.', rules, themes, View, names: { 1: '빨강', 2: '파랑' }, colors: COLORS, nav: '<button id="whole">전체 보기</button>', hud: '<div id="force" hidden><i></i></div>' })

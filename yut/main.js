import * as rules from './rules.js'
import { Table } from './table.js'
import { runCrowd } from '../shared/crowd.js'
import { THREE, RoundedBoxGeometry, V, rng, canvas, clamp, ease, easeOut, lerp } from '../shared/stage.js'
import './style.css'
const { options, HOME, DONE, YUT, RULES, MAX, ranks, teamOf } = rules
const COLORS = { 1: 0xe8323c, 2: 0x2b7bff }
const themes = {
  hanok: { name: '한옥의 밤', swatch: 'radial-gradient(circle at 50% 60%,#ffcf6a 8%,#0000 9%),repeating-linear-gradient(45deg,#ffcf6a22 0 2px,#0000 2px 9px),linear-gradient(#2a0d10,#7a1d18)', ui: '#170709', sky: [0x0b0510, 0x3a1216, 0x120406], fog: [24, 60], stars: true, glint: 0xffe3a0, key: 2.8, keyColor: 0xffe6c0, lantern: true,
    env: { sky: 0x25100f, lamp: 0xffdfa6, back: 0xffa040, left: 0xff5a3a, right: 0xffc866, floor: 0x5a2a1a }, bokeh: [0xffb84a, 0xff6a3a, 0xffe0a0], table: 0x1c0a0a, board: ['#1a0a0a', '#5e1512'], line: '#e9b85c', disc: 0xffc659, wood: '#c98a4a', flat: 0xf6dfb4 },
  najeon: { name: '자개', swatch: 'conic-gradient(from 40deg at 50% 50%,#7df3e1,#c9a2ff,#ffb6d9,#9fd8ff,#7df3e1)', ui: '#06101c', sky: [0x03060f, 0x12304a, 0x050a14], fog: [24, 60], stars: true, glint: 0xd9fff6, key: 2.6, pearl: true,
    env: { sky: 0x0c1c30, lamp: 0xe0fbff, back: 0x5affd8, left: 0xc06aff, right: 0xff8ad0, floor: 0x1a3a52 }, bokeh: [0x7df3e1, 0xc9a2ff, 0xffb6d9], table: 0x070d18, board: ['#05080f', '#0d1626'], line: '#bdf5ea', disc: 0xe6fffa, wood: '#2a2036', flat: 0xf1fbff },
  snow: { name: '설날 눈꽃', swatch: 'radial-gradient(circle at 30% 40%,#fff 4%,#0000 5%),radial-gradient(circle at 70% 65%,#fff 5%,#0000 6%),linear-gradient(#8fc4ff,#f4fbff)', ui: '#0c2140', sky: [0x3f86d8, 0xcfe9ff, 0xeaf6ff], fog: [30, 80], glint: 0xffffff, key: 2.3, envK: 0.34, snow: true,
    env: { sky: 0x9ccaf2, lamp: 0xffffff, back: 0xffffff, left: 0xff9ab0, right: 0x9ad0ff, floor: 0xe8f4ff }, bokeh: [0xffffff, 0xd8efff, 0xffd8e4], table: 0xcfe6fa, board: ['#f7fbff', '#d5e8fb'], line: '#c8323c', disc: 0x7fb4ea, wood: '#b9793f', flat: 0xfff3da },
}
const S = 2.55, POS = (() => {
  const c = { 0: [S, S], 5: [S, -S], 10: [-S, -S], 15: [-S, S], 23: [0, 0] }, p = { ...c }, mid = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]
  for (const [a, b] of [[0, 5], [5, 10], [10, 15], [15, 0]]) for (let i = 1; i < 5; i++) p[a + i] = mid(c[a], c[b], i / 5)
  p[21] = mid(c[5], c[23], 0.36); p[22] = mid(c[5], c[23], 0.68); p[24] = mid(c[23], c[15], 0.32); p[25] = mid(c[23], c[15], 0.64)
  p[26] = mid(c[10], c[23], 0.36); p[27] = mid(c[10], c[23], 0.68); p[28] = mid(c[23], c[0], 0.32); p[29] = mid(c[23], c[0], 0.64); p[HOME] = c[0]
  return Object.fromEntries(Object.entries(p).map(([k, [x, z]]) => [k, V(x, 0.16, z)]))
})()
const LAND = 5.05

class View {
  constructor(api) {
    this.api = api; this.mode = 'idle'; this.opts = []; this.val = null
    const { stage, $ } = api
    $('throw').onclick = () => api.play('t')
    const el = stage.renderer.domElement
    let down = null
    el.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY] })
    el.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 14) this.tap(e); down = null })
    addEventListener('keydown', (e) => { if (e.key === ' ' && this.mode === 'me' && this.st.owed && !e.repeat && e.target.tagName !== 'BUTTON') { e.preventDefault(); api.play('t') } })
  }
  build(T) {
    const { stage } = this.api, D = stage.deco
    stage.shadow(6.5, V(0, 0, 1)); stage.bokeh(T.bokeh, { n: 80 })
    stage.mirror(new THREE.CircleGeometry(26, 48), -0.36, new THREE.MeshPhysicalMaterial({ color: T.table, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, opacity: 0.72 }))
    const art = canvas(1024, 1024, (g, w) => {
      const q = g.createRadialGradient(w / 2, w / 2, 60, w / 2, w / 2, w * 0.72); q.addColorStop(0, T.board[1]); q.addColorStop(1, T.board[0]); g.fillStyle = q; g.fillRect(0, 0, w, w)
      const r = rng(5), u = w / 6.3, P = (k) => [w / 2 + POS[k].x * u, w / 2 + POS[k].z * u]
      if (T.pearl) for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * w, s = 5 + r() * 17; g.fillStyle = `hsla(${140 + r() * 190},85%,${68 + r() * 18}%,${0.25 + r() * 0.5})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y + r() * s); g.lineTo(x + r() * s, y + s); g.fill() }
      g.strokeStyle = T.line; g.fillStyle = T.line
      g.lineWidth = 5; g.strokeRect(22, 22, w - 44, w - 44); g.lineWidth = 2; g.strokeRect(36, 36, w - 72, w - 72)
      g.globalAlpha = 0.75; g.lineWidth = 7
      for (const [a, b] of [[0, 5], [5, 10], [10, 15], [15, 0], [5, 15], [10, 0]]) { g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke() }
      // 네 면에 꽃무늬
      for (const [x, y] of [[0.5, 0.26], [0.5, 0.74], [0.26, 0.5], [0.74, 0.5]]) for (let k = 0; k < 3; k++) for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + k * 0.39, R = 34 + k * 26; g.globalAlpha = 0.5 - k * 0.12; g.save(); g.translate(x * w + Math.cos(a) * R, y * w + Math.sin(a) * R); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 19, 8, 0, 0, 7); g.fill(); g.restore()
      }
      g.globalAlpha = 1
    })
    const top = new THREE.MeshPhysicalMaterial({ map: art, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03, ...(T.pearl ? { iridescence: 1, iridescenceIOR: 1.8, metalness: 0.25 } : {}) }), edge = new THREE.MeshPhysicalMaterial({ color: T.board[0], roughness: 0.25, clearcoat: 1 })
    const slab = new THREE.Mesh(new RoundedBoxGeometry(6.4, 0.34, 6.4, 5, 0.12), edge); slab.position.y = -0.17; slab.castShadow = slab.receiveShadow = true
    const face = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2).rotateX(-Math.PI / 2), top); face.position.y = 0.003; face.receiveShadow = true; D.add(slab, face)
    const gold = new THREE.MeshPhysicalMaterial({ color: T.disc, metalness: T.pearl || T.snow ? 0.4 : 1, roughness: 0.16, clearcoat: 1, envMapIntensity: 1.6, ...(T.pearl ? { iridescence: 1, iridescenceIOR: 1.7 } : {}) }), red = new THREE.MeshPhysicalMaterial({ color: T.snow ? 0xc81f2c : T.pearl ? 0x5a2ac0 : 0xb3231c, roughness: 0.2, clearcoat: 1 })
    for (let k = 0; k < 30; k++) if (POS[k]) {
      const big = k % 5 === 0 && k < 20 || k === 23, R = big ? 0.42 : 0.27, m = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.03, 0.09, 40), gold), n = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.76, R * 0.76, 0.1, 40), big ? red : edge)
      m.position.copy(POS[k]).setY(0.045); n.position.copy(POS[k]).setY(0.045); m.receiveShadow = n.receiveShadow = true; m.castShadow = true; D.add(m, n); if (big) stage.sparkle.push({ m, r: R, y: 0.1, s: 0.8 })
    }
    const go = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, map: canvas(256, 124, (g, w, h) => { g.fillStyle = '#fff'; g.font = "84px 'Black Han Sans', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('출발', w / 2, h / 2 + 4) }) })); go.position.copy(POS[0]).setY(0.1); D.add(go)
    // 던지는 자리
    const mat = new THREE.Mesh(new RoundedBoxGeometry(6, 0.08, 2.3, 4, 0.04), new THREE.MeshPhysicalMaterial({ color: T.snow ? 0xc23a48 : T.pearl ? 0x2b2258 : 0x7d1c1a, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color(T.disc) })); mat.position.set(0, -0.3, LAND); mat.receiveShadow = true; D.add(mat)
    const rim = new THREE.Mesh(new RoundedBoxGeometry(6.12, 0.05, 2.42, 4, 0.025), gold); rim.position.set(0, -0.325, LAND); D.add(rim)
    // 윷가락
    const half = new THREE.Shape(); half.absarc(0, 0, 0.2, 0, Math.PI, false); half.closePath()
    const bark = canvas(256, 256, (g, w) => { g.fillStyle = T.wood; g.fillRect(0, 0, w, w); const r = rng(3); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '40,15,5' : '255,225,180'},${r() * 0.25})`; g.lineWidth = 1 + r() * 3; g.beginPath(); const x = r() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 12, 80, x - 12, 170, x, w); g.stroke() } })
    const woodM = new THREE.MeshPhysicalMaterial({ map: bark, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }), flatM = new THREE.MeshPhysicalMaterial({ color: T.flat, roughness: 0.3, clearcoat: 1 })
    this.sticks = [0, 1, 2, 3].map((i) => {
      const g = new THREE.Group(), b = new THREE.Mesh(new THREE.ExtrudeGeometry(half, { depth: 1.6, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 20 }).translate(0, -0.04, -0.8), woodM), f = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 1.6).rotateX(Math.PI / 2), flatM)
      f.position.y = -0.068; b.castShadow = true; g.add(b, f)
      const mk = (y, up) => { for (const z of [-0.45, 0, 0.45]) for (const a of [0.6, -0.6]) { const x = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.24), new THREE.MeshBasicMaterial({ color: up ? 0x3a1508 : 0xd8323c })); x.position.set(0, y, z); x.rotation.y = a; g.add(x) } }
      mk(0.185, true); if (!i) mk(-0.074, false) // 빽도 가락은 배에 표시가 있다
      D.add(g); stage.sparkle.push({ m: g, r: 0.3, y: 0.25, s: 0.7 }); return g
    })
    // 말
    const prof = [[0, 0], [0.27, 0], [0.29, 0.03], [0.29, 0.1], [0.24, 0.15], [0.17, 0.17], [0.15, 0.24], [0.19, 0.3], [0.17, 0.38], [0.1, 0.44], [0, 0.46]].map(([x, y]) => new THREE.Vector2(x, y))
    this.men = {}
    for (const c of [1, 2]) {
      const m = new THREE.MeshPhysicalMaterial({ color: COLORS[c], roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5, iridescence: T.pearl ? 1 : 0.3 })
      this.men[c] = [0, 1, 2, 3].map(() => {
        const g = new THREE.Group(), b = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), m), r = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.022, 10, 48).rotateX(Math.PI / 2).translate(0, 0.07, 0), gold), h = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), stage.glowMat(stage.haze, COLORS[c], 0.4, THREE.MeshBasicMaterial))
        h.position.y = 0.012; b.castShadow = true; g.add(b, r, h); g.userData.h = h; D.add(g); stage.sparkle.push({ m: g, r: 0.16, y: 0.42 }); return g
      })
    }
    // 갈 수 있는 곳
    this.marks = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.95, toneMapped: false, depthTest: false })); m.renderOrder = 5; m.visible = false; D.add(m); return m })
    this.steps = Array.from({ length: 20 }, () => { const m = new THREE.Sprite(stage.glowMat(stage.soft, 0x9dffc4, 0.9)); m.scale.setScalar(0.2); m.visible = false; D.add(m); return m })
    stage.glints(160, (r) => [(r() - 0.5) * 6, 0.02, (r() - 0.5) * 6], T.glint, 0.26)
    if (T.lantern) for (let i = 0; i < 9; i++) {
      const g = new THREE.Group(), c = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16).scale(1, 0.85, 1), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff7a3a : 0xffc05a, toneMapped: false })), h = stage.sprite(stage.haze, 0xff9a3a, 0.55); h.scale.setScalar(3.4); h.position.z = -0.8
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.02, 20), gold); g.add(c, h, cap); g.position.set((i - 4) * 2.3, 0.4 + (i % 3) * 0.7, -6.6 - (i % 2) * 1.6); D.add(g)
      stage.anim.push((t) => { g.rotation.z = Math.sin(t * 0.8 + i) * 0.07 })
    }
    if (T.snow || T.lantern || T.pearl) { // 눈, 불티, 별가루
      const n = 220, r = rng(8), p = new Float32Array(n * 3), up = T.lantern ? 1 : -1; for (let i = 0; i < n; i++) p.set([(r() - 0.5) * 20, r() * 9, (r() - 0.7) * 20], i * 3)
      const at = new THREE.BufferAttribute(p, 3), m = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', at), Object.assign(stage.glowMat(stage.soft, T.lantern ? 0xffa040 : T.glint, 0.8, THREE.PointsMaterial), { size: 0.09 })); m.frustumCulled = false; D.add(m)
      stage.anim.push((t, dt) => { for (let i = 0; i < n; i++) { p[i * 3 + 1] = (p[i * 3 + 1] + up * dt * (0.25 + (i % 5) * 0.08) + 9) % 9; p[i * 3] += Math.sin(t * 0.6 + i) * dt * 0.12 } at.needsUpdate = true })
    }
    this.sx ??= [1, 1, 0, 1]; this.rest(this.sx)
  }
  /** 가락 하나를 바닥에 놓는다. up이면 배가 위 */
  rest(s) { this.sticks.forEach((g, i) => { g.position.set(-1.5 + i, s[i] ? -0.03 : -0.18, LAND + (i % 2 ? 0.08 : -0.06)); g.rotation.set(0, (i - 1.5) * 0.07, s[i] ? Math.PI : 0, 'YXZ') }) }
  spot(st, c, i) { // 말 하나의 자리
    const q = st.pieces[c][i]
    if (q.p === DONE) return null
    if (q.p === 0) return V((c === 1 ? -1 : 1) * (2.9 - i * 0.62), -0.34, 3.56)
    const below = st.pieces[c].filter((o, k) => k < i && o.p === q.p).length; return POS[q.p].clone().setY(0.095 + below * 0.3)
  }
  place(st, jump) {
    this.st = st; for (const c of [1, 2]) this.men[c].forEach((g, i) => { const p = i < st.pieces[c].length && this.spot(st, c, i); g.visible = !!p; if (p) g.position.copy(p); g.scale.setScalar(1) })
    this.camera(jump)
  }
  resize() { this.camera() }
  camera(jump) { const s = this.api.stage; if (s.deco) s.frameFlat(V(0, 0, 1.55), 7, 9.3, s.vw > s.vh ? 0.95 : 1.12, { jump }) }
  play(prev, m, next) {
    const { stage, sfx, toast } = this.api, L = next.last
    this.marksOff()
    if (L.left !== undefined) { toast(next.phase === 'end' ? `${this.api.name(L.left)} 나갔어요` : `${this.api.name(L.left)} 나갔어요. 컴퓨터가 대신 해요`); return {} }
    if (L.s) {
      this.sx = L.s; let snd = 0; const spin = [5, 7, 6, 8]; sfx.tick(0.6)
      return { dur: next.dur, update: (t) => {
        this.sticks.forEach((g, i) => {
          const a = clamp((t - 0.1 - i * 0.03) / 0.95), b = clamp((t - 1.05 - i * 0.03) / 0.38), fin = L.s[i] ? Math.PI : 0, y = (L.s[i] ? -0.03 : -0.18) + 13 * a * (1 - a) + 1.5 * b * (1 - b), w = 1 - ease(a)
          g.position.set(lerp(Math.sin(a * 6 + i) * 0.5 * w, -1.5 + i, ease(a)), y, LAND - 1.6 * 4 * a * (1 - a) * 0.4)
          g.rotation.set(Math.sin(a * Math.PI) * 0.9 * (i % 2 ? 1 : -1), (i - 1.5) * 0.07 + w * (i - 1.5) * 1.4, fin + (1 - a) * Math.PI * spin[i] + Math.sin(b * Math.PI) * 0.5, 'YXZ')
        })
        if (!snd && t > 1.05) { snd = 1; sfx.wood(1); stage.shake(0.03) } if (snd === 1 && t > 1.17) { snd = 2; sfx.wood(0.7) }
        if (snd === 2 && t > 1.35) {
          snd = 3; const big = L.v >= 4, el = this.api.$('call'); el.textContent = YUT[L.v] + (big ? '!' : ''); el.className = big ? 'on big2' : 'on'; setTimeout(() => { el.className = '' }, 1100)
          if (big) { sfx.great(); stage.cheer(V(0, 0, LAND), 0.6); stage.shake(0.08) } else if (L.v < 0) sfx.bad(); else sfx.good()
        }
      }, end: () => this.rest(L.s) }
    }
    const men = L.group.map((i) => this.men[L.who][i]), from = L.group.map((i) => this.spot(prev, L.who, i)); let k0 = -1
    return { dur: next.dur, update: (t) => {
      const f = clamp((t - 0.12) / 0.24, 0, L.path.length), k = Math.min(L.path.length - 1, Math.floor(f)), u = f >= L.path.length ? 1 : f - k
      men.forEach((g, i) => {
        const a = k ? POS[L.path[k - 1]] : from[i], end = L.path[k] === DONE, b = end ? V(S + 1, 2.4, S + 1.2) : POS[L.path[k]], e = ease(u)
        g.position.set(lerp(a.x, b.x, e), lerp(k ? 0.095 : a.y, end ? b.y : 0.095, e) + Math.sin(u * Math.PI) * 0.5 + i * 0.3, lerp(a.z, b.z, e)); if (end) { g.scale.setScalar(Math.max(0.01, 1 - u * 0.95)) }
      })
      const landed = Math.floor(f); if (landed > k0 && landed > 0) {
        sfx.wood(0.5); const p = L.path[landed - 1]; if (p !== DONE) stage.spray(POS[p], { n: 4, up: 1.2, wide: 0.8, size: 0.14, life: 0.5 }); else { sfx.great(); stage.spray(V(S, 0.5, S), { n: 34, up: 5, wide: 2.2, size: 0.3, life: 1.3, colors: [0xffd95a, 0xffffff, COLORS[L.who]] }); toast('말이 났어요!') }
        if (landed === L.path.length && L.caught.length) { const c = 3 - L.who; sfx.boom(0.5); stage.shake(0.14); stage.spray(POS[p], { n: 26, up: 4, wide: 3, size: 0.28, colors: [COLORS[c], 0xffffff, 0xffd95a] }); toast('잡았다! 한 번 더'); this.fly = { t, c, list: L.caught, p: POS[p] } }
      }
      k0 = Math.max(k0, landed)
      if (this.fly) { const q = clamp((t - this.fly.t) / 0.6); for (const i of this.fly.list) { const h = V((this.fly.c === 1 ? -1 : 1) * (2.9 - i * 0.62), -0.34, 3.56), g = this.men[this.fly.c][i]; g.position.lerpVectors(this.fly.p, h, ease(q)); g.position.y += Math.sin(q * Math.PI) * 2.2; g.rotation.x = q * 6.283 } }
    }, end: () => { this.fly = null; for (const c of [1, 2]) for (const g of this.men[c]) g.rotation.x = 0 } }
  }
  inset(narrow) { return narrow ? { left: 0, right: 0, top: this.st?.n > 2 ? 198 : 146, bottom: 140 } : { left: 60, right: 150, top: this.st?.n > 2 ? 118 : innerHeight < 480 ? 50 : 76, bottom: innerHeight < 480 ? 46 : 70 } }
  marksOff() { this.marks.forEach((m) => { m.visible = false }); this.steps.forEach((m) => { m.visible = false }); this.opts = [] }
  turn(st, mode) {
    this.mode = mode; this.st = st; this.marksOff(); document.body.style.setProperty('--top', st.n > 2 ? '104px' : '54px')
    const { $ } = this.api, me = mode === 'me'
    $('throw').hidden = !(me && st.owed); $('throw').parentElement.hidden = !me
    this.val = null; this.choose()
  }
  /** 고른 윷으로 갈 수 있는 말과 자리를 보여 준다 */
  choose(v) {
    const { $ } = this.api, st = this.st, all = this.mode === 'me' ? options(st) : [], vals = [...new Set(all.map((o) => o.v))]
    this.val = v ?? vals[0]; this.marksOff(); this.opts = all.filter((o) => o.v === this.val)
    $('pool').replaceChildren(...(st.pool ?? []).map((q) => { const b = document.createElement('button'); b.textContent = YUT[q]; b.disabled = !vals.includes(q); if (q === this.val && vals.length) b.className = 'sel'; b.onclick = () => this.choose(q); return b }))
    $('pool').hidden = !st.pool?.length || this.mode === 'end' || this.mode === 'idle'
    let n = 0
    this.opts.forEach((o, j) => { const m = this.marks[j], q = o.to === DONE ? POS[0] : POS[o.to]; m.visible = true; m.position.copy(q).setY(0.12); m.material.color.set(o.to === DONE ? 0xffd95a : 0x7dffb0); for (const s of o.path.slice(0, -1)) if (n < 20) { const d = this.steps[n++]; d.visible = true; d.position.copy(POS[s]).setY(0.2) } })
  }
  tap(e) {
    if (this.mode !== 'me') return
    const { stage, api } = this, st = this.st, S0 = this.api.stage
    if (st.owed) { if (S0.pick(e, this.sticks.map((g) => ({ p: g.position })), 70)) this.api.play('t'); return }
    const list = this.opts.flatMap((o) => [{ o, p: this.spot(st, st.team, o.i) ?? POS[0] }, { o, p: (o.to === DONE ? POS[0] : POS[o.to]).clone() }]), hit = S0.pick(e, list, 46)
    if (hit) this.api.play(hit.o.m)
  }
  tick() {
    const t = this.api.stage.t
    if (this.mode === 'me' && !this.api.busy && this.st) {
      this.marks.forEach((m) => { if (m.visible) m.scale.setScalar(1 + Math.sin(t * 5) * 0.1) })
      const mine = this.st.pieces[this.st.team]
      mine.forEach((q, i) => { const p = this.spot(this.st, this.st.team, i), on = this.opts.some((o) => o.i === i || (q.p && mine[o.i].p === q.p)); if (p) { const g = this.men[this.st.team][i]; g.position.copy(p); if (on) g.position.y += 0.1 + Math.abs(Math.sin(t * 4)) * 0.16; g.userData.h.material.opacity = on ? 0.9 : 0.35 } })
    }
  }
  cheer() { this.api.stage.cheer(V(0, 0.4, 0)) }
  plate(st, i) { const p = st.pieces[teamOf(i)], n = p.filter((q) => q.p === DONE).length; return { score: `${n}/${p.length}`, sub: st.gone[i] ? '컴퓨터가 대신' : '', tag: st.n > 2 ? TEAMS[i % 2] : '', win: st.winner === teamOf(i) } }
  status(st) { const { mine, name, hotseat } = this.api; if (st.turn < 0) return ''; const who = hotseat ? `${name(st.turn)}: ` : ''; if (!hotseat && st.turn !== mine) return `${name(st.turn)} 차례`; return who + (this.mode === 'busy' ? '' : st.owed ? (st.pool.length ? '한 번 더 던지세요' : '윷을 던지세요') : `${YUT[this.val] ?? ''}: 움직일 말을 누르세요`) }
  final(st, i) { return st.gone[i] ? '나감' : `${st.pieces[teamOf(i)].filter((q) => q.p === DONE).length}개 골인` }
}
const TEAMS = ['빨강', '파랑']
document.body.classList.add('fixed')
runCrowd({ net: 'yut4', title: '윷놀이', lead: '던지고, 업고, 잡으세요. 1대1 또는 2대2.', RULES, Table, ranks, max: MAX, sizes: [2, 4], size: 4, teams: TEAMS, themes, View, colors: [COLORS[1], COLORS[2], COLORS[1], COLORS[2]], localName: (i) => `${TEAMS[i % 2]} ${i < 2 ? 1 : 2}번`, lostText: '졌어요',
  hud: '<div id="call" aria-live="polite"></div><div id="pool" hidden></div><div class="act"><button id="throw" class="primary big">던지기</button></div>' })

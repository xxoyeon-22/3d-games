import { MAX, RULES, HANDS, limits, nameOf, ranks, replay } from './rules.js'
import { Table } from './table.js'
import { runCrowd } from '../shared/crowd.js'
import { THREE, V, rng, canvas, clamp, ease, lerp, hex } from '../shared/stage.js'
import { guide } from './guide.js'
import './style.css'
const COLORS = [0xff4a5a, 0x3ea0ff, 0x3ddc84, 0xffc83a, 0xb06bff, 0xff8a3a, 0x2fd6d0]
const themes = {
  royal: { name: '블랙 골드', swatch: 'radial-gradient(ellipse at 50% 60%,#0f6a4a 40%,#e0a83a 41% 46%,#0000 47%),linear-gradient(#0a0a0e,#2a2010)', ui: '#0b0a0c', sky: [0x040405, 0x2c2010, 0x060504], fog: [22, 60], glint: 0xffe6a6, key: 2.8, keyColor: 0xfff0d6, bokeh: [0xffcf6a, 0xffe9b8, 0xffa84a],
    env: { sky: 0x1a1610, lamp: 0xfff0cc, back: 0xffb84a, left: 0xffd27a, right: 0xffe0a0, floor: 0x3a2e1a }, floor: 0x0a0806, felt: ['#12805a', '#06402c'], ink: '#e9c06a', rail: 0x15100e, trim: 0xe6b04a, metal: 1, back: ['#14110c', '#e6b04a'], chandelier: true },
  ruby: { name: '루비 벨벳', swatch: 'radial-gradient(ellipse at 50% 60%,#a3122c 40%,#ffd9c0 41% 46%,#0000 47%),linear-gradient(#22060e,#5a1020)', ui: '#1b050c', sky: [0x0c0206, 0x4a0c1c, 0x100307], fog: [22, 60], glint: 0xffd6d0, key: 2.8, keyColor: 0xffe8e0, bokeh: [0xff7a6a, 0xffc09a, 0xff4a6a],
    env: { sky: 0x2a0c14, lamp: 0xffe6dc, back: 0xff5a5a, left: 0xff8ab0, right: 0xffc89a, floor: 0x5a1a2a }, floor: 0x12040a, felt: ['#a8152f', '#4e0716'], ink: '#ffc9a8', rail: 0x2a0a10, trim: 0xffb69a, metal: 1, back: ['#5a0a1c', '#ffcdb0'], chandelier: true },
  neon: { name: '네온 라운지', swatch: 'radial-gradient(ellipse at 50% 60%,#1c1258 38%,#ff2fd0 41% 45%,#0000 48%),linear-gradient(#07031a,#1a5a8a)', ui: '#070318', sky: [0x03010a, 0x2a0e5a, 0x05020f], stars: true, glint: 0xffc4f4, key: 2, bokeh: [0xff2fd0, 0x19e6ff, 0x8a5bff], glow: true,
    env: { sky: 0x10062a, lamp: 0xffb0f0, back: 0x19e6ff, left: 0xff2fd0, right: 0x7a4dff, floor: 0x2a1a68 }, floor: 0x07031a, felt: ['#2a1a86', '#0e0838'], ink: '#19e6ff', rail: 0x0c0626, trim: 0xff2fd0, metal: 0, back: ['#160a40', '#19e6ff'] },
}
const CW = 0.92, CH = 1.3, DECK = V(0, 0.25, -1.1), RANK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], SUIT = ['♠', '♥', '♦', '♣'], CHIPS = [[500, 0x7a3cff], [100, 0x15181f], [25, 0x17a35a], [5, 0xe0303c]]
const won = (n) => Math.round(n).toLocaleString('ko-KR'), total = (st) => st.pot + st.bet.reduce((a, b) => a + b, 0)
// 상대 자리(내 왼쪽부터 시계 방향). 화면이 넓을 때와 좁을 때 테이블 모양이 다르다
const flip = (a) => [...a, ...a.filter(([x]) => x).reverse().map(([x, z]) => [-x, z])]
const WIDE = [[], [[0, -2.95]], flip([[-3.3, -2.3]]), flip([[-4.8, -0.4], [0, -2.95]]), flip([[-4.7, 0.9], [-2.1, -2.9]]), flip([[-4.6, 1.3], [-4.3, -1.7], [0, -2.95]]), flip([[-4.3, 1.75], [-4.9, -0.55], [-2.1, -2.9]])]
const TALL = [[], [[0, -3.95]], flip([[-1.75, -3.5]]), flip([[-2.75, -1.9], [0, -4]]), flip([[-2.75, 1.8], [-1.75, -3.5]]), flip([[-2.75, 1.8], [-2.75, -1.75], [0, -4]]), flip([[-2.75, 1.8], [-2.75, -1.75], [-1.35, -4]])]

class View {
  constructor(api) {
    this.api = api; this.mode = 'idle'; this.faces = {}; this.peek = false; this.amount = 0; this.cur = null; this.unpaid = null; this.win = null
    const { $ } = api, learn = document.createElement('button')
    this.guide = guide(HANDS); learn.id = 'learn'; learn.type = 'button'; learn.textContent = '처음이라면: 족보와 하는 법'; document.querySelector('.count').after(learn)
    learn.onclick = () => { this.guide.mark(-1); this.guide.show('how') }; $('help').onclick = () => { this.guide.mark(HANDS.indexOf(this.made())); this.guide.show('rank') }
    $('fold').onclick = () => api.play('f'); $('call').onclick = () => api.play('c'); $('raise').onclick = () => api.play('r' + this.amount)
    $('bet').oninput = () => this.set(this.slide(+$('bet').value))
    $('sizes').onclick = (e) => { const k = e.target.closest('button')?.dataset.k; if (!k || this.mode !== 'me') return; const st = this.st, L = limits(st); this.set(k === 'all' ? L.max : st.cur + Math.round((total(st) + L.call) * +k)) }
    const pk = $('peek'), on = (v) => (e) => { e.preventDefault(); this.peek = v; this.goal() }
    pk.onpointerdown = on(true); pk.onpointerup = pk.onpointerleave = pk.onpointercancel = on(false); pk.oncontextmenu = (e) => e.preventDefault()
    pk.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') on(true)(e) }; pk.onkeyup = on(false)
    addEventListener('keydown', (e) => { if (this.mode !== 'me' || this.guide.open || e.repeat || /BUTTON|INPUT/.test(e.target.tagName)) return; const L = limits(this.st); if (/^[fFㄹ]$/.test(e.key) && L.call) api.play('f'); else if (/^[cCㅊ ]$/.test(e.key)) { e.preventDefault(); api.play('c') } else if (/^[rRㄱ]$/.test(e.key) && L.can) api.play('r' + this.amount) })
  }
  inset(narrow) { const low = innerHeight < 480; return narrow ? { left: 0, right: 0, top: 52, bottom: 196 } : { left: 0, right: 0, top: low ? 40 : 62, bottom: low ? 100 : 196 } }
  /** 막대는 작은 금액 쪽을 넓게 쓴다 */
  slide(v) { const L = limits(this.st), k = (v / 100) ** 2; return v >= 100 ? L.max : L.min + (L.max - L.min) * k }
  set(v) {
    const { $ } = this.api, st = this.st, L = limits(st), step = st.bb / 4; this.amount = v >= L.max ? L.max : clamp(Math.round(v / step) * step, L.min, L.max)
    $('bet').value = L.max > L.min ? Math.sqrt((this.amount - L.min) / (L.max - L.min)) * 100 : 100; $('raise').textContent = this.amount === st.bet[st.turn] + st.stack[st.turn] ? `올인 ${won(this.amount)}` : `${st.cur ? '레이즈' : '벳'} ${won(this.amount)}`
  }
  face(c) {
    return (this.faces[c] ??= canvas(256, 362, (g, w, h) => {
      const r = c % 13, q = (c / 13) | 0, col = q === 1 || q === 2 ? '#d3182e' : '#12161f'; const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#eceff6'); g.fillStyle = bg; g.fillRect(0, 0, w, h)
      g.strokeStyle = '#c9a24a'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'
      const corner = () => { g.font = `${r === 8 ? 76 : 88}px 'Black Han Sans', Georgia, serif`; g.fillText(RANK[r], 56, 62); g.font = '62px Georgia, serif'; g.fillText(SUIT[q] + '\uFE0E', 56, 126) }
      corner(); g.save(); g.translate(w, h); g.rotate(Math.PI); corner(); g.restore()
      g.save(); g.shadowColor = '#0003'; g.shadowBlur = 12; g.shadowOffsetY = 4
      if (r >= 9) { g.font = "150px 'Black Han Sans', Georgia, serif"; g.globalAlpha = 0.14; for (let i = 0; i < 8; i++) { g.save(); g.translate(w / 2, h / 2); g.rotate((i / 8) * 6.283); g.fillRect(-5, -92, 10, 70); g.restore() } g.globalAlpha = 1 }
      g.font = '170px Georgia, serif'; g.fillText(SUIT[q] + '\uFE0E', w / 2, h / 2 + 8); g.restore()
    }))
  }
  build(T) {
    const { stage } = this.api, D = stage.deco; this.T = T; this.faces = {}; const wide = this.wide = stage.vw > stage.vh * 1.15, RX = this.RX = wide ? 5.3 : 3.3, RZ = this.RZ = wide ? 2.95 : 4.15
    stage.shadow(wide ? 7 : 6, V(0, 0, 0)); stage.bokeh(T.bokeh, { n: 90, r0: 11, r1: 26, y0: -3 })
    stage.mirror(new THREE.CircleGeometry(40, 48), -1.5, new THREE.MeshPhysicalMaterial({ color: T.floor, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, opacity: 0.62 }))
    const oval = (rx, rz) => { const s = new THREE.Shape(); s.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0); return s }
    const art = canvas(1024, Math.round((1024 * RZ) / RX), (g, w, h) => {
      const q = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, h * 0.55); q.addColorStop(0, T.felt[0]); q.addColorStop(1, T.felt[1]); g.fillStyle = q; g.fillRect(0, 0, w, h); const r = rng(4)
      for (let i = 0; i < 30000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},.045)`; g.fillRect(r() * w, r() * h, 2, 2) }
      g.strokeStyle = g.fillStyle = T.ink; if (T.glow) { g.shadowColor = T.ink; g.shadowBlur = 18 }
      const el = (k, lw, a) => { g.globalAlpha = a; g.lineWidth = lw; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.5 * k, h * 0.5 * k, 0, 0, 7); g.stroke() }; el(0.9, 6, 0.8); el(0.875, 2, 0.6)
      g.globalAlpha = 0.5; g.lineWidth = 3; for (let i = 0; i < 5; i++) { const u = w / (2 * RX), x = w / 2 + (i - 2) * 1.02 * u, cw = 0.95 * u, ch = 1.33 * u; g.beginPath(); g.roundRect(x - cw / 2, h / 2 - ch / 2, cw, ch, 14); g.stroke() }
    })
    const fg = new THREE.ShapeGeometry(oval(RX, RZ), 72), uv = fg.attributes.uv, ps = fg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / (2 * RX) + 0.5, ps.getY(i) / (2 * RZ) + 0.5)
    const felt = new THREE.Mesh(fg.rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: art, roughness: T.glow ? 0.3 : 0.85, clearcoat: T.glow ? 0.8 : 0.12, sheen: T.glow ? 0 : 1, sheenColor: new THREE.Color(T.felt[0]), sheenRoughness: 0.5, ...(T.glow ? { emissive: 0xffffff, emissiveMap: art, emissiveIntensity: 0.35 } : {}) })); felt.receiveShadow = true; D.add(felt)
    const ring = (a, b, d, y, mat, bev) => { const s = oval(RX + b, RZ + b); s.holes.push(oval(RX + a, RZ + a)); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 8, curveSegments: 80 }).rotateX(-Math.PI / 2), mat); m.position.y = y; m.castShadow = m.receiveShadow = true; D.add(m); return m }
    const trim = new THREE.MeshPhysicalMaterial({ color: T.trim, metalness: T.metal, roughness: 0.12, clearcoat: 1, envMapIntensity: 1.6, ...(T.glow ? { emissive: T.trim, emissiveIntensity: 1.6 } : {}) }), leather = new THREE.MeshPhysicalMaterial({ color: T.rail, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 })
    ring(0.02, 0.05, 0.05, 0, trim, 0.02); ring(0.2, 0.52, 0.1, -0.02, leather, 0.13); ring(0.68, 0.74, 0.04, -0.1, trim, 0.03)
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(oval(RX + 0.55, RZ + 0.55), { depth: 0.3, bevelEnabled: false, curveSegments: 60 }).rotateX(-Math.PI / 2), leather); body.position.y = -0.36; D.add(body)
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), trim); m.position.set(Math.cos(a) * (RX + 0.62), 0.02, Math.sin(a) * (RZ + 0.62)); D.add(m); if (i % 5 === 0) stage.sparkle.push({ m, r: 0.05, y: 0.05, s: 0.8 }) }
    // 카드
    const back = canvas(256, 362, (g, w, h) => { g.fillStyle = T.back[0]; g.fillRect(0, 0, w, h); g.strokeStyle = T.back[1]; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); g.lineWidth = 1.6; g.globalAlpha = 0.75; g.save(); g.beginPath(); g.rect(22, 22, w - 44, h - 44); g.clip(); for (let i = -h; i < w + h; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i, 0); g.lineTo(i - h, h); g.stroke() } g.restore(); g.globalAlpha = 1; g.fillStyle = T.back[0]; g.beginPath(); g.arc(w / 2, h / 2, 56, 0, 7); g.fill(); g.lineWidth = 5; g.stroke(); g.fillStyle = T.back[1]; g.font = '76px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♠\uFE0E', w / 2, h / 2 + 5) })
    const rr = (() => { const s = new THREE.Shape(), x = CW / 2, y = CH / 2, q = 0.085; s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.quadraticCurveTo(x, -y, x, -y + q); s.lineTo(x, y - q); s.quadraticCurveTo(x, y, x - q, y); s.lineTo(-x + q, y); s.quadraticCurveTo(-x, y, -x, y - q); s.lineTo(-x, -y + q); s.quadraticCurveTo(-x, -y, -x + q, -y); return s })()
    const sheet = () => { const g = new THREE.ShapeGeometry(rr, 8), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / CW + 0.5, p.getY(i) / CH + 0.5); return g }, front = sheet().rotateX(-Math.PI / 2).translate(0, 0.02, 0), rear = sheet().rotateX(-Math.PI / 2).rotateZ(Math.PI).translate(0, -0.02, 0), side = new THREE.ExtrudeGeometry(rr, { depth: 0.02, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.01, 0)
    const backM = new THREE.MeshPhysicalMaterial({ map: back, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.8, iridescenceIOR: 1.5 }), sideM = new THREE.MeshStandardMaterial({ color: 0xf3f3f6 })
    this.cards = Array.from({ length: 19 }, () => { const g = new THREE.Group(), f = new THREE.Mesh(front, new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.5 })), b = new THREE.Mesh(rear, backM), e = new THREE.Mesh(side, sideM), h = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.5).rotateX(-Math.PI / 2), stage.glowMat(stage.haze, 0xffd95a, 0, THREE.MeshBasicMaterial)); e.castShadow = true; g.add(e, f, b); D.add(g, h); g.userData = { f, h, c: null }; g.position.copy(DECK); g.visible = false; g.quaternion.setFromEuler(new THREE.Euler(0, 0, Math.PI)); stage.sparkle.push({ m: g, r: 0.35, y: 0.05, s: 0.8 }); return g })
    // 칩
    const chipMat = CHIPS.map(([, c]) => { const t = canvas(256, 256, (g, w) => { g.fillStyle = hex(c); g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-15, -128, 30, 30) } g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 82, 0, 7); g.stroke(); g.fillStyle = T.metal ? '#ffd98a' : '#fff'; g.font = '92px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♠\uFE0E', 0, 6) }), e = canvas(256, 16, (g, w, h) => { g.fillStyle = hex(c); g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) g.fillRect(i * 32, 0, 13, h) }), o = { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }; const top = new THREE.MeshPhysicalMaterial({ map: t, ...o }); return [new THREE.MeshPhysicalMaterial({ map: e, ...o }), top, top] }), cg = new THREE.CylinderGeometry(0.19, 0.19, 0.05, 36)
    const pile = () => { const g = new THREE.Group(); g.userData.m = Array.from({ length: 34 }, () => { const m = new THREE.Mesh(cg, chipMat[0]); m.castShadow = true; m.receiveShadow = true; m.visible = false; g.add(m); return m }); D.add(g); return g }
    this.chipMat = chipMat; this.piles = { me: pile(), pot: pile() }; for (let i = 0; i < 7; i++) this.piles['b' + i] = pile()
    this.btn = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 40), [trim, new THREE.MeshPhysicalMaterial({ roughness: 0.15, clearcoat: 1, map: canvas(128, 128, (g, w) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.fillStyle = '#111'; g.font = "78px 'Black Han Sans', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(w / 2, w / 2 + 4); g.rotate(-Math.PI / 2); g.fillText('D', 0, 0); g.restore() }) }), trim]); this.btn.rotation.y = -Math.PI / 2; this.btn.castShadow = true; D.add(this.btn)
    stage.glints(150, (r) => { const a = r() * 6.283, k = Math.sqrt(r()); return [Math.cos(a) * k * RX, 0.01, Math.sin(a) * k * RZ] }, T.glint, 0.2)
    if (T.chandelier) for (const [x, z] of [[-6, -9], [0, -11], [6, -9]]) { const g = new THREE.Group(); for (const [R, y, n] of [[1.6, 0, 16], [1, 0.6, 10], [0.45, 1.1, 5]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 10, 48).rotateX(Math.PI / 2), trim); t.position.y = y; g.add(t); for (let k = 0; k < n; k++) { const a = (k / n) * 6.283, s = stage.sprite(stage.star, T.glint, 0.95); s.position.set(Math.cos(a) * R, y + 0.1, Math.sin(a) * R); s.scale.setScalar(0.75); g.add(s); if (k % 2) stage.anim.push((q) => s.scale.setScalar(0.6 + 0.3 * Math.sin(q * 2 + k + x))) } } const h = stage.sprite(stage.haze, T.glint, 0.35); h.scale.setScalar(6); g.add(h); g.position.set(x, 1.4, z); D.add(g) }
    if (T.glow) for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(5.5 + i * 1.3, 0.05, 8, 90), new THREE.MeshBasicMaterial({ color: [0xff2fd0, 0x19e6ff][i % 2], toneMapped: false })); m.position.set(0, -0.5, -8 - i * 2.2); D.add(m) }
  }
  stack(k, n) { // 금액을 칩 더미로
    const ms = this.piles[k].userData.m, list = []; let rest = Math.round(n); CHIPS.forEach(([v], i) => { let q = Math.floor(rest / v); rest -= q * v; while (q-- > 0 && list.length < ms.length) list.push(i) })
    if (rest > 0 && list.length < ms.length) list.push(3); const cols = Math.min(4, Math.ceil(list.length / 8)) || 1, at = [[0, 0], [0.41, 0], [0.2, 0.36], [0.61, 0.36]]
    ms.forEach((m, i) => { m.visible = i < list.length; if (!m.visible) return; const c = Math.min(cols - 1, Math.floor(i / 8)), h = i - c * 8; m.material = this.chipMat[list[i]]; m.position.set(at[c][0] - (cols > 1 ? 0.2 : 0) + Math.sin(i * 7) * 0.012, 0.03 + h * 0.052, at[c][1] + Math.cos(i * 5) * 0.012); m.rotation.y = i * 1.3 })
  }
  get low() { return Math.max(0, this.api.mine) } // 화면 아래쪽에 앉은 자리
  /** 자리 i의 이름표, 카드, 건 칩이 놓일 곳 */
  spot(i, n) {
    const k = (i - this.low + n) % n, w = this.wide
    if (!k) return { me: true, label: V(0, 0, w ? 3.35 : 4.6), cards: V(0, 0.36, w ? 1.95 : 3.05), bet: w ? V(1.75, 0, 1.15) : V(0, 0, 1.65), stack: w ? V(-1.75, 0, 2.05) : V(-1.75, 0, 2.95) }
    const [x, z] = (w ? WIDE : TALL)[n - 1][k - 1], side = Math.abs(x) > (w ? 4 : 2.3), cards = side ? V(x - Math.sign(x) * (w ? 1.5 : 1.35), 0.05, z) : V(x, 0.05, z + (w ? 0.95 : 0.95)), bet = V(cards.x * 0.6, 0, cards.z * 0.6)
    if (Math.abs(bet.x) < 2.9 && Math.abs(bet.z) < 0.98) bet.z = (cards.z < 0 ? -1 : 1) * 0.98; if (!cards.x) { bet.x = 0.75; bet.z = cards.z * 0.75 }
    return { label: V(x, 0, z), cards, bet, stack: V(x, 0, z) }
  }
  /** 카드가 가야 할 곳: 바닥 0~4, 자리 i는 5+2i, 6+2i */
  goal() {
    const st = this.cur; if (!st || !this.cards) return
    const { api } = this, five = this.win?.best?.length ? this.win.best : null
    this.cards.forEach((g, c) => {
      const u = g.userData, i = c < 5 ? -1 : (c - 5) >> 1, k = c < 5 ? c : (c - 5) % 2; let card = null, p, tilt = 0, yaw = 0, on = false, scale = 1
      if (i < 0) { card = st.board[k] ?? null; on = card !== null; p = V((k - 2) * 1.02, 0.03, 0) } else if (i < st.n) {
        on = st.in[i] && !st.fold[i]; const P = this.spot(i, st.n), peek = api.hotseat && this.peek && i === st.turn, h = st.show[i] ?? (api.demo || i === api.mine || peek ? api.hole(i) : null); card = on ? h?.[k] ?? null : null
        scale = P.me ? 1.2 : peek ? 1.2 : st.show[i] ? 0.76 : 0.62; p = P.cards.clone(); p.x += (k - 0.5) * (P.me ? 1.13 : peek ? 1.13 : st.show[i] ? 0.62 : 0.46); if (!P.me && (peek || st.show[i])) { const near = peek ? 0.8 : 0.32; if (Math.abs(p.z - P.label.z) < 0.3) p.x -= Math.sign(p.x) * near; else p.z += near } if (peek) p.y = 0.6; else if (st.show[i] && !P.me) p.y = 0.09 + k * 0.02; else if (!P.me) p.y += k * 0.02
        tilt = P.me ? 0.42 : 0; yaw = (0.5 - k) * (P.me ? 0.1 : 0.14)
      }
      const win = !!five && card !== null && five.includes(card) && (i < 0 || this.win.seats.includes(i))
      u.p = on ? p : DECK.clone(); if (win) u.p.y += 0.16; u.on = on; u.up = on && card !== null; u.win = win; u.dim = !!five && !win; u.wait ??= 0; u.scale = on ? scale : 0.5
      if (card !== null && u.c !== card) { u.c = card; u.f.material.map = this.face(card); u.f.material.needsUpdate = true }
      u.q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, u.up ? 0 : Math.PI)))
    })
  }
  chips(st) {
    const me = this.spot(this.low, st.n); this.stack('me', st.stack[this.low]); this.piles.me.position.copy(me.stack)
    for (let i = 0; i < 7; i++) { this.stack('b' + i, st.bet[i] ?? 0); if (i < st.n) this.piles['b' + i].position.copy(this.spot(i, st.n).bet) }
    this.stack('pot', st.pot); this.piles.pot.position.copy(this.potAt); const b = this.spot(st.btn, st.n); this.btn.position.copy(b.me ? V(1.75, 0.04, this.wide ? 1.75 : 2.5) : b.cards.clone().lerp(b.bet, 0.35).add(V(b.cards.x > 0 ? -0.42 : 0.42, 0, 0))); this.btn.position.y = 0.04; this.potText(total(st))
  }
  potText(n) { this.api.$('pot').textContent = n ? won(n) : '' }
  place(st, jump) { this.st = this.cur = st; this.unpaid = null; if (st.phase !== 'done' && st.phase !== 'end') this.win = null; this.chips(st); this.goal(); if (jump) for (const g of this.cards) { const u = g.userData; g.position.copy(u.p); g.quaternion.copy(u.q); g.scale.setScalar(u.scale); u.wait = 0 } this.camera(jump); this.label() }
  resize() { const s = this.api.stage; if (s.deco && this.cur && (s.vw > s.vh * 1.15) !== this.wide) return void setTimeout(() => { if ((s.vw > s.vh * 1.15) !== this.wide) this.api.rebuild() }); this.camera() }
  camera(jump) { const s = this.api.stage; if (!s.deco) return; if (this.wide) s.frameFlat(V(0, 0, 0.1), 12.4, 7, 1.02, { jump }); else s.frameFlat(V(0, 0, 0.25), 8.1, 9.7, 1.12, { jump }) }
  /** 지금 내 패로 만든 족보. 화면을 함께 보는 한 화면에서는 알려 주지 않는다 */
  made() { const st = this.cur, me = this.api.mine, h = st && me >= 0 && st.in[me] && !st.fold[me] ? this.api.hole(me) : null; return h ? nameOf([...h, ...st.board]) : '' }
  label() { const st = this.cur, h = this.made() ? this.api.hole(this.api.mine) : null; this.api.$('hand').textContent = h && !st.out ? (st.board.length ? this.made() : h[0] % 13 === h[1] % 13 ? '포켓 페어' : '') : '' }
  deal(st) {
    const { sfx } = this.api; this.st = this.cur = st; this.win = this.unpaid = null; this.chips(st); this.goal(); let step = 0; const order = []; for (let k = 0; k < 2; k++) for (let q = 0; q < st.n; q++) { const i = (st.btn + 1 + q) % st.n; if (st.in[i]) order.push(5 + 2 * i + k) }
    this.cards.forEach((g, c) => { const u = g.userData, w = order.indexOf(c); g.position.copy(DECK); g.quaternion.setFromEuler(new THREE.Euler(0, 0, Math.PI)); g.visible = false; u.wait = w < 0 ? 0 : 0.15 + w * 0.08 })
    return { update: (t) => { while (step < order.length && t > 0.15 + step * 0.08) { step++; sfx.wood(0.2) } }, end: () => this.label() }
  }
  play(prev, m, st) {
    const { stage, sfx, toast, name } = this.api, k = m[0], me = prev.turn; this.cur = st; let step = 0
    const fly = (key, a, b, t) => { this.piles[key].position.lerpVectors(a, b, ease(t)); this.piles[key].position.y = Math.sin(clamp(t) * Math.PI) * 0.45 }, S = (i) => this.spot(i, st.n)
    if (k === 'L') { this.goal(); toast(`${name(st.last.who)} 나갔어요`); return {} }
    if (k === 'B') { const from = prev.board.length; this.goal(); for (let i = from; i < st.board.length; i++) this.cards[i].userData.wait = (i - from) * 0.2; return { update: (t) => { if (step < st.board.length - from && t > step * 0.2 + 0.1) { stage.spray(V((from + step - 2) * 1.02, 0.1, 0), { n: 5, up: 1.4, wide: 1, size: 0.16, life: 0.6, colors: [this.T.glint] }); step++; sfx.wood(0.35) } }, end: () => this.label() } }
    if (prev.phase === 'bet') {
      const put = k === 'c' ? limits(prev).call : k === 'r' ? +m.slice(1) - prev.bet[me] : 0, over = st.phase !== 'bet', all = put && put === prev.stack[me]
      if (put) { sfx.wood(0.8); this.stack('b' + me, prev.bet[me] + put); if (me === this.low) this.stack('me', prev.stack[me] - put) } else if (k === 'f') { this.goal(); this.label(); sfx.tick(0.6) } else sfx.wood(0.4)
      if (all) { stage.shake(0.06); sfx.good(); toast(`${name(me)} 올인!`) }
      this.potText(total(prev) + put)
      return { update: (t) => { if (put) fly('b' + me, S(me).stack, S(me).bet, t / 0.32); if (over) { const q = (t - (put ? 0.34 : 0.08)) / 0.3; if (q > 0) for (let i = 0; i < st.n; i++) if (prev.bet[i] || i === me) fly('b' + i, S(i).bet, this.potAt, q) } } }
    }
    if (k === 'W' || k === 'S') {
      const { wins, gain } = st.out, show = k === 'S', t0 = show ? 0.8 : 0.05, each = show ? 0.9 : 0.5, pay = st.dur - (show ? 1.2 : 0.9); let cur = -1, paid = false; this.unpaid = gain; this.goal(); if (show) sfx.wood(0.6)
      return { update: (t) => {
        const w = Math.min(wins.length - 1, Math.floor((t - t0) / each))
        if (t >= t0 && w > cur) {
          cur = w; const v = wins[w], who = v.seats.map(name).join(', '); this.win = v; this.goal(); this.api.$('call2').textContent = v.name; this.api.$('call2').className = v.name ? 'on' : ''
          toast(v.side ? `${who} ${won(v.n)} 돌려받음` : v.seats.length > 1 ? `${who} 팟 ${won(v.n)} 나눠 가짐` : `${who} ${w ? '사이드팟' : '팟'} ${won(v.n)}`); if (show && !v.side) { sfx.great(); const P = S(v.seats[0]).cards; stage.cheer(V(P.x, 0.2, P.z), 0.45) } else sfx.good()
        }
        if (t > pay) { const q = clamp((t - pay) / 0.55), to = gain.indexOf(Math.max(...gain)); fly('pot', this.potAt, S(to).stack, q); if (q === 1 && !paid) { paid = true; this.unpaid = null; this.stack('pot', 0); this.stack('me', st.stack[this.low]); this.potText(0); sfx.wood(0.8); this.api.refresh(); const mine = this.api.mine; if (mine >= 0 && !prev.gone[mine] && st.in[mine] && !st.stack[mine] && st.phase !== 'end') toast(`탈락했어요. ${ranks(st)[mine]}등`) } }
      }, end: () => { this.api.$('call2').className = '' } }
    }
    return {}
  }
  turn(st, mode) {
    this.mode = mode; this.st = st; const { $, hotseat } = this.api, me = mode === 'me'; $('panel').hidden = !me; $('peek').hidden = !(hotseat && me); if (hotseat && me) $('peek').textContent = `${this.api.name(st.turn)} 패 보기 (꾹)`; this.peek = false
    if (me) {
      const L = limits(st), all = L.call && L.call >= st.stack[st.turn]; $('fold').disabled = !L.call; $('call').textContent = all ? `올인 콜 ${won(L.call)}` : L.call ? `콜 ${won(L.call)}` : '체크'; $('raise').hidden = !L.can; $('more').hidden = !L.can
      if (L.can) this.set(L.min)
      if (this.api.mine >= 0) this.api.sfx.tick(1)
    }
  }
  tick(dt) {
    if (!this.cards || !this.cur) return
    const k = 1 - Math.exp(-dt * 9), s = this.api.stage, t = s.t, n = this.cur.n
    this.cards.forEach((g) => { const u = g.userData; if (!u.p) return; if (u.wait > 0) { u.wait -= dt; return } const d = Math.hypot(g.position.x - u.p.x, g.position.z - u.p.z); g.position.lerp(u.p, k); if (d > 0.05) g.position.y = Math.max(g.position.y, u.p.y + Math.min(0.5, d * 0.35)); const a = g.quaternion.angleTo(u.q); g.quaternion.slerp(u.q, k); if (a > 0.3) g.position.y = Math.max(g.position.y, 0.3 + Math.sin(Math.min(a, Math.PI)) * 0.42); g.scale.setScalar(lerp(g.scale.x, u.scale ?? 1, k)); g.visible = u.on || d > 0.06; u.h.position.set(g.position.x, 0.02, g.position.z); u.h.visible = g.visible; u.h.material.opacity = lerp(u.h.material.opacity, u.win ? 0.75 + Math.sin(t * 5) * 0.2 : 0, k); u.f.material.color.setScalar(lerp(u.f.material.color.r, u.dim && u.on ? 0.42 : 1, k)) })
    if (document.body.dataset.screen !== 'game') return
    this.els ??= this.api.seats(); s.camera.updateMatrixWorld()
    this.els.forEach((el, i) => { if (i >= n || el.hidden) return; const [x, y] = s.project(this.spot(i, n).label), w = el.offsetWidth, h = el.offsetHeight; el.style.transform = `translate(${clamp(x - w / 2, 4, s.w - w - 4).toFixed(1)}px,${Math.max(this.wide ? 6 : 40, y - h / 2).toFixed(1)}px)` })
    const [x, y] = s.project(this.potAt.clone().add(V(0.42, 0, 0))); this.api.$('pot').style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateY(-50%)`
  }
  get potAt() { return V(-0.45, 0, this.wide ? -1.08 : -1.2) }
  screen() { this.goal() }
  cheer(i) { const P = this.spot(i, this.cur.n).cards; this.api.stage.cheer(V(P.x, 0.4, P.z)) }
  plate(st, i) { const w = this.win?.seats.includes(i), out = !st.in[i] || (!st.stack[i] && st.out && !this.unpaid); return { score: won(st.stack[i] - (this.unpaid?.[i] ?? 0)), sub: st.gone[i] ? '나감' : out ? '탈락' : w && this.win.name ? this.win.name : st.said[i], tag: st.btn === i ? 'D' : '', dim: st.gone[i] || out || st.fold[i], win: w && !!st.out } }
  status(st) { return `${st.hand}번째 판 · 블라인드 ${st.bb / 2}/${st.bb}` }
  final(st, i) { return st.gone[i] ? '나감' : st.stack[i] ? `칩 ${won(st.stack[i])}` : `${st.bust[i]}번째 판 탈락` }
}
runCrowd({ net: 'holdem7', title: '텍사스 홀덤', lead: '가상 칩으로만 하는 홀덤. 최대 7명.', RULES, Table, replay, ranks, max: MAX, sizes: [2, 3, 4, 5, 6, 7], size: 5, themes, View, colors: COLORS, localName: (i) => `${i + 1}번`,
  canPlay: (st) => st.phase === 'bet', canStart: (n) => n >= 2, isOut: (st, i) => !st.stack[i] && !!st.out, nav: '<button id="help">족보</button>',
  hud: '<div id="pot"></div><div id="call2" aria-live="polite"></div><div id="hand"></div><button id="peek" hidden></button><div id="panel" hidden><div id="more"><input id="bet" type="range" min="0" max="100" step="0.5" aria-label="거는 금액"><div id="sizes"><button data-k="0.5">½ 팟</button><button data-k="1">팟</button><button data-k="all">올인</button></div></div><div class="btns"><button id="fold">폴드</button><button id="call"></button><button id="raise" class="primary"></button></div></div>' })

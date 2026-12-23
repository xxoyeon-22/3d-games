import * as rules from './rules.js'
import { Table } from './table.js'
import { runCrowd } from '../shared/crowd.js'
import { THREE, RoundedBoxGeometry, V, rng, canvas, clamp, ease, lerp } from '../shared/stage.js'
import './style.css'
const { CATS, TIPS, points, total, upper, RULES, MAX, ranks } = rules, COLORS = [0xff5a5f, 0x3ea6ff, 0x3ddc84, 0xffc83a], SHORT = { 9: '4연속', 10: '5연속' }
const themes = {
  emerald: { name: '에메랄드', swatch: 'radial-gradient(circle at 50% 50%,#19c08c,#04382c 75%)', ui: '#04160f', sky: [0x02100c, 0x0d3a2c, 0x020a08], fog: [22, 60], glint: 0xffe9a8, key: 2.9, keyColor: 0xfff1d6,
    env: { sky: 0x0c2a20, lamp: 0xfff0cc, back: 0x3affb0, left: 0xffc24a, right: 0xffe0a0, floor: 0x1a4a3a }, bokeh: [0xffd27a, 0x3affb0, 0xfff0cc], table: 0x04150f, felt: '#0c6a4c', felt2: '#0a4f3a', rim: 0xe0a83a, die: '#fbfaf4', pip: '#0f3a2c', hot: '#d1263a' },
  galaxy: { name: '은하수', swatch: 'radial-gradient(circle at 30% 40%,#fff 2%,#0000 3%),radial-gradient(circle at 65% 55%,#e06aff88,#0000 45%),linear-gradient(120deg,#0a0830,#2b1a7a)', ui: '#070618', sky: [0x04030f, 0x2a1660, 0x05030f], stars: true, glint: 0xe6d0ff, key: 2.4,
    env: { sky: 0x140a34, lamp: 0xe8d8ff, back: 0x5a8aff, left: 0xff4ad0, right: 0x4affff, floor: 0x2a1a6a }, bokeh: [0xc77aff, 0x6ad0ff, 0xff8ae0], table: 0x080518, felt: '#2a1a78', felt2: '#150c48', rim: 0xb9a6ff, die: '#6a3cff', die2: '#25d0ff', pip: '#ffffff', hot: '#ffe45a', gem: true },
  marina: { name: '노을 바다', swatch: 'linear-gradient(#ff9a6a,#ffd59a 45%,#1d8fb0 46%,#0b4f78)', ui: '#0a2138', sky: [0x3a5aa8, 0xffa878, 0x1a5a80], glint: 0xfff0d0, key: 2.6, envK: 0.45, keyColor: 0xffd8b0, sea: true,
    env: { sky: 0x8a6a80, lamp: 0xfff0d8, back: 0xffa060, left: 0xff7a5a, right: 0x5ac8ff, floor: 0x2a7a9a }, bokeh: [0xffd8a0, 0xffb080, 0xffffff], table: 0x1a6a90, felt: '#0f6f94', felt2: '#0a4a6c', rim: 0xf4ead8, die: '#fffdf6', pip: '#0b3a5c', hot: '#e8483a' },
}
const FACES = [2, 5, 1, 6, 3, 4], UP = { 1: [0, 0], 6: [Math.PI, 0], 2: [0, Math.PI / 2], 5: [0, -Math.PI / 2], 3: [-Math.PI / 2, 0], 4: [Math.PI / 2, 0] }
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] }
const SZ = 0.78, quat = (v, yaw) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(UP[v][0], 0, UP[v][1])))
const slot = (i, n) => { const r = rng(37 + n * 13 + i * 7); r(); return V([-1.65, 0, 1.65, -0.85, 0.85][i] + (r() - 0.5) * 0.3, SZ / 2, [-1.1, -1.35, -1.1, 0.25, 0.25][i] + (r() - 0.5) * 0.3) }, yawOf = (i, n) => rng(91 + n * 17 + i * 5)() * 1.2 - 0.6, rail = (i) => V(-2.0 + i, SZ / 2 + 0.06, 2.35)

class View {
  constructor(api) {
    this.api = api; this.mode = 'idle'; this.keep = 0; this.n = 0
    const { $, stage } = api
    $('roll').onclick = () => this.roll()
    stage.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'me' || !this.st.dice || !this.st.left) return
      const hit = stage.pick(e, this.dice.map((g, i) => ({ i, p: g.position })), 52); if (hit) this.toggle(hit.i)
    })
    addEventListener('keydown', (e) => { if (this.mode !== 'me' || e.repeat || e.target.tagName === 'BUTTON') return; if (e.key === ' ') { e.preventDefault(); this.roll() } else if (/^[1-5]$/.test(e.key) && this.st.dice && this.st.left) this.toggle(+e.key - 1) })
    $('sheet').onclick = (e) => { const b = e.target.closest('button'); if (b && this.mode === 'me') api.play('s' + b.dataset.c) }
    $('sheet').innerHTML = CATS.map((n, c) => `<button data-c="${c}" title="${TIPS[c]}"><span class="cn">${c < 6 ? `<svg viewBox="-2.4 -2.4 4.8 4.8" aria-hidden="true"><rect x="-2.2" y="-2.2" width="4.4" height="4.4" rx=".9"/>${PIPS[c + 1].map(([x, y]) => `<circle cx="${x * 1.15}" cy="${y * 1.15}" r=".45"/>`).join('')}</svg>` : ''}${c < 6 ? `<em>${n}의 합</em>` : `<em>${n}</em>`}<u>${c < 6 ? '' : SHORT[c] ?? n}</u></span>${'<i></i>'.repeat(4)}</button>`).join('') + '<div id="bonus"></div>'
  }
  inset(narrow) { return narrow ? { left: 0, right: 0, top: 104, bottom: 356 } : { left: 0, right: this.st?.n > 2 ? 400 : 330, top: innerHeight < 480 ? 76 : 112, bottom: innerHeight < 480 ? 50 : 130 } }
  roll() { if (this.mode === 'me' && this.st.left && this.keep < 31) this.api.play('r' + this.keep) }
  toggle(i) { this.keep ^= 1 << i; this.api.sfx.tick(); this.api.live([this.keep]); this.label(); this.api.refresh() }
  live(d) { if (this.st?.dice && this.mode === 'peer' && this.st.turn >= 0) this.keep = d[0] & 31 }
  build(T) {
    const { stage } = this.api, D = stage.deco
    stage.shadow(5, V(0, 0, 0.4)); stage.bokeh(T.bokeh, { n: 80 })
    stage.mirror(new THREE.CircleGeometry(40, 48), -0.42, new THREE.MeshPhysicalMaterial({ color: T.table, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, opacity: T.sea ? 0.55 : 0.74 }))
    const tex = canvas(1024, 1024, (g, w) => {
      const q = g.createRadialGradient(w / 2, w / 2, 40, w / 2, w / 2, w * 0.6); q.addColorStop(0, T.felt); q.addColorStop(1, T.felt2); g.fillStyle = q; g.fillRect(0, 0, w, w); const r = rng(4)
      if (T.gem) { for (let i = 0; i < 900; i++) { g.fillStyle = `hsla(${200 + r() * 130},100%,85%,${r() * 0.8})`; g.beginPath(); g.arc(r() * w, r() * w, r() * 2.2, 0, 7); g.fill() } } else for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(r() * w, r() * w, 2, 2) }
      g.strokeStyle = '#' + new THREE.Color(T.rim).getHexString(); g.globalAlpha = 0.7; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, w * 0.4, 250, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(w / 2, w * 0.4, 268, 0, 7); g.stroke()
      g.translate(w / 2, w * 0.4); for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.globalAlpha = i % 2 ? 0.32 : 0.16; g.fillStyle = g.strokeStyle; g.beginPath(); g.moveTo(0, -210 + (i % 2) * 70); g.lineTo(17, -30); g.lineTo(-17, -30); g.fill() }
    })
    const felt = new THREE.Mesh(new RoundedBoxGeometry(6, 0.3, 6, 4, 0.1), new THREE.MeshPhysicalMaterial({ color: T.felt2, roughness: 0.6 })); felt.position.set(0, -0.16, 0.35)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(5.9, 5.9).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: tex, roughness: T.gem ? 0.2 : 0.8, clearcoat: T.gem ? 1 : 0.25, clearcoatRoughness: 0.15, sheen: T.gem ? 0 : 1, sheenColor: new THREE.Color(T.felt) })); top.position.set(0, 0.002, 0.35); top.receiveShadow = true; D.add(felt, top)
    const gold = new THREE.MeshPhysicalMaterial({ color: T.rim, metalness: T.sea ? 0.1 : 1, roughness: 0.14, clearcoat: 1, envMapIntensity: 1.6, iridescence: T.gem ? 1 : 0 })
    for (const [x, z, a] of [[0, -2.75, 0], [0, 3.45, 0], [-3.1, 0.35, 1], [3.1, 0.35, 1]]) { const b = new THREE.Mesh(new RoundedBoxGeometry(a ? 0.34 : 6.5, 0.62, a ? 6.5 : 0.34, 6, 0.15), gold); b.position.set(x, 0.06, z); b.castShadow = b.receiveShadow = true; D.add(b); stage.sparkle.push({ m: b, r: 1.4, y: 0.32, s: 0.8 }) }
    const line = new THREE.Mesh(new RoundedBoxGeometry(5.7, 0.1, 0.1, 3, 0.05), gold); line.position.set(0, 0.04, 1.62); D.add(line)
    for (let i = 0; i < 5; i++) { const q = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.07, 0.92, 4, 0.03), new THREE.MeshPhysicalMaterial({ color: T.felt2, roughness: 0.35, clearcoat: 1 })); q.position.copy(rail(i)).setY(0.02); q.receiveShadow = true; D.add(q) }
    const face = (f) => canvas(256, 256, (g, w) => {
      if (T.die2) { const q = g.createLinearGradient(0, 0, w, w); q.addColorStop(0, T.die); q.addColorStop(1, T.die2); g.fillStyle = q } else g.fillStyle = T.die
      g.fillRect(0, 0, w, w); if (T.gem) { const r = rng(f * 9); for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.35})`; g.beginPath(); g.arc(r() * w, r() * w, r() * 2.6, 0, 7); g.fill() } }
      for (const [x, y] of PIPS[f]) { const R = f === 1 ? 38 : 24, c = f === 1 ? T.hot : T.pip; g.fillStyle = c; g.shadowColor = T.gem ? c : '#0008'; g.shadowBlur = T.gem ? 20 : 6; g.beginPath(); g.arc(w / 2 + x * 58, w / 2 + y * 58, R, 0, 7); g.fill(); g.shadowBlur = 0; if (!T.gem) { g.fillStyle = '#fff5'; g.beginPath(); g.arc(w / 2 + x * 58 + R * 0.25, w / 2 + y * 58 + R * 0.3, R * 0.35, 0, 7); g.fill() } }
    })
    const mats = FACES.map((f) => new THREE.MeshPhysicalMaterial({ map: face(f), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 1.2, ...(T.gem ? { iridescence: 1, iridescenceIOR: 1.6, emissive: 0x3a1a90, emissiveIntensity: 0.5 } : {}) })), geo = new RoundedBoxGeometry(SZ, SZ, SZ, 6, 0.13)
    this.dice = [0, 1, 2, 3, 4].map(() => { const m = new THREE.Mesh(geo, mats); m.castShadow = true; m.visible = false; const h = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), stage.glowMat(stage.haze, T.glint, 0, THREE.MeshBasicMaterial)); D.add(m, h); m.userData.h = h; stage.sparkle.push({ m, r: 0.32, y: 0.36, s: 0.95 }); return m })
    stage.glints(170, (r) => [(r() - 0.5) * 5.7, 0.02, 0.35 + (r() - 0.5) * 5.7], T.glint, 0.24)
    if (T.sea) {
      const sun = stage.sprite(stage.haze, 0xffc070, 1), core = stage.sprite(stage.soft, 0xfff0c8, 1); sun.scale.setScalar(26); core.scale.setScalar(6); sun.position.set(-6, 4.6, -44); core.position.copy(sun.position); D.add(sun, core)
      for (let i = 0; i < 5; i++) { const g = new THREE.Group(), M = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.4, clearcoat: 1, side: 2 }), hull = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, 6.3, Math.PI / 2, Math.PI / 2).scale(1.5, 0.5, 0.5), M(0xffffff)), tri = (w, h) => new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, h)])), a = new THREE.Mesh(tri(1.3, 2.9), M(0xfff6e8)), b = new THREE.Mesh(tri(-0.9, 2.3), M([0xff6a5a, 0x3ea6ff, 0xffc24a][i % 3])); hull.position.y = 0.35; a.position.set(0.06, 0.5, 0); b.position.set(-0.06, 0.5, 0); g.add(hull, a, b); g.position.set(-13 + i * 6.5, -0.42, -15 - (i % 3) * 5); D.add(g); stage.anim.push((t) => { g.rotation.z = Math.sin(t * 0.9 + i) * 0.06; g.position.y = -0.42 + Math.sin(t * 1.1 + i) * 0.07 }) }
    }
    this.pose = null
  }
  place(st, jump) { this.st = st; this.keep = 0; if (!this.pose || jump) this.pose = null; this.camera(jump) }
  resize() { this.camera() }
  camera(jump) { const s = this.api.stage; if (s.deco) s.frameFlat(V(0, 0, 0.35), 7, 7, 1.0, { jump }) }
  aim(i, n) { return (this.keep >> i) & 1 ? { p: rail(i), q: quat(this.st.dice[i], 0) } : { p: slot(i, n), q: quat(this.st.dice[i], yawOf(i, n)) } }
  tick(dt) {
    if (this.api.busy || !this.st) return
    const k = 1 - Math.exp(-dt * 14), n = this.st.left
    this.dice.forEach((g, i) => { g.visible = !!this.st.dice; if (!g.visible) { g.userData.h.material.opacity = 0; return } const a = this.aim(i, n); g.position.lerp(a.p, this.pose ? k : 1); g.quaternion.slerp(a.q, this.pose ? k : 1); this.halo(g, (this.keep >> i) & 1 ? 0.55 : 0) }); this.pose = true
  }
  halo(g, o) { const h = g.userData.h; h.position.set(g.position.x, 0.07, g.position.z); h.material.opacity = o }
  play(prev, m, next) {
    const { stage, sfx, toast, name } = this.api, L = next.last
    if (L.left !== undefined) { toast(`${name(L.left)} 나갔어요`); return {} }
    this.api.$('roll').parentElement.hidden = true
    if (L.roll !== undefined) {
      this.keep = L.roll; const n = next.left, from = this.dice.map((g) => ({ p: prev.dice ? g.position.clone() : V(2.4, 1, 5), q: g.quaternion.clone() })), snd = [0, 0, 0, 0, 0], ax = [0, 1, 2, 3, 4].map((i) => V(Math.sin(i * 2.4 + n), 0.35, Math.cos(i * 1.7 + n)).normalize())
      return { dur: next.dur, update: (t) => this.dice.forEach((g, i) => {
        g.visible = true
        if ((L.roll >> i) & 1) { const k = ease(t / 0.3); g.position.lerpVectors(from[i].p, rail(i), k); g.quaternion.copy(from[i].q).slerp(quat(next.dice[i], 0), k); this.halo(g, 0.55); return }
        const to = slot(i, n), q = quat(next.dice[i], yawOf(i, n)), hand = V(1.9 + (i % 2) * 0.7, 1.7 + (i % 3) * 0.5, 3.6 + i * 0.12)
        if (t < 0.35) { const k = ease(t / 0.35); g.position.lerpVectors(from[i].p, hand, k); g.position.y += Math.sin(t * 60 + i * 2) * 0.09 * k; g.position.x += Math.sin(t * 47 + i) * 0.09 * k; g.rotateOnAxis(ax[i], 0.3); this.halo(g, 0); return }
        // 두 번 튀고 멈춘다
        const u = clamp((t - 0.35 - i * 0.035) / 1.15), e = 1 - (1 - u) ** 2.2, hop = u < 0.4 ? lerp(hand.y, 0, (u / 0.4) ** 2) : u < 0.72 ? 3.2 * ((u - 0.4) / 0.32) * (1 - (u - 0.4) / 0.32) : 1 * ((u - 0.72) / 0.28) * (1 - (u - 0.72) / 0.28)
        g.position.set(lerp(hand.x, to.x, e) - Math.sin(e * Math.PI) * 0.5 * (i % 2 ? 1 : -1), SZ / 2 + hop * 0.8 + 0.18 * (1 - u), lerp(hand.z, to.z, e) - Math.sin(e * Math.PI) * 0.6)
        g.quaternion.setFromAxisAngle(ax[i], (1 - e) * (13 + i * 1.7)).multiply(q)
        const b = u >= 0.72 ? 2 : u >= 0.4 ? 1 : 0; if (b > snd[i]) { snd[i] = b; sfx.wood(b === 1 ? 0.6 : 0.35); if (b === 1) stage.spray(g.position, { n: 2, up: 1, wide: 1, size: 0.13, life: 0.5, colors: [stage.T.glint] }) }
      }), end: () => {
        this.pose = true
        const best = [11, 10, 8, 7].find((c) => !Object.hasOwn((next.sheet[next.turn] ?? {}), c) && points(next.dice, c)); if (best !== undefined) { sfx.good(); if (best >= 10) { stage.cheer(V(0, 0.3, 0), 0.7); toast(CATS[best] + '!') } }
      } }
    }
    let done = false; this.paint(next, 'busy', L)
    return { dur: next.dur, update: (t) => {
      if (!done) { done = true; L.pts ? sfx.good() : sfx.bad(); toast(`${name(L.who)} ${CATS[L.cat]}${L.cat < 6 ? '의 합' : ''} ${L.pts}점`); if (L.pts >= 30) { stage.cheer(V(0, 0.3, 0), 0.8); stage.shake(0.06) } }
      this.dice.forEach((g, i) => { const k = ease((t - 0.25 - i * 0.05) / 0.45); g.scale.setScalar(Math.max(0.001, 1 - k)); g.rotation.y += 0.16; g.position.y += k * 0.09; this.halo(g, 0); if (k > 0 && k < 0.2) stage.spray(g.position, { n: 1, up: 2, wide: 1, size: 0.2, life: 0.6, colors: [stage.T.glint] }) })
    }, end: () => { this.dice.forEach((g) => { g.scale.setScalar(1); g.visible = false }); this.pose = null } }
  }
  turn(st, mode) { this.mode = mode; this.st = st; document.body.style.setProperty('--n', st.n); document.body.classList.toggle('many', st.n > 2); if (mode !== 'busy') this.keep = 0; this.paint(st, mode); this.label() }
  label() { const { $ } = this.api, b = $('roll'), st = this.st; b.parentElement.hidden = this.mode !== 'me' || !st.left; b.disabled = this.keep === 31; b.textContent = st.dice ? `다시 굴리기 (${st.left}번)` : '굴리기' }
  paint(st, mode, last) {
    const { $ } = this.api, cols = [0, 1, 2, 3], me = mode === 'me'
    for (const b of $('sheet').querySelectorAll('button')) {
      const c = +b.dataset.c, open = me && st.dice && !Object.hasOwn(st.sheet[st.turn], c); b.disabled = !open; b.classList.toggle('new', last?.cat === c)
      ;[...b.querySelectorAll('i')].forEach((el, k) => { const w = cols[k]; el.hidden = w >= st.n; if (el.hidden) return; const v = st.sheet[w][c], hint = open && w === st.turn; el.textContent = v ?? (hint ? points(st.dice, c) : ''); el.className = (w === st.turn ? 'cur ' : '') + (v !== undefined ? 'got' : hint ? (points(st.dice, c) ? 'hint' : 'zero') : ''); el.style.setProperty('--c', '#' + COLORS[w].toString(16).padStart(6, '0')) })
    }
    $('bonus').innerHTML = `<span class="cn">위쪽 63점이면 +35</span>${cols.slice(0, st.n).map((w) => `<i>${upper(st.sheet[w])}</i>`).join('')}`
  }
  cheer() { this.api.stage.cheer(V(0, 0.4, 0)) }
  plate(st, i) { return { score: total(st.sheet[i]), sub: st.gone[i] ? '나감' : `${Object.keys(st.sheet[i]).length}칸`, dim: st.gone[i], win: st.phase === 'end' && ranks(st)[i] === 1 } }
  status(st) { const { mine, name, hotseat } = this.api; if (st.turn < 0) return ''; if (!hotseat && st.turn !== mine) return `${name(st.turn)} 차례`; return (hotseat ? `${name(st.turn)}: ` : '') + (!st.dice ? '주사위를 굴리세요' : st.left ? '둘 주사위를 누르거나, 점수 칸을 고르세요' : '점수 칸을 고르세요') }
  final(st, i) { return st.gone[i] ? '나감' : `${total(st.sheet[i])}점` }
}
document.body.classList.add('fixed')
runCrowd({ net: 'yacht4', title: '요트 다이스', lead: '주사위 다섯 개로 채우는 점수판. 최대 4명.', RULES, Table, ranks, max: MAX, sizes: [2, 3, 4], size: 4, themes, View, colors: COLORS, localName: (i) => `${i + 1}번`, turnMs: 60000,
  hud: '<div id="sheet"></div><div class="act"><button id="roll" class="primary big">굴리기</button></div>' })

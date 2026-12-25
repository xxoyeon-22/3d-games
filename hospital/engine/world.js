// 병원: 메시와 구운 빛을 읽어 세우고, 문·충돌·길찾기·방 불빛을 맡는다
import { THREE } from './render.js'
import { frag } from './shader.js'
const V3 = THREE.Vector3, U = './../hospital-data/'
const TY = { f2: Uint16Array, f4: Float32Array, u1: Uint8Array, i1: Int8Array, u2: Uint16Array, u4: Uint32Array }
const B = import.meta.env?.BASE_URL ?? './'
export const base = new URL(B.startsWith('.') ? '../hospital/' : B + 'hospital/', globalThis.location?.href ?? 'http://localhost/hospital/').href
export async function binz(name) {
  const r = await fetch(base + name); if (!r.ok) throw new Error(name + ' ' + r.status)
  let buf = await r.arrayBuffer(); if (new Uint8Array(buf, 0, 2)[0] === 0x1f) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); h.a = {}
  for (const [k, [off, t, s, c]] of Object.entries(h.arrays)) h.a[k] = new TY[t](buf, 4 + n + off, s * c)
  return h
}
const TL = new THREE.TextureLoader()
/** 기기에 맞춘 그림 크기. 휴대폰에서는 메모리를 아낀다 */
export const LIM = { tex: 4096, lm: 4096 }
const small = async (name, max, flip) => { const b = await (await fetch(base + name)).blob(), q = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, a = await createImageBitmap(b, q), k = max / Math.max(a.width, a.height); const c = await createImageBitmap(a, { ...q, ...(flip ? { imageOrientation: 'flipY' } : {}), ...(k < 1 ? { resizeWidth: Math.round(a.width * k), resizeHeight: Math.round(a.height * k), resizeQuality: 'high' } : {}) }); a.close(); const t = new THREE.Texture(c); t.needsUpdate = true; t.onUpdate = () => { c.close(); t.onUpdate = null }; return t }
export const texture = (name, o = {}) => { const max = name.startsWith('lm') ? LIM.lm : name.startsWith('tex/') ? LIM.tex : 4096, go = () => TL.loadAsync(base + name); return (max < 4096 && self.createImageBitmap ? small(name, max, o.flip ?? true).catch(go) : go()).then((t) => { t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = o.aniso ?? 4; t.flipY = o.flip ?? true; if (o.nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter } return t }) }
const OLDNEW = { paint: 1, tile: 1, floor: 1, mosaic: 1, ceil: 1, conc: 0, cfloor: 0 }
const at = (g, k, arr, n, norm) => g.setAttribute(k, new THREE.BufferAttribute(arr, n, norm))
export class World {
  constructor(R) { this.R = R; this.L = []; this.doors = {}; this.items = {}; this.root = new THREE.Group(); R.scene.add(this.root); this.fx = {}; this.want = {}; this.now = {}; this.noisy = [] }
  async load(tick) {
    const u = this.R.u, M = this.M = await (await fetch(base + 'map.json')).json(); this.rooms = Object.fromEntries(M.rooms.map((r) => [r.id, r])); this.byI = []; M.rooms.forEach((r) => (this.byI[r.i] = r)); u.uScale.value.set(M.scale.A, M.scale.B, M.scale.C, M.scale.D)
    const T = this.T = {}, jobs = []; const j = (p) => jobs.push(p.then((v) => (tick?.(), v)))
    for (const [k, n] of Object.entries(OLDNEW)) for (const s of n ? ['old', 'new'] : ['old']) for (const c of 'cn') j(texture(`tex/${k}_${s}_${c}.jpg`, { aniso: 8 }).then((t) => (T[`${k}_${s}_${c}`] = t)))
    j(texture('tex/mask.jpg').then((t) => (u.uMask.value = t))); j(texture('tex/grunge.jpg').then((t) => (u.uGrunge.value = t))); j(texture('tex/cookie.jpg', { clamp: true }).then((t) => (u.uCookie.value = t))); j(texture('draw.webp', { aniso: 8, clamp: true }).then((t) => (T.draw = t))); j(texture('decals.webp', { aniso: 8, clamp: true }).then((t) => (T.dec = t)))
    const bins = []; for (let l = 0; l < 4; l++) { j(binz(`L${l}.binz`).then((b) => (bins[l] = b))); for (const s of M.states[l]) if (s !== 'D') j(texture(`lm${l}${s}.webp`, { flip: false, clamp: true, nomip: true, aniso: 1 }).then((t) => (T[`lm${l}${s}`] = t))) }
    let kit; j(binz('kit.binz').then((k) => (kit = k))); this.total = jobs.length; await Promise.all(jobs); this.kit(kit); for (let l = 0; l < 4; l++) this.level(l, bins[l]); this.makeDoors(); this.makeDyn(); this.nav = [0, 1, 2, 3].map((l) => this.grid(l)); this.show(1)
  }
  kit(k) {
    this.K = {}; for (const [n, i] of Object.entries(k.kit)) { const g = new THREE.BufferGeometry(); at(g, 'position', k.a['v' + i], 3); at(g, 'normal', k.a['n' + i], 4, true); at(g, 'col', k.a['c' + i], 4, true); at(g, 'mat', k.a['a' + i], 4, true); g.setIndex(new THREE.BufferAttribute(k.a['i' + i], 1)); g.computeBoundingSphere(); this.K[n] = g }
    this.dynMat = this.R.mat('DYN', { uAmb: { value: Array.from({ length: 6 }, () => new V3()) }, uTint: { value: new THREE.Vector4(1, 1, 1, 1) } }, {}, { side: THREE.DoubleSide })
  }
  level(l, b) {
    const R = this.R, T = this.T, a = b.a, G = new THREE.Group(), blank = R.u.uMask.value, lm = (s) => ({ value: T[`lm${l}${s}`] ?? blank }); this.lmD ??= []; this.dark ??= (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t })(); const D = (this.lmD[l] = { value: this.dark })
    const g = new THREE.BufferGeometry(); at(g, 'position', a.ap, 4, true); at(g, 'normal', a.an, 4, true); at(g, 'uv', a.au, 2); at(g, 'lm', a.al, 2, true); at(g, 'ext', a.ar, 4, true); g.setIndex(new THREE.BufferAttribute(a.ai, 1)); const mats = b.groups.map(([m, s, c], i) => { g.addGroup(s, c, i); const o = OLDNEW[m] ? 'new' : 'old', f = /floor|mosaic/.test(m); return R.mat('ARCH', { uC0: { value: T[m + '_old_c'] }, uN0: { value: T[m + '_old_n'] }, uC1: { value: T[`${m}_${o}_c`] }, uN1: { value: T[`${m}_${o}_n`] }, uLA: lm('A'), uLB: lm('B'), uLC: lm('C'), uLD: D }, f ? { FLOOR: 1 } : {}) })
    const am = new THREE.Mesh(g, mats); am.scale.setScalar(b.ap[1]); am.position.set(...b.ap[0]); g.boundingSphere = new THREE.Sphere(new V3(0.5, 0.05, 0.2), 1); G.add(am)
    const p = new THREE.BufferGeometry(); at(p, 'position', a.pp, 4, true); at(p, 'normal', a.pn, 4, true); at(p, 'col', a.pc, 4, true); at(p, 'mat', a.pa, 4, true); at(p, 'ext', a.pe, 4, true); for (const s of 'ABCD') at(p, 'l' + s, a['v' + s] ?? new Uint8Array(a.pc.length), 4, true); this.propMat ??= R.mat('PROP', {}, {}, { side: THREE.DoubleSide }); const parts = []; const PG = new THREE.Group(); PG.scale.setScalar(b.pp[1]); PG.position.set(...b.pp[0]); G.add(PG)
    for (const [r, st, c] of b.rooms) { const q = new THREE.BufferGeometry(); for (const k in p.attributes) q.setAttribute(k, p.attributes[k]); q.setIndex(new THREE.BufferAttribute(a.pi.subarray(st, st + c), 1)); const bx = new THREE.Box3(), e = new V3(); for (let i = st; i < st + c; i += 3) bx.expandByPoint(e.set(a.pp[a.pi[i] * 4] / 65535, a.pp[a.pi[i] * 4 + 1] / 65535, a.pp[a.pi[i] * 4 + 2] / 65535)); q.boundingBox = bx; q.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); q.boundingSphere.radius += 0.01; const m = new THREE.Mesh(q, this.propMat); m.userData.room = r; PG.add(m); parts.push(m) }
    // 빛 표본
    a.bp ??= new Float32Array(3); const n = a.bp.length / 3, pr = { p: a.bp, n, s: {} }; for (const s of 'ABCD') { const q = new Float32Array(n * 18), src = a['b' + s]; if (src) for (let i = 0; i < q.length; i++) q[i] = (src[i] / 255) ** 2 * this.M.scale[s]; pr.s[s] = q } pr.r = Array.from({ length: n }, (_, i) => this.roomAt(l, a.bp[i * 3], a.bp[i * 3 + 2])?.i ?? 0)
    this.L[l] = { G, parts, pr, doors: [], dyn: [], lit: a.vD ? 1 : 0 }; this.decals(l, G); this.windows(l, G); this.cores(l); this.root.add(G)
  }
  /** 새벽 라이트맵은 마지막 날에만 읽는다 */
  async dawn() { await Promise.all(this.M.states.map(async (s, l) => { if (s.includes('D')) this.lmD[l].value = await texture(`lm${l}D.webp`, { flip: false, clamp: true, nomip: true, aniso: 1 }) })) }
  probe(l, x, y, z) {
    const { p, n, s, r } = this.L[l].pr, room = this.roomAt(l, x, z)?.i, best = []; for (let i = 0; i < n; i++) { const d = (p[i * 3] - x) ** 2 + (p[i * 3 + 2] - z) ** 2 + (r[i] === room ? 0 : 30) + 0.05; if (best.length < 4 || d < best[3][0]) { best.push([d, i]); best.sort((a, b) => a[0] - b[0]); best.length = Math.min(4, best.length) } }
    const o = { room, A: new Float32Array(18), B: new Float32Array(18), C: new Float32Array(18), D: new Float32Array(18) }; let w = 0; for (const [d] of best) w += 1 / d; for (const [d, i] of best) for (const k of 'ABCD') for (let j = 0; j < 18; j++) o[k][j] += s[k][i * 18 + j] / d / w; return o
  }
  mixAmb(c, out) { const u = this.R.u, A = u.uA.value, D = u.uD.value, r = u.uRoom.value[c.room ?? 0], cb = u.uColB.value, cc = u.uColC.value; for (let i = 0; i < 6; i++) { const j = i * 3; out[i].set(c.A[j] * A.x + c.B[j] * r.x * cb.x + c.C[j] * r.y * cc.x + c.D[j] * D.x, c.A[j + 1] * A.y + c.B[j + 1] * r.x * cb.y + c.C[j + 1] * r.y * cc.y + c.D[j + 1] * D.y, c.A[j + 2] * A.z + c.B[j + 2] * r.x * cb.z + c.C[j + 2] * r.y * cc.z + c.D[j + 2] * D.z) } }
  decals(l, G) {
    const { uv, place } = this.M.decals, P = [], N = [], W = [], E = [], I = [], S = { A: [], B: [], C: [], D: [] }; let k = 0
    for (const d of place[l]) { const [x, y, w, h, as] = uv[d.n], r = d.r * Math.PI / 180, n = [Math.sin(r), 0, Math.cos(r)], t = [Math.cos(r), 0, -Math.sin(r)], c = this.probe(l, d.x + n[0] * 0.3, 1.2, d.z + n[2] * 0.3), a = (d.t ?? 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), f = n[0] > 0.5 ? 0 : n[0] < -0.5 ? 3 : n[2] > 0 ? 12 : 15
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const px = (i - 0.5) * d.w, py = (0.5 - j) * d.w * as, u = px * ca - py * sa, v = px * sa + py * ca; P.push(d.x + t[0] * u, l * this.M.H + d.y + v, d.z + t[2] * u); N.push(...n); W.push(x + i * w, 1 - (y + j * h)); E.push(c.room ?? 0, d.d[0], d.d[1], 0); for (const s of 'ABCD') S[s].push(c[s][f], c[s][f + 1], c[s][f + 2]) }
      I.push(k, k + 3, k + 2, k, k + 2, k + 1); k += 4 }
    const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); F('position', P, 3); F('normal', N, 3); F('uv', W, 2); F('ext', E, 4); for (const s of 'ABCD') F('l' + s, S[s], 3); g.setIndex(I); this.decMat ??= this.R.mat('DECAL', { uMap: { value: this.T.dec }, uRough: { value: 0.8 }, uAlpha: { value: 0.02 }, uSkin: { value: 0 } }, {}, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const m = new THREE.Mesh(g, this.decMat); m.frustumCulled = false; m.layers.set(1); G.add(m)
  }
  /** 실행 중에 붙이는 그림판(달력, 시계 등) */
  sign(l, tex, x, y, z, rot, w, h, o = {}) {
    const m = this.R.mat('SKIN', { uMap: { value: tex }, uRough: { value: o.rough ?? 0.85 }, uAlpha: { value: 0.3 }, uSkin: { value: 0 }, uAmb: { value: Array.from({ length: 6 }, () => new V3()) } }, {}, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, l * this.M.H + y, z); q.rotation.set((o.tilt ?? 0) * Math.PI / 180, rot * Math.PI / 180, 0, 'YXZ'); q.userData.amb = m.uniforms.uAmb.value; q.layers.set(1); this.L[l].G.add(q); this.L[l].dyn.push(q); this.relight(q, l); return q
  }
  windows(l, G) {
    this.glassM ??= {}; for (const w of this.M.wins.filter((w) => w.l === l)) { const [n, r] = { n: [[0, 0, 1], 0], s: [[0, 0, -1], Math.PI], w: [[1, 0, 0], Math.PI / 2], e: [[-1, 0, 0], -Math.PI / 2] }[w.side], m = (this.glassM[w.side] ??= this.R.glass(new V3(...n))), q = new THREE.Mesh(new THREE.PlaneGeometry(w.w, w.h), m), a = w.at - (n[0] + n[2]) * 0.045; q.position.set('ns'.includes(w.side) ? w.c : a, l * this.M.H + w.y + w.h / 2, 'ns'.includes(w.side) ? a : w.c); q.rotation.y = r; q.layers.set(1); G.add(q) }
  }
  mesh(kind, tint) { const m = new THREE.Mesh(this.K[kind], this.dynMat); m.userData.amb = Array.from({ length: 6 }, () => new V3()); m.userData.tint = tint ?? new THREE.Vector4(1, 1, 1, 1); m.onBeforeRender = (r, s, c, g, mat) => { if (mat !== this.dynMat) return; mat.uniforms.uAmb.value = m.userData.amb; mat.uniforms.uTint.value = m.userData.tint; mat.uniformsNeedUpdate = true }; if (kind === 'globe') m.add(this.dome()); return m }
  /** 스노볼의 유리와 그 안에 내리는 눈 */
  dome() { this.domeG ??= new THREE.SphereGeometry(0.063, 28, 20); const t = this.R.u.uTime, o = new THREE.Mesh(this.domeG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t }, vertexShader: 'varying vec3 n, v, q; void main() { q = position / .063; n = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); v = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: `varying vec3 n, v, q; uniform float t; float h(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); } void main() { vec3 N = normalize(n), V = normalize(v); float f = pow(1. - abs(dot(N, V)), 2.6); vec3 L = normalize(vec3(-.5, .8, .5)); float sp = pow(max(0., dot(reflect(V, N), L)), 90.) * 1.6; float s = 0.; for (int i = 0; i < 3; i++) { vec3 p = q * (4.5 + float(i) * 1.7); p.y += t * (.5 + .16 * float(i)); p.x += sin(t * .4 + floor(p.y)) * .2; vec3 c = floor(p); s += step(.8, h(c + float(i) * 9.)) * smoothstep(.2, .08, length(fract(p) - .5 - (vec3(h(c + 1.), h(c + 2.), h(c + 3.)) - .5) * .5)); } gl_FragColor = vec4(vec3(.82, .92, 1.) * (f * .42 + .025) + sp + s * .55 * step(-.72, q.y), 1.); }` })); o.position.y = 0.104; o.frustumCulled = false; o.onBeforeRender = () => {}; return o }
  relight(m, l) { const p = m.getWorldPosition(new V3()); m.userData.pc = this.probe(l, p.x, p.y, p.z); m.userData.l = l }
  /** 물건을 층에 놓는다 */
  add(kind, l, x, y, z, rot = 0, id) { const m = this.mesh(kind); m.position.set(x, l * this.M.H + y, z); m.rotation.y = rot * Math.PI / 180; this.L[l].G.add(m); this.L[l].dyn.push(m); m.updateMatrixWorld(true); this.relight(m, l); if (id) this.items[id] = m; m.userData.id = id; m.userData.kind = kind; return m }
  remove(m) { if (typeof m === 'string') { const q = this.items[m]; delete this.items[m]; m = q } if (!m) return; m.removeFromParent(); for (const L of this.L) L.dyn = L.dyn.filter((q) => q !== m) }
  makeDyn() { this.spots = {}; this.M.dyn.forEach((list, l) => { for (const d of list) { this.spots[d.id] = { l, x: d.x, y: d.y, z: d.z, rot: d.rot }; if (d.kind !== 'spot') this.add(d.kind, l, d.x, d.y, d.z, d.rot, d.id) } }) }
  makeDoors() {
    for (const d of this.M.doors) {
      const o = { ...d, k: 0, to: 0, locked: false, sp: 1.6 }, g = new THREE.Group(), m = this.mesh(`door_${d.kind}_${d.w % 1 ? d.w : d.w}`.replace(/_(\d+)$/, '_$1')); const e = d.side === 'e'; o.cx = e ? 50 : d.x; o.cz = e ? 1.4 : d.z; g.position.set(o.cx, d.l * this.M.H, o.cz); g.rotation.y = e ? Math.PI / 2 : 0; o.pivot = new THREE.Group(); g.add(o.pivot); o.pivot.add(m); if (d.kind !== 'slide') { o.pivot.position.x = -d.w / 2; m.position.x = d.w / 2 } o.m = m; o.g = g; m.userData.door = 1; this.L[d.l].G.add(g); this.L[d.l].dyn.push(m); g.updateMatrixWorld(true); this.relight(m, d.l); this.L[d.l].doors.push(o); this.doors[d.id] = o
      o.box = e ? [50, 1.4, 0.06, d.w / 2, 0, 2] : [d.x, d.z, d.w / 2, 0.06, 0, 2]
    }
  }
  door(id, open, now) { const d = this.doors[id]; if (!d) return; d.to = open === true ? 1 : open === false ? 0 : open; if (now) { d.k = d.to; this.poseDoor(d) } return d }
  poseDoor(d) { const s = d.k * d.k * (3 - 2 * d.k); if (d.kind === 'slide') d.pivot.position.x = s * d.w * 0.92 * (d.dir ?? -1); else d.pivot.rotation.y = s * 1.75 * (d.side === 's' ? -1 : 1) }
  /** 벽 속의 검은 심. 벽과 천장 틈으로 옆방 빛이 새거나, 바닥에 옆방이 비치는 것을 막는다. 창이 있는 벽은 바닥 아래만 */
  cores(l) {
    const B = this.walls(l), W = this.M.wins.filter((w) => w.l === l), m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x010101 }), B.length), M = new THREE.Matrix4(), y0 = l * this.M.H - 0.34
    B.forEach(([x, z, hx, hz], i) => { const zs = hz < 0.1, h = W.some((w) => ('ns'.includes(w.side) === zs) && Math.abs(w.at - (zs ? z : x)) < 0.4 && Math.abs(w.c - (zs ? x : z)) < (zs ? hx : hz)) ? 0.34 : 0.34 + 2.95; m.setMatrixAt(i, M.makeScale(zs ? hx * 2 : 0.09, h, zs ? 0.09 : hz * 2).setPosition(x, y0 + h / 2, z)) }); m.layers.set(1); m.frustumCulled = false; this.L[l].G.add(m)
  }
  walls(l) {
    const o = []; for (const r of this.M.rooms) { if (r.l !== l) continue; const [x0, z0, x1, z1] = r.r, cut = (side, at, a, b) => { const c = []; for (const d of this.M.doors) if (d.l === l) { if (d.side === 'e' ? side === 'x' && at === 50 && a < 1.4 && b > 1.4 : side === 'z' && at === d.z && d.x > a && d.x < b) c.push([(d.side === 'e' ? 1.4 : d.x) - d.w / 2, (d.side === 'e' ? 1.4 : d.x) + d.w / 2]) } for (const [id, , p, q] of this.M.open) if (side === 'z' && this.rooms[id].l === l && at === 2.8 && (r.id === id || r.id === 'c' + l)) c.push([p, q]); c.sort((p, q) => p[0] - q[0]); let x = a; for (const [p, q] of [...c, [b, b]]) { if (p > x + 0.01) o.push(side === 'z' ? [(x + p) / 2, at, (p - x) / 2, 0.09, 0, 3] : [at, (x + p) / 2, 0.09, (p - x) / 2, 0, 3]); x = Math.max(x, q) } }; cut('z', z0, x0, x1); cut('z', z1, x0, x1); cut('x', x0, z0, z1); cut('x', x1, z0, z1) } return o
  }
  solids(l) { return (this.sol ??= [])[l] ??= [...this.walls(l), ...this.M.col[l]] }
  /** 원(반지름 r)을 벽과 가구 밖으로 민다 */
  push(l, p, r, extra = []) {
    const S = this.solids(l), near = this.L[l].doors; for (let it = 0; it < 3; it++) { const f = (b) => { const dx = p.x - b[0], dz = p.z - b[1], c = Math.cos(b[4]), s = Math.sin(b[4]), x = dx * c - dz * s, z = dx * s + dz * c, qx = Math.max(-b[2], Math.min(b[2], x)), qz = Math.max(-b[3], Math.min(b[3], z)); let ex = x - qx, ez = z - qz, d = Math.hypot(ex, ez); if (d >= r) return; if (d < 1e-5) { const a = b[2] - Math.abs(x), k = b[3] - Math.abs(z); if (a < k) { ex = Math.sign(x) || 1; ez = 0; d = -a } else { ez = Math.sign(z) || 1; ex = 0; d = -k } } else { ex /= d; ez /= d } const m = r - d; ex *= m; ez *= m; p.x += ex * c + ez * s; p.z += -ex * s + ez * c }
      for (const b of S) if (Math.abs(b[0] - p.x) < b[2] + b[3] + r + 0.1 && Math.abs(b[1] - p.z) < b[2] + b[3] + r + 0.1) f(b); for (const d of near) if (d.k < 0.6 && (d.kind === 'slide' || d.k < 0.05 || d.to === 0)) f(d.box); for (const b of extra) f(b) }
  }
  inStair(x, z) { return z < 0.05 && z > -6.7 && ((x > 0 && x < 3.4) || (x > 40.2 && x < 43.6)) }
  /** 바닥 높이. 계단에서는 지금 높이에 가장 가까운 단 */
  ground(x, z, y) {
    const H = this.M.H, l = Math.round(y / H); if (!this.inStair(x, z) || z > -1.5) return Math.max(0, Math.min(3, l)) * H; const lx = x > 40 ? x - 40.2 : x, c = []; for (let n = 0; n < 3; n++) { if (z < -5.1) c.push(n * H + H / 2); else if (lx < 1.7) c.push(n * H + (-1.5 - z) / 3.6 * H / 2); else c.push(n * H + H / 2 + (z + 5.1) / 3.6 * H / 2) } return c.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a))
  }
  roomAt(l, x, z) { let b = null; for (const r of this.M.rooms) if (r.l === l && x >= r.r[0] && x <= r.r[2] && z >= r.r[1] && z <= r.r[3]) { b = r; if (r.id[0] !== 'c' || r.id.length > 2) break } return b }
  show(l, all) { this.lv = l; this.L.forEach((L, i) => (L.G.visible = all ? Math.abs(i - l) < 2 : i === l)) }
  /** 문이 닫혀 안 보이는 방은 그리지 않는다 */
  cull(me) {
    const L = this.L[this.lv], here = this.roomAt(this.lv, me.x, me.z), vis = (this.vis = new Set()), cor = 'c' + this.lv, op = new Set(this.M.open.map((o) => o[0])); if (here) vis.add(here.id); const nx = this.lv ? cor : 'c0'; let c = !here || here.id === cor || op.has(here.id)
    for (const d of L.doors) if (d.k > 0.01 || d.glass) { const r = d.room ?? (d.room = d.id.replace(/_.*/, '')); if (here && (r === here.id)) c = true } if (c) { vis.add(nx); for (const o of op) vis.add(o); for (const d of L.doors) if (d.k > 0.01 || d.glass) vis.add(d.room) }
    for (const m of L.parts) { const r = this.byI[m.userData.room]; m.visible = this.all || !r || r.l !== this.lv || vis.has(r.id) || !L.doors.some((d) => (d.room ?? (d.room = d.id.replace(/_.*/, ''))) === r.id) } for (const m of L.dyn) if (m.userData.pc && !m.userData.keep) { const r = this.byI[m.userData.pc.room]; m.visible = !m.userData.hidden && (this.all || !r || vis.has(r.id) || m.userData.door || !L.doors.some((d) => d.room === r.id)) }
  }
  // ---------- 길찾기: 0.2m 격자 ----------
  grid(l) {
    const c = 0.2, W = Math.ceil(58 / c), Hh = Math.ceil(19.4 / c), z0 = -6.8, g = new Uint8Array(W * Hh), p = { x: 0, z: 0 }; const rooms = this.M.rooms.filter((r) => r.l === l)
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const x = (i + 0.5) * c, z = z0 + (j + 0.5) * c; if (!rooms.some((r) => x > r.r[0] && x < r.r[2] && z > r.r[1] && z < r.r[3])) continue; let ok = 1; for (const b of this.solids(l)) { const dx = x - b[0], dz = z - b[1], q = b[2] + b[3] + 0.4; if (Math.abs(dx) > q || Math.abs(dz) > q) continue; const cs = Math.cos(b[4]), s = Math.sin(b[4]), lx = Math.abs(dx * cs - dz * s) - b[2], lz = Math.abs(dx * s + dz * cs) - b[3]; if (Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) < 0.27) { ok = 0; break } } g[j * W + i] = ok }
    // 가구 틈에 갇힌 칸은 못 가는 곳으로 친다
    const q = [Math.floor((1.4 - z0) / c) * W + Math.floor(25 / c)], v = new Uint8Array(g.length); v[q[0]] = 1; while (q.length) { const n = q.pop(); for (const m of [n - 1, n + 1, n - W, n + W]) if (g[m] && !v[m]) { v[m] = 1; q.push(m) } }
    return { c, W, H: Hh, z0, g: v }
  }
  path(l, a, b, avoid) {
    const N = this.nav[l], { c, W, H, z0, g } = N, id = (p) => { let bi = -1, bd = 1e9; const R = this.roomAt(l, p.x, p.z)?.r, x = Math.floor(p.x / c), z = Math.floor((p.z - z0) / c); for (let r = 0; r < 12 && bi < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Z = z + j; if (Math.max(Math.abs(i), Math.abs(j)) !== r || X < 0 || Z < 0 || X >= W || Z >= H || !g[Z * W + X]) continue; if (R) { const wx = (X + 0.5) * c, wz = z0 + (Z + 0.5) * c; if (wx < R[0] || wx > R[2] || wz < R[1] || wz > R[3]) continue } const d = i * i + j * j; if (d < bd) { bd = d; bi = Z * W + X } } return bi }
    const s = id(a), t = id(b); if (s < 0 || t < 0) return null; const G = new Float32Array(W * H).fill(1e9), F = new Int32Array(W * H).fill(-1), open = [[0, s]], tx = t % W, tz = (t / W) | 0; G[s] = 0; const push = (f, n) => { let i = open.length; open.push([f, n]); while (i) { const p = (i - 1) >> 1; if (open[p][0] <= f) break; open[i] = open[p]; i = p } open[i] = [f, n] }, pop = () => { const r = open[0], e = open.pop(); if (open.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= open.length) break; if (k + 1 < open.length && open[k + 1][0] < open[k][0]) k++; if (open[k][0] >= e[0]) break; open[i] = open[k]; i = k } open[i] = e } return r }
    const locked = this.L[l].doors.filter((d) => avoid?.(d)); while (open.length) { const [, n] = pop(); if (n === t) break; const x = n % W, z = (n / W) | 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { if (!i && !j) continue; const X = x + i, Z = z + j, m = Z * W + X; if (X < 0 || Z < 0 || X >= W || Z >= H || !g[m] || (i && j && (!g[z * W + X] || !g[Z * W + x]))) continue; if (locked.length) { const wx = (X + 0.5) * c, wz = z0 + (Z + 0.5) * c; if (locked.some((d) => Math.abs(wx - d.box[0]) < d.box[2] + 0.1 && Math.abs(wz - d.box[1]) < d.box[3] + 0.1)) continue } const v = G[n] + (i && j ? 1.414 : 1); if (v < G[m]) { G[m] = v; F[m] = n; push(v + Math.hypot(X - tx, Z - tz), m) } } }
    if (G[t] > 1e8) return null; const P = []; for (let n = t; n >= 0; n = F[n]) P.push({ x: ((n % W) + 0.5) * c, z: z0 + (((n / W) | 0) + 0.5) * c }); P.reverse(); const o = [P[0]]; const see = (p, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z), k = Math.ceil(d / 0.1); for (let i = 1; i < k; i++) { const x = p.x + (q.x - p.x) * i / k, z = p.z + (q.z - p.z) * i / k; if (!g[Math.floor((z - z0) / c) * W + Math.floor(x / c)]) return false } return true }; let i = 0; while (i < P.length - 1) { let k = Math.min(P.length - 1, i + 60); while (k > i + 1 && !see(P[i], P[k])) k--; o.push(P[k]); i = k } o.len = G[t] * c; return o
  }
  /** 눈에 보이는가: 벽과 닫힌 문만 가린다 */
  sees(l, a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), k = Math.ceil(d / 0.12), W = (this.wal ??= [])[l] ??= this.walls(l), ds = this.L[l].doors.filter((q) => q.k < 0.5).map((q) => q.box); for (const w of [...W, ...ds]) { let t0 = 0, t1 = 1; const x0 = w[0] - w[2], x1 = w[0] + w[2], z0 = w[1] - w[3], z1 = w[1] + w[3]; for (const [p, q, m, n] of [[a.x, b.x - a.x, x0, x1], [a.z, b.z - a.z, z0, z1]]) { if (Math.abs(q) < 1e-6) { if (p < m || p > n) { t0 = 2; break } } else { let u = (m - p) / q, v = (n - p) / q; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v) } } if (t0 <= t1) return false } return true }
  // ---------- 불 ----------
  /** 방 불: b 형광등, c 램프. fl은 깜박임 종류 */
  light(id, b, c, fl) { const o = (this.want[id] ??= { b: 0, c: 0 }); if (b !== undefined) o.b = b; if (c !== undefined) o.c = c; o.fl = fl }
  tick(dt, t, me) {
    const u = this.R.u; for (const [id, w] of Object.entries(this.want)) { const r = this.rooms[id], n = (this.now[id] ??= { b: 0, c: 0 }); n.b += (w.b - n.b) * Math.min(1, dt * 14); n.c += (w.c - n.c) * Math.min(1, dt * 14); let f = 1; if (w.fl === 'bad') { const q = Math.sin(t * 1.7 + r.i) + Math.sin(t * 4.3 + r.i * 3); f = q > 1.1 ? (Math.sin(t * 61) > 0 ? 1 : 0.12) : q < -1.5 ? 0.06 : 1 } else if (w.fl === 'dying') f = Math.sin(t * 2.3 + r.i) + Math.sin(t * 7.1) > 0.9 ? (Math.sin(t * 83) > 0 ? 0.8 : 0.05) : 0.03; else if (w.fl === 'storm') f = 0.85 + 0.15 * Math.sin(t * 13 + r.i); u.uRoom.value[r.i].set(n.b * f, n.c * (w.fl === 'bad' ? f : 1)) }
    for (const L of this.L) for (const d of L.doors) if (d.k !== d.to) { d.k += Math.sign(d.to - d.k) * Math.min(Math.abs(d.to - d.k), dt * d.sp); this.poseDoor(d) }
    for (const L of this.L) if (L.G.visible) for (const m of L.dyn) if (m.userData.pc) this.mixAmb(m.userData.pc, m.userData.amb)
  }
}

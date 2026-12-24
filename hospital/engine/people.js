// 사람. 뼈대는 공용이고 자세와 걸음은 코드로 만든다
import { THREE } from './render.js'
import { binz, texture } from './world.js'
const V3 = THREE.Vector3, tc = {}, D = Math.PI / 180
const tex = (n) => (tc[n] ??= texture(`people/${n}.webp`, { aniso: 4 }))
/** 팔을 늘어뜨리고 손전등만 앞으로 든 자세 */
export const TORCH = { uarmL: [0.7, -0.1, -34.9], larmL: [32.9, 14, 0.9], handL: [-7.9, 9.6, 18.8], uarmR: [-0.3, 0.6, 34.9], larmR: [21.6, -7.8, 3.1], handR: [-8.4, -10.5, -15.3] }
/** 두 팔을 벌려 문을 막은 자세, 두 손을 앞에 모은 자세 */
export const BLOCK = { uarmR: [-3.9, 3.9, -9.6], larmR: [-30.8, -8, -14.9], handR: [-49.6, 6.3, -49.3], uarmL: [-3.9, -3.9, 9.6], larmL: [-30.8, 8, 14.9], handL: [-49.6, -6.3, 49.3] }
export const CLASP = { uarmR: [-1.3, 1.4, 31.3], larmR: [1.6, 55.4, 14.8], handR: [9.5, 15.1, -8.9], uarmL: [-1.3, -1.4, -31.3], larmL: [1.6, -55.4, -14.8], handL: [9.5, -15.1, 8.9] }
export class Person {
  static async load(R, W, name, only) { const b = await (tc['b' + name] ??= binz(`people/${name}.binz`)), T = await Promise.all(b.parts.map((p) => tex(p.tex))); return new Person(R, W, name, b, T, only) }
  constructor(R, W, name, b, T, only) {
    this.R = R; this.W = W; this.name = name; this.g = new THREE.Group(); this.height = b.height; this.amb = Array.from({ length: 6 }, () => new V3()); this.b = {}; this.rest = {}; this.hd = {}
    const bones = b.bones.map((q) => { const o = new THREE.Bone(); o.name = q.n; this.b[q.n] = o; return o }); b.bones.forEach((q, i) => { const h = new V3(...q.h); this.hd[q.n] = h.clone(); if (q.p >= 0) { bones[q.p].add(bones[i]); h.sub(new V3(...b.bones[q.p].h)) } bones[i].position.copy(h); this.rest[q.n] = h.clone() }); this.root = bones[0]; this.g.add(bones[0]); this.g.updateMatrixWorld(true); this.sk = new THREE.Skeleton(bones); this.parts = []
    const keep = only && new Set(b.bones.map((q, i) => (only.test(q.n) ? i : -1)))
    b.parts.forEach((p, i) => {
      const g = new THREE.BufferGeometry(), a = b.a, s = (k, arr, n, norm) => g.setAttribute(k, new THREE.BufferAttribute(arr, n, norm)); s('position', a['p' + i], 3); s('normal', a['n' + i], 4, true); s('uv', a['u' + i], 2); s('skinIndex', a['b' + i], 4); s('skinWeight', a['w' + i], 4, true); let ix = a['i' + i]; if (keep) { const B = a['b' + i], o = []; for (let k = 0; k < ix.length; k += 3) if (keep.has(B[ix[k] * 4]) && keep.has(B[ix[k + 1] * 4]) && keep.has(B[ix[k + 2] * 4])) o.push(ix[k], ix[k + 1], ix[k + 2]); if (!o.length) return; ix = new Uint32Array(o) } g.setIndex(new THREE.BufferAttribute(ix, 1))
      const m = new THREE.SkinnedMesh(g, R.mat('SKIN', { uMap: { value: T[i] }, uRough: { value: p.rough ?? 0.7 }, uAlpha: { value: p.alpha ?? 0 }, uSkin: { value: p.skin ?? 0 }, uAmb: { value: this.amb } }, {}, { side: p.double ? THREE.DoubleSide : THREE.FrontSide })); m.bind(this.sk, new THREE.Matrix4()); m.frustumCulled = false; m.userData.part = p.n; this.g.add(m); this.parts.push(m)
    })
    this.t = 0; this.pose = {}; this.cur = {}; this.v = 0; this.ph = 0; this.l = 0
  }
  /** 손에 쥐여 준다. grip: 주먹에 쥔다(축은 엄지 쪽으로), 아니면 손바닥에 올린다 */
  hold(kind, grip = true, S = 'R') {
    const m = kind.isObject3D ? kind : this.W.mesh(kind), H = (n) => this.hd[n + S], d = (a, b) => H(b).clone().sub(H(a)).normalize(), fin = d('f31', 'f33'), ax = d('f51', 'f21'), palm = ax.clone().cross(fin).normalize(); if (palm.x * (S === 'R' ? 1 : -1) < 0) palm.negate(); m.userData.amb = this.amb; m.frustumCulled = false; const k = H('f31').clone().sub(H('hand'))
    const bend = (a) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(ax.clone().multiplyScalar(ax.clone().cross(fin).dot(palm) > 0 ? 1 : -1), a * D), 'YXZ'); return [e.x / D, e.y / D, e.z / D] }; this.grip = {}; for (let i = 2; i < 6; i++) for (let j = 1; j < 4; j++) this.grip[`f${i}${j}${S}`] = bend(grip ? [62, 72, 48][j - 1] : [6, 14, 12][j - 1]); if (grip) { this.grip['f11' + S] = bend(18); this.grip['f12' + S] = bend(26); this.grip['f13' + S] = bend(30) }
    if (grip) { m.quaternion.setFromUnitVectors(new V3(0, 0, 1), ax); m.position.copy(k).addScaledVector(palm, 0.03).addScaledVector(fin, 0.012).addScaledVector(ax, -0.075) } else { m.quaternion.setFromUnitVectors(new V3(0, 1, 0), palm); m.position.copy(k).multiplyScalar(0.86).addScaledVector(palm, 0.022) } this.b['hand' + S].add(m); return m
  }
  layer(n) { this.g.traverse((o) => o.layers.set(n)); return this }
  at(l, x, z, rot = 0, y = 0) { this.l = l; this.g.position.set(x, l * this.W.M.H + y, z); this.g.rotation.set(0, rot * Math.PI / 180, 0); this.W.L[l].G.add(this.g); this.g.updateMatrixWorld(true); this.pc = this.W.probe(l, x, 1, z); this.W.mixAmb(this.pc, this.amb); return this }
  gone() { this.g.removeFromParent() }
  set(p, k = 1) { this.pose = { ...p }; if (k === 1) this.apply(1) }
  /** 각도(도)로 적은 자세 {뼈: [x,y,z]}를 부드럽게 따라간다 */
  apply(k) { for (const n in this.b) { const w = this.pose[n] ?? this.grip?.[n] ?? [0, 0, 0], c = (this.cur[n] ??= [0, 0, 0]); for (let i = 0; i < 3; i++) c[i] += (w[i] - c[i]) * k; this.b[n].rotation.set(c[0] * Math.PI / 180, c[1] * Math.PI / 180, c[2] * Math.PI / 180, 'YXZ') } const o = this.pose.off ?? [0, 0, 0], r = this.rest.root, q = this.root.position; q.x += (r.x + o[0] - q.x) * k; q.y += (r.y + o[1] - q.y) * k; q.z += (r.z + o[2] - q.z) * k }
  tick(dt, light = true) {
    this.t += dt; const s = this.v; this.ph += dt * s * 3.6; const P = this.base?.(this) ?? {}; if (s > 0.02) { const k = Math.min(1, s / 1.1), a = Math.sin(this.ph), b = Math.cos(this.ph), run = Math.max(0, s - 1.6); const add = (n, x, y = 0, z = 0) => { const q = (P[n] = [...(P[n] ?? [0, 0, 0])]); q[0] += x; q[1] += y; q[2] += z }; const L = (sd, ph) => { const c = Math.sin(ph), d = Math.cos(ph); add('uleg' + sd, (-c * 24 - run * 8) * k); add('lleg' + sd, (Math.max(0, d) * 46 + 6 + run * 18) * k); add('foot' + sd, (c * 10 - 4) * k) }; L('L', this.ph); L('R', this.ph + Math.PI); if (!this.noArms) { add('uarmL', a * 18 * k); add('uarmR', -a * 18 * k); add('larmL', -14 * k - run * 30); add('larmR', -14 * k - run * 30) } add('sp1', 3 * k + run * 7, a * 5 * k); add('root', 0, -a * 4 * k); P.off = [0, -Math.abs(b) * 0.02 * k - 0.006, 0] }
    const br = Math.sin(this.t * 1.5); (P.sp2 ??= [0, 0, 0]); P.sp2 = [P.sp2[0] - br * 0.8, P.sp2[1], P.sp2[2]]; this.pose = P; this.apply(Math.min(1, dt * 9)); if (light) { const p = this.g.position; if (!this.pl || (this.pl.x - p.x) ** 2 + (this.pl.z - p.z) ** 2 > 0.09) { this.pl = p.clone(); this.pc = this.W.probe(this.l, p.x, 1, p.z) } this.W.mixAmb(this.pc, this.amb) }
  }
}

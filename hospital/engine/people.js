// 사람. 뼈대는 공용이고 자세와 걸음은 코드로 만든다
import { THREE } from './render.js'
import { binz, texture, base } from './world.js'
const V3 = THREE.Vector3, tc = {}, D = Math.PI / 180, AX = new V3(), GV = new V3(), GD = new V3(), GQ = new THREE.Quaternion()
const tex = (n) => (tc[n] ??= texture(`people/${n}.webp`, { aniso: 4 }))
/** 팔을 늘어뜨리고 손전등만 앞으로 든 자세 */
export const TORCH = { uarmL: [0.7, -0.1, -34.9], larmL: [32.9, 14, 0.9], handL: [-7.9, 9.6, 18.8], uarmR: [-0.3, 0.6, 34.9], larmR: [21.6, -7.8, 3.1], handR: [-8.4, -10.5, -15.3] }
/** 두 팔을 벌려 문을 막은 자세, 두 손을 앞에 모은 자세 */
export const BLOCK = { uarmR: [-3.9, 3.9, -9.6], larmR: [-30.8, -8, -14.9], handR: [-49.6, 6.3, -49.3], uarmL: [-3.9, -3.9, 9.6], larmL: [-30.8, 8, 14.9], handL: [-49.6, -6.3, 49.3] }
export const CLASP = { uarmR: [-1.3, 1.4, 31.3], larmR: [1.6, 55.4, 14.8], handR: [9.5, 15.1, -8.9], uarmL: [-1.3, -1.4, -31.3], larmL: [1.6, -55.4, -14.8], handL: [9.5, -15.1, 8.9] }
const mir = (o) => { const r = { ...o }; for (const [k, v] of Object.entries(o)) if (/[LR]$/.test(k)) r[k.slice(0, -1) + (k.endsWith('L') ? 'R' : 'L')] = [v[0], -v[1], -v[2]]; return r }
/** 편하게 선 자세, 의자에 앉은 자세, 침대에 기대앉은 자세 */
export const STAND = () => mir({ uarmL: [2.2, -0.3, -33.3], larmL: [33.8, 13.5, -0.7], handL: [-9.8, 8.4, 18.9] })
/** 두 손을 앞에 모으고 선다 / 내민다 / 얼굴을 가린다 / 두 손으로 짠다 */
export const FOLD = (p) => ({ ...mir({ uarmL: [-1.9, -1.7, -33.5], larmL: [10.1, -52.4, -3.5], handL: [1.1, -24.5, 20.1] }), neck: [p.bow ?? 0, 0, 0], head: [(p.bow ?? 0) * 0.8, 0, 0] })
export const GIVE = () => ({ ...STAND(), uarmR: [-26.5, 16.5, 25.6], larmR: [-26.9, -24.9, 51.1], handR: [-24, -37, 16.7] })
export const COVER = (p) => ({ ...mir({ uarmL: [-41.2, -41.2, 4.1], larmL: [-79.8, -154.5, 87.1], handL: [-34.6, 38.8, -5.7] }), neck: [18, 0, 0], head: [16 + Math.sin(p.t * 7) * 1.2, 0, 0], sp2: [10 + Math.sin(p.t * 7) * 1.5, 0, 0] })
export const SEAT = (p) => ({ ...mir({ ulegL: [-86, 5, 0], llegL: [84, 0, 0], uarmL: [-6.9, -2.9, -31.8], larmL: [20.6, -39.2, 30.6], handL: [-4, -6, 49.1] }), sp2: [2 - 1.1 * Math.sin(p.t * 1.5), 0, 0], sp1: [3, 0, 0] })
/** 벽에 기대 바닥에 앉는다 */
export const FLOOR = (p) => ({ ...SEAT(p), ...mir({ ulegL: [-112, 6, 0], llegL: [118, 0, 0], footL: [-6, 0, 0], uarmL: [-24, -6, -26], larmL: [-10, -40, 6], handL: [0, -14, 20] }), sp2: [12, 0, 0], neck: [14, 0, 0], head: [12, 0, 0], off: [0, -0.8, 0] })
export const BEDSIT = (p) => ({ ...mir({ ulegL: [-40, 3, 0], llegL: [4, 0, 0], footL: [18, 0, 0], uarmL: [-3.6, -3.4, -31], larmL: [31.8, -42.9, -2], handL: [-6.1, -16.9, 40.1] }), root: [44, 0, 0], sp2: [-1 - 1.5 * Math.sin(p.t * 1.7), 0, 0], sp1: [5, 0, 0], neck: [6, 0, 0], head: [4, 0, 0], off: [0, 0, 0.03] })
/** 뜨개질하는 손 */
export const KNIT = (p) => { const s = Math.sin(p.t * 5.2), c = Math.cos(p.t * 5.2), k = p.sayT > 0 ? 0.3 : 1; return { ...BEDSIT(p), uarmL: [-9.8, -8.3, -28.4], uarmR: [-9.8, 8.3, 28.4], larmL: [4.2 + s * 3 * k, -58.7 + c * 3 * k, 15.4], larmR: [4.2 - c * 3 * k, 58.7 + s * 3 * k, -15.4], handL: [-6.9, -22.7 + s * 10 * k, 38.1], handR: [-6.9, 22.7 + c * 10 * k, -38.1], neck: [12, 0, 0], head: [10, 0, 0] } }
/** 앰부백을 짜는 손. sq: 0~1 */
export const SQUEEZE = (p) => ({ ...mir({ uarmL: [-16.8, -9.9 - 6 * (p.sq ?? 0), -28.2], larmL: [-13.8, -23.4 - 10 * (p.sq ?? 0), -15.8], handL: [-11.4, 3.4, 10] }), sp2: [14, 0, 0], neck: [12, 0, 0], head: [10, 0, 0] })
// 표정: MakeHuman 표정 단위를 섞는다
const EX = {
  blink: { LeftUpperLidClosed: 1, RightUpperLidClosed: 1, LeftLowerLidUp: 0.25, RightLowerLidUp: 0.25 }, jaw: { JawDrop: 0.36, lowerLipDown: 0.22 }, oo: { LipsKiss: 0.4, JawDrop: 0.12 }, ee: { MouthLeftPullSide: 0.4, MouthRightPullSide: 0.4, UpperLipUp: 0.25 },
  smile: { MouthLeftPullUp: 0.75, MouthRightPullUp: 0.75, LeftCheekUp: 0.5, RightCheekUp: 0.5, LeftLowerLidUp: 0.35, RightLowerLidUp: 0.35 }, sad: { LeftInnerBrowUp: 0.85, RightInnerBrowUp: 0.85, MouthLeftPullDown: 0.6, MouthRightPullDown: 0.6, lowerLipUp: 0.35, LeftUpperLidClosed: 0.18, RightUpperLidClosed: 0.18 },
  fear: { LeftInnerBrowUp: 1, RightInnerBrowUp: 1, LeftUpperLidOpen: 0.8, RightUpperLidOpen: 0.8, MouthLeftPullSide: 0.35, MouthRightPullSide: 0.35, JawDrop: 0.12 }, cry: { LeftInnerBrowUp: 1, RightInnerBrowUp: 1, LeftBrowDown: 0.4, RightBrowDown: 0.4, LeftUpperLidClosed: 0.55, RightUpperLidClosed: 0.55, MouthLeftPullDown: 0.9, MouthRightPullDown: 0.9, lowerLipUp: 0.7, LeftCheekUp: 0.4, RightCheekUp: 0.4 }, firm: { LeftBrowDown: 0.45, RightBrowDown: 0.45, lowerLipUp: 0.4 },
}
let faceT = null, BG, BM
const blobM = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, vertexShader: 'varying vec2 u; void main() { u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; void main() { float r = length(u); gl_FragColor = vec4(vec3(1. - .72 * smoothstep(1., .12, r)), 1.); }' })
export class Person {
  static async load(R, W, name, only) { faceT ??= fetch(base + 'people/face.json').then((r) => r.json()).then((t) => (faceT = t)); await faceT; const b = await (tc['b' + name] ??= binz(`people/${name}.binz`)), T = await Promise.all(b.parts.map((p) => tex(p.tex))); return new Person(R, W, name, b, T, only) }
  constructor(R, W, name, b, T, only) {
    this.R = R; this.W = W; this.name = name; this.g = new THREE.Group(); this.height = b.height; this.amb = Array.from({ length: 6 }, () => new V3()); this.b = {}; this.rest = {}; this.hd = {}
    const bones = b.bones.map((q) => { const o = new THREE.Bone(); o.name = q.n; this.b[q.n] = o; return o }); b.bones.forEach((q, i) => { const h = new V3(...q.h); this.hd[q.n] = h.clone(); if (q.p >= 0) { bones[q.p].add(bones[i]); h.sub(new V3(...b.bones[q.p].h)) } bones[i].position.copy(h); this.rest[q.n] = h.clone() }); this.root = bones[0]; this.g.add(bones[0]); this.g.updateMatrixWorld(true); this.sk = new THREE.Skeleton(bones); this.parts = []
    const keep = only && new Set(b.bones.map((q, i) => (only.test(q.n) ? i : -1)))
    b.parts.forEach((p, i) => {
      const g = new THREE.BufferGeometry(), a = b.a, s = (k, arr, n, norm) => g.setAttribute(k, new THREE.BufferAttribute(arr, n, norm)); s('position', a['p' + i], 3); s('normal', a['n' + i], 4, true); s('uv', a['u' + i], 2); s('skinIndex', a['b' + i], 4); s('skinWeight', a['w' + i], 4, true); let ix = a['i' + i]; if (keep) { const B = a['b' + i], o = []; for (let k = 0; k < ix.length; k += 3) if (keep.has(B[ix[k] * 4]) && keep.has(B[ix[k + 1] * 4]) && keep.has(B[ix[k + 2] * 4])) o.push(ix[k], ix[k + 1], ix[k + 2]); if (!o.length) return; ix = new Uint32Array(o) } g.setIndex(new THREE.BufferAttribute(ix, 1))
      const m = new THREE.SkinnedMesh(g, R.mat('SKIN', { uMap: { value: T[i] }, uRough: { value: p.rough ?? 0.7 }, uAlpha: { value: p.alpha ?? 0 }, uSkin: { value: p.skin ?? 0 }, uAmb: { value: this.amb } }, {}, { side: p.double ? THREE.DoubleSide : THREE.FrontSide })); m.bind(this.sk, new THREE.Matrix4()); m.frustumCulled = false; m.userData.part = p.n; this.g.add(m); this.parts.push(m)
    })
    if (!only) { const m = (this.blob = new THREE.Mesh(BG ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), BM ??= blobM())); m.scale.set(this.height * 0.52, 1, this.height * 0.46); m.position.y = 0.012; m.layers.set(1); m.renderOrder = 1; this.g.add(m) }
    this.t = Math.random() * 9; this.pose = {}; this.cur = {}; this.v = 0; this.ph = 0; this.l = 0; this.mood = {}; this.fw = {}; this.bl = 2; this.sayT = 0; this.fb = Object.keys(this.b).filter((n) => n[0] === 'F' || n === 'jaw' || n.startsWith('eye')); this.isF = new Set(this.fb); if (!only) this.face(0, true)
  }
  /** 얼굴: 깜박임, 말할 때의 입, 기분, 시선 */
  face(dt, now) {
    if (!faceT || !this.fb.length || typeof faceT.then === 'function') return; const w = this.fw, k = now ? 1 : Math.min(1, dt * 7), e = this.shut ? 1 : 0; this.bl -= dt; const bq = this.bl < 0 ? Math.max(0, 1 - Math.abs(this.bl + 0.09) / 0.09) : 0; if (this.bl < -0.18) this.bl = 1.6 + Math.random() * 4.2
    for (const q of Object.keys(EX)) if (q !== 'blink' && q !== 'jaw' && q !== 'oo' && q !== 'ee') w[q] = (w[q] ?? 0) + ((this.mood[q] ?? 0) - (w[q] ?? 0)) * k * 0.45; w.lid = (w.lid ?? e) + (e - (w.lid ?? e)) * k * 0.4; w.blink = Math.max(w.lid, bq * (1 - w.lid) + w.lid)
    this.sayT = Math.max(0, this.sayT - dt); const tk = this.sayT > 0 ? 1 : 0, s = this.t * 1; let a = tk * Math.max(0, Math.sin(s * 21) * 0.55 + Math.sin(s * 13.3 + 1) * 0.45 + 0.28), o = tk * Math.max(0, Math.sin(s * 9.1)) * 0.7, i = tk * Math.max(0, Math.sin(s * 7.3 + 2)) * 0.7; const kk = now ? 1 : Math.min(1, dt * 22); w.jaw = (w.jaw ?? 0) + (a * (this.loud ?? 1) - (w.jaw ?? 0)) * kk; w.oo = (w.oo ?? 0) + (o - (w.oo ?? 0)) * kk; w.ee = (w.ee ?? 0) + (i - (w.ee ?? 0)) * kk
    const R = (this.rv ??= {}); for (const n of this.fb) { const r = (R[n] ??= [0, 0, 0]); r[0] = r[1] = r[2] = 0 } for (const q in EX) { const g = w[q]; if (!(g > 0.004)) continue; for (const [u, m] of Object.entries(EX[q])) for (const n in faceT[u]) { const r = R[n], v = faceT[u][n]; if (r) { const c = g * m; r[0] += v[0] * c; r[1] += v[1] * c; r[2] += v[2] * c } } }
    if (this.eyeR0) for (const S of 'LR') { const r = R['eye' + S]; r[0] += this.eyeR0[0]; r[1] += this.eyeR0[1] }
    for (const n of this.fb) { const r = R[n], a = Math.hypot(r[0], r[1], r[2]); if (a < 0.01) this.b[n].quaternion.set(0, 0, 0, 1); else this.b[n].quaternion.setFromAxisAngle(AX.set(r[0] / a, r[1] / a, r[2] / a), a * D) }
  }
  /** 눈과 고개로 바라본다. 몸 기준 각도로 바꿔 나눠 쓴다 */
  gaze(P, dt) {
    let y = 0, x = 0; if (this.look) { const L = this.look, h = this.b.head.getWorldPosition(GV), q = this.b.sp2.getWorldQuaternion(GQ).invert(); GD.set(L.x - h.x, L.y - h.y - (L.eye ? 0 : 0.04), L.z - h.z).applyQuaternion(q); y = Math.atan2(GD.x, GD.z) / D; x = -Math.atan2(GD.y, Math.hypot(GD.x, GD.z)) / D; if (Math.abs(y) > 105) { y = 0; x = 0 } y = Math.max(-78, Math.min(78, y)); x = Math.max(-38, Math.min(42, x)) }
    const g = (this.gz ??= [0, 0]), k = Math.min(1, dt * 3.4); g[0] += (x - g[0]) * k; g[1] += (y - g[1]) * k; const sac = Math.sin(this.t * 0.7) > 0.86 ? 3 : 0; this.eyeR0 = [Math.max(-22, Math.min(22, (x - g[0] * 0.75) * 0.9)) + sac * 0.4, Math.max(-28, Math.min(28, (y - g[1] * 0.8) * 0.9)) + sac]; const f = this.stiff ? 0.25 : 1; if (Math.abs(g[0]) + Math.abs(g[1]) > 0.05) for (const [n, m] of [['neck', 0.3 * f], ['head', 0.5 * f]]) { const c = P[n] ?? [0, 0, 0]; P[n] = [c[0] + g[0] * m, c[1] + g[1] * m, c[2]] }
  }
  /** 손에 쥐여 준다. grip: 주먹에 쥔다(축은 엄지 쪽으로), 아니면 손바닥에 올린다 */
  hold(kind, grip = true, S = 'R') {
    const m = kind.isObject3D ? kind : this.W.mesh(kind), H = (n) => this.hd[n + S], d = (a, b) => H(b).clone().sub(H(a)).normalize(), fin = d('f31', 'f33'), ax = d('f51', 'f21'), palm = ax.clone().cross(fin).normalize(); if (palm.x * (S === 'R' ? 1 : -1) < 0) palm.negate(); m.userData.amb = this.amb; m.frustumCulled = false; const k = H('f31').clone().sub(H('hand'))
    const bend = (a) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(ax.clone().multiplyScalar(ax.clone().cross(fin).dot(palm) > 0 ? 1 : -1), a * D), 'YXZ'); return [e.x / D, e.y / D, e.z / D] }; this.grip = {}; for (let i = 2; i < 6; i++) for (let j = 1; j < 4; j++) this.grip[`f${i}${j}${S}`] = bend(grip ? [62, 72, 48][j - 1] : [6, 14, 12][j - 1]); if (grip) { this.grip['f11' + S] = bend(18); this.grip['f12' + S] = bend(26); this.grip['f13' + S] = bend(30) }
    if (grip) { m.quaternion.setFromUnitVectors(new V3(0, 0, 1), ax); m.position.copy(k).addScaledVector(palm, 0.03).addScaledVector(fin, 0.012).addScaledVector(ax, -0.075) } else { m.quaternion.setFromUnitVectors(new V3(0, 1, 0), palm); m.position.copy(k).multiplyScalar(0.86).addScaledVector(palm, 0.022) } this.b['hand' + S].add(m); return m
  }
  layer(n) { this.g.traverse((o) => o.layers.set(n)); if (this.blob) this.blob.visible = false; return this }
  at(l, x, z, rot = 0, y = 0) { this.l = l; this.g.position.set(x, l * this.W.M.H + y, z); this.g.rotation.set(0, rot * Math.PI / 180, 0); this.W.L[l].G.add(this.g); this.g.updateMatrixWorld(true); this.pc = this.W.probe(l, x, 1, z); this.W.mixAmb(this.pc, this.amb); return this }
  gone() { this.g.removeFromParent() }
  set(p, k = 1) { this.pose = { ...p }; if (k === 1) this.apply(1) }
  /** 각도(도)로 적은 자세 {뼈: [x,y,z]}를 부드럽게 따라간다 */
  apply(k) { for (const n in this.b) { if (this.isF?.has(n)) continue; const w = this.pose[n] ?? this.grip?.[n] ?? [0, 0, 0], c = (this.cur[n] ??= [0, 0, 0]); for (let i = 0; i < 3; i++) c[i] += (w[i] - c[i]) * k; this.b[n].rotation.set(c[0] * Math.PI / 180, c[1] * Math.PI / 180, c[2] * Math.PI / 180, 'YXZ') } const o = this.pose.off ?? [0, 0, 0], r = this.rest.root, q = this.root.position; q.x += (r.x + o[0] - q.x) * k; q.y += (r.y + o[1] - q.y) * k; q.z += (r.z + o[2] - q.z) * k }
  tick(dt, light = true) {
    this.t += dt; const s = this.v; this.ph += dt * s * 3.6; const P = this.base?.(this) ?? {}; if (s > 0.02) { const k = Math.min(1, s / 1.1), a = Math.sin(this.ph), b = Math.cos(this.ph), run = Math.max(0, s - 1.6); const add = (n, x, y = 0, z = 0) => { const q = (P[n] = [...(P[n] ?? [0, 0, 0])]); q[0] += x; q[1] += y; q[2] += z }; const L = (sd, ph) => { const c = Math.sin(ph), d = Math.cos(ph); add('uleg' + sd, (-c * 24 - run * 8) * k); add('lleg' + sd, (Math.max(0, d) * 46 + 6 + run * 18) * k); add('foot' + sd, (c * 10 - 4) * k) }; L('L', this.ph); L('R', this.ph + Math.PI); if (!this.noArms) { add('uarmL', a * 18 * k); add('uarmR', -a * 18 * k); add('larmL', -14 * k - run * 30); add('larmR', -14 * k - run * 30) } add('sp1', 3 * k + run * 7, a * 5 * k); add('root', 0, -a * 4 * k); P.off = [0, -Math.abs(b) * 0.02 * k - 0.006, 0] }
    const br = Math.sin(this.t * 1.5); (P.sp2 ??= [0, 0, 0]); P.sp2 = [P.sp2[0] - br * 0.8, P.sp2[1], P.sp2[2]]; this.gaze(P, dt); this.pose = P; this.apply(Math.min(1, dt * 9)); this.fT = (this.fT ?? 0) + dt; if (this.near !== false || this.fT > 0.12) { this.face(this.fT); this.fT = 0 } if (light && !this.free) { const p = this.g.position; if (!this.pl || (this.pl.x - p.x) ** 2 + (this.pl.z - p.z) ** 2 > 0.09) { this.pl = p.clone(); this.pc = this.W.probe(this.l, p.x, 1, p.z) } this.W.mixAmb(this.pc, this.amb) }
  }
}

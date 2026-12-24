// 손전등을 쥔 내 오른손. 카메라를 조금 늦게 따라온다
import { THREE } from './render.js'
import { Person } from './people.js'
const V3 = THREE.Vector3, Q = THREE.Quaternion
const basis = (x, y) => { x = x.clone().normalize(); const z = x.clone().cross(y).normalize(); return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z) }, rot = (a, b, c, d) => new Q().setFromRotationMatrix(basis(c, d).multiply(basis(a, b).transpose()))
export class Hand {
  constructor(g) { this.g = g; this.k = 0; this.lag = new Q(); this.off = new V3() }
  async load() {
    const { R, W } = this.g, p = (this.p = await Person.load(R, W, 'man', /^(larmR|handR|f\d\dR)$/)), H = (n) => p.hd[n], d = (a, b) => H(b).clone().sub(H(a)).normalize(); this.torch = p.hold('torch', true); const ax = d('f51R', 'f21R'), fin = d('f31R', 'f33R'), F = d('larmR', 'handR'); let palm = ax.clone().cross(fin).normalize(); if (palm.x < 0) palm.negate()
    const qh = rot(ax, palm, new V3(-0.06, 0.05, -1), new V3(-0.72, 0.62, 0)), f = new V3(-0.34, 0.42, -1).normalize(), q0 = new Q().setFromUnitVectors(F, f), tw = qh.clone().multiply(q0.clone().invert()), pr = new V3(tw.x, tw.y, tw.z).dot(f), t = new Q(f.x * pr, f.y * pr, f.z * pr, tw.w).normalize(); if (t.w < 0) t.set(-t.x, -t.y, -t.z, -t.w); this.q = new Q().slerp(t, 0.7).multiply(q0); const e = new THREE.Euler().setFromQuaternion(this.q.clone().invert().multiply(qh), 'YXZ'), D = Math.PI / 180; p.base = () => ({ handR: [e.x / D, e.y / D, e.z / D] }); for (let i = 0; i < 3; i++) p.apply(1); p.pose = p.base(); p.apply(1); p.g.scale.setScalar(0.62); p.layer(1); R.scene.add(p.g); p.g.visible = false
    p.g.position.set(0, 0, 0); p.g.quaternion.copy(this.q); p.g.updateMatrixWorld(true); this.h = p.b.handR.getWorldPosition(new V3())
  }
  tick(dt) {
    const { P, W, R } = this.g, p = this.p; if (!p) return; const show = P.torch.have && !P.fixed && !this.g.manTorch, on = show && P.torch.on; this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 7); p.g.visible = show && this.k > 0.03; if (!p.g.visible) { this.lag.copy(R.cam.quaternion); return } const c = R.cam, s = Math.min(1, Math.hypot(P.v.x, P.v.z) / 2), b = P.bob; this.lag.slerp(c.quaternion, Math.min(1, dt * 16)); const o = this.off.set(0.155 + Math.cos(b * 0.625) * 0.006 * s, -0.142 - (1 - this.k) * 0.24 - Math.abs(Math.sin(b * 1.25)) * 0.007 * s + Math.sin(this.g.t * 1.3) * 0.0012, -0.27).applyQuaternion(this.lag)
    p.g.quaternion.copy(this.lag).multiply(this.q); p.g.position.copy(c.position).add(o).sub(this.h.clone().applyQuaternion(this.lag)); p.g.updateMatrixWorld(true); this.at = (this.at ?? 0) - dt; if (this.at <= 0) { this.at = 0.25; p.pc = W.probe(P.level(), P.p.x, 1, P.p.z) } W.mixAmb(p.pc, p.amb)
    if (on && this.k > 0.6) { const T = P.torch; this.torch.getWorldPosition(T.p); T.p.addScaledVector(P.dir, 0.135) }
  }
}

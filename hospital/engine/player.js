// 1인칭 조작: 키보드·마우스·터치, 걸음, 손전등, 집어 들기
import { THREE } from './render.js'
const V3 = THREE.Vector3, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), D = Math.PI / 180
export class Player {
  constructor(R, W, el) {
    this.R = R; this.W = W; this.el = el; this.p = new V3(6, 3.8, -3); this.yaw = 0; this.pitch = 0; this.vy = 0; this.vp = 0; this.v = new V3(); this.eye = 1.6; this.crouch = false; this.run = false; this.stam = 1; this.k = {}; this.stick = { x: 0, y: 0 }; this.on = false; this.torch = { on: false, k: 11, p: new V3(), t: new V3(), have: false, flick: 1 }; this.bob = 0; this.step = 0; this.shake = 0; this.targets = []; this.sens = 1; this.lookK = 1; this.speedK = 1; this.extra = []; this.dir = new V3(0, 0, -1); this.lag = new V3(0, 0, -1); this.lean = 0
    this.keys(); this.touch()
  }
  keys() {
    const map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' }
    addEventListener('keydown', (e) => { if (e.target.closest?.('input,textarea')) return; if (map[e.code]) { this.k[map[e.code]] = 1; if (e.code.startsWith('Arrow')) e.preventDefault() } if (e.repeat) return; if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') { this.press(1); this.act?.() } if (e.code === 'KeyF') this.flip(); if (e.code === 'KeyC' || e.code === 'ControlLeft') this.toggleCrouch(); if (e.code === 'Tab' || e.code === 'KeyQ') { e.preventDefault(); this.onNotes?.() } if (e.code === 'Escape' || e.code === 'KeyP') this.onPause?.() })
    addEventListener('keyup', (e) => { if (map[e.code]) this.k[map[e.code]] = 0; if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') this.press(0) }); addEventListener('blur', () => { this.k = {} })
    this.el.addEventListener('mousedown', () => { if (this.on && !this.isTouch) { if (document.pointerLockElement !== this.el) this.lock(); else { this.press(1); this.act?.() } } else this.act?.() }); addEventListener('mouseup', () => this.press(0))
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.on && !this.isTouch && !this.free) this.onPause?.(true) })
    document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === this.el) this.turn(e.movementX * 0.0021, e.movementY * 0.0021) })
  }
  press(v) { this.act_ = !!v; if (v) this.used = false }
  lock() { if (this.isTouch) return; try { this.el.requestPointerLock({ unadjustedMovement: false })?.catch?.(() => {}) } catch { /* 잠금이 안 되면 끌어서 본다 */ } }
  turn(x, y) { if (!this.on) return; const s = this.sens * this.lookK; this.yaw -= x * s; this.pitch = clamp(this.pitch - y * s, -1.35, 1.35) }
  touch() {
    this.isTouch = matchMedia('(pointer: coarse)').matches; const el = this.el; let move = null, look = null; const S = document.getElementById('stick')
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { if (document.pointerLockElement !== el) look = { id: e.pointerId, x: e.clientX, y: e.clientY }; return } this.isTouch = true; document.body.classList.add('touch'); if (!this.on) { this.act?.(); return } el.setPointerCapture?.(e.pointerId); if (e.clientX < innerWidth * 0.45 && !move) { move = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (S) { S.style.left = e.clientX + 'px'; S.style.top = e.clientY + 'px'; S.classList.add('on') } } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), d: 0 } })
    addEventListener('pointermove', (e) => { if (move?.id === e.pointerId) { let x = (e.clientX - move.x) / 52, y = (e.clientY - move.y) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l } this.stick.x = x; this.stick.y = y; this.stick.run = l > 1.55; if (S) S.firstElementChild.style.transform = `translate(${x * 40}px, ${y * 40}px)` } else if (look?.id === e.pointerId) { const dx = e.clientX - look.x, dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY; look.d = (look.d ?? 0) + Math.hypot(dx, dy); if (e.pointerType === 'mouse' && !e.buttons) { look = null; return } this.turn(dx * 0.0056, dy * 0.0046) } })
    const up = (e) => { if (move?.id === e.pointerId) { move = null; this.stick = { x: 0, y: 0 }; S?.classList.remove('on') } if (look?.id === e.pointerId) { if (look.t && performance.now() - look.t < 260 && look.d < 9) this.act?.(1); look = null } }; addEventListener('pointerup', up); addEventListener('pointercancel', up)
    this.reset = () => { move = look = null; this.stick = { x: 0, y: 0 }; this.k = {}; S?.classList.remove('on') }
  }
  flip(v) { if (!this.torch.have) return; const n = v ?? !this.torch.on; if (n === this.torch.on) return; this.torch.on = n; this.sound?.('click') }
  toggleCrouch() { if (this.on && !this.fixed) this.crouch = !this.crouch }
  level() { return clamp(Math.round((this.p.y + 0.4) / this.W.M.H), 0, 3) }
  place(l, x, z, yaw = 0, pitch = 0) { this.p.set(x, l * this.W.M.H, z); this.yaw = yaw * D; this.pitch = pitch * D; this.v.set(0, 0, 0); this.crouch = false; this.fixed = null; this.W.show(l); this.wasSt = false; this.lag.copy(this.fwd()) }
  fwd() { return new V3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)) }
  /** 시선을 어떤 곳으로 부드럽게 돌린다 */
  face(x, y, z, sec = 1.2) { return new Promise((r) => { this.aim = { x, y, z, t: 0, d: sec, y0: this.yaw, p0: this.pitch, r } }) }
  tick(dt) {
    const c = this.R.cam, W = this.W; if (this.aim) { const a = this.aim, e = this.eyeP(), dx = a.x - e.x, dy = a.y - e.y, dz = a.z - e.z; let yw = Math.atan2(-dx, -dz); const pt = Math.atan2(dy, Math.hypot(dx, dz)); while (yw - a.y0 > Math.PI) yw -= 2 * Math.PI; while (yw - a.y0 < -Math.PI) yw += 2 * Math.PI; a.t = Math.min(1, a.t + dt / a.d); const k = a.t * a.t * (3 - 2 * a.t); this.yaw = a.y0 + (yw - a.y0) * k; this.pitch = a.p0 + (pt - a.p0) * k; if (a.t >= 1) { this.aim = null; a.r() } }
    let mx = 0, mz = 0; if (this.on && !this.fixed) { mx = (this.k.r ? 1 : 0) - (this.k.l ? 1 : 0) + this.stick.x; mz = (this.k.b ? 1 : 0) - (this.k.f ? 1 : 0) + this.stick.y } const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml }
    const wantRun = (this.k.run || this.stick.run || this.runBtn) && !this.crouch && ml > 0.3 && this.stam > 0.02 && !this.tired; if (this.stam <= 0.02) this.tired = true; if (this.stam > 0.35) this.tired = false; this.run = wantRun; this.stam = clamp(this.stam + dt * (wantRun ? -0.13 : 0.11), 0, 1); const sp = (this.crouch ? 0.95 : wantRun ? 3.7 : 2.0) * this.speedK, s = Math.sin(this.yaw), q = Math.cos(this.yaw), tx = (mx * q + mz * s) * sp, tz = (-mx * s + mz * q) * sp; const a = Math.min(1, dt * 9); this.v.x += (tx - this.v.x) * a; this.v.z += (tz - this.v.z) * a
    if (!this.fixed) { const n = Math.ceil(Math.hypot(this.v.x, this.v.z) * dt / 0.12) || 1, l = this.level(); for (let i = 0; i < n; i++) { this.p.x += this.v.x * dt / n; this.p.z += this.v.z * dt / n; W.push(l, this.p, 0.27, this.extra) } if (W.inStair(this.p.x, this.p.z) && this.p.z < -1.5) { const lx = this.p.x > 40 ? 40.2 : 0; const mid = lx + 1.7; if (this.p.z > -5.1 && Math.abs(this.p.x - mid) < 0.34) this.p.x = mid + (this.p.x < mid ? -0.34 : 0.34) } const gy = W.ground(this.p.x, this.p.z, this.p.y); this.p.y += (gy - this.p.y) * Math.min(1, dt * 14); const nl = this.level(), st = W.inStair(this.p.x, this.p.z); if (nl !== W.lv || st !== this.wasSt) { W.show(nl, st); this.wasSt = st } }
    const real = Math.hypot(this.v.x, this.v.z); this.bob += dt * real * 1.55; if (real > 0.3 && !this.fixed) { const k = Math.floor(this.bob / Math.PI * 1.25); if (k !== this.step) { this.step = k; this.onStep?.(real, this.crouch) } }
    this.eye += ((this.fixed?.eye ?? (this.crouch ? 0.92 : 1.6)) - this.eye) * Math.min(1, dt * 8); const e = this.eyeP(), amp = Math.min(1, real / 2) * 0.026, t = this.R.u.uTime.value; c.position.set(e.x + Math.cos(this.bob * 1.25 * 0.5) * amp * q * 0.7, e.y + Math.abs(Math.sin(this.bob * 1.25)) * amp * -1.4 + Math.sin(t * 1.3) * 0.004, e.z - Math.cos(this.bob * 0.625) * amp * s * 0.7); this.shake *= Math.exp(-dt * 2.6); const j = this.shake; c.rotation.set(this.pitch + Math.sin(t * 31) * 0.012 * j + Math.sin(t * 0.9) * 0.0022, this.yaw + Math.sin(t * 27 + 1) * 0.012 * j, this.lean + Math.sin(t * 23) * 0.008 * j - (mx * 0.006), 'YXZ'); c.updateMatrixWorld()
    const f = c.getWorldDirection(this.dir); this.lag.lerp(f, Math.min(1, dt * 10)).normalize(); const T = this.torch, rt = new V3(1, 0, 0).applyQuaternion(c.quaternion), up = new V3(0, 1, 0).applyQuaternion(c.quaternion); if (!T.ext) { T.p.copy(c.position).addScaledVector(rt, 0.17).addScaledVector(up, -0.16).addScaledVector(f, 0.12); T.t.copy(c.position).addScaledVector(this.lag, 7).addScaledVector(up, -0.1 + Math.sin(this.bob * 1.25) * 0.05 * Math.min(1, real / 2)).addScaledVector(rt, Math.cos(this.bob * 0.625) * 0.06 * Math.min(1, real / 2)) }
    this.R.mirror.y = this.level() * W.M.H; W.cull(this.p); this.pick()
  }
  eyeP() { return this.fixed?.p ? new V3(...this.fixed.p) : new V3(this.p.x, this.p.y + this.eye, this.p.z) }
  /** 바라보는 곳에서 집을 수 있는 것 */
  pick() {
    if (!this.on) { this.hot = null; return } const e = this.R.cam.position, l = this.level(); let best = null, bs = 1e9
    for (const t of this.targets) { if (t.off || (t.l !== undefined && t.l !== l) || (t.when && !t.when())) continue; if (this.fixed && !t.hide) continue; const dx = t.x - e.x, dy = t.y - e.y, dz = t.z - e.z, d = Math.hypot(dx, dy, dz), r = t.r ?? 2; if (d > r + 0.35 || Math.hypot(dx, dz) > r) continue; const c = (dx * this.dir.x + dy * this.dir.y + dz * this.dir.z) / (d || 1), lim = t.cone < -1 ? -9 : d < 0.8 ? 0.4 : (t.cone ?? 0.86); if (c < lim) continue; const s = (1 - c) * 6 + d * 0.25 - (t.pri ?? 0); if (s < bs) { bs = s; best = t } } this.hot = best
  }
}

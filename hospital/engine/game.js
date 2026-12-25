// 이야기 진행기. 모든 기다림은 게임 시계로 재서, 체크포인트로 돌아가면 한꺼번에 끊을 수 있다
import { THREE } from './render.js'
import { Person, TORCH } from './people.js'
import { Hand } from './hand.js'
import { Her } from './her.js'
import { Screens } from './screens.js'
import { Sets } from './sets.js'
import { DOCS } from '../story/docs.js'
import { PAT, fresh, spend, migrate, worth, load } from './fuel.js'
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }
const V3 = THREE.Vector3, KV = new V3(), KP = new V3(), CUT = Symbol('cut'), D = Math.PI / 180, KEY = 'hospital.v1', clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const WHO = { phone: ['상황실', 'man'], child: ['내선 307', 'child'], me: ['', 'me'], nurse: ['여자', 'nurse'], sujin: ['한수진', 'nurse'], old: ['박순례', 'old'], miner: ['최만석', 'miner'], dj: ['라디오', 'dj'], husband: ['테이프', 'man'], boy: ['이준', 'boy'], reporter: ['뉴스', 'reporter'], guide: ['안내원', 'nurse'], guard: ['새 경비원', 'dj'], seo: ['서 선생', 'doctor'], jw: ['이정우', 'dj'], mom: ['한명자', 'old2'], hana: ['윤하은', 'child'], oh: ['오상민', 'man'], miran: ['정미란', 'nurse2'], man: ['윤재호', 'me'] }
const copy = (o) => JSON.parse(JSON.stringify(o))
export class Game {
  constructor(R, W, P, A, ui) {
    Object.assign(this, { R, W, P, A, ui, t: 0, token: 0, wait_: [], people: {}, docs: new Set(), flags: {}, tasks: [], pts: [], K: fresh(), night: 0, chi: 0, fadeK: 0, fadeT: 0, fadeV: 1, sus: 0, speed: 1, auto: false, handlers: {} }); this.save_ = this.read(); this.her = new Her(this); this.hand = new Hand(this); this.sets = new Sets(this); this.ray = new V3()
    P.onStep = (v, c) => this.step(v, c); P.sound = () => A.play('click', { vol: 0.5 }); ui.onModal = (on) => { this.modal = on; P.on = this.ctl && !on; if (on) { P.free = true; document.exitPointerLock?.() } else { P.reset?.(); setTimeout(() => { P.free = false }, 200); if (this.ctl) P.lock() } }; ui.onTick = (bad) => A.play(bad ? 'rattle' : 'click', { vol: 0.5 })
  }
  // ---------- 저장 ----------
  read() { try { return migrate({ set: {}, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }) } catch { return { set: {}, v: 2 } } }
  get diff() { return this.save_.set.diff ?? 'normal' }
  write(o = {}) { Object.assign(this.save_, o); try { localStorage.setItem(KEY, JSON.stringify(this.save_)) } catch { /* 저장이 막힌 브라우저 */ } }
  // ---------- 시간 ----------
  cut() { this.token++; this.busy = false; this.ui.subtitle(''); const w = this.wait_; this.wait_ = []; for (const q of w) q.rej(CUT); this.voice?.stop() }
  until(fn, max = Infinity) { return new Promise((res, rej) => { this.wait_.push({ fn, res, rej, end: this.t + max }) }) }
  wait(s) { const e = this.t + s; return this.until(() => this.t >= e) }
  /** 뒤에서 도는 이야기 조각. 체크포인트가 끊기면 조용히 멈춘다 */
  side(p) { const q = typeof p === 'function' ? p() : p; q.catch((e) => { if (e !== CUT) this.fail(e) }); return q }
  guard(p) { const k = this.token; return p.then((v) => { if (k !== this.token) throw CUT; return v }) }
  fail(e) { console.error(e); this.error = e }
  // ---------- 말 ----------
  async say(who, text, o = {}) {
    if (this.busy) await this.until(() => !this.busy); this.busy = true; const cst = this.cast?.[who]; if (cst && !o.at && who !== 'me') o = { ...o, at: { l: cst.lv, x: cst.g.position.x, y: 1.4, z: cst.g.position.z }, ref: 2.6 }; const [name, vo] = WHO[who] ?? ['', null], tag = o.name ?? name; let dur = 0.9 + text.length * 0.088, v = null; if (who !== 'me' || o.aloud) { if (!this.auto) { v = this.A.say(text.replace(/[“”"—]/g, ' '), o.vo ?? vo, { phone: ['phone', 'child'].includes(who) && !o.near, tape: who === 'husband' || (who === 'dj' && !o.near), at: o.at, vol: o.vol, rate: o.rate, rev: o.rev, lp: o.lp }); this.voice = v; dur = Math.max(1.1, v.dur + 0.15) } }
    const face = this.cast?.[who] ?? (who === 'nurse' || who === 'sujin' ? (this.her.on ? this.her.p : null) : null); if (face && text[0] !== '(') { face.sayT = dur; face.loud = o.vol && o.vol < 0.5 ? 0.6 : 1; if (this.focus && this.focus !== face && !o.off) { this.focus = face; const q = face.b.head.getWorldPosition(new V3()); this.side(this.guard(this.P.face(q.x, q.y - 0.03, q.z, 0.8))) } } this.ui.subtitle(text, tag, who === 'me' && !o.aloud); const t0 = this.t; this.skipSay = false; await this.until(() => this.t - t0 > dur || (this.skipSay && this.t - t0 > 0.35)); if (this.skipSay) { v?.stop(); this.skipSay = false } if (!o.keep) this.ui.subtitle(''); this.busy = false; await this.wait(o.gap ?? 0.28)
  }
  think(text, o) { return this.say('me', text, o) }
  async talk(lines) { for (const l of lines) { if (typeof l === 'number') await this.wait(l); else if (typeof l === 'function') await l(); else await this.say(l[0], l[1], l[2] ?? (l[0] === 'me' ? { aloud: true } : {})) } }
  /** 전화 통화: 자리에 묶고 말을 주고받는다 */
  async call(tel, lines, o = {}) {
    const s = this.W.spots[tel], A = this.A, m = this.W.items[tel]; if (!o.silent) { this.ringing = tel; A.preload(['ring', 'pickup', 'dial']); this.side(async () => { while (this.ringing === tel) { A.play('ring', { at: { l: s.l, x: s.x, y: 0.9, z: s.z }, vol: 0.8, ref: 2.2 }); await this.wait(2.6) } }) } if (o.before) await o.before()
    await this.use(tel, o.label ?? '전화를 받는다', { r: 1.7 }); this.ringing = null; A.play('pickup', { vol: 0.6 }); if (m) m.userData.hidden = true; const P = this.P, dx = P.p.x - s.x, dz = P.p.z - s.z, k = Math.max(0.75, Math.hypot(dx, dz)) / (Math.hypot(dx, dz) || 1); P.fixed = { eye: 1.52, look: true, x: s.x + dx * k }; A.hold('line', 'a_static', { vol: 0.1 }); if (o.id) this.ui.goal(o.id, '전화'); await this.wait(0.7); await this.talk(lines); A.hold('line', null); A.play('pickup', { vol: 0.6 }); if (m) m.userData.hidden = false; P.fixed = null; if (o.tone) { const b = A.play('busy', { vol: 0.12 }); this.side(this.wait(1.6).then(() => b.stop())) } await this.wait(0.4)
  }
  // ---------- 상호작용 ----------
  at(id) { const s = typeof id === 'string' ? this.W.spots[id] : id; return { l: s.l, x: s.x, y: s.l * this.W.M.H + s.y, z: s.z } }
  target(id, label, o = {}) { const p = this.at(id), t = { ...p, label, r: o.r ?? 1.75, cone: o.cone, hold: o.hold ?? 0, when: o.when, pri: o.pri ?? 0.4, hide: o.hide, go: o.go }; this.P.targets.push(t); t.gone = () => { this.P.targets = this.P.targets.filter((q) => q !== t) }; return t }
  /** 플레이어가 그 자리의 물건을 만질 때까지 */
  async use(id, label, o = {}) { const t = this.target(id, label, o); let hit = false; t.go = () => { hit = true }; this.want = { kind: 'use', t }; const w = this.want; try { await this.until(() => hit) } finally { t.gone(); if (this.want === w) this.want = null } }
  /** 언제든 만질 수 있는 물건 */
  on(id, label, fn, o = {}) { const t = this.target(id, label, { pri: 0, ...o }); let busy = false; t.go = () => { if (busy) return; busy = true; this.side(Promise.resolve(fn(t)).finally(() => { busy = false; if (o.once) t.gone() })) }; return t }
  async lever(id, o = {}) { const m = this.W.items[id], s = this.W.spots[id]; await this.use(id, o.label ?? '스위치를 내린다', { hold: o.hold ?? 1.6, r: 1.5 }); await o.pre?.(); this.A.play('lever', { at: { l: s.l, x: s.x, y: 1.3, z: s.z }, vol: 0.9 }); this.P.shake = 0.5; await this.anim(0.18, (k) => { m.rotation.x = k * 1.7 }) }
  leverDown(id, on = true) { const m = this.W.items[id]; if (m) m.rotation.x = on ? 1.7 : 0 }
  async anim(sec, fn) { const t0 = this.t; await this.until(() => { const k = Math.min(1, (this.t - t0) / sec); fn(k * k * (3 - 2 * k), k); return k >= 1 }) }
  // 지나가면 일어나는 일(할 일에는 영향이 없다)
  pass(l, x0, z0, x1, z1) { return this.until(() => { const p = this.P.p; return this.P.level() === l && p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 }) }
  inRoom(id, m = 0.15) { const r = this.W.rooms[id]; return this.pass(r.l, r.r[0] + m, r.r[1] + m, r.r[2] - m, r.r[3] - m) }
  by(l, x, z, d = 2.5) { return this.pass(l, x - d, z - d, x + d, z + d) }
  async area(l, x0, z0, x1, z1, o = {}) { this.want = { kind: 'go', l, x: (x0 + x1) / 2, z: (z0 + z1) / 2, ...o.to }; const w = this.want; await this.until(() => { const p = this.P.p; return this.P.level() === l && p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 }); if (this.want === w) this.want = null }
  room(id, m = 0.15) { const r = this.W.rooms[id]; return this.area(r.l, r.r[0] + m, r.r[1] + m, r.r[2] - m, r.r[3] - m) }
  near(l, x, z, d = 2.5) { return this.area(l, x - d, z - d, x + d, z + d) }
  looked(x, y, z, dot = 0.9, d = 30) { const e = this.R.cam.position, a = this.ray.set(x - e.x, y - e.y, z - e.z), n = a.length(); return n < d && a.divideScalar(n).dot(this.P.dir) > dot }
  async face(id, sec = 1.1) { const p = this.at(id); await this.guard(this.P.face(p.x, p.y, p.z, sec)) }
  lock(v) { this.ctl = !v; this.P.on = !v && !this.modal; if (v) this.P.reset?.() }
  goal(text, o = {}) { if (text) { if (this.goalText !== text) this.goalAt = this.t; this.goalText = text; this.hint = o.hint; if (!o.quiet) this.ui.goal(text + (this.diff === 'easy' && o.hint ? `<i>${o.hint}</i>` : '')); this.tasks.push({ t: text }) } else { this.goalText = ''; this.ui.goal('') } }
  tick_() { const q = this.tasks[this.tasks.length - 1]; if (q) q.done = true }
  // ---------- 서류 ----------
  docOf(id) { const d = DOCS[id], t = d.alt && this.knows() ? d.alt : d.text; return { ...d, text: typeof t === 'function' ? t(this.K, this) : t } }
  /** 다섯째 밤의 거울 뒤로는 종이들이 본모습으로 보인다 */
  knows() { return this.truth || this.night > 5 || this.chap?.id === 'D5' || !!this.chap?.end }
  async read_(id) { const d = this.docOf(id), isNew = !this.docs.has(id); this.docs.add(id); this.write({ docs: [...this.docs] }); this.A.play(d.kind === 'crt' ? 'click' : 'paper0', { vol: 0.6 }); if (this.auto) await this.wait(3 + d.text.replace(/<[^>]+>/g, '').length * 0.075); else await this.guard(this.ui.doc(d)); this.A.play('paper1', { vol: 0.4 }); if (isNew) this.ui.toast('수첩에 옮겨 적었다') }
  paper(spot, id, label = '읽는다', o = {}) { return this.on(spot, label, () => this.read_(id), { r: 1.6, ...o }) }
  async ask(fn, auto) { if (this.auto) { await this.wait(auto?.sec ?? 8); return auto?.v ?? true } return this.guard(fn()) }
  /** 고른 것은 끝까지 남는다. opts는 글, def는 자동 플레이가 고르는 것 */
  async choose(id, text, opts, o = {}) { if (o.sec === undefined) o.sec = 2.4; const c = await this.ask(() => this.ui.pick(text, opts, true), { sec: o.sec, v: this.autoPick?.[id] ?? o.def ?? 0 }); this.K.f[id] = c; return c }
  /** 연료를 찾았다 */
  gain(id) { if (this.K.found[id]) return 0; const n = worth(id, this.diff); this.K.found[id] = n; this.K.fuel += n; this.A.play('water', { vol: 0.35 }); this.ui.toast(`연료 ${n}칸 · 남은 연료 ${this.K.fuel}칸`); return n }
  /** 한 사람을 바라보며 이야기한다. 화면이 조금 좁아지고 뒤가 흐려진다 */
  async talkTo(p, fn, o = {}) {
    const P = this.P, G = this.R.grade, f0 = P.fov ?? 68, h = p.b.head.getWorldPosition(new V3()); this.lock(true); this.focus = p; this.ui.bars.classList.add('on'); const lk = p.look; if (!p.shut && !o.nolook) p.look = this.eyes_(); if (!p.bed && !o.fix) this.side(this.aimAt(p, P.eyeP())); this.side(this.guard(P.face(h.x, h.y - 0.03, h.z, 0.9))); this.side(this.anim(1.1, (k) => { P.fov = f0 + ((o.fov ?? 47) - f0) * k; G.dof = (o.dof ?? 0.5) * k })); if (!p.bed && !P.fixed) this.side(this.anim(1.4, () => { const q = p.g.position, dx = P.p.x - q.x, dz = P.p.z - q.z, d = Math.hypot(dx, dz) || 1; if (d < 1.2) { P.p.x += dx / d * 0.024; P.p.z += dz / d * 0.024; this.W.push(P.level(), P.p, 0.27, P.extra) } })); await this.wait(0.7); try { await fn() } finally { this.focus = null; this.ui.bars.classList.remove('on') } this.side(this.anim(0.8, (k) => { P.fov = (o.fov ?? 47) + (68 - (o.fov ?? 47)) * k; G.dof = (o.dof ?? 0.5) * (1 - k) })); if (!o.keep) p.look = lk; this.lock(false)
  }
  eyes_() { const g = this; return { get x() { return g.R.cam.position.x }, get y() { return g.R.cam.position.y }, get z() { return g.R.cam.position.z } } }
  /** 사람을 걸어가게 한다 */
  async stroll(p, x, z, sp = 1.05) {
    const a = p.g.position, Q = this.W.path(p.lv, a, { x, z }) ?? [a, { x, z }]; for (const q of Q.slice(1)) { const x0 = a.x, z0 = a.z, tot = Math.hypot(q.x - x0, q.z - z0); if (tot < 0.02) continue; const r = Math.atan2(q.x - x0, q.z - z0), t0 = this.t; let st = 0; p.v = sp; await this.until(() => { const k = Math.min(1, (this.t - t0) * sp / tot); a.x = x0 + (q.x - x0) * k; a.z = z0 + (q.z - z0) * k; p.g.rotation.y += wrap(r - p.g.rotation.y) * 0.13; for (const d of this.W.L[p.lv].doors) if (d.to < 0.5 && Math.hypot(d.cx - a.x, d.cz - a.z) < 1) this.door(d.id, true); const s = Math.floor((this.t - t0) * sp / 0.62); if (s !== st) { st = s; this.A.play('step3' + (s % 4), { at: { l: p.lv, x: a.x, y: 0, z: a.z }, vol: 0.35 }) } return k >= 1 }) } p.v = 0
  }
  /** 몸을 어떤 곳으로 돌린다 */
  aimAt(p, q, sec = 0.9) { return this.turn(p, Math.atan2(q.x - p.g.position.x, q.z - p.g.position.z) / D, sec) }
  async turn(p, rot, sec = 0.7) { const r0 = p.g.rotation.y, d = wrap(rot * D - r0); await this.anim(sec, (k) => { p.g.rotation.y = r0 + d * k }) }
  async sign(rows, text = '이상 없음', name = '윤재호') { this.A.preload(['pen']); return this.ask(() => this.ui.log(rows, text, name, (on) => (on ? this.A.hold('pen', 'pen', { vol: 0.35 }) : this.A.hold('pen', null, 0.05))), { sec: 7 }) }
  // ---------- 화면 ----------
  async fade(v, sec = 1.2) { const a = this.fadeV; await this.anim(sec, (k) => { this.fadeV = a + (v - a) * k }) }
  async card(text, sec = 3.4, cls = '') { const free = this.ctl; this.lock(true); const c = this.ui.card, d = document.createElement('div'); d.className = cls; d.innerHTML = text; c.replaceChildren(d); c.classList.add('on'); await this.wait(0.7); d.classList.add('in'); this.skipSay = false; const t0 = this.t; await this.until(() => this.t - t0 > sec || (this.skipSay && this.t - t0 > 1.2)); this.skipSay = false; d.classList.remove('in'); await this.wait(1.3); this.lock(!free) }
  uncard() { this.ui.card.classList.remove('on') }
  /** 영화 화면: 위아래 검은 띠, 카메라 이동, 초점 */
  cine(on, l) { const P = this.P; this.ui.bars.classList.toggle('on', !!on); if (on) { this.lock(true); this.cineOn = true; this.cineL = l } else { this.cineOn = false; P.cine = null; this.R.grade.dof = 0; this.W.show(P.level()) } }
  /** 한 숏. a, b: {p:[x,y,z], t:[x,y,z], fov} (y는 그 층 바닥에서 잰다) */
  async shot(l, sec, a, b = a, o = {}) {
    const P = this.P, H = this.W.M.H * l, q = (v, k) => v[k] + (k === 1 ? H : 0); if (!this.cineOn) this.cine(true, l); if (!o.set) this.W.show(l); const C = (P.cine = { p: new V3(), t: new V3(), fov: a.fov ?? 46, l, hand: o.hand ?? 1, roll: 0 }), G = this.R.grade, mix = (k) => { for (const [i, c] of ['x', 'y', 'z'].entries()) { C.p[c] = q(a.p, i) + (q(b.p, i) - q(a.p, i)) * k; C.t[c] = q(a.t, i) + (q(b.t, i) - q(a.t, i)) * k } C.fov = (a.fov ?? 46) + ((b.fov ?? a.fov ?? 46) - (a.fov ?? 46)) * k; C.roll = (a.roll ?? 0) + ((b.roll ?? a.roll ?? 0) - (a.roll ?? 0)) * k; G.dof = o.dof ?? 0.55; G.foc = o.foc ?? C.p.distanceTo(C.t) }; mix(0); const t0 = this.t; await this.until(() => { const k = Math.min(1, (this.t - t0) / sec); mix(o.lin ? k : k * k * (3 - 2 * k)); return k >= 1 })
  }
  // ---------- 사물 ----------
  door(id, o = true) { const d = this.W.doors[id]; if (!d) return; if (typeof o === 'boolean') { if (d.to === +o && d.k === +o) return; this.W.door(id, o); this.A.play(`${d.kind}${o ? 1 : 0}`, { at: { l: d.l, x: d.cx, y: 1.2, z: d.cz }, vol: 0.7 }) } return d }
  shut(id, why) { const d = this.W.doors[id]; if (d) { d.locked = why ?? '잠겨 있다'; this.W.door(id, false, true) } }
  unlock(...ids) { for (const id of ids) if (this.W.doors[id]) this.W.doors[id].locked = false }
  async bring(name, l, x, z, rot, y) { let p = this.people[name]; if (!p) p = this.people[name] = await this.guard(Person.load(this.R, this.W, name)); if (name === 'man' && !p.tor) p.tor = p.hold('torch'); p.at(l, x, z, rot, y); p.v = 0; p.on = true; p.lv = l; p.g.visible = true; p.bed = false; p.shut = 0; p.look = null; p.mood = {}; if (p.blob) p.blob.visible = true; return p }
  away(name) { const p = this.people[name]; if (p) { p.gone(); p.on = false } }
  /** 침대에 눕힌다. dir: 머리가 향하는 쪽 각도 */
  async lie(name, room, o = {}) { const b = BED[room], p = await this.bring(name, b.l, b.x, b.z, 0, 0.66), k = 0.86 - p.height; p.g.position.x += b.hx * k; p.g.position.z += b.hz * k; p.g.rotation.set(-90 * D, b.rot * D, 0, 'YXZ'); p.g.position.y = b.l * this.W.M.H + (o.y ?? (room === 'surgery' ? 0.87 : 0.665)); p.base = o.base ?? LIE; p.bed = true; if (p.blob) p.blob.visible = false; p.lv = b.l; p.tick(0.5); p.apply(1); return p }
  bringBed(n, r) { return this.lie(n, r) }
  think_her(t, o = {}) { return this.say('nurse', t, { at: this.her.pos(), vol: 0.75, ...o }) }
  /** 거울에만 비치는 내 몸 */
  async me(on) { if (!on) { if (this.meP) this.meP.on = false; this.meP?.gone(); return } const p = (this.meP ??= await Person.load(this.R, this.W, 'man')); if (!p.tor) { p.tor = p.hold('torch'); p.layer(2) } p.on = true; p.base = () => ({ ...TORCH, uarmR: [-30, 0.6, 34.9], larmR: [-12, -7.8, 3.1], head: [-this.P.pitch * 40, 0, 0] }); const q = this.P.p; p.at(this.P.level(), q.x, q.z, this.P.yaw / D + 180) }
  /** 한 장이 끝나면: 밤이 지나 하루치 연료를 쓰고 다음 장으로 */
  async next(i) {
    const C = this.story[i], K = this.K; if (!C || C.end) return; let j = i + 1; if (C.kind === 'night' && C.n < 6 && !spend(K)) { j = this.index('E'); this.write({ from: C.id }) } if (C.id === 'N6' && PAT.filter((r) => K.on[r]).length > K.fuel) { j = this.index('E'); this.write({ from: C.id }) } await this.enter(j)
  }
  async enter(j) { const id = this.story[j].id, snaps = { ...(this.save_.snaps ?? {}), [id]: copy(this.K) }; this.write({ ch: id, beat: 0, flags: {}, K: copy(this.K), snaps }); await this.start(j, 0) }
  index(id) { return Math.max(0, this.story.findIndex((q) => q.id === id)) }
  /** 그가 든 손전등으로 장면을 비춘다. aim이 있으면 그쪽을 본다 */
  /** 마주 보는 손전등: 눈부심과, 내 몸에 튕겨 상대를 어렴풋이 비추는 빛 */
  glare() {
    const T = this.P.torch, on = this.manTorch && T.on; if (this.gl) this.gl.visible = false; if (!on) return this.light(1)
    const m = (this.gl ??= (() => { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glareM()); q.frustumCulled = false; q.layers.set(1); q.renderOrder = 9; this.R.scene.add(q); return q })()), e = this.P.eyeP(), d = e.clone().sub(T.p), D = d.length(), b = T.t.clone().sub(T.p).normalize(), c = Math.max(0, d.multiplyScalar(1 / D).dot(b)), k = (c ** 24 * 1 + c ** 4 * 0.12) * Math.min(1, T.k / 11)
    const see = this.beamHit(e, d.clone().negate()) > Math.min(D, 12) - 0.3 ? 1 : 0; this.glK = (this.glK ?? 0) + (see - (this.glK ?? 0)) * 0.3; m.visible = this.glK > 0.02; m.position.copy(T.p).addScaledVector(d, 0.05); m.material.uniforms.s.value = 0.5 + D * 0.34; m.material.uniforms.k.value = k * this.glK; const f = Math.min(D * 0.55, 2.4), v = 0.3 / (1 + D * 0.09); this.light(1, { x: T.p.x + d.x * f, y: T.p.y + d.y * f + 0.25, z: T.p.z + d.z * f }, [v, v * 0.86, v * 0.66], 4.5)
  }
  beam(m, k = 11, aim) { const T = this.P.torch, q = m.tor.getWorldPosition(new V3()), d = new V3(0, 0, 1).applyQuaternion(m.tor.getWorldQuaternion(new THREE.Quaternion())); T.on = true; T.k = k; T.p.copy(q).addScaledVector(d, 0.19); T.t.copy(aim ?? T.p.clone().addScaledVector(d, 4)); T.f = 1 }
  sound(n, o) { return this.A.play(n, o) }
  light(k, p, c, r = 6) { const u = this.R.u; if (!p) { u.uPC.value[k].set(0, 0, 0); return } u.uPL.value[k].set(p.x, p.y, p.z, r); u.uPC.value[k].set(...c) }
  async flash(i = 0, far = 1) { const f = (v, s) => this.anim(s, (k) => { this.flashV = this.flashV * (1 - k) + v * k }); this.side(async () => { await this.wait(far * 0.9); this.A.play('thunder' + i, { vol: 0.75 / Math.sqrt(far) }) }); await f(1, 0.03); await f(0.2, 0.07); await f(0.8, 0.04); await f(0, 0.5) }
  // ---------- 발소리와 들킴 ----------
  step(v, c) { const p = this.P, r = this.W.roomAt(p.level(), p.p.x, p.p.z), st = this.W.inStair(p.p.x, p.p.z), k = st ? 2 : this.wet?.(r) || (r?.l === 0 && r.id !== 'morgue' && this.flags.wet) ? 1 : 0; this.A.play(`step${k}${Math.floor(Math.random() * 4)}`, { vol: (c ? 0.1 : 0.2 + v * 0.07) * (k === 1 ? 0.8 : 1), rate: 0.94 + Math.random() * 0.12, rev: st ? 0.9 : 0.4 }); this.her.hear(p.p.x, p.p.z, p.level(), c ? 1.2 : v > 2.6 ? 11 : 4.2); this.handlers.step?.(v, c) }
  async caught() {
    if (this.dying) return; this.dying = true; this.lock(true); this.ui.subtitle(''); const H = this.her; this.A.score(null, 0, 1); H.freeze = true; this.A.play('sting0', { vol: 0.6 }); try { const k = this.token; await H.confront(); if (k !== this.token) return; await this.wait(0.7); this.fadeV = 0; this.R.grade.fade = 0; this.A.play('off', { vol: 0.8 }); await this.wait(1.6); this.write({ caught: (this.save_.caught ?? 0) + 1 }); this.fails = (this.failAt === `${this.chi}-${this.beat}` ? this.fails : 0) + 1; this.failAt = `${this.chi}-${this.beat}`; this.retry() } catch (e) { if (e !== CUT) this.fail(e) } finally { this.dying = false }
  }
  retry() { this.start(this.chi, this.beat) }
  /** 숨기. 침대 밑, 사물함, 커튼 뒤 */
  hides(list) { for (const h of list) { const t = this.on({ l: h.l, x: h.x, y: h.y ?? 0.7, z: h.z }, h.label ?? '숨는다', async () => { if (this.her.sees > 0.55) { this.ui.toast('보고 있다'); return } await this.hide(h) }, { r: h.r ?? 1.7, pri: -0.15 }); t.nook = h } }
  async hide(h) { const P = this.P; this.hidden = h; P.flip(false); this.A.play('paper1', { vol: 0.25 }); const back = P.p.clone(); P.fixed = { p: [h.v[0], h.l * this.W.M.H + h.v[1], h.v[2]], look: true }; P.yaw = h.yaw * D; P.pitch = 0; await this.wait(0.35); const t = { l: h.l, x: h.v[0], y: 0, z: h.v[2], label: '나간다', r: 9, hide: true, pri: 9, cone: -2 }; let out = false; t.go = () => { out = true }; P.targets.push(t); t.y = h.l * this.W.M.H + h.v[1]; this.outT = t; try { await this.until(() => out) } finally { P.targets = P.targets.filter((q) => q !== t); this.hidden = null; P.fixed = null; if (h.out) { P.p.x = h.out[0]; P.p.z = h.out[1] } else P.p.copy(back) } }
  // ---------- 밤을 돌린다 ----------
  async start(ci, b = 0) {
    this.cut(); this.fadeV = 0; this.R.grade.fade = 0; const N = this.story[ci], n = N.n; this.chi = ci; this.chap = N; this.night = n; this.isDay = N.kind === 'day'; this.beat = b; this.K = copy(this.save_.K ?? fresh()); const k = this.token; this.daylight = false; this.portrait = 0; this.focus = null; this.cast = {}; this.P.fov = 68; this.cine(false); this.sets.hide(); this.R.noAO = false; this.noRain = false; this.P.targets = []; this.P.fixed = null; this.P.extra = []; this.hidden = null; this.her.leave(true); this.handlers = {}; this.tasks = []; this.want = null; this.ringing = null; this.wet = null; this.error = null; for (const p of Object.values(this.people)) { p.gone(); p.on = false } for (const m of this.temps ?? []) this.W.remove(m); this.temps = []; for (const q of this.signs ?? []) { q.removeFromParent(); for (const L of this.W.L) L.dyn = L.dyn.filter((z) => z !== q) } this.signs = []; for (const i of [0, 1, 2, 3]) this.light(i); for (const id of Object.keys(this.A.held ?? {})) this.A.hold(id, null, 0.2); this.R.grade.blur = 0; this.R.grade.white = 0; this.R.grade.pulse = 0; this.ui.uncur?.(); this.lock(true); this.P.speedK = 1; this.P.lookK = 1; this.R.mirror.wall = null; this.sus = 0; for (const L of this.W.L) for (const m of L.dyn) if (m.userData.id === undefined) {} this.cab = null; this.manTorch = false; this.ventOff = 0; this.flat = undefined; this.sky = 1; this.quiet = false; this.past = false; this.flick = 0; this.stopVent?.(); this.me(false); this.P.act_ = false; 
    try {
      this.A.start?.(); this.flags = { ...(b ? this.save_.flags : {}) }; this.base(n); await this.guard(this.her.ready()); if (this.isDay) { await this.guard(this.W.dawn()); this.day() } else if ((this.truth && n < 7) || n === 6) await this.living(n); await N.setup(this, b); for (let i = 0; i < b; i++) await N.beats[i].done?.(this); this.doors_(); for (let i = b; i < N.beats.length; i++) { const q = N.beats[i]; if (q.skip?.(this)) continue; this.beat = i; if (this.failAt !== `${ci}-${i}`) this.fails = 0; if (q.save !== false) this.write({ ch: N.id, beat: i, flags: { ...this.flags }, K: copy(this.K) }); if (i === b || q.warp) { const s = q.at; this.P.place(s[0], s[1], s[2], s[3], s[4] ?? 0); if (i && !this.isDay && n < 7 && this.P.torch.have) this.P.flip(true) } this.ui.show(true); this.lock(false); if (i === b && b && !q.dark) { this.uncard(); this.side(this.fade(1, 1.2)) } await q.run(this); await q.done?.(this) }
      this.lock(true); if (k !== this.token) return; await this.next(ci)
    } catch (e) { if (e !== CUT) this.fail(e) }
  }
  /** 침대마다 살아 있는 사람이 보인다 */
  async living(n, o = {}) { this.liv = {}; for (const r of PAT) if (this.K.on[r] && !(n >= 6 && r === '306' && !o.six)) { const p = (this.liv[r] = await this.lie('p' + r, n >= 6 && r === '306' ? 'surgery' : r, o[r] ?? {})); p.shut = ['304'].includes(r) || (!this.isDay && !o.awake) ? 1 : 0 } }
  base(n) {
    const W = this.W, u = this.R.u, truth = this.truth; this.decay = truth || this.isDay ? 0 : [1, 1, 0.92, 0.78, 0.6, 0.38, 0.18, 0][n]; u.uDecay.value = this.decay; for (const d of Object.values(W.doors)) { d.locked = false; W.door(d.id, false, true) } for (const id in W.rooms) W.light(id, 0, 0); for (const id of ['sw301', 'sw302', 'sw303', 'sw304', 'sw305', 'sw306', 'sw306b', 'sw307']) this.leverDown(id, false); for (let i = 0; i < 9; i++) { const m = W.items['md' + i]; if (m) m.position.z = W.spots['md' + i].z } for (const id of ['tel1', 'tel3', 'gift']) if (W.items[id]) W.items[id].userData.hidden = false; u.uA.value.set(0.55, 0.62, 0.78).multiplyScalar(1.5); u.uD.value.set(0, 0, 0); u.uRain.value = 1; u.uDawn.value = 0; u.uOver.value = 0; this.grade0(); u.uColB.value.set(0.9, 1, 0.95).multiplyScalar(0.72); u.uColC.value.set(1, 0.8, 0.56); u.uFog.value.set(0.006, 0.008, 0.01); u.uFogK.value = 0.035; this.flashV = 0; this.P.torch.on = false; this.P.torch.have = n > 1 && n < 7 && !this.isDay; this.storm = [1, 1, 0.9, 0.7, 0.5, 0.35, 0.2, 0][n]; if (!this.isDay) for (const [i, r] of PAT.entries()) if (this.K.on[r] && i < n - 1 && n < 7) W.light(r, 0, r === '306' ? 0 : 1); this.nextFlash = this.t + 20; this.vents()
  }
  grade0() { const q = this.R.grade; q.tint.set(0.96, 1, 1.03); q.lift.set(0, 0.0012, 0.002); q.sat = 0.86; q.grain = 1; q.vigK = 1; q.dof = 0; q.key = 1 }
  /** 낮. 비 오는 흐린 빛과 형광등. 기억은 조금 바랜 필름처럼 */
  day(k = 1, o = {}) {
    const u = this.R.u, q = this.R.grade; this.daylight = true; this.portrait = 1; this.sky = 0; u.uA.value.set(0, 0, 0); u.uD.value.set(0.9, 0.96, 1.02).multiplyScalar(0.8 * k); u.uDawn.value = 1; u.uOver.value = o.over ?? 1; u.uRain.value = o.rain ?? 1; u.uFog.value.set(0.12, 0.13, 0.135); u.uFogK.value = 0.009; u.uColB.value.set(1, 0.99, 0.93).multiplyScalar(0.72)
    q.tint.set(1.035, 1.0, 0.95); q.lift.set(0.0035, 0.003, 0.0028); q.sat = 0.9; q.grain = 0.7; q.vigK = 0.62; q.key = 2; for (const r of ['c3', 'station', 'day', 'c1', 'lobby', 'c2']) this.W.light(r, 0.5, 0)
  }
  /** 살아 있는 호흡기: 밤마다 하나씩 준다 */
  vents() { const A = this.A, w = (A.vents = {}); const six = this.night >= 6 || this.flags.six ? 'surgery' : '306', last = this.night > 6 && !this.isDay; if (this.chap?.end) return; Object.entries({ 301: 4.1, 302: 3.7, 303: 4.6, 304: 5.0, 305: 4.4, 306: 3.2, 307: 3.45 }).forEach(([id, p], i) => { if (last && id === '307') return; const b = BED[id === '306' ? six : id]; w[id] = { on: !!this.K.on[id], p, t: p * ((i * 0.37) % 1), at: { l: b.l, x: b.x + b.hx * 1.0, y: 1, z: b.z + b.hz * 1.0 } } }) }
  doors_() { for (const d of Object.values(this.W.doors)) { const t = { l: d.l, x: d.cx, z: d.cz, y: d.l * this.W.M.H + 1.05, r: 1.9, pri: -0.25, cone: 0.72, hold: 0, door: d, get label() { return d.to ? '문을 닫는다' : '문을 연다' } }; t.go = () => { const at = { l: d.l, x: d.cx, y: 1.1, z: d.cz }; if (d.locked) { this.A.play('rattle', { at, vol: 0.7 }); if (d.tried) { d.tried(); return } if (typeof d.locked === 'string') { this.ui.subtitle(d.locked, '', true); clearTimeout(this.lk); const s = d.locked; this.lk = setTimeout(() => { if (this.ui.sub.textContent === s) this.ui.subtitle('') }, 1900) } return } this.door(d.id, !d.to); this.her.hear(d.cx, d.cz, d.l, 5) }; this.P.targets.push(t) } }
  put(kind, l, x, y, z, rot = 0, id) { const m = this.W.add(kind, l, x, y, z, rot, id); this.temps.push(m); if (id) this.W.spots[id] ??= { l, x, y, z, rot }; return m }
  /** 이준이의 크레용 그림 */
  picture(l, x, y, z, rot, w = 0.42) { return this.W.sign(l, this.W.T.draw, x, y, z, rot, w, w * 0.72, { tilt: 0 }) }
  sign_(name, l, x, y, z, rot, w, tilt = 0) { const [u, v, a, b, as] = this.W.M.decals.uv[name], t = this.W.T.dec.clone(); t.repeat.set(a, b); t.offset.set(u, 1 - v - b); t.needsUpdate = true; const g = this.W.sign(l, t, x, y, z, rot, w, w * as, { tilt }); const p = g.geometry.attributes.uv; for (let i = 0; i < p.count; i++) p.setXY(i, u + p.getX(i) * a, 1 - v - b + p.getY(i) * b); this.signs.push(g); return g }
  spotAt(id, l, x, y, z) { this.W.spots[id] = { l, x, y, z, rot: 0 }; return id }
  // ---------- 매 순간 ----------
  tick(dt) {
    this.t += dt; const { R, P, W, A, ui } = this, u = R.u; u.uTime.value += dt; if (!this.modal || this.auto) { const w = this.wait_; if (w.length) { this.wait_ = []; const keep = []; for (const q of w) { let ok = false; try { ok = q.fn() || this.t >= q.end } catch (e) { this.fail(e); ok = true } if (ok) q.res(ok); else keep.push(q) } this.wait_ = keep.concat(this.wait_) } }
    P.torch.ext = this.manTorch; this.handlers.tick?.(dt); this.handlers.beat?.(dt); W.tick(dt, u.uTime.value, P.p); P.tick(dt); if (this.water?.parent && P.level() === 0 && this.water.position.y > 0) R.mirror.y = this.water.position.y; this.press(dt); this.hand.tick(dt); this.sets.tick(dt); (this.scr ??= new Screens(this)).tick(dt); this.her.tick(dt); if (this.meP?.on) { const q = this.meP; q.g.position.set(P.p.x, P.p.y, P.p.z); q.g.rotation.y = P.yaw + Math.PI; q.tick(dt) } for (const p of Object.values(this.people)) if (p.on && p.g.visible && (p.lv === P.level() || p.vis)) p.tick(dt)
    if (this.daylight || this.portrait) { let b = null, bd = 5; const c = this.R.cam.position; for (const q of [...Object.values(this.people), ...(this.her.on ? [this.her.p] : [])]) if (q?.g.parent && q.g.visible && q.lv === (this.cineL ?? P.level()) && q !== this.meP) { const v = q.b.head.getWorldPosition(KV), d = v.distanceTo(c) - (q.sayT > 0 ? 1 : 0); if (d < bd) { bd = d; b = q; KP.copy(v) } } const K = (this.pk = (this.pk ?? 0) + ((b ? 1 : 0) - (this.pk ?? 0)) * Math.min(1, dt * 3)); if (b) { KV.copy(c).sub(KP).setY(0).normalize(); this.kp ??= KP.clone(); KP.addScaledVector(KV, 0.62); KP.x += KV.z * 0.5; KP.z -= KV.x * 0.5; KP.y += 0.24; this.kp.lerp(KP, Math.min(1, dt * 5)) } const m = K * (this.portrait ?? 1); if (m > 0.02 && this.kp) this.light(3, this.kp, [0.3 * m, 0.27 * m, 0.225 * m], 2.2); else this.light(3) }
    if (this.focus) { const q = this.focus.b.head.getWorldPosition(KV); R.grade.foc = q.distanceTo(R.cam.position) }
    // 번개
    if (this.storm && this.t > this.nextFlash && !this.modal) { this.nextFlash = this.t + 14 + Math.random() * 60 / this.storm; if (Math.random() < this.storm) this.side(this.flash(1 + Math.floor(Math.random() * 2), 1.5 + Math.random() * 3)) } u.uFlash.value = this.flashV; const f = this.flashV * 9, sk = this.sky ?? 1; u.uA.value.set(0.82 * sk + f * 0.85, 0.93 * sk + f * 0.95, 1.17 * sk + f * 1.2)
    // 빗소리: 창이 있는 방은 크게, 지하는 멀리
    const l = P.level(), r = W.roomAt(l, P.p.x, P.p.z), win = r && W.M.wins.some((q) => q.l === l && this.winRoom(q) === r.id); this.bedT = (this.bedT ?? 0) - dt; if (this.bedT <= 0 && A.c) { this.bedT = 0.4; const k = this.quiet ? 0 : this.night === 6 && !this.isDay ? 0.04 : l === 0 ? 0.05 : win ? 0.3 : 0.14; A.bed('a_rain', k * (0.4 + 0.6 * (this.storm || 0.2))); A.bed('a_wind', this.quiet ? 0 : (l === 0 ? 0.05 : 0.16) * (0.4 + this.storm)); if (this.flags.gen) A.hold('gen', 'a_gen', { at: { l: 0, x: 7.4, y: 1, z: -3.9 }, vol: 0.5, ref: 1.8, roll: 1.1 }); else if (A.held?.gen) A.hold('gen', null, 1); const d7 = Math.hypot(P.p.x - 54, P.p.z + 3) + Math.abs(3 - l) * 14; A.hold('flat', 'a_flat', { vol: this.flat ?? (this.night > 6 || (this.isDay && !this.night) ? 0 : 0.0022 + 0.012 * Math.exp(-d7 / 7)) }); if (A.held?.flat) A.held.flat.vol(this.flat ?? 0.0022 + 0.012 * Math.exp(-d7 / 7)) }
    // 손전등이 벽에 닿아 번지는 빛
    if (P.torch.on && !this.manTorch) { const d = this.beamHit(P.torch.p, P.dir), q = P.torch.p, D2 = Math.min(d - 0.35, 7); this.light(1, { x: q.x + P.dir.x * D2, y: q.y + P.dir.y * D2, z: q.z + P.dir.z * D2 }, [0.34 * P.torch.f, 0.29 * P.torch.f, 0.22 * P.torch.f], 4.5) } else this.glare()
    P.torch.f = this.flick ? (Math.sin(this.t * 41) + Math.sin(this.t * 17.3) > this.flick ? 1 : 0.08) : 1; const g = R.grade; g.fade = this.fadeV; const s = this.sus; g.vig = (g.vigK ?? 1) + s * 0.7; g.ca = 1 + s * 2.5; g.pulse += ((this.pulse ?? 0) + s * 0.8 - g.pulse) * Math.min(1, dt * 3); if (s > 0.12) { this.hb = (this.hb ?? 0) - dt; if (this.hb <= 0) { this.hb = 1.15 - s * 0.55; A.play('heart', { vol: 0.25 + s * 0.7 }) } }
  }
  winRoom(q) { return (q.room ??= this.W.M.rooms.find((r) => { if (r.l !== q.l) return false; const [x0, z0, x1, z1] = r.r; return 'ns'.includes(q.side) ? q.c > x0 && q.c < x1 && Math.abs(q.at - (q.side === 'n' ? z0 : z1)) < 0.1 : q.c > z0 && q.c < z1 && Math.abs(q.at - (q.side === 'w' ? x0 : x1)) < 0.1 })?.id ?? '-') }
  beamHit(o, d) { const l = this.P.level(), y0 = l * this.W.M.H; let t = 12; if (d.y > 0.001) t = Math.min(t, (y0 + 2.9 - o.y) / d.y); if (d.y < -0.001) t = Math.min(t, (y0 - o.y) / d.y); const W = (this.W.wal ??= [])[l] ??= this.W.walls(l), ds = this.W.L[l].doors; const f = (b) => { let a = 0, e = t; for (const [p, q, m, n] of [[o.x, d.x, b[0] - b[2], b[0] + b[2]], [o.z, d.z, b[1] - b[3], b[1] + b[3]]]) { if (Math.abs(q) < 1e-6) { if (p < m || p > n) return } else { let u = (m - p) / q, v = (n - p) / q; if (u > v) [u, v] = [v, u]; a = Math.max(a, u); e = Math.min(e, v) } } if (a <= e && a > 0) t = a }; for (const b of W) f(b); for (const q of ds) if (q.k < 0.4) f(q.box); return Math.max(0.4, t) }
  /** 바라보는 물건을 누르거나 누르고 있기 */
  press(dt) {
    const P = this.P, h = P.hot, ui = this.ui; if (h !== this.hot0) { this.hot0 = h; this.hk = 0; this.fresh = false } if (P.act_ && h && !this.lockAct) { if (h.hold) { this.hk = (this.hk ?? 0) + dt / h.hold; if (this.hk >= 1) { this.hk = 0; P.act_ = false; h.go() } } else if (!P.used) { P.used = true; h.go() } } else this.hk = Math.max(0, (this.hk ?? 0) - dt * 2); ui.hot(h ? (h.hold && !h.quiet ? h.label + ' <small>(누르고 있기)</small>' : h.label) : null, this.hk ?? 0); const near = this.hidden && this.her.on && this.her.l === P.level() && Math.hypot(this.her.x - P.p.x, this.her.z - P.p.z) < 5
    ui.breath.classList.toggle('on', !!near && !this.auto); if (near) { const hold = P.k.run || P.runBtn; this.air = clamp((this.air ?? 1) + dt * (hold ? -0.085 : 0.3), 0, 1); ui.breath.firstElementChild.style.width = this.air * 100 + '%'; this.holding = hold && this.air > 0.01 } else { this.holding = false; this.air = Math.min(1, (this.air ?? 1) + dt * 0.3) }
  }
}
export const BED = Object.fromEntries([['301', 3.4], ['302', 10.7], ['303', 21.2], ['304', 27.5], ['305', 33.8], ['306', 43.6]].map(([k, a]) => [k, { l: 3, x: a + 1.18, z: -3.7, hx: -1, hz: 0, rot: 90 }])); BED['307'] = { l: 3, x: 54.4, z: -3.42, hx: 0, hz: -1, rot: 0 }; BED.surgery = { l: 2, x: 26.6, z: -3.9, hx: 0, hz: -1, rot: 0 }
const glareM = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { s: { value: 1 }, k: { value: 1 } }, vertexShader: 'varying vec2 u; uniform float s; void main() { u = uv * 2. - 1.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += u * s; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 u; uniform float k; void main() { float r = length(u), a = atan(u.y, u.x), e = max(0., 1. - r); float ray = .75 + .25 * sin(a * 7. + 1.) * sin(a * 13. + 2.); vec3 c = vec3(1., .9, .72) * (exp(-r * r * 260.) * 14. + exp(-r * 9.) * 1.5 * ray) + vec3(1., .72, .42) * e * e * .16; c += vec3(.7, .85, 1.) * exp(-abs(u.y) * 130.) * exp(-abs(u.x) * 4.) * .55 * e; gl_FragColor = vec4(c * k * smoothstep(1., .8, r), 1.); }' })
export const LIE = (p) => ({ uarmL: [3.8, -0.6, -29], larmL: [35.1, -43, -14.5], handL: [7.4, -14.1, 24.5], uarmR: [3.8, 0.6, 29], larmR: [35.1, 43, 14.5], handR: [7.4, 14.1, -24.5], neck: [10, 0, 0], head: [6, p.turn ?? 0, 0], sp2: [-1.2 - (p.still ? 0 : 1.6) * Math.sin(p.t * 1.7), 0, 0] })
export { CUT }

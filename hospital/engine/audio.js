// 소리: 위치가 있는 효과음, 벽 너머는 먹먹하게, 복도 울림, 이어지는 음악, 방마다 다른 호흡기 박자
import { base } from './world.js'
import { speak } from './voice.js'
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export class Audio {
  constructor(W) { this.W = W; this.buf = {}; this.pos = new Set(); this.ambs = {}; this.vol = { master: 1, music: 1, voice: 1 }; this.vents = {}; this.cur = null; this.t = 0; this.pool = [] }
  start() {
    if (this.c) { this.c.resume(); return } const c = (this.c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })), G = (v = 1, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g }; this.G = G
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 6; lim.attack.value = 0.003; lim.release.value = 0.22; lim.connect(c.destination); this.master = G(this.vol.master, lim); this.muf = c.createBiquadFilter(); this.muf.type = 'lowpass'; this.muf.frequency.value = 20000; this.muf.connect(this.master)
    this.music = G(this.vol.music, this.master); this.sfx = G(1, this.muf); this.amb = G(1, this.muf); this.voice = G(this.vol.voice, this.master); const ir = (sec, d) => { const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const x = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const t = i / n, a = 0.75 - 0.62 * t * d; l += ((Math.random() * 2 - 1) - l) * Math.max(0.05, a); x[i] = l * Math.exp(-6.2 * t) * (i < 300 ? i / 300 : 1) } for (let j = 0; j < 7; j++) { const i = Math.floor(c.sampleRate * (0.006 + Math.random() * 0.06)); x[i] += (Math.random() - 0.5) * 1.2 } } return b }
    this.hall = c.createConvolver(); this.hall.buffer = ir(2.6, 1); this.hallG = G(0.32, this.muf); this.hall.connect(this.hallG); this.room = c.createConvolver(); this.room.buffer = ir(0.7, 0.9); this.roomG = G(0.35, this.muf); this.room.connect(this.roomG)
    this.pool = Array.from({ length: 5 }, () => { const e = new window.Audio(); e.crossOrigin = 'anonymous'; e.preload = 'auto'; e.playsInline = true; const s = c.createMediaElementSource(e), g = G(0); s.connect(g); e.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='; e.play().catch(() => {}); return { e, g, busy: false } })
    c.resume()
  }
  setVol(k, v) { this.vol[k] = v; const n = { master: this.master, music: this.music, voice: this.voice }[k]; if (n) n.gain.setTargetAtTime(v, this.c.currentTime, 0.05) }
  load(n) { return (this.buf[n] ??= fetch(base + `snd/${n}.mp3`).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer() }).then((b) => this.c.decodeAudioData(b)).catch((e) => { console.warn('sound', n, e.message); delete this.buf[n]; return null })) }
  preload(list) { list.forEach((n) => this.load(n)) }
  /** at: {l,x,y,z} 이면 그 자리에서 난다 */
  play(name, o = {}) {
    const h = { stopped: false, stop: (f = 0.1) => { h.stopped = true; if (h.g) { h.g.gain.setTargetAtTime(0, this.c.currentTime, f / 3); setTimeout(() => { try { h.s.stop() } catch { /* 이미 끝남 */ } }, f * 1000 + 60) } this.pos.delete(h) }, vol: (v, t = 0.2) => { o.vol = v; h.g?.gain.setTargetAtTime(v, this.c.currentTime, t) }, done: null }; if (!this.c) { h.done = Promise.resolve(); return h }
    const q = name.buf ? Promise.resolve(name.buf) : this.load(name)
    h.done = q.then((b) => new Promise((res) => { if (!b || h.stopped) return res(); this.fire(b, o, h, res) })); return h
  }
  fire(b, o, h, res) {
    const c = this.c, s = c.createBufferSource(); s.buffer = b; s.loop = !!o.loop; s.playbackRate.value = o.rate ?? 1; const g = this.G(o.vol ?? 1); h.s = s; h.g = g; let n = s; if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; n.connect(f); n = f; h.f0 = f } n.connect(g); n = g; const bus = o.bus === 'voice' ? this.voice : this.sfx
    if (o.at) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000; const p = c.createPanner(); p.panningModel = this.lite ? 'equalpower' : 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.ref ?? 1.6; p.rolloffFactor = o.roll ?? 1.15; p.maxDistance = 80; n.connect(f); f.connect(p); const oc = this.G(1); p.connect(oc); oc.connect(bus); const w = this.G((o.rev ?? 1) * 0.9); oc.connect(w); w.connect(this.hall); h.at = o.at; h.p = p; h.lp = f; h.oc = oc; this.pos.add(h); this.place(h, true) } else { n.connect(bus); if (o.rev) { const w = this.G(o.rev); n.connect(w); w.connect(o.room ? this.room : this.hall) } }
    s.onended = () => { this.pos.delete(h); res() }; s.start(c.currentTime + (o.delay ?? 0), o.from ?? 0)
  }
  place(h, now) {
    const c = this.c.currentTime, a = typeof h.at === 'function' ? h.at() : h.at, H = this.W.M.H, y = (a.l ?? 0) * H + (a.y ?? 1), me = this.me, st = (p, v) => (now ? p.setValueAtTime(v, c) : p.setTargetAtTime(v, c, 0.08)); if (h.p.positionX) { st(h.p.positionX, a.x); st(h.p.positionY, y); st(h.p.positionZ, a.z) } else h.p.setPosition(a.x, y, a.z); if (!me) return
    let f = 18000, g = 1; if ((a.l ?? 0) !== me.l) { f = 420; g = 0.55 } else if (!this.W.sees(me.l, me, a)) { f = 1100; g = 0.62 } st(h.lp.frequency, f); st(h.oc.gain, g)
  }
  /** 음악: 이름을 바꾸면 천천히 겹쳐 넘어간다 */
  score(name, vol = 0.5, fade = 5) { if (this.cur?.name === name) { this.cur.vol = vol; for (const s of this.cur.on) s.g.gain.setTargetAtTime(vol, this.c.currentTime, fade / 3); return } const old = this.cur; if (old) { old.dead = true; for (const s of old.on) this.fadeEl(s, fade) } if (!name || !this.c) { this.cur = null; return } this.cur = { name, vol, on: [], fade }; this.spin(this.cur, fade) }
  fadeEl(s, f) { s.g.gain.cancelScheduledValues(this.c.currentTime); s.g.gain.setTargetAtTime(0, this.c.currentTime, f / 3.5); s.free = performance.now() + f * 1000; setTimeout(() => { if (s.free && performance.now() >= s.free - 50) { s.e.pause(); s.busy = false; s.free = 0 } }, f * 1000 + 100) }
  spin(m, fade) { const s = this.pool.find((q) => !q.busy) ?? this.pool.sort((a, b) => (a.free || 9e15) - (b.free || 9e15))[0]; s.busy = true; s.free = 0; s.g.disconnect(); s.g.connect(m.bus ?? this.music); s.g.gain.cancelScheduledValues(0); s.g.gain.setValueAtTime(0, this.c.currentTime); s.g.gain.setTargetAtTime(m.vol, this.c.currentTime, fade / 3); s.e.src = base + `snd/${m.name}.mp3`; s.e.currentTime = 0; s.e.play().catch(() => {}); m.on.push(s); m.now = s; m.next = false; if (m.on.length > 2) m.on.shift() }
  bed(name, vol) { const a = (this.ambs[name] ??= { name, vol: 0, on: [], bus: this.amb }); if (!this.c) { a.vol = vol; return } if (vol > 0 && !a.on.length) { a.vol = vol; a.dead = false; this.spin(a, 3) } else if (vol !== a.vol) { a.vol = vol; for (const s of a.on) s.g.gain.setTargetAtTime(vol, this.c.currentTime, 0.5); if (!vol) { for (const s of a.on) this.fadeEl(s, 2); a.on = []; a.dead = true } } }
  loop(m) { const s = m.now; if (!s || m.dead || m.next || !(s.e.duration > 5) || m.once) return; if (s.e.duration - s.e.currentTime < 4.2) { m.next = true; const o = s; m.on = m.on.filter((q) => q !== o); this.fadeEl(o, 4); this.spin(m, 4) } }
  /** 짧은 반복음(발전기, 전화 잡음 등) */
  hold(id, name, o) { this.held ??= {}; if (!name) { this.held[id]?.stop(o ?? 0.6); delete this.held[id]; return } if (this.held[id]) { this.held[id].vol(o?.vol ?? 1); return } this.held[id] = this.play(name, { ...o, loop: true }) }
  say(text, vo, o = {}) {
    if (!this.c || !this.vol.voice) return { done: new Promise((r) => setTimeout(r, 350 + text.length * 95)), stop() {}, dur: 0.35 + text.length * 0.095 }; const { data, sr } = speak(text, vo), b = this.c.createBuffer(1, data.length, sr); b.getChannelData(0).set(data); let h
    if (o.phone || o.tape) { const c = this.c, s = c.createBufferSource(), g = this.G(o.vol ?? 0.55), a = c.createBiquadFilter(), z = c.createBiquadFilter(), w = c.createWaveShaper(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; a.type = 'highpass'; a.frequency.value = o.tape ? 220 : 380; z.type = 'lowpass'; z.frequency.value = o.tape ? 3200 : 2700; const k = new Float32Array(257); for (let i = 0; i < 257; i++) k[i] = Math.tanh((i / 128 - 1) * 2.6) / 1.1; w.curve = k; s.connect(a); a.connect(w); w.connect(z); z.connect(g); g.connect(this.voice); if (o.rev) { const r = this.G(o.rev); g.connect(r); r.connect(this.hall) } let rs; const done = new Promise((r) => (rs = r)); s.onended = rs; s.start(); h = { done, stop: () => { try { s.stop() } catch { /* 끝남 */ } } } } else h = this.play({ buf: b }, { vol: o.vol ?? 0.5, at: o.at, rev: o.rev ?? 0.35, bus: 'voice', lp: o.lp ?? 5200, rate: o.rate, ref: 2.4 })
    h.dur = data.length / sr; this.music.gain.setTargetAtTime(this.vol.music * 0.62, this.c.currentTime, 0.2); clearTimeout(this.duck); this.duck = setTimeout(() => this.music.gain.setTargetAtTime(this.vol.music, this.c.currentTime, 0.8), h.dur * 1000 + 300); return h
  }
  tick(dt, me) {
    this.me = me; if (!this.c || this.c.state !== 'running') return; const c = this.c, L = c.listener, f = me.f, n = c.currentTime, y = me.y; if (L.positionX) { L.positionX.setTargetAtTime(me.x, n, 0.03); L.positionY.setTargetAtTime(y, n, 0.03); L.positionZ.setTargetAtTime(me.z, n, 0.03); L.forwardX.setTargetAtTime(f.x, n, 0.03); L.forwardY.setTargetAtTime(f.y, n, 0.03); L.forwardZ.setTargetAtTime(f.z, n, 0.03); L.upY.value = 1; L.upX.value = 0; L.upZ.value = 0 } else { L.setPosition(me.x, y, me.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0) }
    this.t += dt; if (this.t > 0.12) { this.t = 0; for (const h of this.pos) this.place(h); if (this.cur) this.loop(this.cur); for (const a of Object.values(this.ambs)) if (a.on.length) this.loop(a) }
    for (const v of Object.values(this.vents)) { if (!v.on) continue; v.t -= dt; if (v.t <= 0) { v.t += v.p; if (Math.abs(me.l - v.at.l) < 1 && Math.hypot(me.x - v.at.x, me.z - v.at.z) < 26) this.play('vent', { at: v.at, vol: 0.55 * (v.k ?? 1), ref: 1.5, roll: 1.3, rev: 0.7 }) } }
  }
}

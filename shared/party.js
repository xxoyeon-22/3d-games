// 여러 명이 하는 온라인 방. 방장이 심판이고, 방장이 사라지면 다음 사람이 이어받는다.
// 게임마다 이 클래스를 물려받아 RULES, MAX, MOVE, replay, begin, bot 등을 채운다.
// 방장은 매번 전체 상태를 보내므로 메시지가 유실·중복돼도 다음 것으로 맞춰진다.
import { cleanName } from './match.js'
const AWAY = 9000, DROP = 90000, LOST = 15000, BOTS = ['알파', '브라보', '찰리', '델타', '에코', '폭스', '골프']
/** 시작 상태와 수 목록으로 지금 판을 만드는 함수. 만든 것은 기억해 둔다 */
export function makeLog(sane, pick, deal, step, max) {
  const memo = new Map()
  return (before, moves) => {
    if (!before || !sane(before) || !Array.isArray(moves) || moves.length > max) return null
    const b = pick(before), head = JSON.stringify(b), id = (k) => head + moves.slice(0, k).join(' '); let k = moves.length, st
    while (k && !(st = memo.get(id(k)))) k--
    st ??= deal(b)
    for (; k < moves.length; k++) { st = step(st, moves[k]); if (!st) return null; memo.set(id(k + 1), st); if (memo.size > 600) memo.delete(memo.keys().next().value) }
    return st
  }
}
const okId = (v) => typeof v === 'string' && /^[a-z0-9]{1,20}$/.test(v)

export class Party {
  constructor({ id, name, code, host, rule, kind = 'invite', send = () => {}, onChange = () => {}, isOnline = () => true, now = Date.now, random = Math.random, turnMs = 30000, open = false, size, saved }) {
    Object.assign(this, { id, name, code, host, rule, kind, send, onChange, isOnline, now, random, turnMs, open, size: size ?? this.MAX })
    this.e = 1; this.pub = '0'; this.init(); this.g = 0; this.on = false; this.full = false
    this.hostId = host ? id : null; this.hostSeen = now(); this.hostLeft = 0; this.seen = {}; this.bye = {}
    this.players = [] // 방에 있는 사람 { id, name, bot, pub, away }
    this.seats = []; this.before = null; this.moves = []
    this.ready = 0; this.lastSent = 0; this.startAt = 0; this.pending = null; this.limit = 0
    if (saved) { Object.assign(this, saved); this.hostSeen = now(); for (const p of this.players) this.seen[p.id] = now(); if (this.host) this.ready = Math.max(this.ready, now()) }
    this.ready0?.()
    if (host && !this.players.length) this.players = [{ id, name, bot: false, pub: this.pub, away: false }]
    this.broadcast()
  }
  // ---------- 게임마다 바꾸는 곳 ----------
  TEAMS = false; FILL = false
  init() {}
  /** 저장하고 되살릴 것 */
  more() { return {} }
  /** 방장이 모두에게 더 보낼 것과 그것을 받는 법 */
  pack() { return {} }
  unpack() {}
  setup() {}
  /** 사람이 둘 필요 없는 일. 했으면 true */
  system() { return false }
  timeout(st) { return this.bot(st) }
  /** 방장만 아는 우연(윷, 주사위)을 수에 채운다 */
  roll(m) { return m }
  /** 새 방장이 하던 판을 이어 간다 */
  takeover(st) { this.wait(st); this.changed() }

  snapshot() { const { e, g, on, hostId, host, rule, size, players, seats, before, moves, ready, limit } = this; return { e, g, on, hostId, host, rule, size, players, seats, before, moves, ready, limit, ...this.more() } }
  get state() { return this.on && this.before ? this.replay(this.before, this.moves) : null }
  get handKey() { return `${this.e}.${this.g}.${this.before?.hand}` }
  get seat() { return this.on ? this.seats.findIndex((s) => s.id === this.id) : -1 }
  get people() { return this.players.filter((p) => !p.bot) }
  get left() { return Math.max(0, Math.min(this.turnMs, this.limit - this.now())) }
  isAway(id) { const s = this.seats.find((p) => p.id === id); return !s?.bot && id !== this.id && !!this.players.find((p) => p.id === id)?.away }

  // ---------- 방장 ----------
  newBot() { const used = this.players.map((p) => p.name), name = BOTS.find((b) => !used.includes(b)); return name && { id: 'bot' + BOTS.indexOf(name), name, bot: true, pub: '', away: false } }
  addBot() { if (!this.host || this.on || this.players.length >= this.size) return; this.players = [...this.players, this.newBot()]; this.changed() }
  dropBot() { const b = this.players.findLast((p) => p.bot); if (!this.host || this.on || !b) return; this.players = this.players.filter((p) => p !== b); this.changed() }
  /** 편을 바꾼다. 네 명이면 두 번 안에 모든 짝이 나온다 */
  mix() { if (!this.host || this.on || this.players.length < 2) return; const [a, ...rest] = this.players; this.players = this.players.length < 3 ? [rest[0], a] : [a, ...rest.slice(1), rest[0]]; this.changed() }
  start() {
    if (!this.host || (this.on && this.state.phase !== 'end')) return false
    let list = this.players.filter((p) => !p.away); const bots = list.filter((p) => p.bot); while (list.length > this.size) list = list.filter((p) => p !== bots.pop())
    if (list.length < 2) return false
    this.on = false; this.players = this.players.filter((p) => !p.bot || list.includes(p)); if (this.FILL) for (let q; list.length < this.size && (q = this.newBot()); ) { this.players = [...this.players, q]; list.push(q) }
    if (!this.TEAMS) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] }
    this.seats = list.map(({ id, name, bot }) => ({ id, name, bot })); this.g++; this.on = true; this.startAt = 0
    this.newHand(this.begin(list.length)); return true
  }
  lobby() { if (this.host && this.on) { this.on = false; this.before = null; this.moves = []; this.changed() } }
  newHand(before) { this.before = before; this.moves = []; this.setup(); this.wait(this.replay(before, [])); this.changed() }
  wait(st) { // 장면이 다 보일 때까지 기다린 뒤 다음 일을 한다
    const s = this.seats[st.turn]; this.ready = Math.max(this.ready, this.now()) + st.dur * 1000 + (st.phase === 'done' ? 500 : 0) + (s?.bot ? 500 + this.random() * 900 : 0); this.limit = this.ready + this.turnMs
  }
  push(m) { const st = this.replay(this.before, [...this.moves, m]); if (!st) return false; const same = m[0] === 'L' && st.turn === this.state.turn; this.moves = [...this.moves, m]; if (!same) this.wait(st); this.changed(); return true }
  run() {
    if (!this.host || !this.on || this.now() < this.ready || (!this.isOnline() && this.people.length > 1)) return
    const st = this.state; if (this.system(st) || st.turn < 0) return
    const s = this.seats[st.turn], n = this.now()
    if (s.bot || st.gone[st.turn]) return this.act(this.bot(st))
    if (n > this.limit + (s.id === this.id ? 0 : 1500) || (this.isAway(s.id) && n > this.ready + 3000)) this.act(this.timeout(st))
  }
  act(m) { return this.push(this.roll(m)) }

  // ---------- 모두 ----------
  /** 내 차례에 둔다. 방장이 받을 때까지 계속 보낸다. 한 화면에서 할 때(open)는 누구 차례든 둘 수 있다 */
  play(m) {
    const st = this.state; if (!st || st.turn < 0 || (!this.open && st.turn !== this.seat) || !this.MOVE.test(m) || !this.replay(this.before, [...this.moves, this.roll(m)])) return false
    if (this.host) return this.act(m)
    this.pending = { m, key: this.handKey, k: this.count() }; this.tell(); this.onChange(); return true
  }
  count(moves = this.moves) { return moves.filter((m) => m[0] !== 'L').length }
  tell() { const p = this.pending; this.send({ t: 'hi', from: this.id, name: this.name, pub: this.pub, a: p ? [p.key, p.k, p.m] : undefined }); this.lastSent = this.now() }
  broadcast() {
    if (!this.host) return this.tell()
    this.lastSent = this.now(); const { id: from, e, g, on, rule, players, seats, before, moves, kind, size } = this
    this.send({ t: 'st', from, e, g, on, rule, kind, size, players, seats, before: on ? before : null, moves, ...(on ? this.pack() : {}), left: Math.max(0, this.limit - this.now()), start: this.startAt ? Math.max(0, this.startAt - this.now()) : null })
  }
  changed() { this.broadcast(); this.onChange() }
  /** 고르는 모습을 남에게 보여 준다. 유실돼도 괜찮다 */
  live(d) { if (this.state?.turn === this.seat) this.send({ t: 'live', from: this.id, key: this.handKey, k: this.moves.length, d }) }
  leave() { this.send({ t: 'bye', from: this.id }) }
  gone(id) { // 스스로 나갔거나 너무 오래 소식이 없는 사람
    const i = this.on ? this.seats.findIndex((s) => s.id === id) : -1; this.players = this.players.filter((p) => p.id !== id)
    if (i >= 0 && this.state.phase !== 'end' && this.push('L' + i)) return
    this.changed()
  }
  tick() {
    const n = this.now()
    if (this.host) {
      let ch = false
      if (!this.open) for (const p of this.people) {
        if (p.id === this.id) continue
        const quiet = n - (this.seen[p.id] ?? (this.seen[p.id] = n)), away = quiet > AWAY
        if (this.isOnline() && quiet > (this.on ? DROP : AWAY * 2)) return this.gone(p.id)
        if (p.away !== away) { p.away = away; ch = true }
      }
      if (!this.on && this.kind === 'quick') {
        const k = this.people.length; if (k < 2) this.startAt = 0; else if (!this.startAt || k !== this.startN) { this.startAt = n + (this.players.length >= this.size ? 2000 : 15000); ch = true } this.startN = k
        if (this.startAt && n >= this.startAt) return void this.start()
      }
      if (ch) this.changed()
      this.run()
    } else if (this.hostId && this.isOnline()) {
      // 방장이 조용하면 순서대로 이어받는다. 나만 끊긴 것일 수 있으니 다른 사람 소식이 있는지 본다
      const quiet = this.hostLeft ? n - this.hostLeft + LOST : n - this.hostSeen, others = this.people.filter((p) => p.id !== this.hostId && p.id !== this.id && n - (this.seen[p.id] ?? 0) < AWAY), order = this.people.filter((p) => p.id === this.id || others.includes(p)).findIndex((p) => p.id === this.id)
      if (order >= 0 && quiet >= LOST + order * 3500 && (others.length || this.hostLeft || quiet > LOST * 2)) this.claim()
    }
    if (n - this.lastSent >= (this.pending ? 1000 : 2000)) this.broadcast()
  }
  claim() {
    const old = this.hostId, st = this.state, left = !!this.hostLeft, i = this.seats.findIndex((s) => s.id === old)
    Object.assign(this, { host: true, hostId: this.id, hostLeft: 0, e: this.e + 1, pending: null, ready: 0 }); for (const p of this.people) this.seen[p.id] ??= this.now()
    if (left) this.players = this.players.filter((p) => p.id !== old)
    else { const p = this.players.find((q) => q.id === old); if (p) p.away = true; this.seen[old] = this.now() - AWAY }
    if (!this.on || st.phase === 'end') return this.changed()
    if (left && i >= 0 && !st.gone[i] && this.replay(this.before, [...this.moves, 'L' + i])) this.moves = [...this.moves, 'L' + i]
    this.takeover(this.state)
  }

  receive(m) {
    if (!m || !okId(m.from) || m.from === this.id || this.full) return
    const n = this.now()
    if (m.t === 'bye') { if (this.host) { if (this.players.some((p) => p.id === m.from)) this.gone(m.from) } else if (m.from === this.hostId) this.hostLeft ||= n; delete this.seen[m.from]; return }
    this.seen[m.from] = n
    if (m.t === 'no') { if (m.to === this.id && !this.players.some((p) => p.id === this.id)) { this.full = true; this.onChange() } return }
    if (m.t === 'hi' && this.host) {
      let p = this.players.find((q) => q.id === m.from)
      if (!p) {
        if (typeof m.pub !== 'string' || !/^[0-9a-f]{1,64}$/.test(m.pub)) return
        if (this.people.length >= this.size) return this.send({ t: 'no', from: this.id, to: m.from })
        const list = [...this.players]; if (!this.on && list.length >= this.size) list.splice(list.findLastIndex((q) => q.bot), 1)
        p = { id: m.from, name: cleanName(m.name), bot: false, pub: m.pub, away: false }; this.players = [...list, p]; this.changed()
      } else if (p.away) { p.away = false; this.changed() }
      if (Array.isArray(m.a)) { const st = this.state, [key, k, mv] = m.a; if (st?.turn >= 0 && this.seats[st.turn].id === m.from && key === this.handKey && k === this.count() && this.MOVE.test(mv)) this.act(mv); else if (n - this.lastSent > 300) this.broadcast() }
      return
    }
    if (m.t === 'live') { const st = this.state; if (st && m.key === this.handKey && m.k === this.moves.length && this.seats[st.turn]?.id === m.from && Array.isArray(m.d) && m.d.length <= 8 && m.d.every(Number.isFinite)) this.onLive?.(m.d); return }
    if (m.t !== 'st' || !Number.isInteger(m.e) || !Number.isInteger(m.g) || !Object.hasOwn(this.RULES, m.rule)) return
    if (m.e < this.e || (m.e === this.e && this.hostId && m.from !== this.hostId && m.from > this.hostId)) { if (this.host && n - this.lastSent > 300) this.broadcast(); return }
    if (m.from !== this.hostId || this.host) { this.host = false; this.yield?.(); this.hostId = m.from; this.startAt = 0 }
    if (!Array.isArray(m.players) || m.players.length > 14 || !m.players.every((p) => p && okId(p.id)) || !Array.isArray(m.seats) || m.seats.length > this.MAX || !m.seats.every((s) => s && okId(s.id))) return
    const was = this.handKey, clean = (p) => ({ id: p.id, name: cleanName(p.name), bot: !!p.bot }), next = { g: m.g, on: !!m.on, before: m.before, moves: m.moves }
    if (next.on) {
      const same = this.on && this.e === m.e && this.g === m.g && this.before?.hand === m.before?.hand
      if (same && Array.isArray(m.moves) && m.moves.length < this.moves.length) return
      const st = this.replay(m.before, m.moves); if (!st || st.n !== m.seats.length) return
    } else { next.before = null; next.moves = [] }
    this.hostSeen = n; this.hostLeft = 0
    Object.assign(this, next, { e: m.e, rule: m.rule, kind: m.kind === 'quick' ? 'quick' : 'invite', size: Number.isInteger(m.size) && m.size > 1 ? Math.min(m.size, this.MAX) : this.MAX, players: m.players.map((p) => ({ ...clean(p), pub: String(p.pub ?? '').slice(0, 64), away: !!p.away })), seats: m.seats.map(clean), startAt: Number.isFinite(m.start) ? n + m.start : 0, limit: Number.isFinite(m.left) ? n + Math.min(m.left, 60000) : 0 })
    this.unpack(m)
    if (this.pending && (this.pending.key !== this.handKey || this.count() > this.pending.k)) this.pending = null
    if (was !== this.handKey || !this.players.some((p) => p.id === this.id)) this.tell()
    this.onChange()
  }
}

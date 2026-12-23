// 2~7인 온라인 테이블. 방장이 딜러이자 심판이고, 방장이 사라지면 다음 사람이 이어받는다.
// 방장은 매번 전체 상태를 보내므로 메시지가 유실·중복돼도 다음 것으로 맞춰진다.
import { cleanName } from '../shared/match.js'
import * as R from './rules.js'
import { lock, newKey, pubOf, shuffled } from './deal.js'
const AWAY = 9000, DROP = 90000, LOST = 15000, BOTS = ['알파', '브라보', '찰리', '델타', '에코', '폭스', '골프']
const okId = (v) => typeof v === 'string' && /^[a-z0-9]{1,20}$/.test(v)

export class Table {
  constructor({ id, name, code, host, rule, kind = 'invite', send = () => {}, onChange = () => {}, isOnline = () => true, now = Date.now, random = Math.random, turnMs = 30000, open = false, saved }) {
    Object.assign(this, { id, name, code, host, rule, kind, send, onChange, isOnline, now, random, turnMs, open })
    this.key = newKey(); this.e = 1; this.g = 0; this.on = false; this.full = false
    this.hostId = host ? id : null; this.hostSeen = now(); this.hostLeft = 0; this.seen = {}; this.bye = {}
    this.players = [] // 방에 있는 사람 { id, name, bot, pub, away }
    this.seats = []; this.before = null; this.moves = []; this.deck = null; this.locks = {}; this.void = false
    this.ready = 0; this.lastSent = 0; this.startAt = 0; this.pending = null; this.limit = 0
    if (saved) { Object.assign(this, saved); this.hostSeen = now(); for (const p of this.players) this.seen[p.id] = now(); if (this.host) this.ready = Math.max(this.ready, now()) }
    this.pub = pubOf(this.key)
    if (host && !this.players.length) this.players = [{ id, name, bot: false, pub: this.pub, away: false }]
    this.broadcast()
  }
  snapshot() { const { key, e, g, on, hostId, host, rule, players, seats, before, moves, deck, locks, ready, limit } = this; return { key, e, g, on, hostId, host, rule, players, seats, before, moves, deck, locks, ready, limit } }
  get state() { return this.on && this.before ? R.replay(this.before, this.moves) : null }
  get handKey() { return `${this.e}.${this.g}.${this.before?.hand}` }
  get seat() { return this.on ? this.seats.findIndex((s) => s.id === this.id) : -1 }
  get people() { return this.players.filter((p) => !p.bot) }
  get left() { return Math.max(0, Math.min(this.turnMs, this.limit - this.now())) }
  isAway(id) { const s = this.seats.find((p) => p.id === id); return !s?.bot && id !== this.id && !!this.players.find((p) => p.id === id)?.away }

  /** 이 자리의 패. 방장이 아니면 내 것만 풀 수 있다 */
  hole(i) {
    if (i < 0 || !this.before) return null
    if (this.deck) return this.deck.slice(i * 2, i * 2 + 2)
    const v = this.locks[i], h = this.players.find((p) => p.id === this.hostId); if (i !== this.seat || !v || !h) return null
    const c = lock(v, this.key, h.pub, `${this.code}|${this.handKey}|${i}`); return c?.every((q) => q >= 0 && q < 52) ? c : null
  }

  // ---------- 방장 ----------
  addBot() { if (!this.host || this.on || this.players.length >= R.MAX) return; const used = this.players.map((p) => p.name), name = BOTS.find((b) => !used.includes(b)); this.players = [...this.players, { id: 'bot' + BOTS.indexOf(name), name, bot: true, pub: '', away: false }]; this.changed() }
  dropBot() { const b = this.players.findLast((p) => p.bot); if (!this.host || this.on || !b) return; this.players = this.players.filter((p) => p !== b); this.changed() }
  start() {
    const come = this.people.filter((p) => !p.away), list = [...come, ...this.players.filter((p) => p.bot)].slice(0, R.MAX)
    if (!this.host || (this.on && this.state.phase !== 'end') || list.length < 2) return false
    this.players = this.players.filter((p) => !p.bot || list.includes(p))
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] }
    this.seats = list.map(({ id, name, bot }) => ({ id, name, bot })); this.g++; this.on = true; this.startAt = 0
    this.newHand(R.begin(list.length, this.rule, Math.floor(this.random() * list.length))); return true
  }
  lobby() { if (this.host && this.on) { this.on = false; this.before = this.deck = null; this.moves = []; this.changed() } }
  newHand(before) {
    this.before = before; this.moves = []; this.deck = shuffled(); this.locks = {}
    this.seats.forEach((s, i) => { const p = this.players.find((q) => q.id === s.id); if (p && !p.bot && p.id !== this.id) this.locks[i] = lock(this.deck.slice(i * 2, i * 2 + 2), this.key, p.pub, `${this.code}|${this.handKey}|${i}`) })
    this.wait(R.replay(before, [])); this.changed()
  }
  wait(st) { // 장면이 다 보일 때까지 기다린 뒤 다음 일을 한다
    const s = this.seats[st.turn]; this.ready = Math.max(this.ready, this.now()) + st.dur * 1000 + (st.phase === 'done' ? 500 : 0) + (s?.bot ? 500 + this.random() * 900 : 0); this.limit = this.ready + this.turnMs
  }
  push(m) { const st = R.replay(this.before, [...this.moves, m]); if (!st) return false; const same = m[0] === 'L' && st.turn === this.state.turn; this.moves = [...this.moves, m]; if (!same) this.wait(st); this.changed(); return true }
  run() {
    if (!this.host || !this.on || this.now() < this.ready || (!this.isOnline() && this.people.length > 1)) return
    const st = this.state, D = this.deck
    if (st.phase === 'done') return this.newHand(st)
    if (st.phase === 'board') { const b = D.slice(14, 19); return this.push('B' + (st.board.length ? [b[st.board.length]] : b.slice(0, 3)).join('.')) }
    if (st.phase === 'win') return this.push('W')
    if (st.phase === 'show') return this.push('S' + R.live(st).map((i) => `${i}:${D.slice(i * 2, i * 2 + 2).join('.')}`).join('/'))
    if (st.phase !== 'bet') return
    const s = this.seats[st.turn], n = this.now()
    if (s.bot) return this.push(R.ai(st, this.hole(st.turn), this.random))
    if (n > this.limit + (s.id === this.id ? 0 : 1500) || (this.isAway(s.id) && n > this.ready + 3000)) this.push(R.limits(st).call ? 'f' : 'c')
  }

  // ---------- 모두 ----------
  /** 내 차례에 둔다. 방장이 받을 때까지 계속 보낸다. 한 화면에서 할 때(open)는 누구 차례든 둘 수 있다 */
  play(m) {
    const st = this.state; if (st?.phase !== 'bet' || (!this.open && st.turn !== this.seat) || !R.step(st, m)) return false
    if (this.host) return this.push(m)
    this.pending = { m, key: this.handKey, k: this.count() }; this.tell(); this.onChange(); return true
  }
  count(moves = this.moves) { return moves.filter((m) => m[0] !== 'L').length }
  tell() { const p = this.pending; this.send({ t: 'hi', from: this.id, name: this.name, pub: this.pub, a: p ? [p.key, p.k, p.m] : undefined }); this.lastSent = this.now() }
  broadcast() {
    if (!this.host) return this.tell()
    this.lastSent = this.now(); const { id: from, e, g, on, rule, players, seats, before, moves, locks, kind } = this
    this.send({ t: 'st', from, e, g, on, rule, kind, void: this.void, players, seats, before: on ? before : null, moves, locks: on ? locks : {}, left: Math.max(0, this.limit - this.now()), start: this.startAt ? Math.max(0, this.startAt - this.now()) : null })
  }
  changed() { this.broadcast(); this.onChange() }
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
        const k = this.people.length; if (k < 2) this.startAt = 0; else if (!this.startAt || k !== this.startN) { this.startAt = n + (this.players.length >= R.MAX ? 2000 : 15000); ch = true } this.startN = k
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
    if (left && i >= 0 && !st.gone[i]) { const m = 'L' + i; if (R.step(st, m)) this.moves = [...this.moves, m] }
    const cur = this.state; if (cur.phase === 'end' || cur.phase === 'done') { this.wait(cur); return this.changed() }
    // 카드를 아는 사람이 없어졌으니 이번 판은 칩을 돌려주고 다시 나눈다
    const back = R.undo(this.before.stack0 ? this.before : R.replay(this.before, []), cur); this.void = true
    if (R.sane(back)) this.newHand(back)
    else { this.wait(cur); this.changed() }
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
        if (typeof m.pub !== 'string' || !/^[0-9a-f]{20,64}$/.test(m.pub)) return
        if (this.people.length >= R.MAX) return this.send({ t: 'no', from: this.id, to: m.from })
        const list = [...this.players]; if (!this.on && list.length >= R.MAX) list.splice(list.findLastIndex((q) => q.bot), 1)
        p = { id: m.from, name: cleanName(m.name), bot: false, pub: m.pub, away: false }; this.players = [...list, p]; this.changed()
      } else if (p.away) { p.away = false; this.changed() }
      if (Array.isArray(m.a)) { const st = this.state, [key, k, mv] = m.a; if (st?.phase === 'bet' && this.seats[st.turn].id === m.from && key === this.handKey && k === this.count() && /^(f|c|r\d+)$/.test(mv)) this.push(mv); else if (n - this.lastSent > 300) this.broadcast() }
      return
    }
    if (m.t !== 'st' || !Number.isInteger(m.e) || !Number.isInteger(m.g) || !Object.hasOwn(R.RULES, m.rule)) return
    if (m.e < this.e || (m.e === this.e && this.hostId && m.from !== this.hostId && m.from > this.hostId)) { if (this.host && n - this.lastSent > 300) this.broadcast(); return }
    if (m.from !== this.hostId || this.host) { this.host = false; this.deck = null; this.hostId = m.from; this.startAt = 0 }
    if (!Array.isArray(m.players) || m.players.length > 14 || !m.players.every((p) => p && okId(p.id)) || !Array.isArray(m.seats) || m.seats.length > R.MAX || !m.seats.every((s) => s && okId(s.id))) return
    const was = this.handKey, clean = (p) => ({ id: p.id, name: cleanName(p.name), bot: !!p.bot }), next = { g: m.g, on: !!m.on, before: m.before, moves: m.moves }
    if (next.on) {
      const same = this.on && this.e === m.e && this.g === m.g && this.before?.hand === m.before?.hand
      if (same && Array.isArray(m.moves) && m.moves.length < this.moves.length) return
      const st = R.replay(m.before, m.moves); if (!st || st.n !== m.seats.length) return
    } else { next.before = null; next.moves = [] }
    this.hostSeen = n; this.hostLeft = 0
    Object.assign(this, next, { e: m.e, rule: m.rule, kind: m.kind === 'quick' ? 'quick' : 'invite', void: !!m.void, players: m.players.map((p) => ({ ...clean(p), pub: String(p.pub ?? '').slice(0, 64), away: !!p.away })), seats: m.seats.map(clean), startAt: Number.isFinite(m.start) ? n + m.start : 0, limit: Number.isFinite(m.left) ? n + Math.min(m.left, 60000) : 0 })
    this.locks = {}; if (m.locks) for (const [i, v] of Object.entries(m.locks)) if (Array.isArray(v) && v.length === 2 && v.every((q) => Number.isInteger(q) && q >= 0 && q < 256)) this.locks[i] = v
    if (this.pending && (this.pending.key !== this.handKey || this.count() > this.pending.k)) this.pending = null
    if (was !== this.handKey || !this.players.some((p) => p.id === this.id)) this.tell()
    this.onChange()
  }
}

// 홀덤 테이블: 방장이 딜러다. 패는 받을 사람만 풀 수 있게 잠가서 보낸다.
import { Party } from '../shared/party.js'
import * as R from './rules.js'
import { lock, newKey, pubOf, shuffled } from './deal.js'

export class Table extends Party {
  get RULES() { return R.RULES } get MAX() { return R.MAX } get MOVE() { return /^(f|c|r\d+)$/ }
  init() { this.key = newKey(); this.deck = null; this.locks = {} }
  ready0() { this.pub = pubOf(this.key) }
  more() { const { key, deck, locks } = this; return { key, deck, locks } }
  pack() { return { locks: this.locks } }
  unpack({ locks }) { this.locks = {}; if (locks) for (const [i, v] of Object.entries(locks)) if (Array.isArray(v) && v.length === 2 && v.every((q) => Number.isInteger(q) && q >= 0 && q < 256)) this.locks[i] = v }
  yield() { this.deck = null }
  replay(before, moves) { return R.replay(before, moves) }
  begin(n) { return R.begin(n, this.rule, Math.floor(this.random() * n)) }
  bot(st) { return R.ai(st, this.hole(st.turn), this.random) }
  timeout(st) { return R.limits(st).call ? 'f' : 'c' }
  where(i) { return `${this.code}|${this.handKey}|${i}` }
  /** 이 자리의 패. 방장이 아니면 내 것만 풀 수 있다 */
  hole(i) {
    if (i < 0 || !this.before) return null
    if (this.deck) return this.deck.slice(i * 2, i * 2 + 2)
    const v = this.locks[i], h = this.players.find((p) => p.id === this.hostId); if (i !== this.seat || !v || !h) return null
    const c = lock(v, this.key, h.pub, this.where(i)); return c?.every((q) => q >= 0 && q < 52) ? c : null
  }
  setup() {
    this.deck = shuffled(); this.locks = {}
    this.seats.forEach((s, i) => { const p = this.players.find((q) => q.id === s.id); if (p && !p.bot && p.id !== this.id) this.locks[i] = lock(this.deck.slice(i * 2, i * 2 + 2), this.key, p.pub, this.where(i)) })
  }
  system(st) {
    const D = this.deck, b = D?.slice(14, 19)
    if (st.phase === 'done') this.newHand(st)
    else if (st.phase === 'board') this.push('B' + (st.board.length ? [b[st.board.length]] : b.slice(0, 3)).join('.'))
    else if (st.phase === 'win') this.push('W')
    else if (st.phase === 'show') this.push('S' + R.live(st).map((i) => `${i}:${D.slice(i * 2, i * 2 + 2).join('.')}`).join('/'))
    else return false
    return true
  }
  /** 카드를 아는 사람이 없어졌으니 이번 판은 칩을 돌려주고 다시 나눈다 */
  takeover(st) {
    const back = st.phase === 'done' ? null : R.undo(this.replay(this.before, []), st)
    if (back && R.sane(back)) this.newHand(back); else { this.wait(st); this.changed() }
  }
}

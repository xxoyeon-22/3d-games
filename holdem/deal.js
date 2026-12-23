// 서버 없이 카드 나누기. 딜러가 52장을 암호로 잠가 섞어 보내고, 상대는 내용을 모른 채 자리를 고른다.
// 상대 패는 한 번 더 잠가서 풀어 달라고 하므로 딜러도 모른다. 판이 끝나면 딜러가 열쇠를 보여 줘 속임수를 확인한다.
const P = 0xD8141A8750808EE9DB430EE75F4909654BF0ADB2786520F4A7FDF54FA3E54DDFn, Q = (P - 1n) / 2n
export function pow(b, e, m = P) { let r = 1n; b %= m; while (e) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n } return r }
const inv = (k) => pow(k, Q - 2n, Q)
const rnd = () => { let v = 0n; for (const x of crypto.getRandomValues(new Uint32Array(8))) v = (v << 32n) | BigInt(x); return (v % (Q - 2n)) + 2n }
const below = (n) => { const lim = Math.floor(2 ** 32 / n) * n; for (;;) { const v = crypto.getRandomValues(new Uint32Array(1))[0]; if (v < lim) return v % n } }
const s = (v) => v.toString(36)
export function big(t) { if (!/^[0-9a-z]{1,52}$/.test(t)) return null; let v = 0n; for (const c of t) v = v * 36n + BigInt(parseInt(c, 36)); return v > 1n && v < P ? v : null }
const CARD = Array.from({ length: 52 }, (_, c) => BigInt(c + 2) ** 2n), NUM = new Map(CARD.map((v, c) => [v, c]))

/** 한 사람의 비밀. st는 rules.js의 판, me는 내 색 */
export class Dealer {
  constructor(saved, onSave = () => {}) { this.h = saved ?? {}; this.onSave = onSave }
  of(st) { return this.h.n === st.hand && this.h.id === st.id ? this.h : null }
  fresh(st, d) { this.h = { n: st.hand, id: st.id, ...d }; this.onSave(this.h); return this.h }
  /** 내가 딜러일 때 상대에게 보낼 잠긴 카드 더미 */
  get deck() { return this.h.a ? this.h.n + ':' + this.h.deck.join('.') : null }
  /** 상대가 보낸 더미. 판마다 처음 온 것만 받아 나중에 바꿔치기하지 못한다 */
  take(st, me, text) {
    if (me === st.btn || this.of(st) || typeof text !== 'string' || !text.startsWith(st.hand + ':')) return false
    const deck = text.slice(String(st.hand).length + 1).split('.')
    if (deck.length !== 52 || new Set(deck).size !== 52 || !deck.every(big)) return false
    this.fresh(st, { deck }); return true
  }
  /** 사람이 고를 필요 없는 수. 아직 못 하면 null */
  auto(st, me) {
    if (st.phase === 'D') {
      const a = rnd(), deck = CARD.map((c) => s(pow(c, a)))
      for (let i = 51; i > 0; i--) { const j = below(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]] }
      this.fresh(st, { a: s(a), deck }); return 'D'
    }
    const h = this.of(st)
    if (!h) return null
    const free = (n, not) => { const o = []; while (o.length < n) { const i = below(52); if (!not.includes(i) && !o.includes(i)) o.push(i) } return o }
    if (st.phase === 'Q') {
      if (!h.b) { h.b = s(rnd()); h.own = free(2, []); this.onSave(h) }
      return `Q${h.own.map((i) => s(pow(big(h.deck[i]), big(h.b)))).join('.')}:${free(2, h.own).join('.')}`
    }
    if (st.phase === 'I') return 'I' + free(st.board.length ? 1 : 3, [...h.own, ...st.idxA, ...st.idx]).join('.')
    if (st.phase === 'R') return 'R' + st.x.map((x) => s(pow(big(x), inv(big(h.a))))).join('.')
    const open = (i) => NUM.get(pow(big(h.deck[i]), inv(big(h.a))))
    if (st.phase === 'B') return 'B' + st.idx.slice(st.board.length).map(open).join('.')
    if (st.phase === 'K') return 'K' + h.a
    if (st.phase === 'S') return `S${this.hole(st, me).join('.')}:${me === st.btn ? h.a : h.b}`
    return null
  }
  /** 내 패 두 장. 아직 모르면 null */
  hole(st, me) {
    const h = this.of(st); if (!h || !st.r) return null
    if (!h.hole) { h.hole = me === st.btn ? st.idxA.map((i) => NUM.get(pow(big(h.deck[i]), inv(big(h.a))))) : st.r.map((x) => NUM.get(pow(big(x), inv(big(h.b))))); this.onSave(h) }
    return h.hole
  }
  /** 상대가 방금 둔 수가 암호와 맞는지. prev는 그 수를 두기 전 */
  honest(prev, m, me) {
    const h = this.of(prev); if (!h) return true // 처음부터 못 본 판은 확인할 수 없다
    try {
      if (m[0] === 'R') return this.hole({ ...prev, r: m.slice(1).split('.') }, me).every((c) => c !== undefined)
      if (m[0] !== 'K' && m[0] !== 'S') return true
      const [cards, k] = m[0] === 'K' ? [null, m.slice(1)] : m.slice(1).split(':'), key = big(k), two = cards?.split('.').map(Number)
      if (me === prev.btn) return two.every((c, i) => s(pow(CARD[c], key)) === prev.r[i])
      const lock = CARD.map((c) => s(pow(c, key))), all = new Set(h.deck)
      return lock.every((c) => all.has(c)) && prev.board.every((c, i) => lock[c] === h.deck[prev.idx[i]]) && (!two || two.every((c, i) => lock[c] === h.deck[prev.idxA[i]])) && (!prev.r || prev.r.every((r, i) => s(pow(big(r), key)) === prev.x[i]))
    } catch { return false }
  }
}

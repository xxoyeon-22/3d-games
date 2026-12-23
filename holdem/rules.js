import { makeReplay } from '../shared/rng.js'
export const RULES = {
  quick: { name: '빠른 경기', desc: '칩 500개, 최대 10판. 블라인드가 3판마다 두 배.', chips: 500, hands: 10, every: 3 },
  full: { name: '제대로', desc: '칩 1000개, 최대 24판. 블라인드가 5판마다 두 배.', chips: 1000, hands: 24, every: 5 },
}
export const HANDS = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시']
/** 카드 0~51: 숫자는 %13 (0이 2, 12가 A), 무늬는 /13. 다섯~일곱 장의 세기 */
export function power(cards) {
  const n = new Array(13).fill(0), suit = [0, 0, 0, 0]; let all = 0; const bits = [0, 0, 0, 0]
  for (const c of cards) { const r = c % 13, q = (c / 13) | 0; n[r]++; suit[q]++; all |= 1 << r; bits[q] |= 1 << r }
  const run = (b) => { for (let t = 12; t >= 4; t--) if (((b >> (t - 4)) & 31) === 31) return t; return (b & 0x100f) === 0x100f ? 3 : -1 }
  const make = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] ?? 0); return v }
  const top = (b, k) => { const o = []; for (let r = 12; r >= 0 && o.length < k; r--) if ((b >> r) & 1) o.push(r); return o }
  const f = suit.findIndex((k) => k >= 5)
  if (f >= 0) { const t = run(bits[f]); if (t >= 0) return make(8, [t]) }
  const by = (k) => { const o = []; for (let r = 12; r >= 0; r--) if (n[r] >= k) o.push(r); return o }, rest = (not, k) => top(all & ~not.reduce((a, r) => a | (1 << r), 0), k), q4 = by(4), t3 = by(3), p2 = by(2)
  if (q4.length) return make(7, [q4[0], ...rest([q4[0]], 1)])
  if (t3.length) { const p = p2.find((r) => r !== t3[0]); if (p !== undefined) return make(6, [t3[0], p]) }
  if (f >= 0) return make(5, top(bits[f], 5))
  const t = run(all); if (t >= 0) return make(4, [t])
  if (t3.length) return make(3, [t3[0], ...rest([t3[0]], 2)])
  if (p2.length > 1) return make(2, [p2[0], p2[1], ...rest(p2.slice(0, 2), 1)])
  if (p2.length) return make(1, [p2[0], ...rest([p2[0]], 3)])
  return make(0, top(all, 5))
}
export const nameOf = (cards) => HANDS[Math.floor(power(cards) / 13 ** 5)]
/** 일곱 장 중 실제로 쓰인 다섯 장 */
export function best(cards) { const v = power(cards), n = cards.length; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const five = cards.filter((_, k) => k !== i && k !== j); if (power(five) === v) return five } return cards }

export const blind = (rule, hand) => 20 * 2 ** Math.floor((hand - 1) / RULES[rule].every)
function deal(st, rule) { // 새 판: 딜러 버튼이 작은 블라인드
  const btn = 3 - st.btn, o = 3 - btn, bb = blind(rule, st.hand + 1), sb = Math.min(bb / 2, st.stack[btn]), b = Math.min(bb, st.stack[o])
  return { ...st, hand: st.hand + 1, btn, phase: 'D', turn: btn, street: 0, board: [], idx: [], idxA: [], x: null, r: null, bb, raise: bb, pot: 0, bet: { [btn]: sb, [o]: b }, stack: { [btn]: st.stack[btn] - sb, [o]: st.stack[o] - b }, acted: { 1: false, 2: false }, said: { 1: '', 2: '' }, folded: 0, show: {}, out: null }
}
/** 베팅이 끝났으면 칩을 모으고 다음 단계로 */
function settle(st, next) {
  const [a, b] = [st.bet[1], st.bet[2]], low = a < b ? 1 : 2, hi = 3 - low, even = a === b || (!st.stack[low] && st.acted[hi]) || (!st.stack[low] && a !== b && st.bet[hi] >= st.bet[low] && (st.acted[hi] || !st.acted[low]))
  const done = even && ((st.acted[1] && st.acted[2]) || !st.stack[1] || !st.stack[2])
  if (!done) return { ...st, phase: 'bet', turn: next }
  const m = Math.min(a, b), stack = { 1: st.stack[1] + a - m, 2: st.stack[2] + b - m } // 못 받은 칩은 돌려준다
  st = { ...st, stack, pot: st.pot + 2 * m, bet: { 1: 0, 2: 0 }, raise: st.bb, acted: { 1: false, 2: false } }
  return st.board.length === 5 ? { ...st, phase: 'S', turn: st.btn } : { ...st, phase: 'I', turn: 3 - st.btn }
}
export const locked = (st) => !st.stack[1] || !st.stack[2] // 올인이라 더 걸 수 없다
/** 지금 걸 수 있는 범위 */
export function limits(st) {
  const me = st.turn, o = 3 - me, call = Math.max(0, Math.min(st.stack[me], st.bet[o] - st.bet[me])), max = Math.min(st.bet[me] + st.stack[me], st.bet[o] + st.stack[o]), min = Math.min(max, Math.max(st.bet[o], st.bet[me]) + st.raise)
  return { call, min, max, can: max > st.bet[o] && st.stack[o] > 0 }
}
function finish(st, rule, win) { // win: 1, 2, 또는 0이면 나눠 가진다
  const pot = st.pot, stack = win ? { ...st.stack, [win]: st.stack[win] + pot } : { 1: st.stack[1] + pot / 2, 2: st.stack[2] + pot / 2 }
  st = { ...st, stack, out: { ...st.out, win, pot } }
  if (!stack[1] || !stack[2]) return { ...st, winner: stack[1] ? 1 : 2, turn: 0 }
  if (st.hand >= RULES[rule].hands) return stack[1] === stack[2] ? { ...st, draw: true, turn: 0 } : { ...st, winner: stack[1] > stack[2] ? 1 : 2, why: 'hands', turn: 0 }
  const n = deal({ ...st, stack }, rule); return { ...n, past: st }
}
const ints = (t, n, max) => { const v = t.split('.'); return v.length === n && v.every((q) => /^\d{1,2}$/.test(q) && String(+q) === q && +q < max) && new Set(v).size === n ? v.map(Number) : null }
const nums = (t) => { const v = t.split('.'); return v.length === 2 && v.every((q) => /^[0-9a-z]{1,52}$/.test(q)) ? v : null }

export const replay = makeReplay(RULES, (rule, seed) => deal({ id: seed, hand: 0, btn: 2, stack: { 1: RULES[rule].chips, 2: RULES[rule].chips } }, rule), (prev, m, rule) => {
  const me = prev.turn, o = 3 - me, st = { ...prev, past: null, last: { m: m[0], who: me } }, t = m.slice(1), n = prev.board.length ? 1 : 3
  if (prev.phase === 'D') return m === 'D' ? { ...st, phase: 'Q', turn: o, dur: 0.5 } : null
  if (prev.phase === 'Q') { const [a, b, c] = t.split(':'), x = m[0] === 'Q' && b !== undefined && c === undefined && nums(a), i = x && ints(b, 2, 52); return i ? { ...st, x, idxA: i, phase: 'R', turn: o, dur: 0.05 } : null }
  if (prev.phase === 'R') { const r = m[0] === 'R' && nums(t); return r ? { ...settle({ ...st, r }, prev.btn), dur: 1.1 } : null }
  if (prev.phase === 'I') { const i = m[0] === 'I' && ints(t, n, 52); return i && !i.some((q) => prev.idx.includes(q) || prev.idxA.includes(q)) ? { ...st, idx: [...prev.idx, ...i], phase: 'B', turn: o, dur: 0.05 } : null }
  if (prev.phase === 'B') {
    const c = m[0] === 'B' && ints(t, n, 52); if (!c || c.some((q) => prev.board.includes(q))) return null
    const s = { ...st, board: [...prev.board, ...c], street: prev.street + 1, said: { 1: '', 2: '' }, dur: n === 3 ? 1.3 : 0.9 }
    if (!locked(s)) return { ...s, phase: 'bet', turn: 3 - s.btn }
    return { ...s, dur: s.dur + 0.5, ...(s.board.length === 5 ? { phase: 'S', turn: s.btn } : { phase: 'I', turn: 3 - s.btn }) }
  }
  if (prev.phase === 'K') return /^K[0-9a-z]{1,52}$/.test(m) ? { ...finish(st, rule, 3 - prev.folded), dur: 1.5 } : null
  if (prev.phase === 'S') {
    const [a, k, z] = t.split(':'), c = m[0] === 'S' && z === undefined && /^[0-9a-z]{1,52}$/.test(k ?? '') && ints(a, 2, 52), used = [...prev.board, ...Object.values(prev.show).flat()]
    if (!c || c.some((q) => used.includes(q))) return null
    const show = { ...prev.show, [me]: c }
    if (!show[o]) return { ...st, show, turn: o, dur: 1 }
    const p = { 1: power([...show[1], ...prev.board]), 2: power([...show[2], ...prev.board]) }, win = p[1] === p[2] ? 0 : p[1] > p[2] ? 1 : 2, w = win || 1
    return { ...finish({ ...st, show, out: { name: nameOf([...show[w], ...prev.board]), best: best([...show[w], ...prev.board]) } }, rule, win), dur: 3.8 }
  }
  // 베팅: f 폴드, c 체크나 콜, r<이번 라운드에 건 총액>
  const L = limits(prev), say = (q) => ({ ...prev.said, [me]: q }), acted = { ...prev.acted, [me]: true }
  if (m === 'f') { if (!L.call) return null; const q = Math.min(prev.bet[1], prev.bet[2]); return { ...st, said: say('폴드'), folded: me, stack: { 1: prev.stack[1] + prev.bet[1] - q, 2: prev.stack[2] + prev.bet[2] - q }, pot: prev.pot + 2 * q, bet: { 1: 0, 2: 0 }, phase: 'K', turn: prev.btn, dur: 0.7 } }
  if (m === 'c') { const all = L.call && L.call === prev.stack[me]; return { ...settle({ ...st, acted, said: say(all ? '올인' : L.call ? '콜' : '체크'), bet: { ...prev.bet, [me]: prev.bet[me] + L.call }, stack: { ...prev.stack, [me]: prev.stack[me] - L.call } }, o), dur: L.call ? 0.7 : 0.35 } }
  const v = m[0] === 'r' && /^[1-9]\d{0,5}$/.test(t) ? +t : 0
  if (!v || !L.can || v > L.max || v < L.min) return null
  const add = v - prev.bet[me], all = add === prev.stack[me]
  return { ...settle({ ...st, acted: { [me]: true, [o]: false }, raise: Math.max(prev.raise, v - prev.bet[o]), said: say(all ? '올인' : (prev.bet[o] ? '레이즈 ' : '벳 ') + v), bet: { ...prev.bet, [me]: v }, stack: { ...prev.stack, [me]: prev.stack[me] - add } }, o), turn: o, phase: 'bet', dur: 0.7 }
}, 1200)

/** 상대 패를 모를 때 이길 확률 */
export function odds(hole, board, n = 260, random = Math.random) {
  const left = []; for (let c = 0; c < 52; c++) if (!hole.includes(c) && !board.includes(c)) left.push(c)
  let w = 0
  for (let k = 0; k < n; k++) { const need = 7 - board.length; for (let i = 0; i < need; i++) { const j = i + Math.floor(random() * (left.length - i)); [left[i], left[j]] = [left[j], left[i]] } const b = [...board, ...left.slice(2, need)], a = power([...hole, ...b]), z = power([left[0], left[1], ...b]); w += a > z ? 1 : a === z ? 0.5 : 0 }
  return w / n
}
export function ai(moves, rule, seed, hole, random = Math.random) {
  const st = replay(moves, rule, seed), me = st.turn, L = limits(st), pot = st.pot + st.bet[1] + st.bet[2]
  if (!hole) return 'c'
  // 상대가 크게 걸수록 상대 패가 좋다고 본다
  const w = odds(hole, st.board, 260, random) - (L.call ? 0.07 * Math.min(1.5, L.call / Math.max(1, pot - L.call)) + 0.03 : 0), need = L.call / (pot + L.call), g = random()
  const to = (k) => 'r' + Math.max(L.min, Math.min(L.max, Math.round((st.bet[3 - me] + (pot + L.call) * k) / 5) * 5))
  if (L.can && (w > 0.8 ? g < 0.75 : w > 0.64 ? g < 0.5 : !L.call && w < 0.4 ? g < 0.16 : false)) return to(w > 0.8 ? 0.6 + random() * 0.6 : 0.4 + random() * 0.35)
  if (!L.call) return 'c'
  return w > need + 0.02 ? 'c' : 'f'
}

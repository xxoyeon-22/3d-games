import { rnd, makeReplay } from '../shared/rng.js'
export const RULES = {
  quick: { name: '빠른 경기', desc: '여섯 칸만 골라 채워요.', n: 6 },
  full: { name: '제대로', desc: '열두 칸 전부. 위쪽 63점이면 보너스 35점.', n: 12 },
}
export const CATS = ['1', '2', '3', '4', '5', '6', '자유', '포카드', '풀하우스', '작은 스트레이트', '큰 스트레이트', '요트']
export const TIPS = ['1의 합', '2의 합', '3의 합', '4의 합', '5의 합', '6의 합', '모두 더하기', '같은 눈 넷', '셋 + 둘', '넷 연속 15점', '다섯 연속 30점', '다섯 다 같게 50점']
export function points(d, c) {
  const n = [0, 0, 0, 0, 0, 0, 0]; let sum = 0
  for (const x of d) { n[x]++; sum += x }
  if (c < 6) return n[c + 1] * (c + 1)
  if (c === 6) return sum
  if (c === 7) return n.some((k) => k >= 4) ? sum : 0
  if (c === 8) return n.some((k) => k === 5) || (n.includes(3) && n.includes(2)) ? sum : 0
  let run = 0, best = 0
  for (let i = 1; i < 7; i++) { run = n[i] ? run + 1 : 0; if (run > best) best = run }
  if (c === 9) return best >= 4 ? 15 : 0
  if (c === 10) return best >= 5 ? 30 : 0
  return n.includes(5) ? 50 : 0
}
export const upper = (s) => [0, 1, 2, 3, 4, 5].reduce((a, c) => a + (s[c] ?? 0), 0)
export const total = (s) => Object.values(s).reduce((a, b) => a + b, 0) + (upper(s) >= 63 ? 35 : 0)
const count = (s) => Object.keys(s).length
/** r<고른 주사위 비트>: 고른 것은 두고 나머지를 굴린다. s<칸>: 적는다 */
export const replay = makeReplay(RULES, () => ({ dice: null, keep: 0, left: 3, sheet: { 1: {}, 2: {} } }), (prev, m, rule, seed, n) => {
  const k = /^([rs])(\d{1,2})$/.exec(m), v = k && +k[2]
  if (!k || String(v) !== k[2]) return null
  if (k[1] === 'r') {
    if (!prev.left || v > 30 || (!prev.dice && v)) return null
    const dice = [0, 1, 2, 3, 4].map((i) => ((v >> i) & 1 ? prev.dice[i] : 1 + Math.floor(rnd(seed, 'die', n, i) * 6)))
    return { ...prev, dice, keep: v, left: prev.left - 1, last: { roll: v }, dur: 1.9 }
  }
  const s = prev.sheet[prev.turn]
  if (!prev.dice || v > 11 || Object.hasOwn(s, v)) return null
  const pts = points(prev.dice, v), sheet = { ...prev.sheet, [prev.turn]: { ...s, [v]: pts } }
  const st = { ...prev, dice: null, keep: 0, left: 3, sheet, turn: 3 - prev.turn, last: { cat: v, pts, who: prev.turn, dice: prev.dice }, dur: pts >= 30 ? 1.7 : 1 }
  if ([1, 2].every((c) => count(sheet[c]) >= RULES[rule].n)) { const d = total(sheet[1]) - total(sheet[2]); if (d) st.winner = d > 0 ? 1 : 2; else st.draw = true }
  return st
})

// ---- 컴퓨터: 남은 굴림의 기댓값을 끝까지 계산한다 ----
const FACT = [1, 1, 2, 6, 24, 120], combos = [[], [], [], [], [], []]
;(function fill(a, from) { combos[a.length].push(a); if (a.length < 5) for (let f = from; f < 7; f++) fill([...a, f], f) })([], 1)
const keyOf = (d) => [...d].sort((a, b) => a - b).join('')
const odds = combos.map((list, k) => list.map((d) => { const n = {}; for (const x of d) n[x] = (n[x] ?? 0) + 1; return FACT[k] / Object.values(n).reduce((a, b) => a * FACT[b], 1) / 6 ** k }))
const joined = new Map()
function roll(keep) { // 두고 나머지를 굴렸을 때의 [결과, 확률]
  const id = keep.join('')
  if (!joined.has(id)) { const k = 5 - keep.length; joined.set(id, combos[k].map((d, i) => [keyOf([...keep, ...d]), odds[k][i]])) }
  return joined.get(id)
}
const BASE = [2, 5, 8, 11, 14, 17, 22, 8, 12, 10, 13, 12]
export function ai(moves, rule, seed) {
  const st = replay(moves, rule, seed), s = st.sheet[st.turn]
  if (!st.dice) return 'r0'
  const part = RULES[rule].n < 12, worth = (d, c) => { const p = points(d, c); return part ? p - BASE[c] * 0.45 : p - BASE[c] + (c < 6 ? (p - 3 * (c + 1)) * 0.3 : 0) }
  const free = CATS.map((_, c) => c).filter((c) => !Object.hasOwn(s, c)), pick = (d) => free.reduce((b, c) => { const w = worth(d, c); return w > b[0] ? [w, c] : b }, [-1e9, -1])
  let V = new Map(combos[5].map((d) => [keyOf(d), pick(d)[0]]))
  const keeps = (d) => Array.from({ length: 31 }, (_, m) => m), sub = (d, m) => d.filter((_, i) => (m >> i) & 1).sort((a, b) => a - b)
  const evs = (table) => { const memo = new Map(); return (k) => { const id = k.join(''); if (!memo.has(id)) memo.set(id, roll(k).reduce((a, [q, p]) => a + p * table.get(q), 0)); return memo.get(id) } }
  let ev = evs(V)
  if (st.left === 2) { const E = ev; V = new Map(combos[5].map((d) => { let b = V.get(keyOf(d)); for (const m of keeps(d)) b = Math.max(b, E(sub(d, m))); return [keyOf(d), b] })); ev = evs(V) }
  let [best, c] = pick(st.dice), move = 's' + c
  if (st.left) for (const m of keeps(st.dice)) { const e = ev(sub(st.dice, m)); if (e > best + 1e-9) { best = e; move = 'r' + m } }
  return move
}

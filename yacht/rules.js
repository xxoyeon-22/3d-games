// 2~4명. 자리는 0부터이고 sheet[자리]가 점수판이다.
import { makeLog } from '../shared/party.js'
export const MAX = 4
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
const deal = ({ n, rule, first }) => ({ n, rule, phase: 'play', turn: first, gone: new Array(n).fill(false), dice: null, keep: 0, left: 3, sheet: Array.from({ length: n }, () => ({})), last: {}, dur: 0.3 })
/** 다음 사람으로. 모두 다 채웠거나 한 명만 남으면 끝 */
function next(st, from) {
  const here = st.gone.flatMap((g, i) => (g ? [] : [i])), n = RULES[st.rule].n
  if (here.length > 1) for (let k = 1; k <= st.n; k++) { const i = (from + k) % st.n; if (!st.gone[i] && count(st.sheet[i]) < n) return { ...st, dice: null, keep: 0, left: 3, turn: i } }
  return { ...st, dice: null, keep: 0, left: 3, turn: -1, phase: 'end', why: here.length > 1 ? undefined : 'left' }
}
/** 수: r<고른 비트>:<새 눈 다섯> 고른 것은 두고 나머지를 굴린다, s<칸> 적는다, L<자리> 나감 */
export function step(prev, m) {
  if (prev.phase === 'end' || typeof m !== 'string') return null
  if (/^L[0-3]$/.test(m)) { const q = +m[1]; if (q >= prev.n || prev.gone[q]) return null; const st = { ...prev, gone: prev.gone.map((v, i) => v || i === q), last: { left: q }, dur: 0.4 }; return q === prev.turn || st.gone.filter((g) => !g).length < 2 ? next(st, prev.turn) : st }
  const k = /^(?:r(\d{1,2}):([1-6]{5})|s(\d{1,2}))$/.exec(m); if (!k) return null
  if (k[1] !== undefined) {
    const v = +k[1]; if (String(v) !== k[1] || !prev.left || v > 30 || (!prev.dice && v)) return null
    return { ...prev, dice: [0, 1, 2, 3, 4].map((i) => ((v >> i) & 1 ? prev.dice[i] : +k[2][i])), keep: v, left: prev.left - 1, last: { roll: v }, dur: 1.9 }
  }
  const v = +k[3], s = prev.sheet[prev.turn]; if (String(v) !== k[3] || !prev.dice || v > 11 || Object.hasOwn(s, v)) return null
  const pts = points(prev.dice, v), sheet = prev.sheet.map((q, i) => (i === prev.turn ? { ...s, [v]: pts } : q))
  return next({ ...prev, sheet, last: { cat: v, pts, who: prev.turn, dice: prev.dice }, dur: pts >= 30 ? 1.7 : 1 }, prev.turn)
}
export const sane = (b) => Number.isInteger(b.n) && b.n > 1 && b.n <= MAX && Object.hasOwn(RULES, b.rule) && Number.isInteger(b.first) && b.first >= 0 && b.first < b.n
export const replay = makeLog(sane, ({ n, rule, first }) => ({ n, rule, first }), deal, step, 250)
export const ranks = (st) => { const v = st.sheet.map((s, i) => (st.gone[i] ? -1 : total(s))); return v.map((a) => 1 + v.filter((b) => b > a).length) }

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
export function ai(st) {
  const s = st.sheet[st.turn], rule = st.rule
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

// 자리(turn)는 0부터, 편(team)은 1과 2. 두 명이면 1대1, 네 명이면 마주 앉은 둘이 한편으로 말을 같이 쓴다.
import { makeLog } from '../shared/party.js'
export const MAX = 4
export const RULES = {
  quick: { name: '빠른 경기', desc: '한 편에 말 두 개. 먼저 다 나면 승리.', n: 2 },
  full: { name: '제대로', desc: '한 편에 말 네 개. 윷놀이 그대로.', n: 4 },
}
export const HOME = 30, DONE = 99 // 한 바퀴 돌아 참먹이에 선 자리, 난 말
export const YUT = { '-1': '빽도', 1: '도', 2: '개', 3: '걸', 4: '윷', 5: '모' }
/** 윷가락 네 개. 1이면 배(납작한 쪽)가 보인다. 0번이 빽도 가락 */
export const sticks = (random = Math.random) => [0, 1, 2, 3].map(() => (random() < 0.56 ? 1 : 0))
export const teamOf = (i) => (i % 2) + 1
export const value = (s) => { const k = s[0] + s[1] + s[2] + s[3]; return k === 0 ? 5 : k === 1 && s[0] ? -1 : k }

/** 자리 p에서 v칸 간 길. 모, 뒷모, 방에 섰다 떠날 때만 지름길로 꺾는다 */
export function walk(p, v, trail = []) {
  if (v < 0) return p === 0 || p === DONE ? null : [trail.at(-1) ?? { 1: HOME, 30: 19, 21: 5, 26: 10, 23: 22, 24: 23, 28: 23 }[p] ?? p - 1].map((q) => (q === 0 ? HOME : q))
  if (p === DONE) return null
  const out = []; let cur = p, from = null
  for (let k = 0; k < v; k++) {
    let nx
    if (cur === HOME) nx = DONE
    else if (k === 0 && cur === 5) nx = 21
    else if (k === 0 && cur === 10) nx = 26
    else if (cur === 23) nx = from === 22 ? 24 : 28
    else if (cur === 25) nx = 15
    else if (cur === 19 || cur === 29) nx = HOME
    else if (cur === 22 || cur === 27) nx = 23
    else nx = cur + 1
    from = cur; cur = nx; out.push(cur)
    if (cur === DONE) break
  }
  return out
}
/** 지금 둘 수 있는 수: [{ m, i(말), k(윷), path, to }]. 같은 자리의 업은 말은 하나로 */
export function options(st) {
  const out = [], seen = new Set()
  if (st.owed || st.winner) return out
  st.pieces[st.team].forEach((q, i) => st.pool.forEach((v, k) => {
    const id = `${q.p}|${v}`, path = seen.has(id) ? null : walk(q.p, v, q.trail)
    if (!path) return
    seen.add(id); out.push({ m: `m${i},${k}`, i, k, v, path, to: path.at(-1) })
  }))
  return out
}
const seat = (st, turn) => ({ ...st, turn, team: teamOf(turn) }), pass = (st) => ({ ...seat(st, (st.turn + 1) % st.n), owed: 1, pool: [] })
const over = (st, winner, why) => ({ ...st, winner, why, phase: 'end', turn: -1 })
const men = (n) => Array.from({ length: n }, () => ({ p: 0, trail: [] }))
const deal = ({ n, rule, first }) => seat({ n, rule, phase: 'play', winner: 0, gone: new Array(n).fill(false), pieces: { 1: men(RULES[rule].n), 2: men(RULES[rule].n) }, owed: 1, pool: [], last: {}, dur: 0.3 }, first)
/** 수: t<윷가락 넷> 던지기, m<말>,<윷> 옮기기, L<자리> 나감(남은 편이 있으면 컴퓨터가 대신 둔다) */
export function step(prev, m) {
  if (prev.phase === 'end' || typeof m !== 'string') return null
  let st = { ...prev, last: {} }
  if (/^L[0-3]$/.test(m)) {
    const q = +m[1]; if (q >= prev.n || prev.gone[q]) return null
    st.gone = prev.gone.map((v, i) => v || i === q); st.last = { left: q }; st.dur = 0.4
    return st.gone.every((v, i) => v || i % 2 !== q % 2) ? over(st, 3 - teamOf(q), 'left') : st
  }
  if (m[0] === 't') {
    if (!prev.owed || !/^t[01]{4}$/.test(m)) return null
    const s = [...m.slice(1)].map(Number), v = value(s)
    st.pool = [...prev.pool, v]; st.owed = prev.owed - 1 + (v >= 4 ? 1 : 0); st.last = { s, v }; st.dur = 2.3
  } else {
    const o = options(prev).find((q) => q.m === m)
    if (!o) return null
    const me = prev.team, from = prev.pieces[me][o.i].p, group = prev.pieces[me].map((q, i) => (i === o.i || (from !== 0 && q.p === from) ? i : -1)).filter((i) => i >= 0)
    const old = prev.pieces[me][o.i].trail, trail = o.v < 0 ? old.slice(0, -1) : [...old, from, ...o.path.slice(0, -1)]
    const mine = prev.pieces[me].map((q, i) => (group.includes(i) ? { p: o.to, trail: o.to === DONE ? [] : trail } : q))
    const caught = o.to === DONE ? [] : prev.pieces[3 - me].map((q, i) => (q.p === o.to ? i : -1)).filter((i) => i >= 0)
    st.pieces = { [me]: mine, [3 - me]: prev.pieces[3 - me].map((q, i) => (caught.includes(i) ? { p: 0, trail: [] } : q)) }
    st.pool = prev.pool.filter((_, k) => k !== o.k); st.owed = caught.length ? 1 : 0
    st.last = { who: me, group, from, path: o.path, caught }; st.dur = 0.5 + 0.24 * o.path.length + (caught.length ? 0.7 : 0)
    if (mine.every((q) => q.p === DONE)) return over(st, me)
  }
  return !st.owed && !options(st).length ? pass(st) : st
}
export const sane = (b) => (b.n === 2 || b.n === 4) && Object.hasOwn(RULES, b.rule) && Number.isInteger(b.first) && b.first >= 0 && b.first < b.n
export const replay = makeLog(sane, ({ n, rule, first }) => ({ n, rule, first }), deal, step, 1500)
export const ranks = (st) => Array.from({ length: st.n }, (_, i) => (teamOf(i) === st.winner ? 1 : 2))

export function ai(st) {
  if (st.owed) return 't'
  const me = st.team, foe = st.pieces[3 - me], far = (p) => (p === DONE ? 24 : p === HOME ? 20 : p > 25 && p < 30 ? 14 + (p - 26) : p === 23 ? 15 : p > 20 && p < 26 ? 9 + (p - 20) : p)
  const danger = (p) => (p === DONE || p === 0 ? 0 : foe.reduce((s, q) => s + [0.2, 0.34, 0.27, 0.09, 0.04].reduce((a, c, k) => a + ((walk(q.p, k + 1, q.trail) ?? []).at(-1) === p && q.p !== DONE ? c : 0), 0), 0))
  let best, top = -1e9
  for (const o of options(st)) {
    const g = st.pieces[me].filter((q, i) => i === o.i || (o.path && q.p !== 0 && q.p === st.pieces[me][o.i].p)).length, from = st.pieces[me][o.i].p
    const hit = o.to === DONE ? 0 : foe.filter((q) => q.p === o.to).reduce((s, q) => s + 12 + far(q.p), 0), stack = o.to !== DONE && st.pieces[me].some((q) => q.p === o.to) ? 4 : 0
    const s = (far(o.to) - far(from)) * g + hit * 1.4 + stack + (o.to === DONE ? 8 * g : 0) + ([5, 10, 23].includes(o.to) ? 4 : 0) + (danger(from) - danger(o.to)) * (far(o.to) + 6) * g
    if (s > top) { top = s; best = o }
  }
  return best.m
}

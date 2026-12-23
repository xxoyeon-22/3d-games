import { rnd, makeReplay } from '../shared/rng.js'
export const RULES = {
  quick: { name: '빠른 경기', desc: '말 두 개씩. 먼저 다 나면 승리.', n: 2 },
  full: { name: '제대로', desc: '말 네 개씩. 윷놀이 그대로.', n: 4 },
}
export const HOME = 30, DONE = 99 // 한 바퀴 돌아 참먹이에 선 자리, 난 말
export const YUT = { '-1': '빽도', 1: '도', 2: '개', 3: '걸', 4: '윷', 5: '모' }
/** 윷가락 네 개. 1이면 배(납작한 쪽)가 보인다. 0번이 빽도 가락 */
export const sticks = (seed, n) => [0, 1, 2, 3].map((i) => (rnd(seed, 'yut', n, i) < 0.56 ? 1 : 0))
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
  st.pieces[st.turn].forEach((q, i) => st.pool.forEach((v, k) => {
    const id = `${q.p}|${v}`, path = seen.has(id) ? null : walk(q.p, v, q.trail)
    if (!path) return
    seen.add(id); out.push({ m: `m${i},${k}`, i, k, v, path, to: path.at(-1) })
  }))
  return out
}
const pass = (st) => ({ ...st, turn: 3 - st.turn, owed: 1, pool: [] })
export const replay = makeReplay(RULES, (rule) => ({ pieces: { 1: Array.from({ length: RULES[rule].n }, () => ({ p: 0, trail: [] })), 2: Array.from({ length: RULES[rule].n }, () => ({ p: 0, trail: [] })) }, owed: 1, pool: [] }),
  (prev, m, rule, seed, n) => {
    let st = { ...prev, last: null }
    if (m === 't') {
      if (!prev.owed) return null
      const s = sticks(seed, n), v = value(s)
      st.pool = [...prev.pool, v]; st.owed = prev.owed - 1 + (v >= 4 ? 1 : 0); st.last = { s, v }; st.dur = 2.3
    } else {
      const o = options(prev).find((q) => q.m === m)
      if (!o) return null
      const me = prev.turn, from = prev.pieces[me][o.i].p, group = prev.pieces[me].map((q, i) => (i === o.i || (from !== 0 && q.p === from) ? i : -1)).filter((i) => i >= 0)
      const old = prev.pieces[me][o.i].trail, trail = o.v < 0 ? old.slice(0, -1) : [...old, from, ...o.path.slice(0, -1)]
      const mine = prev.pieces[me].map((q, i) => (group.includes(i) ? { p: o.to, trail: o.to === DONE ? [] : trail } : q))
      const caught = o.to === DONE ? [] : prev.pieces[3 - me].map((q, i) => (q.p === o.to ? i : -1)).filter((i) => i >= 0)
      st.pieces = { [me]: mine, [3 - me]: prev.pieces[3 - me].map((q, i) => (caught.includes(i) ? { p: 0, trail: [] } : q)) }
      st.pool = prev.pool.filter((_, k) => k !== o.k); st.owed = caught.length ? 1 : 0
      st.last = { who: me, group, from, path: o.path, caught }; st.dur = 0.5 + 0.24 * o.path.length + (caught.length ? 0.7 : 0)
      if (mine.every((q) => q.p === DONE)) return { ...st, winner: me }
    }
    if (!st.owed && !options(st).length) st = pass(st)
    return st
  }, 600)

export function ai(moves, rule, seed) {
  const st = replay(moves, rule, seed)
  if (st.owed) return 't'
  const me = st.turn, foe = st.pieces[3 - me], far = (p) => (p === DONE ? 24 : p === HOME ? 20 : p > 25 && p < 30 ? 14 + (p - 26) : p === 23 ? 15 : p > 20 && p < 26 ? 9 + (p - 20) : p)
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

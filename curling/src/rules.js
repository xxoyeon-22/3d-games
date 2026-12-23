// 컬링 물리와 룰. 두 사람이 "어떻게 던지고 언제 닦았는지"만 주고받고 각자 계산하므로 결과가 항상 같아야 한다.
// 그래서 고정 간격, 사칙연산과 Math.sqrt만 쓴다. 단위는 m. 하우스 중심이 (0,0), 던지는 곳은 y=START, -y로 나아간다.
export const R = 0.15
export const START = 22
export const HOG = 6.4 // 이 선을 넘지 못하면 치운다
export const BACK = -1.83
export const SIDE = 2.2
export const HOUSE = 1.83
export const VMIN = 4, VMAX = 8
const FRICTION = 0.54 // 실제보다 빨리 미끄러지고 빨리 멈춘다
const CURL = 0.062
export const STEP = 1 / 240
export const SLOT = 24 // 스위핑은 0.1초 단위로 기록
const MAX_SLOTS = 240
const BOUNCE = 0.88

export const RULES = { quick: { name: '빠른 경기', ends: 2, each: 4 }, full: { name: '제대로', ends: 4, each: 6 } }
const TIE_ROUNDS = 4
export const speed = (p) => VMIN + ((VMAX - VMIN) * p) / 4000
/** 닦지 않을 때 하우스 중심까지 남는 거리 y에 멈추는 힘(0~4000) */
export const powerFor = (y) => ((Math.sqrt(2 * FRICTION * (START - y)) - VMIN) / (VMAX - VMIN)) * 4000

/** 미끄러지는 중인 한 샷. step(닦는 중?)을 부를 때마다 STEP초씩 나아간다 */
export class Slide {
  constructor(stones, { c, aim, p, spin }) {
    this.s = stones.map((o) => ({ c: o.c, x: o.x, y: o.y, on: o.on, vx: 0, vy: 0 }))
    const x = aim / 1000, d = Math.sqrt(x * x + START * START), v = speed(p)
    this.me = this.s.length
    this.s.push({ c, x: 0, y: START, on: true, vx: (v * x) / d, vy: (-v * START) / d })
    this.spin = spin
    this.n = 0; this.done = false; this.events = []
  }
  get slot() { return Math.floor(this.n / SLOT) }
  step(sweep) {
    const { s } = this
    let moving = false
    for (let i = 0; i < s.length; i++) {
      const o = s[i]
      if (!o.on) continue
      const v = Math.sqrt(o.vx * o.vx + o.vy * o.vy)
      if (v === 0) continue
      const mine = i === this.me, next = v - FRICTION * (mine && sweep ? 0.79 : 1) * STEP
      if (next <= 0) { o.vx = o.vy = 0; continue }
      moving = true
      if (mine && this.spin) {
        // 느려질수록 많이 휜다. 닦으면 덜 휜다
        const slow = v > 6 ? 0.4 : 1.6 - v * 0.2, k = (CURL * slow * this.spin * (sweep ? 0.45 : 1) * STEP) / v, vx = o.vx
        o.vx -= o.vy * k; o.vy += vx * k
      }
      const w = Math.sqrt(o.vx * o.vx + o.vy * o.vy)
      o.vx = (o.vx * next) / w; o.vy = (o.vy * next) / w
      o.x += o.vx * STEP; o.y += o.vy * STEP
      if (o.y < BACK - R || o.x > SIDE - R || o.x < R - SIDE) this.out(i)
    }
    for (let i = 0; i < s.length; i++) {
      const a = s[i]
      if (!a.on) continue
      for (let j = i + 1; j < s.length; j++) {
        const b = s[j]
        if (!b.on) continue
        let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy
        if (d2 >= 4 * R * R || d2 === 0) continue
        const wx = b.vx - a.vx, wy = b.vy - a.vy, dot = dx * wx + dy * wy
        if (dot < 0) {
          // 딱 닿은 순간으로 되감아 정확한 각도로 부딪힌다
          const w2 = wx * wx + wy * wy
          let back = (dot + Math.sqrt(dot * dot + w2 * (4 * R * R - d2))) / w2
          back = back > STEP ? STEP : back < 0 ? 0 : back
          a.x -= a.vx * back; a.y -= a.vy * back; b.x -= b.vx * back; b.y -= b.vy * back
          dx = b.x - a.x; dy = b.y - a.y
          const d = Math.sqrt(dx * dx + dy * dy), nx = dx / d, ny = dy / d, rel = -(wx * nx + wy * ny)
          if (rel > 0) {
            const k = (rel * (1 + BOUNCE)) / 2
            a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny
            if (j === this.me || i === this.me) this.spin = 0
            this.events.push({ type: 'hit', v: rel, x: a.x + nx * R, y: a.y + ny * R })
          }
          a.x += a.vx * back; a.y += a.vy * back; b.x += b.vx * back; b.y += b.vy * back
          dx = b.x - a.x; dy = b.y - a.y; d2 = dx * dx + dy * dy
        }
        if (d2 < 4 * R * R && d2 > 0) {
          const d = Math.sqrt(d2), push = (2 * R - d) / 2 / d
          a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push
        }
      }
    }
    this.n++
    if (!moving || this.n >= MAX_SLOTS * SLOT) this.finish()
  }
  out(i) { this.s[i].on = false; this.events.push({ type: 'out', i }) }
  finish() {
    this.done = true
    this.s.forEach((o, i) => { if (o.on && o.y > HOG - R) this.out(i) })
  }
  get stones() {
    const r4 = (v) => Math.round(v * 1e4) / 1e4
    return this.s.map((o) => ({ c: o.c, x: r4(o.x), y: r4(o.y), on: o.on }))
  }
}
export function simulate(stones, shot) {
  const r = new Slide(stones, shot)
  while (!r.done) r.step(shot.sweep[r.slot] === '1')
  return r
}

// ---------- 한 샷: "조준(mm),힘,회전[,스위핑]". 스위핑은 0.1초마다 1비트를 16진수로 ----------
export const encode = ({ aim, p, spin }, bits = '') => {
  const b = bits.replace(/0+$/, ''), hex = b.padEnd(Math.ceil(b.length / 4) * 4, '0').replace(/.{4}/g, (q) => parseInt(q, 2).toString(16))
  return `${Math.round(aim) || 0},${Math.round(p)},${spin}${hex && ',' + hex}`
}
export function decode(m) {
  const q = typeof m === 'string' && /^(-?\d{1,4}),(\d{1,4}),(-?1)(?:,([0-9a-f]{1,60}))?$/.exec(m)
  if (!q || Math.abs(q[1]) > 3000 || q[2] > 4000) return null
  return { aim: +q[1], p: +q[2], spin: +q[3], sweep: (q[4] ?? '').replace(/./g, (h) => parseInt(h, 16).toString(2).padStart(4, '0')) }
}

// ---------- 룰 ----------
/** 지금 놓인 대로 끝나면 누가 몇 점: { c, n, idx } */
export function count(stones) {
  const list = stones.map((o, i) => ({ i, c: o.c, d: o.x * o.x + o.y * o.y, on: o.on })).filter((o) => o.on && o.d <= (HOUSE + R) * (HOUSE + R)).sort((a, b) => a.d - b.d)
  if (!list.length) return { c: 0, n: 0, idx: [] }
  let n = 0
  while (n < list.length && list[n].c === list[0].c) n++
  return { c: list[0].c, n, idx: list.slice(0, n).map((o) => o.i) }
}
const cache = new Map()
/** 처음부터 검증하며 재생. 불법이면 null. 첫 엔드에 먼저 던지는 쪽이 1, 나중이 2. */
export function replay(moves, rule) {
  const { ends: ENDS, each } = RULES[rule], MAX = ENDS * each * 2 + TIE_ROUNDS * 2
  if (!Array.isArray(moves) || moves.length > MAX) return null
  const key = rule + '|' + moves.join(' ')
  if (cache.has(key)) return cache.get(key)
  let out
  if (!moves.length) out = { stones: [], ends: [], score: [0, 0, 0], first: 1, turn: 1, scored: null, tie: null, winner: 0, draw: false, dur: 0 }
  else {
    const prev = replay(moves.slice(0, -1), rule), shot = decode(moves.at(-1))
    if (!prev || prev.winner || prev.draw || !shot) return null
    const r = simulate(prev.stones, { ...shot, c: prev.turn }), stones = r.stones
    out = { ...prev, stones, turn: 3 - prev.turn, scored: null, dur: r.n * STEP }
    if (prev.tie) {
      // 승부 던지기: 빈 얼음에 하나씩, 중심에 가까운 쪽이 이긴다. 둘 다 못 넣으면 다시
      const o = stones[0], d = [...prev.tie.d], inn = o.on && count(stones).n
      d[prev.turn] = inn ? Math.sqrt(o.x * o.x + o.y * o.y) : 99
      const both = d[1] !== null && d[2] !== null
      if (both && d[1] !== d[2]) out.winner = d[1] < d[2] ? 1 : 2
      out.draw = both && !out.winner && prev.tie.round === TIE_ROUNDS
      out.tie = both && !out.winner ? { round: prev.tie.round + 1, d: [0, null, null] } : { round: prev.tie.round, d }
      out.scored = { stones, idx: inn ? [0] : [], tie: d[prev.turn] }
      if (!out.winner && !out.draw) out.stones = []
    } else if (stones.length === each * 2) {
      const { c, n, idx } = count(stones), score = [...prev.score]
      score[c] += n
      const ends = [...prev.ends, { c, n }], last = ends.length === ENDS
      // 점수를 낸 쪽이 다음 엔드에 먼저 던진다. 아무도 못 내면 순서 그대로
      const first = c || prev.first
      out = { ...out, ends, score, first, turn: first, scored: { c, n, idx, stones }, winner: !last || score[1] === score[2] ? 0 : score[1] > score[2] ? 1 : 2 }
      if (last && !out.winner) out.tie = { round: 1, d: [0, null, null] }
      if (!out.winner) out.stones = []
    }
  }
  cache.set(key, out)
  if (cache.size > 400) cache.delete(cache.keys().next().value)
  return out
}

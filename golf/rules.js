import { makeReplay } from '../shared/rng.js'
export const RULES = {
  quick: { name: '빠른 경기', desc: '세 홀. 타수가 적은 쪽이 이겨요.', holes: [0, 1, 2] },
  full: { name: '제대로', desc: '여섯 홀을 다 돌아요.', holes: [0, 1, 2, 3, 4, 5] },
}
export const BALL = 0.09, CUP = 0.17, VMAX = 7.6, MAX = 7, STEP = 1 / 240, SAMPLE = 4
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
// 좌표: x는 오른쪽, y는 홀 쪽. walls의 첫 도형이 잔디 테두리, 나머지는 안쪽 벽
export const HOLES = [
  { name: '첫 티샷', par: 2, start: [0, 0.7], cup: [0, 7.6], walls: [rect(-1.3, 0, 1.3, 8.5)], bumpers: [[0, 4.2, 0.34]] },
  { name: '모퉁이', par: 3, start: [-1.6, 0.7], cup: [2.6, 6.2], walls: [[[-2.6, 0], [-0.6, 0], [-0.6, 5], [3.6, 5], [3.6, 7.4], [-1.4, 7.4], [-2.6, 6.2]]], sand: [[0.6, 5, 1.7, 5.9]] },
  { name: '다리 건너기', par: 3, start: [0, 0.7], cup: [0, 8.4], walls: [rect(-2, 0, 2, 9.4)], water: [[-2, 3.4, -0.45, 5.2], [0.45, 3.4, 2, 5.2]], bumpers: [[-0.8, 7, 0.28], [0.8, 7, 0.28]] },
  { name: '움직이는 문', par: 3, start: [0, 0.7], cup: [0, 8.3], walls: [rect(-1.8, 0, 1.8, 9.2), rect(-1.8, 5.9, -0.9, 6.1), rect(0.9, 5.9, 1.8, 6.1)], gates: [{ x: 0, y: 3.4, h: 0.6, travel: 1.1, period: 2.6 }, { x: 0, y: 6, h: 0.3, travel: 0.55, period: 1.8 }] },
  { name: '언덕', par: 3, start: [-1.2, 0.7], cup: [1.2, 7.8], walls: [rect(-2.2, 0, 2.2, 8.8), rect(-0.12, 0, 0.12, 2.6)], slopes: [{ r: [-2.2, 3, 2.2, 4.6], a: [0, -2.2] }, { r: [-2.2, 5.4, 0.2, 7], a: [1.5, 0] }], bumpers: [[0, 7.7, 0.26]], sand: [[1.1, 4.9, 2.2, 6]] },
  { name: '핀볼', par: 4, start: [0, 0.7], cup: [0, 9.4], walls: [[[-0.9, 0], [0.9, 0], [2.4, 2], [2.4, 8.6], [1.1, 10.3], [-1.1, 10.3], [-2.4, 8.6], [-2.4, 2]]], bumpers: [[0, 3, 0.4], [-1.2, 4.4, 0.36], [1.2, 4.4, 0.36], [0, 5.8, 0.4], [-1.25, 7.2, 0.34], [1.25, 7.2, 0.34]], boosts: [{ r: [-2.3, 5.3, -1.7, 6.2], a: [0, 9] }, { r: [1.7, 5.3, 2.3, 6.2], a: [0, 9] }] },
]
const inside = (r, x, y) => x > r[0] && x < r[2] && y > r[1] && y < r[3]
/** -1..1을 오가는 삼각파 */
export const tri = (t) => { const k = t - Math.floor(t); return k < 0.5 ? 4 * k - 1 : 3 - 4 * k }
export const gateX = (g, t) => g.x + g.travel * tri(t / g.period)
const segs = HOLES.map((h) => h.walls.flatMap((w) => w.map((a, i) => [a[0], a[1], w[(i + 1) % w.length][0], w[(i + 1) % w.length][1]])))

/** 한 번 친 공의 길. t0는 놓은 순간 움직이는 문의 시각 */
export function putt(hi, x, y, dx, dy, p, t0, sample = SAMPLE) {
  const H = HOLES[hi], l = Math.sqrt(dx * dx + dy * dy), v0 = VMAX * (p / 100), pts = [x, y], hits = []
  let vx = (dx / l) * v0, vy = (dy / l) * v0, n = 0, end = 'stop'
  const bounce = (nx, ny, d, r, e, kind) => { // n은 벽에서 공 쪽
    x += nx * (r - d); y += ny * (r - d)
    const q = vx * nx + vy * ny
    if (q < 0) { vx -= (1 + e) * q * nx; vy -= (1 + e) * q * ny; if (q < -0.15 && sample) hits.push([n, kind, -q]) }
  }
  const seg = (x0, y0, x1, y1, r, e, kind) => {
    const ex = x1 - x0, ey = y1 - y0; let k = ((x - x0) * ex + (y - y0) * ey) / (ex * ex + ey * ey); k = k < 0 ? 0 : k > 1 ? 1 : k
    const qx = x - x0 - ex * k, qy = y - y0 - ey * k, d2 = qx * qx + qy * qy
    if (d2 < r * r && d2 > 1e-12) { const d = Math.sqrt(d2); bounce(qx / d, qy / d, d, r, e, kind) }
  }
  for (; n < 240 * 12; n++) {
    let f = 1.45
    for (const s of H.sand ?? []) if (inside(s, x, y)) f = 6.5
    for (const s of H.slopes ?? []) if (inside(s.r, x, y)) { vx += s.a[0] * STEP; vy += s.a[1] * STEP }
    for (const s of H.boosts ?? []) if (inside(s.r, x, y)) { vx += s.a[0] * STEP; vy += s.a[1] * STEP }
    const v = Math.sqrt(vx * vx + vy * vy), cx = H.cup[0] - x, cy = H.cup[1] - y, c2 = cx * cx + cy * cy
    if (c2 < CUP * CUP && v < 3.1) { end = 'cup'; break }
    const slope = (H.slopes ?? []).some((s) => inside(s.r, x, y))
    if (v < 0.05 && !slope) break
    const k = v > f * STEP ? 1 - (f * STEP) / v : 0
    vx *= k; vy *= k; x += vx * STEP; y += vy * STEP
    for (const s of segs[hi]) seg(s[0], s[1], s[2], s[3], BALL + 0.02, 0.78, 'wall')
    for (const b of H.bumpers ?? []) { const qx = x - b[0], qy = y - b[1], r = b[2] + BALL, d2 = qx * qx + qy * qy; if (d2 < r * r && d2 > 1e-12) { const d = Math.sqrt(d2); bounce(qx / d, qy / d, d, r, 1.05, 'bump') } }
    for (const g of H.gates ?? []) { const gx = gateX(g, t0 + n * STEP); seg(gx - g.h, g.y, gx + g.h, g.y, BALL + 0.09, 0.7, 'gate') }
    if ((H.water ?? []).some((s) => inside(s, x, y))) { end = 'water'; break }
    if (sample && n % sample === 0) pts.push(x, y)
  }
  pts.push(x, y)
  return { x, y, end, pts, hits, n }
}
const tee = (hi) => ({ x: HOLES[hi].start[0], y: HOLES[hi].start[1], n: 0, done: false })
/** 수: "dx,dy,세기,문의 시각(10ms)" */
export const encode = (dx, dy, p, ph) => { const l = Math.hypot(dx, dy) || 1; return [Math.round((dx / l) * 9999), Math.round((dy / l) * 9999), Math.min(100, Math.max(3, Math.round(p))), ph].join() }
export const replay = makeReplay(RULES, () => ({ k: 0, hole: 0, first: 1, balls: { 1: tee(0), 2: tee(0) }, card: { 1: [], 2: [] } }), (prev, m, rule) => {
  const v = typeof m === 'string' ? m.split(',').map(Number) : []
  if (v.length !== 4 || !v.every(Number.isInteger) || v.join() !== m) return null
  const [dx, dy, p, ph] = v, l = dx * dx + dy * dy
  if (l < 9e7 || l > 1.1e8 || p < 3 || p > 100 || ph < 0 || ph > 99999) return null
  const me = prev.turn, b = prev.balls[me], s = putt(prev.hole, b.x, b.y, dx, dy, p, ph / 100)
  let ball = s.end === 'water' ? { ...b, n: b.n + 2 } : { x: s.x, y: s.y, n: b.n + 1, done: s.end === 'cup' }
  if (!ball.done && ball.n >= MAX) ball = { ...ball, n: MAX + 1, done: true, out: true }
  let balls = { ...prev.balls, [me]: ball }, card = prev.card, { k, hole, first } = prev, turn = 3 - me
  if (balls[turn].done) turn = me
  const st = { ...prev, last: { who: me, hole, end: s.end, pts: s.pts, hits: s.hits, ph: ph / 100, ball }, dur: s.n * STEP + (s.end === 'stop' ? 0.5 : 1.4) }
  if (ball.done && balls[3 - me].done) {
    card = { 1: [...card[1], balls[1].n], 2: [...card[2], balls[2].n] }; st.dur += 1.3; st.last.over = true; k++
    if (k >= RULES[rule].holes.length) {
      const d = card[1].reduce((a, q) => a + q, 0) - card[2].reduce((a, q) => a + q, 0)
      return { ...st, balls, card, turn: 0, winner: d ? (d < 0 ? 1 : 2) : 0, draw: !d }
    }
    hole = RULES[rule].holes[k]; first = 3 - first; turn = first; balls = { 1: tee(hole), 2: tee(hole) }
  }
  return { ...st, k, hole, first, balls, card, turn }
})
export const sum = (st, c) => st.card[c].reduce((a, q) => a + q, 0) + (st.winner || st.draw ? 0 : st.balls[c].n)

// ---- 컴퓨터: 여러 번 쳐 보고 홀까지 남은 길이 가장 짧은 샷을 고른다 ----
const G = 0.1, fields = {}
function field(hi) {
  if (fields[hi]) return fields[hi]
  const H = HOLES[hi], x0 = -4, W = 80, h = 112, d = new Float64Array(W * h).fill(1e9), bad = new Uint8Array(W * h)
  for (let j = 0; j < h; j++) for (let i = 0; i < W; i++) {
    const x = x0 + i * G, y = j * G
    bad[j * W + i] = segs[hi].some(([a, b, c, e]) => { const ex = c - a, ey = e - b, k = Math.max(0, Math.min(1, ((x - a) * ex + (y - b) * ey) / (ex * ex + ey * ey))); return Math.hypot(x - a - ex * k, y - b - ey * k) < 0.09 }) || (H.water ?? []).some((s) => inside(s, x, y)) || (H.bumpers ?? []).some((b) => Math.hypot(x - b[0], y - b[1]) < b[2]) ? 1 : 0
  }
  const at = (x, y) => Math.max(0, Math.min(h - 1, Math.round(y / G))) * W + Math.max(0, Math.min(W - 1, Math.round((x - x0) / G)))
  let q = [at(...H.cup)]; d[q[0]] = 0
  while (q.length) { const nq = []; for (const c of q) for (const [s, w] of [[1, 1], [-1, 1], [W, 1], [-W, 1], [W + 1, 1.41], [W - 1, 1.41], [1 - W, 1.41], [-W - 1, 1.41]]) { const n = c + s; if (n >= 0 && n < W * h && !bad[n] && d[c] + w * G < d[n] - 1e-9) { d[n] = d[c] + w * G; nq.push(n) } } q = nq }
  return (fields[hi] = (x, y) => { let b = 1e9; for (const [i, j] of [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]]) b = Math.min(b, d[at(x + i, y + j)]); return b })
}
export function ai(moves, rule, seed, random = Math.random, slop = 2.2) {
  const st = replay(moves, rule, seed), b = st.balls[st.turn], F = field(st.hole), ph = Math.floor(random() * 500)
  let best = null
  const test = (a, p) => { const s = putt(st.hole, b.x, b.y, Math.cos(a), Math.sin(a), p, ph / 100, 0), v = s.end === 'cup' ? -1 + p * 0.002 : s.end === 'water' ? 50 : F(s.x, s.y); if (!best || v < best.v) best = { v, a, p } }
  for (let i = 0; i < 60; i++) for (const p of [14, 24, 34, 45, 57, 70, 85, 100]) test((i / 60) * 2 * Math.PI, p)
  for (const [w, q] of [[0.05, 5], [0.015, 2]]) { const c = best; for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) test(c.a + (i / 4) * w, Math.max(3, Math.min(100, c.p + j * q))) }
  const g = (random() + random() + random() - 1.5) * slop
  return encode(Math.cos(best.a + g * 0.035), Math.sin(best.a + g * 0.035), best.p * (1 + g * 0.04), ph)
}

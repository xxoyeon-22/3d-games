import { rnd, makeReplay } from '../shared/rng.js'
export const RULES = {
  quick: { name: '빠른 경기', desc: '체력 100. 두세 방이면 끝나요.', hp: 100 },
  full: { name: '제대로', desc: '체력 200. 지형이 다 파일 때까지.', hp: 200 },
}
export const W = 24, DX = 0.1, N = 241, STEP = 1 / 120, GRAV = 9.8, VMAX = 17.5, SAMPLE = 2, LIMIT = 50, FUEL = 15, TANK = 0.42
export const ARMS = [{ name: '보통탄', r: 1.15, dmg: 42 }, { name: '세발탄', r: 0.85, dmg: 24, ammo: 2 }, { name: '왕폭탄', r: 2, dmg: 62, ammo: 1 }]
/** 부드러운 난수를 겹쳐 만든 지형 높이 */
export function land(seed) {
  const h = []
  for (let i = 0; i < N; i++) {
    let y = 2.6
    for (const [f, a] of [[4, 2.6], [9, 1.2], [23, 0.35]]) { const t = (i / (N - 1)) * f, k = Math.floor(t), q = t - k, s = q * q * (3 - 2 * q), A = rnd(seed, 'land', f, k), B = rnd(seed, 'land', f, k + 1); y += a * (A + (B - A) * s - 0.4) }
    h.push(y < 0.7 ? 0.7 : y)
  }
  return h
}
export const ground = (h, x) => { const t = x / DX, k = t < 0 ? 0 : t > N - 2 ? N - 2 : Math.floor(t), q = t - k; return h[k] + (h[k + 1] - h[k]) * (q < 0 ? 0 : q > 1 ? 1 : q) }
export function drive(h, x, m, foe) { // 가파른 곳과 상대 앞에서는 멈춘다
  const s = m < 0 ? -1 : 1; let k = 0
  for (; k < Math.abs(m); k++) { const nx = x + s * DX; if (nx < 0.6 || nx > W - 0.6 || ground(h, nx) - ground(h, x) > 0.22 || Math.abs(nx - foe) < 1.1) break; x = nx }
  return x
}
const wind = (seed, n) => Math.floor(rnd(seed, 'wind', n) * 19) - 9
function crater(h, x, y, r) {
  return h.map((q, i) => { const d = i * DX - x, c2 = r * r - d * d; if (c2 <= 0) return q; const c = Math.sqrt(c2), v = q > y + c ? q - 2 * c : q > y - c ? y - c : q; return v < 0.4 ? 0.4 : v })
}
/** 포탄 하나의 길 */
export function fly(h, tanks, who, dx, dy, p, wd, sample = SAMPLE) {
  const l = Math.sqrt(dx * dx + dy * dy), v = VMAX * (p / 100), me = tanks[who], pts = []
  let x = me.x + (dx / l) * 0.75, y = ground(h, me.x) + 0.45 + (dy / l) * 0.75, vx = (dx / l) * v, vy = (dy / l) * v, n = 0, hit = null
  for (; n < 120 * 14; n++) {
    if (sample && n % sample === 0) pts.push(x, y)
    vx += wd * 0.2 * STEP; vy -= GRAV * STEP; x += vx * STEP; y += vy * STEP
    if (x < -4 || x > W + 4 || y < -1) break
    for (const c of [1, 2]) { const qx = x - tanks[c].x, qy = y - ground(h, tanks[c].x) - 0.3; if (qx * qx + qy * qy < TANK * TANK && (c !== who || n > 30)) hit = c }
    if (hit || (x >= 0 && x <= W && y <= ground(h, x))) { pts.push(x, y); return { x, y, hit, pts, n, boom: true } }
  }
  pts.push(x, y)
  return { x, y, pts, n, boom: false }
}
const spread = (dx, dy) => [[dx, dy], [dx * 0.9945 - dy * 0.1045, dx * 0.1045 + dy * 0.9945], [dx * 0.9945 + dy * 0.1045, -dx * 0.1045 + dy * 0.9945]]
/** 수: "dx,dy,세기,무기,이동" */
export const encode = (a, p, w, m) => [Math.round(Math.cos(a) * 9999), Math.max(0, Math.round(Math.sin(a) * 9999)), Math.round(p), w, m].join()
export const replay = makeReplay(RULES, (rule, seed) => ({ h: land(seed), wind: wind(seed, 0), tanks: { 1: { x: 2.5 + Math.floor(rnd(seed, 'x', 1) * 20) / 10, hp: RULES[rule].hp }, 2: { x: 19.5 + Math.floor(rnd(seed, 'x', 2) * 20) / 10, hp: RULES[rule].hp } }, ammo: { 1: [99, 2, 1], 2: [99, 2, 1] } }), (prev, m, rule, seed, n) => {
  const v = typeof m === 'string' ? m.split(',').map(Number) : []
  if (v.length !== 5 || !v.every(Number.isInteger) || v.join() !== m) return null
  const [dx, dy, p, w, mv] = v, l = dx * dx + dy * dy, me = prev.turn
  if (l < 9e7 || l > 1.1e8 || dy < 0 || p < 5 || p > 100 || !ARMS[w] || !prev.ammo[me][w] || Math.abs(mv) > FUEL) return null
  const from = prev.tanks[me].x, x = drive(prev.h, from, mv, prev.tanks[3 - me].x), tanks = { ...prev.tanks, [me]: { ...prev.tanks[me], x } }
  const shells = (w === 1 ? spread(dx, dy) : [[dx, dy]]).map(([a, b]) => fly(prev.h, tanks, me, a, b, p, prev.wind)).sort((a, b) => a.n - b.n)
  let h = prev.h; const hurt = { 1: 0, 2: 0 }, A = ARMS[w]
  for (const s of shells) {
    if (!s.boom) continue
    for (const c of [1, 2]) { const qx = s.x - tanks[c].x, qy = s.y - ground(prev.h, tanks[c].x) - 0.3, d = s.hit === c ? 0 : Math.max(0, Math.sqrt(qx * qx + qy * qy) - TANK); if (d < A.r) { s.dmg ??= {}; s.dmg[c] = Math.round(A.dmg * (1 - 0.75 * (d / A.r))); hurt[c] += s.dmg[c] } }
    h = crater(h, s.x, s.y, A.r); s.h = h
  }
  const hp = (c) => Math.max(0, tanks[c].hp - hurt[c]), out = { 1: { ...tanks[1], hp: hp(1) }, 2: { ...tanks[2], hp: hp(2) } }, tm = Math.abs(x - from) / 1.6
  const st = { ...prev, h, tanks: out, wind: wind(seed, n), ammo: { ...prev.ammo, [me]: prev.ammo[me].map((q, i) => (i === w && ARMS[i].ammo ? q - 1 : q)) }, turn: 3 - me, last: { who: me, from, x, dx, dy, p, w, shells, hurt, tm }, dur: tm + 0.55 + Math.max(...shells.map((s) => s.n)) * STEP + 1.5 }
  const a = out[1].hp, b = out[2].hp
  if (!a || !b || n >= LIMIT) { if (a === b) st.draw = true; else st.winner = a > b ? 1 : 2; if (a && b) st.why = 'limit'; st.dur += 0.6 }
  return st
})
export function ai(moves, rule, seed, random = Math.random, slop = 2.2) {
  const st = replay(moves, rule, seed), me = st.turn, foe = st.tanks[3 - me], fy = ground(st.h, foe.x) + 0.3; let best = null
  for (const mv of [0, -12, 12]) {
    const tanks = { ...st.tanks, [me]: { ...st.tanks[me], x: drive(st.h, st.tanks[me].x, mv, foe.x) } }
    const test = (a, p) => { const s = fly(st.h, tanks, me, Math.cos(a), Math.sin(a), p, st.wind, 0), d = s.boom ? Math.hypot(s.x - foe.x, s.y - fy) + Math.max(0, 2 - Math.hypot(s.x - tanks[me].x, s.y - ground(st.h, tanks[me].x))) * 2 : 99; if (!best || d + (mv ? 0.35 : 0) < best.d) best = { d: d + (mv ? 0.35 : 0), a, p, mv } }
    const flip = foe.x < tanks[me].x
    for (let i = 0; i < 17; i++) for (let p = 34; p <= 100; p += 3) { const a = 0.2 + i * 0.08; test(flip ? Math.PI - a : a, p) }
    const c = { ...best }; if (c.mv === mv) for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) test(c.a + i * 0.02, Math.min(100, c.p + j))
  }
  // 처음엔 빗나가다가 점점 맞힌다
  const g = (random() + random() + random() - 1.5) * slop * Math.max(1.2, 5 - moves.length * 0.6), near = Math.abs(foe.x - st.tanks[me].x) < 4
  const w = st.ammo[me][2] && !near && (moves.length > 3 || foe.hp <= 60) ? 2 : st.ammo[me][1] && !near && random() < 0.4 ? 1 : 0
  return encode(best.a, Math.min(100, Math.max(5, best.p + g)), w, best.mv)
}

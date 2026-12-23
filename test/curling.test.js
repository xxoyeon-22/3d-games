import test from 'node:test'
import assert from 'node:assert/strict'
import { replay, simulate, count, encode, decode, powerFor, Slide, R, SIDE, BACK, HOG, RULES } from '../curling/src/rules.js'
import { Room, Lobby, TURN_MS } from '../curling/src/match.js'
import { aiShot } from '../curling/src/ai.js'

const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647
const go = (aim, p, spin = 1, bits = '', stones = []) => simulate(stones, { ...decode(encode({ aim, p, spin }, bits)), c: 1 })
const S = (...l) => l.map(([c, x, y]) => ({ c, x, y, on: true }))

test('세기대로 멈추고, 회전 방향으로 휘고, 닦으면 멀리 덜 휘어 간다', (t) => {
  const a = go(0, powerFor(0)), b = go(0, powerFor(0), -1), w = go(0, powerFor(2.5), 1, '1'.repeat(40)), d = go(0, powerFor(2.5))
  t.diagnostic(`드로: x ${a.s[0].x.toFixed(2)} y ${a.s[0].y.toFixed(2)} ${(a.n / 240).toFixed(1)}초, 4초 닦으면 ${(d.s[0].y - w.s[0].y).toFixed(2)}m 더, 세게 던지면 휨 ${(() => { const q = new Slide([], { c: 1, aim: 0, p: 4000, spin: 1 }); while (q.s[0].y > 0) q.step(false); return q.s[0].x.toFixed(2) })()}`)
  assert.ok(a.s[0].x > 0.8 && a.s[0].x < 1.8); assert.ok(Math.abs(a.s[0].y) < 0.25)
  assert.ok(Math.abs(a.s[0].x + b.s[0].x) < 1e-9)
  assert.ok(w.s[0].y < d.s[0].y - 1 && w.s[0].x < d.s[0].x)
})
test('테이크아웃과 치우기', () => {
  const r = go(-250, 3400, 1, '', S([2, 0, 0])); assert.ok(!r.s[0].on); assert.ok(r.events.some((e) => e.type === 'hit'))
  assert.ok(!go(0, 0).s[0].on) // 호그라인 못 넘음
  assert.ok(!go(0, 4000).s[0].on) // 백라인 넘어감
  assert.ok(!go(2900, powerFor(0)).s[0].on) // 옆으로 나감
})
test('점수 계산', () => {
  assert.deepEqual(count(S([1, 0, 0.1], [2, 0, 1], [1, 0.5, 0], [1, 0, 1.8])), { c: 1, n: 2, idx: [0, 2] })
  assert.deepEqual(count(S([1, 0, 3])), { c: 0, n: 0, idx: [] })
  assert.equal(count(S([2, 0, 1.97])).n, 1)
})
test('기록 형식: 스위핑 왕복과 불법 거부', () => {
  const bits = '0001101110000'
  assert.equal(decode(encode({ aim: -120.4, p: 1500, spin: -1 }, bits)).sweep.replace(/0+$/, ''), bits.replace(/0+$/, ''))
  assert.equal(encode({ aim: -0.2, p: 1, spin: 1 }, '000'), '0,1,1')
  for (const m of ['x', 5, '0,100,0', '0,100,2', '4000,100,1', '0,4001,1', '0,1,1,', '0,1,1,xyz', '0,1,1,' + 'f'.repeat(61), '0,-1,1']) assert.equal(replay([m], 'quick'), null, String(m))
})
test('한 단계씩 나아가며 닦은 것과 기록을 재생한 것이 같다', () => {
  const rnd = rng(8), base = S([2, 0.1, 0.3], [1, -0.4, 2.5])
  for (let g = 0; g < 40; g++) {
    const shot = { aim: Math.round(rnd() * 1600 - 800), p: Math.round(1200 + rnd() * 2000), spin: rnd() < 0.5 ? 1 : -1 }, q = new Slide(base, { ...shot, c: 1 })
    let bits = ''
    while (!q.done) { if (q.slot === bits.length) bits += rnd() < 0.5 ? 1 : 0; q.step(bits[q.slot] === '1') }
    assert.deepEqual(simulate(base, { ...decode(encode(shot, bits)), c: 1 }).stones, q.stones)
  }
})
for (const rule of Object.keys(RULES)) test(`컴퓨터끼리 끝까지, 동점이면 승부 던지기: ${rule}`, (t) => {
  const rnd = rng(21), N = rule === 'quick' ? 14 : 3
  let first = 0, max = 0, len = 0, ends = 0, pts = 0, blank = 0, ms = 0, shots = 0, ties = 0
  for (let g = 0; g < N; g++) {
    const m = []; let s = replay(m, rule)
    while (!s.winner && !s.draw) {
      const p = s, t0 = performance.now(); m.push(aiShot(m, rule, rnd)); ms = Math.max(ms, performance.now() - t0)
      s = replay(m, rule); assert.ok(s, m.at(-1)); max = Math.max(max, s.dur); len += s.dur; shots++
      if (p.tie) { ties++; assert.deepEqual(s.score, p.score); assert.equal(s.turn, 3 - p.turn); if (s.winner) assert.ok(s.tie.d[s.winner] < s.tie.d[3 - s.winner]) } else if (s.scored) { assert.equal(s.scored.stones.length, RULES[rule].each * 2); if (s.scored.c) assert.equal(s.first, s.scored.c); else assert.equal(s.first, p.first) } else assert.equal(s.turn, 3 - p.turn)
      const on = (s.scored?.stones ?? s.stones).filter((o) => o.on)
      on.forEach((a, i) => { assert.ok(Math.abs(a.x) <= SIDE && a.y >= BACK - R - 0.01 && a.y <= HOG); for (const b of on.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 2 * R - 0.01) })
    }
    first += s.winner === 1; ends += s.ends.length; for (const e of s.ends) { pts += e.n; blank += !e.n }
  }
  t.diagnostic(`선공승 ${first}/${N}, 승부 던지기 ${ties}번, 샷 평균 ${(len / shots).toFixed(1)}초 최대 ${max.toFixed(1)}초, 엔드당 ${(pts / ends).toFixed(1)}점, 무득점 ${blank}/${ends}, 생각 최대 ${ms.toFixed(0)}ms`)
  assert.ok(max < 20)
})

function pair({ drop = () => false, rule = 'quick' } = {}) {
  let t = 1e6; const q = [], rooms = {}
  const mk = (id, host, extra = {}) => (rooms[id] = new Room({ id, name: id, host, rule, now: () => t, random: () => 0, onChange() {}, send: (m) => { if (!drop(m)) q.push(JSON.stringify(m)) }, ...extra }))
  const flush = () => { while (q.length) { const m = JSON.parse(q.shift()); for (const r of Object.values(rooms)) r.receive(m) } }
  const step = (s) => { for (let i = 0; i < s; i++) { t += 1000; for (const r of Object.values(rooms)) r.tick(); flush() } }
  const a = mk('a', true), b = mk('b', false); step(3)
  return { a, b, mk, flush, step, rooms }
}
const same = (a, b) => { assert.deepEqual(a.moves, b.moves); assert.deepEqual(a.result, b.result); assert.equal(a.g, b.g) }
const draw = (aim = 0) => encode({ aim, p: powerFor(0), spin: 1 })

test('온라인 한 판(30% 유실)과 재대국', () => {
  const r1 = rng(9), rnd = rng(3), { a, b, step } = pair({ drop: () => r1() < 0.3 }); step(15)
  while (!a.result || !b.result) {
    const p = a.myTurn ? a : b.myTurn ? b : null
    if (p) assert.ok(p.play(aiShot(p.moves, 'quick', rnd)))
    step(20)
  }
  same(a, b); a.rematch(); b.rematch(); step(20); assert.equal(b.g, 2); assert.equal(b.myColor, 1); same(a, b)
})
test('실시간 중계와 이상한 값 거부, 미끄러지는 동안은 시간패 없음', () => {
  const got = [], { a, b, flush, step } = pair(); b.onLive = (...v) => got.push(v)
  step(40); a.slide(draw(), '0110'); flush(); step(10); assert.equal(a.result, null); assert.equal(b.result, null)
  for (const m of [{ shot: 'x', bits: '' }, { shot: draw(), bits: '2' }, { shot: draw(), bits: 5 }]) b.receive({ t: 'live', from: 'a', g: 1, n: 0, ...m })
  assert.deepEqual(got, [[draw(), '0110']])
  assert.ok(a.play(draw())); flush(); step(3); same(a, b); assert.ok(b.myTurn)
})
test('시간 초과 패, 상대는 남은 장면을 본 뒤부터', () => {
  const { a, b, step, flush } = pair(); a.play(draw()); flush()
  assert.equal(b.left, TURN_MS); step(50); assert.equal(b.result, null); step(10)
  assert.deepEqual(a.result, { winner: 1, type: 'time' }); same(a, b)
})
test('기권·나가기·꽉 찬 방·로비', () => {
  const { a, b, mk, step, flush } = pair(); const c = mk('c', false); step(4)
  assert.ok(c.full); b.resign(); flush(); assert.equal(a.result.winner, 1); b.leave(); flush(); assert.ok(a.gone)
  let t = 0; const q = [], got = {}, L = {}
  for (const id of 'xy') { L[id] = new Lobby({ id, now: () => t, newRoom: () => 'room1', send: (r, m) => q.push([r, m]), onMatch: (i) => { got[id] = i } }); L[id].seek('full') }
  for (let i = 0; i < 9; i++) { t += 1000; Object.values(L).forEach((l) => l.tick()); while (q.length) { const [r, m] = q.shift(); Object.values(L).forEach((l) => l.receive(r, m)) } }
  assert.equal(got.x.expect, 'y'); assert.equal(got.y.rule, 'full')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import * as yut from '../yut/rules.js'
import * as yacht from '../yacht/rules.js'
import * as golf from '../golf/rules.js'
import * as tank from '../tank/rules.js'
import { Room } from '../shared/match.js'

const play = (g, rule, seed, max = 600) => { const m = []; let st = g.replay(m, rule, seed); while (!st.winner && !st.draw && m.length < max) { m.push(g.ai(m, rule, seed)); st = g.replay(m, rule, seed); assert.ok(st, `${rule} ${seed} ${m.at(-1)}`) } return { m, st } }
for (const [k, g, n] of [['yut', yut, 30], ['yacht', yacht, 6], ['golf', golf, 4], ['tank', tank, 8]]) for (const rule of ['quick', 'full']) test(`${k} ${rule}: 컴퓨터끼리 끝까지`, () => {
  const w = [0, 0, 0]; let len = 0, slow = 0
  for (let s = 0; s < n; s++) { const t = performance.now(), { m, st } = play(g, rule, 's' + s); assert.ok(st.winner || st.draw, '안 끝남'); w[st.winner]++; len += m.length; slow = Math.max(slow, (performance.now() - t) / m.length); assert.equal(g.replay([...m, m[0]], rule, 's' + s), null) }
  console.log(`# ${k} ${rule} 승패 ${w} 평균 ${Math.round(len / n)}수, 수당 ${slow.toFixed(0)}ms`)
})
test('윷: 지름길, 방, 나기, 빽도', () => {
  assert.deepEqual(yut.walk(0, 5), [1, 2, 3, 4, 5]); assert.deepEqual(yut.walk(5, 3), [21, 22, 23]); assert.deepEqual(yut.walk(4, 2), [5, 6])
  assert.deepEqual(yut.walk(23, 3), [28, 29, 30]); assert.deepEqual(yut.walk(22, 4), [23, 24, 25, 15]); assert.deepEqual(yut.walk(27, 2), [23, 28]); assert.deepEqual(yut.walk(10, 5), [26, 27, 23, 28, 29])
  assert.deepEqual(yut.walk(19, 1), [30]); assert.deepEqual(yut.walk(19, 3), [30, 99]); assert.deepEqual(yut.walk(1, -1, [0]), [30]); assert.deepEqual(yut.walk(23, -1, [10, 26, 27]), [27]); assert.equal(yut.walk(0, -1), null)
  assert.equal(yut.value([1, 0, 0, 0]), -1); assert.equal(yut.value([0, 1, 0, 0]), 1); assert.equal(yut.value([0, 0, 0, 0]), 5); assert.equal(yut.value([1, 1, 1, 1]), 4)
})
test('윷: 잡으면 한 번 더, 업으면 같이', () => {
  let hit = 0, carry = 0
  for (let s = 0; s < 30; s++) { const { m } = play(yut, 'full', 'c' + s); for (let i = 1; i <= m.length; i++) { const p = yut.replay(m.slice(0, i - 1), 'full', 'c' + s), q = yut.replay(m.slice(0, i), 'full', 'c' + s); if (q.last?.caught?.length) { hit++; if (!q.winner) { assert.equal(q.turn, p.turn); assert.equal(q.owed, 1) } } if (q.last?.group?.length > 1) carry++ } }
  assert.ok(hit > 10 && carry > 3)
})
test('요트: 점수표', () => {
  const p = yacht.points
  assert.equal(p([3, 3, 3, 3, 2], 7), 14); assert.equal(p([3, 3, 3, 2, 2], 8), 13); assert.equal(p([3, 3, 3, 2, 1], 8), 0); assert.equal(p([1, 2, 3, 4, 6], 9), 15); assert.equal(p([2, 3, 4, 5, 6], 10), 30); assert.equal(p([4, 4, 4, 4, 4], 11), 50); assert.equal(p([1, 2, 3, 5, 6], 9), 0)
  assert.equal(yacht.total({ 0: 3, 1: 6, 2: 9, 3: 12, 4: 15, 5: 18 }), 98)
  assert.equal(yacht.replay(['r3'], 'quick', 'a'), null); assert.equal(yacht.replay(['r0', 'r1', 'r1', 'r1'], 'quick', 'a'), null); assert.equal(yacht.replay(['s1'], 'quick', 'a'), null)
  const a = yacht.replay(['r0'], 'quick', 'a').dice, b = yacht.replay(['r0', 'r5'], 'quick', 'a').dice; assert.equal(a[0], b[0]); assert.equal(a[2], b[2])
})
test('골프: 여섯 홀 모두 컴퓨터가 넣을 수 있다', () => {
  golf.HOLES.forEach((h, i) => { let b = { x: h.start[0], y: h.start[1] }, n = 0, rule = golf.RULES['t' + i] = { holes: [i] }; let m = [], st
    // 홀 하나짜리 경기로 만들어 정확히 치는 컴퓨터를 붙인다
    const base = golf.replay([], 't' + i, 'x'); base.hole = i; base.balls = { 1: { ...b, n: 0, done: false }, 2: { ...b, n: 0, done: false } }
    st = base; while (!st.winner && !st.draw) { m.push(golf.ai(m, 't' + i, 'x', Math.random, 0)); st = golf.replay(m, 't' + i, 'x') }
    console.log(`# ${h.name} par ${h.par}: ${st.card[1]}, ${st.card[2]}타`); assert.ok(st.card[1][0] <= h.par + 1, h.name); delete golf.RULES['t' + i] })
})
test('탱크: 포탄이 지형을 파고 피해를 준다, 틀린 수는 거절', () => {
  const s = 'q', m = tank.ai([], 'quick', s, Math.random, 0), a = tank.replay([], 'quick', s), b = tank.replay([m], 'quick', s)
  assert.ok(b.tanks[2].hp < 100); assert.ok(b.h.some((y, i) => y < a.h[i])); assert.ok(b.h.every((y) => y >= 0.4))
  for (const bad of ['1,2,3', '9999,0,50,1.5,0', '9999,0,101,0,0', '9999,0,50,3,0', '9999,0,50,0,16', '100,0,50,0,0', '0,-9999,50,0,0']) assert.equal(tank.replay([bad], 'quick', s), null)
  const t = '-9999,0,5,2,0'; assert.equal(tank.replay([t, t, t], 'quick', s), null)
})
test('온라인: 메시지가 유실돼도 같은 판, 씨앗도 같다', () => {
  for (const [g, rule] of [[yut, 'quick'], [yacht, 'quick'], [tank, 'quick'], [golf, 'quick']]) {
    let t = 1000, q = []; const mk = (id, host, r) => new Room({ id, name: id, host, rule: host ? rule : 'full', game: g, now: () => t, random: r, onChange() {}, send: (m) => q.push([id, JSON.stringify(m)]) })
    let x = 7; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647, a = mk('a', true, rand), b = mk('b', false, rand)
    for (let i = 0; i < 4000 && !(a.result && b.result); i++) {
      t += 1000; for (const [f, m] of q.splice(0)) if (rand() > 0.3) (f === 'a' ? b : a).receive(JSON.parse(m))
      for (const r of [a, b]) { r.tick(); if (r.myTurn && r.left > 1000) r.play(g.ai(r.moves, r.rule, r.seed)) }
    }
    assert.equal(a.seed, b.seed); assert.ok(a.seed.length > 6); assert.deepEqual(a.moves, b.moves); assert.ok(a.result, 'no result'); assert.deepEqual(a.result, b.result); assert.notEqual(a.result.type, 'time')
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import * as yut from '../yut/rules.js'
import * as yacht from '../yacht/rules.js'
import * as golf from '../golf/rules.js'
import * as tank from '../tank/rules.js'
import { Table as Yut } from '../yut/table.js'
import { Table as Yacht } from '../yacht/table.js'
import { Room } from '../shared/match.js'

const play = (g, rule, seed, max = 600) => { const m = []; let st = g.replay(m, rule, seed); while (!st.winner && !st.draw && m.length < max) { m.push(g.ai(m, rule, seed)); st = g.replay(m, rule, seed); assert.ok(st, `${rule} ${seed} ${m.at(-1)}`) } return { m, st } }
for (const [k, g, n] of [['golf', golf, 4], ['tank', tank, 8]]) for (const rule of ['quick', 'full']) test(`${k} ${rule}: 컴퓨터끼리 끝까지`, () => {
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
/** 혼자 끝까지. each로 매 수를 본다 */
function solo(T, n, rule, each = () => {}) { const t = new T({ id: 'x', name: 'x', code: 'c', host: true, rule, size: n }), b = (t.rule = rule, t.begin(n)), m = []; let st = t.replay(b, m); while (st.phase !== 'end') { const p = st; m.push(t.roll(t.bot(st))); st = t.replay(b, m); assert.ok(st, m.at(-1)); each(p, st) } return { st, m } }
for (const [k, T, g, ns, c] of [['윷', Yut, yut, [2, 4], 25], ['요트', Yacht, yacht, [2, 3, 4], 2]]) for (const n of ns) test(`${k} ${n}명: 컴퓨터끼리 끝까지`, () => {
  const w = [0, 0, 0, 0]; let len = 0; for (let i = 0; i < c; i++) { const { st, m } = solo(T, n, i % 2 ? 'full' : 'quick'); len += m.length; g.ranks(st).forEach((r, q) => { if (r === 1) w[q]++ }); assert.equal(st.turn, -1) } console.log(`# ${k} ${n}명 1등 ${w.slice(0, n)}, 평균 ${Math.round(len / c)}수`)
})
test('윷: 잡으면 한 번 더, 업으면 같이, 팀은 말을 같이 쓴다', () => {
  let hit = 0, carry = 0; const used = new Set()
  for (let s = 0; s < 20; s++) solo(Yut, 4, 'full', (p, q) => { if (q.last.group) used.add(`${p.turn}:${q.last.who}`); if (q.last.caught?.length) { hit++; if (!q.winner) { assert.equal(q.turn, p.turn); assert.equal(q.owed, 1) } } if (q.last.group?.length > 1) carry++; if (q.turn !== p.turn && q.turn >= 0) assert.equal(q.turn, (p.turn + 1) % 4) })
  assert.ok(hit > 10 && carry > 3); assert.deepEqual([...used].sort(), ['0:1', '1:2', '2:1', '3:2'])
})
test('윷: 한 명이 나가면 컴퓨터가 대신, 한 편이 다 나가면 끝', () => {
  const b = { n: 4, rule: 'quick', first: 0 }; assert.equal(yut.replay(b, ['L0']).phase, 'play'); const st = yut.replay(b, ['L0', 'L2']); assert.equal(st.winner, 2); assert.deepEqual(yut.ranks(st), [2, 1, 2, 1]); assert.equal(yut.replay({ n: 2, rule: 'quick', first: 0 }, ['L1']).winner, 1); assert.equal(yut.replay({ n: 3, rule: 'quick', first: 0 }, []), null)
})
test('요트: 점수표', () => {
  const p = yacht.points
  assert.equal(p([3, 3, 3, 3, 2], 7), 14); assert.equal(p([3, 3, 3, 2, 2], 8), 13); assert.equal(p([3, 3, 3, 2, 1], 8), 0); assert.equal(p([1, 2, 3, 4, 6], 9), 15); assert.equal(p([2, 3, 4, 5, 6], 10), 30); assert.equal(p([4, 4, 4, 4, 4], 11), 50); assert.equal(p([1, 2, 3, 5, 6], 9), 0)
  assert.equal(yacht.total({ 0: 3, 1: 6, 2: 9, 3: 12, 4: 15, 5: 18 }), 98)
  const R = (...m) => yacht.replay({ n: 3, rule: 'quick', first: 0 }, m)
  for (const bad of [['r3:11111'], ['r0'], ['r0:11117'], ['s1'], ['r0:12345', 'r31:11111'], ['r0:12345', 'r1:11111', 'r1:11111', 'r1:11111']]) assert.equal(R(...bad), null)
  assert.deepEqual(R('r0:12345', 'r5:66666').dice, [1, 6, 3, 6, 6]); assert.equal(R('r0:12345', 's10').turn, 1); assert.equal(R('r0:12345', 's10').sheet[0][10], 30); assert.equal(R('L0').turn, 1); assert.equal(R('r0:12345', 's10', 'L2', 'r0:11111', 's0').turn, 0); assert.equal(R('L1', 'L2').phase, 'end')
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
  for (const [g, rule] of [[tank, 'quick'], [golf, 'quick']]) {
    let t = 1000, q = []; const mk = (id, host, r) => new Room({ id, name: id, host, rule: host ? rule : 'full', game: g, now: () => t, random: r, onChange() {}, send: (m) => q.push([id, JSON.stringify(m)]) })
    let x = 7; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647, a = mk('a', true, rand), b = mk('b', false, rand)
    for (let i = 0; i < 4000 && !(a.result && b.result); i++) {
      t += 1000; for (const [f, m] of q.splice(0)) if (rand() > 0.3) (f === 'a' ? b : a).receive(JSON.parse(m))
      for (const r of [a, b]) { r.tick(); if (r.myTurn && r.left > 1000) r.play(g.ai(r.moves, r.rule, r.seed)) }
    }
    assert.equal(a.seed, b.seed); assert.ok(a.seed.length > 6); assert.deepEqual(a.moves, b.moves); assert.ok(a.result, 'no result'); assert.deepEqual(a.result, b.result); assert.notEqual(a.result.type, 'time')
  }
})
test('온라인 네 명: 유실, 방장 교체, 중간에 나감에도 같은 결과', () => {
  for (const [T, size, people] of [[Yut, 4, 4], [Yut, 4, 3], [Yut, 2, 2], [Yacht, 4, 4], [Yacht, 4, 2]]) for (const event of ['', 'sleep', 'leave']) {
    let t = 1e6, x = 11 + people, q = []; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647, P = {}, off = new Set(), ids = [...'abcd'].slice(0, people), where = `${T.name} ${size}/${people} ${event}`
    for (const id of ids) P[id] = new T({ id, name: id, code: 'r', host: id === 'a', rule: 'quick', kind: 'quick', size, now: () => t, random: rand, send: (m) => q.push([id, JSON.stringify(m)]) })
    let k = 0, up; for (; k < 9000; k++) {
      t += 500; for (const [f, m] of q.splice(0)) for (const id of ids) if (id !== f && !off.has(id) && rand() > 0.25) P[id].receive(JSON.parse(m))
      if (k === 110 && event) { if (event === 'leave') P.a.leave(); off.add('a') } if (k === 180 && event === 'sleep') off.delete('a')
      up = ids.filter((id) => !off.has(id)); for (const id of up) { const r = P[id], st = (r.tick(), r.state); if (st?.turn >= 0 && st.turn === r.seat && !r.pending && rand() < 0.5) r.play(r.bot(st)) }
      if (k > 200 && up.every((id) => P[id].state?.phase === 'end')) break
    }
    const s = up.map((id) => JSON.stringify(P[id].state)); assert.ok(k < 9000, '안 끝남 ' + where); assert.ok(s.every((v) => v === s[0]), where); assert.equal(up.filter((id) => P[id].host).length, 1, where); assert.equal(P.b.seats.length, T === Yut ? size : people, where)
  }
})
test('윷: 팀 섞기로 모든 짝이 나온다', () => {
  const t = new Yut({ id: 'a', name: 'a', code: 'r', host: true, rule: 'quick' }); t.addBot(); t.addBot(); t.addBot(); const mate = new Set(); for (let i = 0; i < 3; i++) { mate.add(t.players[2].name); t.mix() } assert.equal(mate.size, 3)
})

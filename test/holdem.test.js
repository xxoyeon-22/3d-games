import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../holdem/rules.js'
import { Dealer } from '../holdem/deal.js'
import { EXAMPLES } from '../holdem/guide.js'
import { Room } from '../shared/match.js'
const C = (t) => t.split(' ').map((q) => '23456789TJQKA'.indexOf(q[0]) + 13 * 'shdc'.indexOf(q[1])), p = (t) => R.power(C(t))
test('족보 순서와 동점', () => {
  const list = ['As Kh 9d 5c 3s 2h 7d', 'As Ah 9d 5c 3s 2h 7d', 'As Ah 9d 9c 3s 2h 7d', 'As Ah Ad 9c 3s 2h 7d', 'As 2h 3d 4c 5s 9h Jd', '6s 2h 3d 4c 5s 9h Jd', 'As Js 9s 5s 3s 2h 7d', '3s 3h 3d 2c 2s 9h 7d', 'As Ah Ad 9c 9s 2h 7d', '2s 2h 2d 2c 3s 9h 7d', 'As 2s 3s 4s 5s 9h 7d', 'Ts Js Qs Ks As 9h 7d']
  for (let i = 1; i < list.length; i++) assert.ok(p(list[i]) > p(list[i - 1]), list[i])
  assert.equal(p('As Ah Kd Qc Js 2h 3d'), p('Ad Ac Kh Qs Jh 4h 5d')); assert.ok(p('As Ah Ks Kh Qs Qh 2d') === p('As Ah Ks Kh Qs 3h 2d')); assert.ok(p('As Ah Ad Ks Kh Kd 2d') > p('Ks Kh Kd As Ah 3d 2d'))
  assert.deepEqual(R.best(C('Ts Js Qs Ks As 9h 7d')).sort(), C('Ts Js Qs Ks As').sort())
})
function game(rule, seed, pick) {
  const d = { 1: new Dealer(), 2: new Dealer() }, m = []; let st = R.replay(m, rule, seed), hands = 0, shows = 0, len = 0
  while (!st.winner && !st.draw) {
    const c = st.turn; if (st.phase === 'Q') d[c].take(st, c, d[3 - c].deck)
    const mv = st.phase === 'bet' ? pick(m, st, d[c].hole(st, c)) : d[c].auto(st, c); assert.ok(mv, st.phase)
    assert.ok(d[3 - c].honest(st, mv, 3 - c), 'honest ' + mv[0])
    const nx = R.replay([...m, mv], rule, seed); assert.ok(nx, `${st.phase} ${mv}`); m.push(mv)
    const q = nx.past ?? nx, sum = q.stack[1] + q.stack[2] + (q.out ? 0 : q.pot + q.bet[1] + q.bet[2]); assert.equal(sum, 2 * R.RULES[rule].chips); assert.ok(q.stack[1] >= 0 && q.stack[2] >= 0 && Number.isInteger(q.stack[1] * 2))
    if (mv[0] === 'S' && nx.past) { shows++; assert.equal(new Set([...q.show[1], ...q.show[2], ...q.board]).size, 9) }
    if (nx.hand !== st.hand) hands++
    st = nx
  }
  return { st, hands, shows, bytes: JSON.stringify(m).length, len: m.length }
}
for (const rule of ['quick', 'full']) test(`홀덤 ${rule}: 끝까지, 칩 총합 유지`, () => {
  const w = [0, 0, 0]; let b = 0, h = 0, s = 0; const N = 8
  for (let i = 0; i < N; i++) { const g = game(rule, 'h' + i, (m, st, hole) => R.ai(m, rule, 'h' + i, hole)); w[g.st.winner]++; b = Math.max(b, g.bytes); h += g.hands; s += g.shows }
  console.log(`# ${rule} 승패 ${w}, 판 ${h / N}, 쇼다운 ${s / N}, 최대 ${b}바이트`); assert.ok(b < 16500)
})
test('아무렇게나 걸어도 규칙이 깨지지 않는다', () => {
  for (let i = 0; i < 14; i++) game(i % 2 ? 'quick' : 'full', 'z' + i, (m, st) => { const L = R.limits(st), g = Math.random(); if (L.can && g < 0.4) return 'r' + (g < 0.08 ? L.max : L.min + Math.floor(Math.random() * Math.min(80, L.max - L.min + 1))); return L.call && g > 0.88 ? 'f' : 'c' })
})
test('속임수는 들킨다: 바닥 카드 바꾸기, 손패 바꾸기, 더미 바꿔치기', () => {
  const d = { 1: new Dealer(), 2: new Dealer() }, m = []; let st = R.replay(m, 'quick', 'c'); const go = (mv) => { m.push(mv); st = R.replay(m, 'quick', 'c'); assert.ok(st) }
  go(d[1].auto(st, 1)); assert.ok(d[2].take(st, 2, d[1].deck)); assert.equal(d[2].take(st, 2, d[1].deck), false)
  go(d[2].auto(st, 2)); go(d[1].auto(st, 1)); assert.equal(d[1].hole(st, 1).length, 2); assert.equal(d[2].hole(st, 2).length, 2)
  go('c'); go('c'); go(d[2].auto(st, 2)); const real = d[1].auto(st, 1).slice(1).split('.').map(Number), used = [...real, ...d[1].hole(st, 1), ...d[2].hole(st, 2)]; const fake = [0, 1, 2, 3, 4, 5, 6, 7].find((c) => !used.includes(c))
  go('B' + [fake, real[1], real[2]].join('.')); go('r20'); go('f'); const k = d[1].auto(st, 1); assert.equal(d[2].honest(st, k, 2), false)
  assert.equal(d[1].honest({ ...st, btn: 1 }, `S${fake}.${real[0]}:${d[2].h.b}`, 1), false)
})
test('온라인: 유실돼도 같은 결과, 패는 메시지에 드러나지 않는다', () => {
  let t = 1000, q = [], x = 11; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647, D = { a: new Dealer(), b: new Dealer() }, room = {}, deck = {}
  for (const id of ['a', 'b']) room[id] = new Room({ id, name: id, host: id === 'a', rule: 'quick', game: R, now: () => t, random: rand, onChange() {}, extra: () => D[id].deck, onExtra: (v) => { deck[id] = v }, send: (m) => q.push([id, JSON.stringify(m)]) })
  for (let i = 0; i < 9000 && !(room.a.result && room.b.result); i++) {
    t += 700; for (const [f, m] of q.splice(0)) if (rand() > 0.25) { assert.ok(m.length < 20000); room[f === 'a' ? 'b' : 'a'].receive(JSON.parse(m)) }
    for (const id of ['a', 'b']) { const r = room[id]; r.tick(); if (!r.myTurn || r.left < 1000) continue; const st = r.at(), c = r.myColor; if (st.phase === 'bet') r.play(R.ai(r.moves, r.rule, r.seed, D[id].hole(st, c))); else { if (st.phase === 'Q') D[id].take(st, c, deck[id]); const m = D[id].auto(st, c); if (m) r.play(m) } }
  }
  assert.ok(room.a.result); assert.deepEqual(room.a.result, room.b.result); assert.deepEqual(room.a.moves, room.b.moves); assert.notEqual(room.a.result.type, 'time')
})
test('족보 설명의 예시 카드가 실제 판정과 같다', () => {
  assert.equal(EXAMPLES.length, R.HANDS.length)
  EXAMPLES.forEach(([c], k) => assert.equal(R.nameOf(C(c.replaceAll('*', '').replaceAll('10', 'T'))), R.HANDS[k]))
})

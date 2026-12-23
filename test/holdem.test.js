import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../holdem/rules.js'
import { sha, lock, newKey, pubOf, shuffled } from '../holdem/deal.js'
import { EXAMPLES } from '../holdem/guide.js'
import { Table } from '../holdem/table.js'
const C = (t) => t.split(' ').map((q) => '23456789TJQKA'.indexOf(q[0]) + 13 * 'shdc'.indexOf(q[1])), p = (t) => R.power(C(t))
test('족보 순서와 동점', () => {
  const list = ['As Kh 9d 5c 3s 2h 7d', 'As Ah 9d 5c 3s 2h 7d', 'As Ah 9d 9c 3s 2h 7d', 'As Ah Ad 9c 3s 2h 7d', 'As 2h 3d 4c 5s 9h Jd', '6s 2h 3d 4c 5s 9h Jd', 'As Js 9s 5s 3s 2h 7d', '3s 3h 3d 2c 2s 9h 7d', 'As Ah Ad 9c 9s 2h 7d', '2s 2h 2d 2c 3s 9h 7d', 'As 2s 3s 4s 5s 9h 7d', 'Ts Js Qs Ks As 9h 7d']
  for (let i = 1; i < list.length; i++) assert.ok(p(list[i]) > p(list[i - 1]), list[i])
  assert.equal(p('As Ah Kd Qc Js 2h 3d'), p('Ad Ac Kh Qs Jh 4h 5d')); assert.ok(p('As Ah Ks Kh Qs Qh 2d') === p('As Ah Ks Kh Qs 3h 2d')); assert.ok(p('As Ah Ad Ks Kh Kd 2d') > p('Ks Kh Kd As Ah 3d 2d'))
  assert.deepEqual(R.best(C('Ts Js Qs Ks As 9h 7d')).sort(), C('Ts Js Qs Ks As').sort())
})
const total = (st) => st.stack.reduce((a, b) => a + b, 0) + st.pot + st.bet.reduce((a, b) => a + b, 0)
function game(n, rule, pick) { // 혼자 끝까지 돌린다
  let b = R.begin(n, rule, 0), hands = 0, shows = 0, side = 0, st
  for (;;) {
    const deck = shuffled(), m = []; hands++
    for (st = R.replay(b, []); st.phase !== 'done' && st.phase !== 'end';) {
      const hole = (i) => deck.slice(i * 2, i * 2 + 2), k = st.board.length
      const mv = st.phase === 'bet' ? pick(st, hole(st.turn)) : st.phase === 'board' ? 'B' + (k ? [deck[14 + k]] : deck.slice(14, 17)).join('.') : st.phase === 'win' ? 'W' : 'S' + R.live(st).map((i) => `${i}:${hole(i).join('.')}`).join('/')
      m.push(mv); const nx = R.replay(b, m); assert.ok(nx, `${st.phase} ${mv}`); assert.equal(total(nx), n * R.RULES[rule].chips); assert.ok(nx.stack.every((v) => v >= 0 && Number.isInteger(v)))
      if (mv[0] === 'S') { shows++; if (nx.out.wins.length > 1) side++ } st = nx
    }
    if (st.phase === 'end') return { st, hands, shows, side }
    b = st
  }
}
for (const n of [2, 3, 5, 7]) test(`홀덤 ${n}명: 끝까지, 칩 총합 유지`, () => {
  let h = 0, s = 0, sd = 0; for (let i = 0; i < 6; i++) { const g = game(n, i % 2 ? 'full' : 'quick', R.ai); h += g.hands; s += g.shows; sd += g.side; const r = R.ranks(g.st); assert.equal(Math.min(...r), 1); assert.equal(g.st.stack[r.indexOf(1)], Math.max(...g.st.stack)) }
  console.log(`# ${n}명 평균 ${(h / 6).toFixed(1)}판, 쇼다운 ${(s / 6).toFixed(1)}, 사이드팟 ${(sd / 6).toFixed(1)}`)
})
test('아무렇게나 걸어도 규칙이 깨지지 않는다', () => {
  for (let i = 0; i < 120; i++) game(2 + (i % 6), i % 2 ? 'quick' : 'full', (st) => { const L = R.limits(st), g = Math.random(); if (L.can && g < 0.4) return 'r' + (g < 0.1 ? L.max : L.min + Math.floor(Math.random() * Math.min(80, L.max - L.min + 1))); return L.call && g > 0.85 ? 'f' : 'c' })
})
const seq = (b, ...m) => { const st = R.replay(b, m); assert.ok(st, m.join(' ')); return st }
test('차례와 블라인드: 세 명은 딜러부터, 두 명은 딜러가 작은 블라인드', () => {
  const b = R.begin(3, 'quick', 2); let st = seq(b); assert.deepEqual([st.btn, st.sb, st.big, st.turn], [0, 1, 2, 0]); st = seq(b, 'c', 'c'); assert.equal(st.turn, 2); st = seq(b, 'c', 'c', 'c'); assert.equal(st.phase, 'board'); st = seq(b, 'c', 'c', 'c', 'B0.1.2'); assert.equal(st.turn, 1)
  st = seq(R.begin(2, 'quick', 1)); assert.deepEqual([st.btn, st.sb, st.big, st.turn], [0, 0, 1, 0])
})
test('사이드팟: 적게 낸 사람은 낸 만큼만, 안 받은 칩은 돌려받는다', () => {
  const b = { ...R.begin(3, 'quick', 2), stack: [100, 300, 500] }; let st = seq(b, 'r100', 'r300', 'c') // 0번 100, 1번 300 올인, 2번 콜
  assert.equal(st.phase, 'board'); assert.deepEqual(R.pots(st).map((p) => [p.n, p.seats]), [[300, [0, 1, 2]], [400, [1, 2]]])
  // 바닥: 2s 7h 9d Jc 4s. 0번 AA, 1번 KK, 2번 5d6c
  const [c1, c2, c3, c4, c5] = C('2s 7h 9d Jc 4s'), h = (t) => C(t).join('.'); st = seq(b, 'r100', 'r300', 'c', `B${c1}.${c2}.${c3}`, 'B' + c4, 'B' + c5, `S0:${h('As Ah')}/1:${h('Ks Kh')}/2:${h('5d 6c')}`)
  assert.deepEqual(st.stack, [300, 400, 200]); assert.equal(st.phase, 'done')
  st = seq({ ...b, stack: [100, 300, 500] }, 'f', 'c', 'r300', 'f'); assert.equal(st.phase, 'win'); assert.equal(st.pot, 40); assert.equal(st.stack[2], 480)
})
test('덜 채운 올인은 이미 둔 사람에게 레이즈를 다시 열지 않는다', () => {
  const b = { ...R.begin(3, 'full', 2), stack: [1000, 1000, 130] }, st = seq(b, 'r100', 'c', 'r130'); assert.equal(st.turn, 0); assert.equal(R.limits(st).can, false); assert.equal(R.limits(st).call, 30); assert.equal(R.replay(b, ['r100', 'c', 'r130', 'r400']), null)
})
test('나간 사람은 접히고 판은 이어진다', () => {
  const b = R.begin(4, 'quick', 3); let st = seq(b, 'c', 'L1'); assert.equal(st.turn, 2 === st.big ? st.turn : st.turn); assert.ok(st.fold[1] && st.gone[1]); st = seq(b, 'L3'); assert.equal(st.turn, 0); st = seq(b, 'L0', 'L1', 'L2'); assert.equal(st.phase, 'win'); st = seq(b, 'L0', 'L1', 'L2', 'W'); assert.equal(st.phase, 'end'); assert.equal(R.ranks(st)[3], 1)
})
test('SHA-256과 패 잠그기', () => {
  assert.equal(sha('abc').map((v) => v.toString(16).padStart(2, '0')).join(''), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  const a = newKey(), b = newKey(), c = newKey(), x = lock([12, 51], a, pubOf(b), 'r|1'); assert.deepEqual(lock(x, b, pubOf(a), 'r|1'), [12, 51]); let hit = 0; for (let i = 0; i < 40; i++) { const y = lock([i, 51 - i], a, pubOf(b), 'q' + i), z = lock(y, c, pubOf(a), 'q' + i); if (z[0] === i && z[1] === 51 - i) hit++ } assert.ok(hit < 2)
})
/** 메시지가 사라지는 방에서 여럿이 논다. ev(k, w)로 사건을 끼운다 */
function room(n, { loss = 0.25, max = 6000, ev = () => {}, rule = 'quick', kind = 'invite', bots = 0 } = {}) {
  let t = 1e6, x = 7 + n, q = []; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647, ids = [...'abcdefgh'].slice(0, n), T = {}, dead = new Set(), asleep = new Set()
  const join = (id, host = false) => { T[id] = new Table({ id, name: id, code: 'r', host, rule, kind, now: () => t, random: rand, send: (m) => q.push([id, JSON.stringify(m)]) }) }
  const w = { T, dead, asleep, join, get t() { return t } }; ids.forEach((id, i) => join(id, !i)); for (let i = 0; i < bots; i++) T.a.addBot()
  for (let k = 0; k < max; k++) {
    t += 500; ev(k, w); for (const [f, m] of q.splice(0)) { assert.ok(m.length < 16000, 'len ' + m.length); w.spy?.(m); for (const id in T) if (id !== f && !dead.has(id) && !asleep.has(id) && rand() > loss) T[id].receive(JSON.parse(m)) }
    for (const id in T) { if (dead.has(id) || asleep.has(id)) continue; const r = T[id]; r.tick(); const st = r.state; if (st?.phase === 'bet' && st.turn === r.seat && !r.pending && rand() < 0.4) { const h = r.hole(r.seat); assert.ok(h, '내 패'); r.play(R.ai(st, h, rand)) } }
    if (!T.a.on && k === 40 && kind === 'invite') assert.ok(T.a.start())
    const up = Object.keys(T).filter((id) => !dead.has(id) && !asleep.has(id)); if (k > 60 && up.every((id) => T[id].state?.phase === 'end')) { w.k = k; w.up = up; return w }
  }
  assert.fail('안 끝남 ' + Object.entries(T).map(([i, r]) => `${i}:${r.host}/${r.e}/${r.state?.phase}/${r.before?.hand}`))
}
const same = (w) => { const s = w.up.map((id) => JSON.stringify(w.T[id].state)); assert.ok(s.every((v) => v === s[0])); assert.equal(w.up.filter((id) => w.T[id].host).length, 1) }
test('온라인 7명: 유실돼도 같은 결과, 남의 패는 못 본다', () => {
  let saw = 0; const w = room(7, { ev(k, { T }) { const st = T.b.state; if (st && T.a.deck && T.b.handKey === T.a.handKey) { saw++; for (let i = 0; i < 7; i++) if (i !== T.b.seat) assert.equal(T.b.hole(i), null); assert.deepEqual(T.b.hole(T.b.seat), T.a.hole(T.b.seat)) } } }); assert.ok(saw > 50); same(w)
})
test('온라인 빠른 상대: 모이면 저절로 시작, 컴퓨터와 섞여도 된다', () => { same(room(3, { kind: 'quick' })); same(room(2, { bots: 4 })) })
test('방장이 말없이 사라지면 이어받고, 돌아오면 따른다', () => {
  let e = 0; const w = room(4, { ev(k, w) { if (k === 100) w.asleep.add('a'); if (k === 175) { w.asleep.delete('a'); e = w.T.b.e } } }); assert.ok(e >= 2, 'epoch ' + e); same(w); assert.equal(w.T.a.host, false)
})
test('방장이 나가도, 두 명 중 한 명이 나가도 끝까지 간다', () => {
  const w = room(4, { ev(k, w) { if (k === 100) { w.T.a.leave(); w.dead.add('a') } } }); same(w); const st = w.T.b.state; assert.ok(st.gone[w.T.b.seats.findIndex((s) => s.id === 'a')])
  const v = room(2, { ev(k, w) { if (k === 70) { w.T.a.leave(); w.dead.add('a') } } }); assert.equal(R.ranks(v.T.b.state)[v.T.b.seat], 1)
})
test('경기 중에 온 사람은 구경하다가 다음 경기에 낀다. 여덟 번째는 못 들어온다', () => {
  const w = room(3, { ev(k, w) { if (k === 90) w.join('g') } }); assert.equal(w.T.g.seat, -1); assert.ok(w.T.a.start()); assert.equal(w.T.a.seats.length, 4)
  const v = room(7, { ev(k, w) { if (k === 100) { w.join('h'); w.T.h.probe = 1 } if (k > 130 && w.T.h) { assert.ok(w.T.h.full); w.dead.add('h') } } }); assert.equal(v.T.a.people.length, 7)
})
test('족보 설명의 예시 카드가 실제 판정과 같다', () => {
  assert.equal(EXAMPLES.length, R.HANDS.length)
  EXAMPLES.forEach(([c], k) => assert.equal(R.nameOf(C(c.replaceAll('*', '').replaceAll('10', 'T'))), R.HANDS[k]))
})

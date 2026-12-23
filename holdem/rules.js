// 2~7인 노리밋 홀덤. 판 하나는 deal()로 만든 시작 상태와 수 목록이고, 누구나 step으로 되짚어 같은 장면을 본다.
export const MAX = 7
export const RULES = {
  quick: { name: '빠른 경기', desc: '칩 500개, 최대 12판. 블라인드가 3판마다 두 배.', chips: 500, hands: 12, every: 3 },
  full: { name: '제대로', desc: '칩 1000개, 최대 30판. 블라인드가 6판마다 두 배.', chips: 1000, hands: 30, every: 6 },
}
export const HANDS = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시']
/** 카드 0~51: 숫자는 %13 (0이 2, 12가 A), 무늬는 /13. 다섯~일곱 장의 세기 */
export function power(cards) {
  const n = new Array(13).fill(0), suit = [0, 0, 0, 0]; let all = 0; const bits = [0, 0, 0, 0]
  for (const c of cards) { const r = c % 13, q = (c / 13) | 0; n[r]++; suit[q]++; all |= 1 << r; bits[q] |= 1 << r }
  const run = (b) => { for (let t = 12; t >= 4; t--) if (((b >> (t - 4)) & 31) === 31) return t; return (b & 0x100f) === 0x100f ? 3 : -1 }
  const make = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] ?? 0); return v }
  const top = (b, k) => { const o = []; for (let r = 12; r >= 0 && o.length < k; r--) if ((b >> r) & 1) o.push(r); return o }
  const f = suit.findIndex((k) => k >= 5)
  if (f >= 0) { const t = run(bits[f]); if (t >= 0) return make(8, [t]) }
  const by = (k) => { const o = []; for (let r = 12; r >= 0; r--) if (n[r] >= k) o.push(r); return o }, rest = (not, k) => top(all & ~not.reduce((a, r) => a | (1 << r), 0), k), q4 = by(4), t3 = by(3), p2 = by(2)
  if (q4.length) return make(7, [q4[0], ...rest([q4[0]], 1)])
  if (t3.length) { const p = p2.find((r) => r !== t3[0]); if (p !== undefined) return make(6, [t3[0], p]) }
  if (f >= 0) return make(5, top(bits[f], 5))
  const t = run(all); if (t >= 0) return make(4, [t])
  if (t3.length) return make(3, [t3[0], ...rest([t3[0]], 2)])
  if (p2.length > 1) return make(2, [p2[0], p2[1], ...rest(p2.slice(0, 2), 1)])
  if (p2.length) return make(1, [p2[0], ...rest([p2[0]], 3)])
  return make(0, top(all, 5))
}
export const nameOf = (cards) => HANDS[Math.floor(power(cards) / 13 ** 5)]
/** 일곱 장 중 실제로 쓰인 다섯 장 */
export function best(cards) { const v = power(cards), n = cards.length; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const five = cards.filter((_, k) => k !== i && k !== j); if (power(five) === v) return five } return cards }

export const blind = (rule, hand) => 20 * 2 ** Math.floor((hand - 1) / RULES[rule].every)
const all = (n, v) => new Array(n).fill(v), put = (a, i, v) => a.map((q, k) => (k === i ? v : q)), sum = (a) => a.reduce((x, y) => x + y, 0)
const after = (n, from, ok) => { for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (ok(i)) return i } return -1 }
/** 아직 판에 남은 자리 */
export const live = (st) => st.in.map((v, i) => i).filter((i) => st.in[i] && !st.fold[i])
/** 경기에 남은 자리 */
export const alive = (st) => st.stack.map((v, i) => i).filter((i) => st.stack[i] > 0 && !st.gone[i])
export const begin = (n, rule, btn = 0) => ({ rule, n, hand: 0, btn, stack: all(n, RULES[rule].chips), gone: all(n, false), bust: all(n, 0) })

/** 새 판. 두 명이면 딜러가 작은 블라인드 */
export function deal(p) {
  const { rule, n } = p, seat = alive(p), ok = (i) => seat.includes(i), hand = p.hand + 1, btn = after(n, p.btn, ok), sb = seat.length === 2 ? btn : after(n, btn, ok), b = after(n, sb, ok), bb = blind(rule, hand)
  const bet = all(n, 0); bet[sb] = Math.min(bb / 2, p.stack[sb]); bet[b] = Math.min(bb, p.stack[b])
  return advance({ rule, n, hand, btn, btn0: p.btn, stack0: p.stack, stack: p.stack.map((v, i) => v - bet[i]), gone: p.gone, bust: p.bust, in: all(n, 0).map((_, i) => ok(i)), fold: all(n, false), bet, put: [...bet], cur: bb, raise: bb, bb, sb, big: b, acted: all(n, false), said: all(n, ''), board: [], pot: 0, phase: 'bet', turn: -1, show: {}, out: null, dur: 1.1 + seat.length * 0.16 }, b)
}
/** 판을 무르고 같은 번호로 다시 나눌 때의 직전 상태 */
export const undo = (base, now) => ({ rule: base.rule, n: base.n, hand: base.hand - 1, btn: base.btn0, stack: base.stack0.map((v, i) => (now.gone[i] ? 0 : v)), gone: now.gone, bust: base.bust.map((v, i) => v || (now.gone[i] ? base.hand : 0)) })

function collect(st) { // 아무도 안 받은 칩은 돌려주고 나머지를 팟으로
  const top = Math.max(...st.bet), i = st.bet.indexOf(top), more = top - Math.max(0, ...st.bet.filter((_, k) => k !== i)), back = st.gone[i] ? 0 : more
  const bet = put(st.bet, i, top - back)
  return { ...st, stack: put(st.stack, i, st.stack[i] + back), put: put(st.put, i, st.put[i] - back), pot: st.pot + sum(bet), bet: all(st.n, 0), cur: 0, raise: st.bb, acted: all(st.n, false), turn: -1 }
}
function advance(st, from) {
  const L = live(st)
  if (L.length < 2) return { ...collect(st), phase: 'win' }
  const can = L.filter((i) => st.stack[i] > 0), alone = can.length === 1 && st.bet[can[0]] >= Math.max(...st.bet.filter((_, k) => k !== can[0]))
  const turn = alone ? -1 : after(st.n, from, (i) => can.includes(i) && (!st.acted[i] || st.bet[i] < st.cur))
  return turn >= 0 ? { ...st, phase: 'bet', turn } : { ...collect(st), phase: st.board.length < 5 ? 'board' : 'show' }
}
/** 지금 차례인 사람이 걸 수 있는 범위. 덜 채운 올인은 이미 둔 사람에게 다시 올릴 권리를 주지 않는다 */
export function limits(st) {
  const i = st.turn, have = st.stack[i], mine = st.bet[i], rich = Math.max(...live(st).filter((k) => k !== i).map((k) => st.bet[k] + st.stack[k])), max = Math.min(mine + have, rich)
  return { call: Math.min(have, Math.max(0, st.cur - mine)), max, min: Math.min(max, st.cur + st.raise), can: !st.acted[i] && max > st.cur }
}
/** 메인 팟과 사이드 팟: 낸 만큼만 딸 수 있다 */
export function pots(st) {
  const L = live(st), lv = [...new Set(L.map((i) => st.put[i]))].sort((a, b) => a - b); let from = 0
  return lv.map((v, k) => { const to = k === lv.length - 1 ? Infinity : v, n = sum(st.put.map((p) => Math.min(p, to) - Math.min(p, from))); from = v; return { n, seats: L.filter((i) => st.put[i] >= v) } }).filter((p) => p.n > 0)
}
function finish(st, wins) {
  const gain = all(st.n, 0); for (const w of wins) w.seats.forEach((i, k) => { gain[i] += Math.floor(w.n / w.seats.length) + (k < w.n % w.seats.length ? 1 : 0) })
  const stack = st.stack.map((v, i) => (st.gone[i] ? 0 : v + gain[i])), bust = st.bust.map((v, i) => v || (st.in[i] && !stack[i] ? st.hand : 0)), s = { ...st, stack, bust, pot: 0, turn: -1, out: { wins, gain } }
  return { ...s, phase: ended(s) ? 'end' : 'done' }
}
const ended = (st) => alive(st).length < 2 || st.hand >= RULES[st.rule].hands
const cards = (t, n) => { const v = t.split('.'); return v.length === n && v.every((q) => /^\d{1,2}$/.test(q) && String(+q) === q && +q < 52) ? v.map(Number) : null }

/** 수: f 폴드, c 체크·콜, r<총액> 레이즈, B 바닥 카드, S 패 공개, W 모두 접어서 승리, L<자리> 나감. 틀리면 null */
export function step(prev, m) {
  if (typeof m !== 'string' || m.length > 120) return null
  const st = { ...prev, last: { m: m[0], who: prev.turn }, dur: 0.7 }, k = m[0], t = m.slice(1), i = prev.turn
  if (k === 'L') {
    if (!/^[0-6]$/.test(t) || +t >= st.n || st.gone[+t] || prev.phase === 'end') return null
    const q = +t, was = st.in[q] && !st.fold[q], s = { ...st, last: { m: 'L', who: q }, dur: 0.4, gone: put(st.gone, q, true), stack: put(st.stack, q, 0), bust: st.bust[q] ? st.bust : put(st.bust, q, st.hand) }
    if (prev.phase === 'done') return { ...s, phase: ended(s) ? 'end' : 'done' }
    if (!was) return s
    s.fold = put(st.fold, q, true); s.said = put(st.said, q, '나감')
    if (live(s).length < 2) return advance(s, q)
    return prev.phase === 'bet' && prev.turn === q ? advance(s, q) : s
  }
  if (prev.phase === 'board') {
    const n = prev.board.length ? 1 : 3, c = k === 'B' && cards(t, n); if (!c || new Set([...prev.board, ...c]).size !== prev.board.length + n) return null
    const s = advance({ ...st, board: [...prev.board, ...c], said: prev.said.map((v, q) => (prev.fold[q] ? v : '')) }, prev.btn)
    return { ...s, dur: (n === 3 ? 1.3 : 0.9) + (s.phase === 'bet' ? 0 : 0.6) }
  }
  if (prev.phase === 'win') return m === 'W' ? { ...finish(st, [{ n: prev.pot, seats: live(prev), name: '', best: [] }]), dur: 1.6 } : null
  if (prev.phase === 'show') {
    const show = {}, used = [...prev.board]; if (k !== 'S') return null
    for (const q of t.split('/')) { const [s, c] = q.split(':'), v = /^[0-6]$/.test(s) && c && cards(c, 2); if (!v || show[s]) return null; show[s] = v; used.push(...v) }
    const L = live(prev); if (new Set(used).size !== used.length || Object.keys(show).length !== L.length || !L.every((q) => show[q])) return null
    const p = {}; for (const q of L) p[q] = power([...show[q], ...prev.board])
    const order = (a, b) => ((a - prev.btn - 1 + prev.n) % prev.n) - ((b - prev.btn - 1 + prev.n) % prev.n)
    const wins = pots(prev).map((w) => { const top = Math.max(...w.seats.map((q) => p[q])), seats = w.seats.filter((q) => p[q] === top).sort(order), seven = [...show[seats[0]], ...prev.board]; return { n: w.n, seats, name: nameOf(seven), best: best(seven), side: w.seats.length < 2 } })
    return { ...finish({ ...st, show }, wins), dur: 3.8 + 0.9 * (wins.length - 1) }
  }
  if (prev.phase !== 'bet') return null
  const L = limits(prev), acted = put(prev.acted, i, true), say = (q) => put(prev.said, i, q)
  if (m === 'f') return L.call ? { ...advance({ ...st, acted, said: say('폴드'), fold: put(prev.fold, i, true) }, i) } : null
  const pay = (v) => ({ stack: put(prev.stack, i, prev.stack[i] - v), bet: put(prev.bet, i, prev.bet[i] + v), put: put(prev.put, i, prev.put[i] + v) })
  if (m === 'c') return { ...advance({ ...st, ...pay(L.call), acted, said: say(!L.call ? '체크' : L.call === prev.stack[i] ? '올인' : '콜') }, i), dur: L.call ? 0.7 : 0.4 }
  const v = k === 'r' && /^[1-9]\d{0,5}$/.test(t) ? +t : 0
  if (!v || !L.can || v < L.min || v > L.max) return null
  const add = v - prev.bet[i], full = v - prev.cur >= prev.raise
  return { ...advance({ ...st, ...pay(add), cur: v, raise: Math.max(prev.raise, v - prev.cur), acted: full ? put(all(prev.n, false), i, true) : acted, said: say(add === prev.stack[i] ? '올인' : (prev.cur ? '레이즈 ' : '벳 ') + v) }, i) }
}
/** 방장이 보낸 시작 상태가 말이 되는지 */
export function sane(b) {
  const n = b?.n, nums = (a) => Array.isArray(a) && a.length === n && a.every((v) => Number.isInteger(v) && v >= 0 && v < 1e5), flags = (a) => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'boolean')
  if (!Number.isInteger(n) || n < 2 || n > MAX || !Object.hasOwn(RULES, b.rule) || !Number.isInteger(b.hand) || b.hand < 0 || b.hand > 99 || !Number.isInteger(b.btn) || b.btn < 0 || b.btn >= n) return false
  return nums(b.stack) && flags(b.gone) && nums(b.bust) && alive(b).length > 1
}
/** 직전 상태(before)와 수 목록으로 지금 판을 만든다 */
const memo = new Map()
export function replay(before, moves) {
  if (!sane(before) || !Array.isArray(moves) || moves.length > 300) return null
  const { rule, n, hand, btn, stack, gone, bust } = before, head = JSON.stringify([rule, n, hand, btn, stack, gone, bust]); let k = moves.length, st
  while (k && !(st = memo.get(head + moves.slice(0, k).join(' ')))) k--
  st ??= deal({ rule, n, hand, btn, stack, gone, bust })
  for (; k < moves.length; k++) { st = step(st, moves[k]); if (!st) return null; memo.set(head + moves.slice(0, k + 1).join(' '), st); if (memo.size > 600) memo.delete(memo.keys().next().value) }
  return st
}
/** 등수: 칩이 많은 순, 탈락했으면 늦게 떨어진 순. 같은 처지면 같은 등수 */
export function ranks(st) { const v = st.stack.map((s, i) => (st.gone[i] ? 0 : s) * 1000 + (s && !st.gone[i] ? 0 : st.bust[i])); return v.map((a) => 1 + v.filter((b) => b > a).length) }

/** 상대 k명의 패를 모를 때 이기는 몫 */
export function odds(hole, board, k = 1, n = 200, random = Math.random) {
  const left = []; for (let c = 0; c < 52; c++) if (!hole.includes(c) && !board.includes(c)) left.push(c)
  const need = 5 - board.length + 2 * k; let w = 0
  for (let q = 0; q < n; q++) {
    for (let i = 0; i < need; i++) { const j = i + Math.floor(random() * (left.length - i)); [left[i], left[j]] = [left[j], left[i]] }
    const b = [...board, ...left.slice(2 * k, need)], a = power([...hole, ...b]); let tie = 1
    for (let i = 0; i < k && tie; i++) { const z = power([left[2 * i], left[2 * i + 1], ...b]); if (z > a) tie = 0; else if (z === a) tie++ }
    if (tie) w += 1 / tie
  }
  return w / n
}
/** 자기 패만 보고 두는 컴퓨터 */
export function ai(st, hole, random = Math.random) {
  const L = limits(st), k = live(st).length - 1, pot = st.pot + sum(st.bet), fair = 1 / (k + 1), big = L.call / Math.max(1, pot - L.call)
  const w = odds(hole, st.board, k, 200, random) - (L.call ? 0.02 + 0.07 * Math.min(1.5, big) * (st.board.length ? 1 : 0.6) : 0), need = L.call / (pot + L.call), g = random(), edge = (w - fair) / (1 - fair)
  const to = (q) => 'r' + Math.max(L.min, Math.min(L.max, Math.round((st.cur + (pot + L.call) * q) / 10) * 10)), raises = st.raise > st.bb * 3 ? 0.4 : 1
  if (L.can && (edge > 0.6 ? g < 0.75 : edge > 0.28 ? g < 0.45 * raises : !L.call && k < 3 && g < 0.12)) return to(edge > 0.6 ? 0.5 + random() * 0.6 : 0.35 + random() * 0.35)
  if (!L.call) return 'c'
  return w > need + 0.01 || (L.call <= st.bb / 2 && w > fair * 0.6) ? 'c' : 'f'
}

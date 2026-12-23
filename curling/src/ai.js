// 컴퓨터 상대와 첫 화면 시범 경기: 여러 가지로 던져 본 뒤 가장 나은 것을 고르고, 사람처럼 조금 빗나가게 한다
import { HOUSE, RULES, count, encode, powerFor, replay, simulate } from './rules.js'

function value(stones, c, left) {
  const now = count(stones)
  let v = now.c === c ? now.n * 3 : -now.n * 3
  for (const o of stones) if (o.on) {
    const d = Math.sqrt(o.x * o.x + o.y * o.y), s = d < HOUSE + 0.15 ? 1.6 - d * 0.6 : left > 4 && o.y > 0 && Math.abs(o.x) < 0.8 ? 0.35 : 0.05
    v += o.c === c ? s : -s
  }
  return v
}
export function aiShot(moves, rule, random = Math.random, wobble = 1) {
  const { stones, turn: c } = replay(moves, rule), left = RULES[rule].each * 2 - stones.length
  const rate = (shot) => value(simulate(stones, { ...shot, c, sweep: shot.sweep ?? '' }).s, c, left)
  const foes = stones.some((o) => o.on && o.c !== c)
  const powers = [left > 5 ? 3.2 : 1.2, 0.5, -0.2].map(powerFor).concat(foes ? [2100, 3000] : [])
  let best = null
  const test = (shot) => { const v = rate(shot) + random() * 0.05; if (!best || v > best.v) best = { v, shot } }
  for (const spin of [-1, 1]) for (const p of powers) for (let x = -2100; x <= 2100; x += 300) test({ aim: x, p, spin })
  for (const step of [150, 70]) { const { shot } = best; for (const da of [-step, step]) test({ ...shot, aim: shot.aim + da }) }
  const g = () => (random() + random() + random() - 1.5) / 1.5, { shot } = best
  const thrown = { aim: Math.max(-3000, Math.min(3000, shot.aim + g() * 190 * wobble)), p: Math.max(0, Math.min(4000, shot.p + g() * 95 * wobble)), spin: shot.spin }
  // 던진 뒤에는 닦아서 만회한다
  let pick = null
  for (const n of [0, 20, 45, 90]) { const sweep = '1'.repeat(n), v = rate({ ...thrown, sweep }); if (!pick || v > pick.v + 0.02) pick = { v, sweep } }
  return encode(thrown, pick.sweep)
}

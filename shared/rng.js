// 정수 연산만 쓰는 난수. 같은 씨앗과 순번이면 어느 기기에서나 같은 값
export function rnd(seed, ...n) {
  let h = 2166136261
  for (const c of `${seed}|${n.join(',')}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
/** 재생 결과를 기억해 두는 replay를 만든다. step은 불법이면 null을 돌려준다 */
export function makeReplay(RULES, first, step, max = 400) {
  const cache = new Map()
  return function replay(moves, rule, seed = '') {
    if (!Array.isArray(moves) || moves.length > max || !Object.hasOwn(RULES, rule)) return null
    const key = `${rule}|${seed}|${moves.join(' ')}`
    if (cache.has(key)) return cache.get(key)
    let out
    if (!moves.length) out = { turn: 1, winner: 0, draw: false, dur: 0, ...first(rule, seed) }
    else {
      const prev = replay(moves.slice(0, -1), rule, seed), m = moves.at(-1)
      if (!prev || prev.winner || prev.draw || typeof m !== 'string') return null
      out = step(prev, m, rule, seed, moves.length)
      if (out && moves.length === max && !out.winner) out.draw = true
    }
    cache.set(key, out)
    if (cache.size > 900) cache.delete(cache.keys().next().value)
    return out
  }
}

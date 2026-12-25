import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read, readdirSync as ls, existsSync } from 'node:fs'
const D = new URL('../hospital/', import.meta.url), P = new URL('../public/hospital/', import.meta.url), src = (f) => read(new URL(f, D), 'utf8'), story = src('story/nights.js') + src('story/days.js') + src('story/ends.js'), engine = ls(new URL('engine/', D)).map((f) => src('engine/' + f)).join('\n') + src('main.js')
const snd = new Set(ls(new URL('snd/', P)).map((f) => f.replace('.mp3', '')))
test('이야기가 부르는 소리가 전부 있다', () => {
  const bad = []; for (const m of (story + engine).matchAll(/A\.(?:play|score|bed)\('([a-z_0-9]+)'(\s*\+)?/g)) if (m[2] ? ![...snd].some((s) => s.startsWith(m[1])) : !snd.has(m[1])) bad.push(m[1])
  assert.deepEqual([...new Set(bad)], [])
})
test('읽는 글이 전부 있고, 쓰이지 않는 글이 없다', async () => {
  const { DOCS } = await import('../hospital/story/docs.js'), used = new Set([...story.matchAll(/read_\('([a-z0-9]+)'/g)].map((m) => m[1])); for (const u of used) assert.ok(DOCS[u], u); for (const [k, d] of Object.entries(DOCS)) { assert.ok(d.title && d.text && d.n >= 0 && d.n <= 7, k); assert.ok(new RegExp(`['"]${k}['"]`).test(story), `${k} 안 쓰임`) }
})
test('지도의 문과 방이 이야기와 맞는다', () => {
  const M = JSON.parse(read(new URL('map.json', P), 'utf8')), doors = new Set(M.doors.map((d) => d.id)), rooms = new Set(M.rooms.map((r) => r.id)); for (const m of story.matchAll(/g\.(?:door|unlock|shut)\(((?:'[a-z0-9]+'(?:, )?)+)[,)]/g)) for (const id of m[1].match(/[a-z0-9]+/g)) assert.ok(doors.has(id), `문 ${id}`); for (const m of story.matchAll(/g\.room\('([a-z0-9]+)'/g)) assert.ok(rooms.has(m[1]), `방 ${m[1]}`)
  M.states.forEach((s, l) => { for (const c of s) assert.ok(existsSync(new URL(`lm${l}${c}.webp`, P)), `빛 ${l}${c}`) })
})
test('글꼴과 사람 모형 파일이 있다', () => { for (const f of ['myeongjo', 'pen', 'gothic']) assert.ok(existsSync(new URL(`font/${f}.woff2`, P))); const p = ls(new URL('people/', P)); for (const n of ['man', 'nurse', 'ijun', 'p301', 'p302', 'p303', 'p304', 'p305', 'p306', 'p307', 'seo', 'oh', 'care', 'wsj', 'wman', 'w301', 'w302', 'w303', 'w304', 'w305', 'w306']) assert.ok(p.some((f) => f.startsWith(n + '.')), n) })

/** 한 갈래를 끝까지 센다. keep[i]: i번째 밤에 불을 두었는가, finds: 찾은 연료 */
const WHERE = { 1: ['jerry'], 2: ['kero'], 3: ['ambul'], 4: ['hall', 'cooler'], 5: ['stove'], 6: ['hands'] }
const walk = (F, keep, diff, seek = 1) => { const K = F.fresh(); for (let n = 1; n <= 6; n++) { if (seek) for (const f of WHERE[n]) if (f !== 'hands' || keep[5]) K.fuel += F.worth(f, diff); if (seek && n === 4) K.fuel += F.worth('car', diff); if (!keep[n - 1]) K.on[F.PAT[n - 1]] = 0; if (n < 6 && !F.spend(K)) return { K, end: 'E' } } return { K, end: F.ending(K, 1) } }
test('어느 난이도에서든 넷까지 살릴 수 있고, 다섯은 안 된다', async () => {
  const F = await import('../hospital/engine/fuel.js'); for (const diff of F.DIFF) { let best = 0; const seen = new Set(); for (let m = 0; m < 64; m++) { const keep = [...Array(6)].map((_, i) => m >> i & 1), r = walk(F, keep, diff); seen.add(r.end); if (r.end !== 'E') best = Math.max(best, F.alive(r.K).length) } assert.equal(best, 4, diff); assert.deepEqual([...seen].sort(), ['B', 'C', 'D', 'E'], diff) }
  assert.equal(walk(F, [0, 0, 0, 0, 0, 0], 'hard', 0).end, 'C'); assert.equal(walk(F, [0, 0, 0, 0, 0, 1], 'hard', 0).end, 'B'); assert.equal(walk(F, [1, 1, 1, 1, 1, 1], 'easy').end, 'E')
  const K = F.fresh(); K.fuel = 6; assert.equal(F.ending(K, 0), 'A'); K.fuel = 5; assert.equal(F.ending(K, 1), 'E')
})
test('이어서 할 수 있는 날과 없는 날을 가린다', async () => {
  const { fresh, spend, hope } = await import('../hospital/engine/fuel.js'), K = fresh(); for (const n of [1, 2, 3, 4]) { assert.ok(hope(K, 'N' + n, 'normal'), 'N' + n); spend(K) } assert.ok(!hope(K, 'N5', 'normal'))
})
test('장이 순서대로 이어지고, 밤마다 연료를 쓴다', async () => {
  const { STORY } = await import('../hospital/story/index.js'), { Game } = await import('../hospital/engine/game.js'), { fresh } = await import('../hospital/engine/fuel.js'); assert.deepEqual(STORY.map((c) => c.id), ['P', 'N1', 'D1', 'N2', 'D2', 'N3', 'D3', 'N4', 'D4', 'N5', 'D5', 'N6', 'N7', 'E']); for (const c of STORY) { assert.equal(typeof c.setup, 'function', c.id); c.beats.forEach((b, i) => assert.ok(Array.isArray(b.at) && typeof b.run === 'function', `${c.id}-${i}`)) }
  const ids = [...story.matchAll(/(?:g\.choose\(|pick\(g, )'([a-z0-9]+)'/g)].map((m) => m[1]); assert.ok(new Set(ids).size >= 35, `고르는 곳 ${new Set(ids).size}`)
  const mk = (id, K) => { const g = Object.create(Game.prototype); return Object.assign(g, { story: STORY, i: STORY.findIndex((c) => c.id === id), K, truth: false, replay: 0, save_: { snaps: {}, set: { diff: 'normal' } }, flags: {}, write(o) { Object.assign(this.save_, o) }, start(n, b) { this.at = [STORY[n].id, b] } }) }
  const a = mk('N1', fresh()); await a.next(a.i); assert.deepEqual(a.at, ['D1', 0]); assert.equal(a.K.fuel, 14)
  const b = mk('D1', fresh()); await b.next(b.i); assert.deepEqual(b.at, ['N2', 0]); assert.equal(b.K.fuel, 21)
  const K = fresh(); K.fuel = 3; const c = mk('N4', K); await c.next(c.i); assert.deepEqual(c.at, ['E', 0])
})
test('예전 저장도 이어서 할 수 있다', async () => { const { migrate } = await import('../hospital/engine/fuel.js'), s = migrate({ night: 4, set: {} }); assert.equal(s.ch, 'N4'); assert.equal(s.v, 2); assert.deepEqual([s.K.on['301'], s.K.on['303'], s.K.on['304']], [0, 0, 1]); assert.ok(s.K.fuel > 0) })

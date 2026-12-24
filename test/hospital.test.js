import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read, readdirSync as ls, existsSync } from 'node:fs'
const D = new URL('../hospital/', import.meta.url), P = new URL('../public/hospital/', import.meta.url), src = (f) => read(new URL(f, D), 'utf8'), story = src('story/nights.js') + src('story/ends.js'), engine = ls(new URL('engine/', D)).map((f) => src('engine/' + f)).join('\n') + src('main.js')
const snd = new Set(ls(new URL('snd/', P)).map((f) => f.replace('.mp3', '')))
test('이야기가 부르는 소리가 전부 있다', () => {
  const bad = []; for (const m of (story + engine).matchAll(/A\.(?:play|score|bed)\('([a-z_0-9]+)'(\s*\+)?/g)) if (m[2] ? ![...snd].some((s) => s.startsWith(m[1])) : !snd.has(m[1])) bad.push(m[1])
  assert.deepEqual([...new Set(bad)], [])
})
test('읽는 글이 전부 있고, 쓰이지 않는 글이 없다', async () => {
  const { DOCS } = await import('../hospital/story/docs.js'), used = new Set([...story.matchAll(/read_\('([a-z0-9]+)'/g)].map((m) => m[1])); for (const u of used) assert.ok(DOCS[u], u); for (const [k, d] of Object.entries(DOCS)) { assert.ok(d.title && d.text && d.n >= 1 && d.n <= 7, k); assert.ok(new RegExp(`['"]${k}['"]`).test(story), `${k} 안 쓰임`) }
})
test('지도의 문과 방이 이야기와 맞는다', () => {
  const M = JSON.parse(read(new URL('map.json', P), 'utf8')), doors = new Set(M.doors.map((d) => d.id)), rooms = new Set(M.rooms.map((r) => r.id)); for (const m of story.matchAll(/g\.(?:door|unlock|shut)\(((?:'[a-z0-9]+'(?:, )?)+)[,)]/g)) for (const id of m[1].match(/[a-z0-9]+/g)) assert.ok(doors.has(id), `문 ${id}`); for (const m of story.matchAll(/g\.room\('([a-z0-9]+)'/g)) assert.ok(rooms.has(m[1]), `방 ${m[1]}`)
  M.states.forEach((s, l) => { for (const c of s) assert.ok(existsSync(new URL(`lm${l}${c}.webp`, P)), `빛 ${l}${c}`) })
})
test('글꼴과 사람 모형 파일이 있다', () => { for (const f of ['myeongjo', 'pen', 'gothic']) assert.ok(existsSync(new URL(`font/${f}.woff2`, P))); const p = ls(new URL('people/', P)); for (const n of ['man', 'nurse', 'ijun', 'p301', 'p302', 'p303', 'p304', 'p305', 'p306', 'p307']) assert.ok(p.some((f) => f.startsWith(n + '.')), n) })

test('여섯째 밤의 선택이 일곱째 밤까지 남는다', async () => {
  const { Game } = await import('../hospital/engine/game.js')
  for (const six of [0, 1]) {
    const g = { replay: 0, save_: { keep: {} }, flags: { six }, write(o) { Object.assign(this.save_, o) }, start(n, b) { this.at = [n, b] } }
    await Game.prototype.next.call(g, 6)
    assert.deepEqual(g.at, [7, 0]); assert.equal(g.save_.keep.six, six); assert.deepEqual(g.save_.flags, {})
  }
})

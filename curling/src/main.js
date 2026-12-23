import { RULES, START, STEP, SLOT, HOUSE, HOG, BACK, SIDE, R, Slide, count, decode, encode, powerFor, replay } from './rules.js'
import { Room, Lobby, TURN_MS, SCORE_MS, cleanName } from './match.js'
import { Net, rand, ticker } from './net.js'
import { Scene, TEAM, THEMES } from './scene.js'
import { aiShot } from './ai.js'

const $ = (id) => document.getElementById(id)
const store = (s) => ({
  get: (k) => { try { return JSON.parse(s.getItem('curl:' + k)) } catch { return null } },
  set: (k, v) => { try { v == null ? s.removeItem('curl:' + k) : s.setItem('curl:' + k, JSON.stringify(v)) } catch {} },
})
const local = store(localStorage), session = store(sessionStorage)

let me = rand(12)
let room = null, roomTopic = null, roomKind = null // 'quick' | 'invite'
let solo = null // 혼자 또는 한 화면 대국 { rule, moves, n, cpu }
let demo = []
let dismissed = null, matchedAt = 0
let sound = local.get('sound') ?? true

// ---------- 소리 ----------
let ac
addEventListener('pointerdown', () => { ac ??= new AudioContext(); ac.resume() })
function clack(type, v) {
  if (!sound || !ac || document.body.dataset.screen !== 'game') return
  const t = ac.currentTime, loud = Math.min(1, 0.15 + v)
  const set = type === 'hit' ? [[520, 0.09, 0.5], [1180, 0.05, 0.35], [210, 0.16, 0.4]] : [[660, 0.35, 0.18], [880, 0.5, 0.18], [1320, 0.7, 0.12]]
  for (const [f, d, g0] of set) {
    const o = ac.createOscillator(), g = ac.createGain()
    o.type = 'triangle'; o.frequency.setValueAtTime(f * (type === 'hit' ? 0.95 + Math.random() * 0.1 : 1), t)
    g.gain.setValueAtTime(g0 * loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + d)
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d)
  }
}
// 얼음 긁는 소리: 잡음 하나를 계속 틀어 두고 세기와 높이만 바꾼다
let hiss
function rumble(v, sweep) {
  if (!ac) return
  if (!hiss) {
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = b; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.6; g.gain.value = 0
    s.connect(f).connect(g).connect(ac.destination); s.start(); hiss = { f, g }
  }
  const on = sound && document.body.dataset.screen === 'game' && v > 0.02
  hiss.f.frequency.setTargetAtTime(sweep ? 2600 : 240 + v * 60, ac.currentTime, 0.04)
  hiss.g.gain.setTargetAtTime(on ? Math.min(0.1, 0.012 * v) + (sweep ? 0.07 * (0.6 + 0.4 * Math.sin(performance.now() / 28)) : 0) : 0, ac.currentTime, 0.03)
}

// ---------- 장면 ----------
const savedTheme = Object.hasOwn(THEMES, local.get('theme') ?? '') ? local.get('theme') : 'night'
const scene = new Scene($('stage'), { theme: savedTheme, tick: (dt) => { advance(dt); aimTick() } })
if (import.meta.env.DEV) window.__g = { scene, get run() { return run }, get room() { return room }, get solo() { return solo }, get aim() { return aim } }

function show(screen) {
  document.body.dataset.screen = screen
  if (screen !== 'game') { scene.setAim(null); scene.setView('idle') }
  layout()
}
function layout() {
  const s = document.body.dataset.screen, narrow = innerWidth < 760
  if (s === 'game') scene.setInset(narrow ? { left: 0, right: 0, top: 130, bottom: 76 } : { left: 150, right: 100, top: innerHeight < 480 ? 50 : 84, bottom: innerHeight < 480 ? 46 : 74 })
  else if (narrow) scene.setInset({ left: 0, right: 0, top: 0, bottom: Math.min($(s).offsetHeight - 60, innerHeight * 0.66) })
  else scene.setInset({ left: 400, right: 0, top: 0, bottom: 0 })
}
addEventListener('resize', layout)

let toastT
function toast(text) {
  $('toast').textContent = text
  $('toast').classList.add('show')
  clearTimeout(toastT)
  toastT = setTimeout(() => $('toast').classList.remove('show'), 2600)
}

// ---------- 현재 대국 ----------
function game() {
  if (room?.g) return { id: 'r' + room.g, rule: room.rule, moves: room.moves, result: room.result, canPlay: room.myTurn }
  if (solo) {
    const r = replay(solo.moves, solo.rule)
    const result = r.winner ? { winner: r.winner, type: r.tie ? 'tie' : 'score' } : r.draw ? { winner: 0, type: 'draw' } : null
    return { id: 's' + solo.n, rule: solo.rule, moves: solo.moves, result, canPlay: !result && !(solo.cpu && r.turn === 2) }
  }
  return null
}

// ---------- 미끄러지는 샷 ----------
// run: { id, n(몇 번째 샷), slide, shot, bits(0.1초마다 닦았나), known(확정된 칸 수), mine(내가 닦는 중), move, commit }
let run = null, hold = 0
const busy = () => !!run || Date.now() < hold
function start({ id, moves, rule, shot, bits = '', known = Infinity, mine = false, move = null, commit = null }) {
  const st = replay(moves, rule), base = decode(shot)
  hold = 0
  run = { id, n: moves.length, rule, moves, shot, bits, known, mine, move, commit, acc: 0, sent: 0, slide: new Slide(st.stones, { ...base, c: st.turn }) }
  scene.launch(run.slide)
  if (id[0] !== 'd') { scene.setAim(null); scene.setView('slide') }
}
let sweepUntil = 0, spaceDown = false
function advance(dt) {
  if (!run) { rumble(0); return }
  const { slide } = run
  if (!run.mine && slide.n === 0 && run.known < 6) return // 상대 화면은 조금 늦게 시작해서 끊기지 않게
  run.acc += dt
  while (run.acc >= STEP && !slide.done) {
    const k = slide.slot
    if (run.mine && k === run.bits.length) run.bits += spaceDown || performance.now() < sweepUntil ? '1' : '0'
    else if (k >= run.known) { run.acc = 0; break }
    run.sweeping = run.bits[k] === '1'
    slide.step(run.sweeping)
    run.acc -= STEP
  }
  for (const e of slide.events.splice(0)) { scene.event(e); if (e.type === 'hit') clack('hit', e.v / 5) }
  scene.follow(slide, dt); scene.sweeping = run.sweeping
  const o = slide.s[slide.me]
  rumble(o.on ? Math.hypot(o.vx, o.vy) : 0, run.sweeping)
  $('sweep').classList.toggle('on', run.mine && run.sweeping)
  if (document.body.dataset.screen === 'game') drawMap()
  if (run.mine && room && performance.now() - run.sent > 250) { run.sent = performance.now(); room.slide(run.shot, run.bits) }
  if (slide.done) finish()
}
function finish() {
  const r = run, move = r.move ?? encode(decode(r.shot), r.bits), moves = [...r.moves, move], st = replay(moves, r.rule)
  run = null
  rumble(0)
  drawn = { key: keyOf(r.id, moves), id: r.id, n: moves.length }
  if (st.scored) {
    hold = Date.now() + (st.winner || st.draw ? 1800 : SCORE_MS - 500)
    scene.highlight(st.scored.idx)
    if (st.scored.idx.length && r.id[0] !== 'd') { clack('score', 0.6); scene.cheer() }
    if (r.id[0] !== 'd') { scene.setView('house'); announce(st) }
  } else hold = Date.now() + 650
  r.commit?.(move)
  if (document.body.dataset.screen === 'game') render()
}
function announce(st) {
  const s = st.scored, who = (c) => (room ? (c === room.myColor ? '내가' : '상대가') : solo?.cpu ? (c === 1 ? '내가' : '컴퓨터가') : NAME[c] + '이')
  if (s.tie !== undefined) return toast(s.tie === 99 ? '하우스에 못 넣었어요' : `중심에서 ${Math.round(s.tie * 100)}cm`)
  toast((s.c ? `${who(s.c)} ${s.n}점!` : '이번 엔드는 점수가 없어요') + (st.tie ? ' 동점이라 승부 던지기로 가려요' : ''))
}

// ---------- 조준 ----------
const K = 0.7, KP = 0.32 // 힘 막대의 앞쪽 70%를 하우스 근처 세기에 쓴다
const toP = (s) => 4000 * (s < K ? (s / K) * KP : KP + ((s - K) / (1 - K)) * (1 - KP))
const fromP = (p) => { const q = p / 4000; return q < KP ? (q / KP) * K : K + ((q - KP) / (1 - KP)) * (1 - K) }
const aim = { on: false, x: -1.2, spin: 1, s: 0 }
/** 세게 당길수록 조준이 흔들린다. 놓는 순간의 방향으로 나간다 */
const sway = () => { const t = performance.now() / 1000; return aim.s > 0 ? (0.05 + 0.1 * aim.s) * (Math.sin(t * 2.7) + 0.5 * Math.sin(t * 4.9 + 1)) : 0 }
let ghost = { key: '' }
function path() {
  const key = Math.round(aim.x * 1000) + '|' + aim.spin
  if (ghost.key !== key) {
    const s = new Slide([], { c: 1, aim: aim.x * 1000, p: powerFor(0), spin: aim.spin }), pts = []
    while (!s.done) { if (s.n % 60 === 0) pts.push([s.s[0].x, s.s[0].y]); s.step(false) }
    ghost = { key, pts: [...pts, [s.s[0].x, s.s[0].y]] }
  }
  return ghost.pts
}
function aimTick() {
  if (!aim.on) return
  scene.setAim({ x: aim.x + sway(), path: aim.s ? null : path() })
  drawMap()
}
function throwStone() {
  const g = game()
  if (!aim.on || !g?.canPlay || busy()) return
  const shot = encode({ aim: Math.max(-3000, Math.min(3000, (aim.x + sway()) * 1000)), p: toP(aim.s), spin: aim.spin })
  sweepUntil = 0
  start({ id: g.id, moves: g.moves, rule: g.rule, shot, mine: true, commit: commitTo() })
  room?.slide(shot, '')
  if (room) onRoom()
  render()
}
/** 끝난 샷을 확정한다 */
const commitTo = () => { const r = room, s = solo; return (m) => { if (r) { if (r === room) r.play(m) } else if (s === solo) s.moves = [...s.moves, m] } }

// ---------- 그리기 ----------
let drawn = {}, turnKey = null, holdT, cpuT, wantHouse = false
const NAME = { 1: '빨강', 2: '노랑' }
const keyOf = (id, moves) => id + '|' + moves.join(' ')
function render() {
  const g = game()
  if (!g) return
  if (document.body.dataset.screen !== 'game') show('game')
  // 상대가 던지던 중에 경기가 끝났으면(기권 등) 멈춘다
  if (run && g.result && g.moves.length <= run.n) { run = null; drawn = {} }
  // 던져 놓고 새로고침했으면 닦지 않은 것으로 이어 간다
  if (room?.live && !run && room.myTurn) start({ id: g.id, moves: g.moves, rule: g.rule, shot: room.live, move: room.live, commit: commitTo() })
  show3d(g.id, g.moves, g.rule)
  turn(g)
  $('resign').hidden = !!solo || !!g.result
  plates(g); status(); over(g)
}
/** 다 멈추고 점수도 보여 줬으면 다음 차례를 준비한다 */
function turn(g) {
  const b = busy(), st = replay(g.moves, g.rule), mode = g.result ? 'end' : g.canPlay ? 'me' : 'peer', key = b ? 'busy' : `${g.id}|${g.moves.length}|${mode}`
  clearTimeout(holdT)
  if (b && !run) holdT = setTimeout(render, hold - Date.now() + 20)
  aim.on = !b && mode === 'me'
  $('tools').classList.toggle('off', !aim.on)
  $('view').disabled = !aim.on
  $('sweep').hidden = !run?.mine
  document.body.toggleAttribute('data-sliding', !!run?.mine)
  if (key === turnKey) return
  turnKey = key
  clearTimeout(cpuT)
  if (b) return
  setPower(0)
  if (mode === 'end') { scene.setAim(null); scene.setView('house'); return }
  scene.place(st.stones, st.turn)
  if (mode === 'me') setView2(wantHouse)
  else {
    scene.setAim(null); scene.setView('house')
    if (solo) cpuT = setTimeout(() => {
      const move = aiShot(g.moves, g.rule, Math.random, 1.25), d = decode(move)
      start({ id: g.id, moves: g.moves, rule: g.rule, shot: move, bits: d.sweep, move, commit: commitTo() })
      render()
    }, 1100)
  }
  drawMap()
}

/** 새로 던진 한 번이면 미끄러지는 걸 보여 주고, 아니면 그대로 놓는다 */
function show3d(id, moves, rule) {
  const key = keyOf(id, moves)
  if (key === drawn.key) return
  const prev = drawn, last = moves.at(-1)
  drawn = { key, id, n: moves.length }
  if (run?.id === id && run.n === moves.length - 1 && last.startsWith(run.shot) && !run.mine) {
    // 실시간으로 보던 샷이 확정됐다
    run.move = last; run.bits = decode(last).sweep; run.known = Infinity
  } else if (prev.id === id && moves.length === prev.n + 1 && key.startsWith(prev.key)) start({ id, moves: moves.slice(0, -1), rule, shot: last, bits: decode(last).sweep, move: last })
  else if (!(run?.id === id && run.n === moves.length)) {
    const st = replay(moves, rule)
    run = null; hold = 0; turnKey = null
    scene.place(st.winner || st.draw ? st.scored.stones : st.stones)
  }
}
function live(shot, bits) {
  const g = game()
  if (!g || !room) return
  if (!run) { start({ id: g.id, moves: g.moves, rule: g.rule, shot, bits, known: bits.length }); render() }
  else if (!run.mine && !run.move && run.shot === shot && bits.length > run.known) { run.bits = bits; run.known = bits.length }
}
/** 화면에 보이는 시점의 판. 미끄러지는 동안은 던지기 전 */
const shown = (g) => replay(run ? g.moves.slice(0, run.n) : g.moves, g.rule)

const map = $('map').getContext('2d')
function drawMap() {
  const el = $('map'), w = el.clientWidth, h = el.clientHeight, d = Math.min(2, devicePixelRatio)
  if (!w) return
  if (el.width !== Math.round(w * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d) }
  const u = w / 4.9, X = (x) => w / 2 + x * u, Y = (y) => (y + 2.15) * u, g = map
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h)
  g.fillStyle = '#e4f0fa'; g.fillRect(X(-SIDE - R), 4, (SIDE + R) * 2 * u, h - 8)
  for (const [r, c] of [HOUSE, 1.22, 0.61, 0.15].map((r, i) => [r, scene.T.rings[i]])) { g.fillStyle = c; g.beginPath(); g.arc(X(0), Y(0), r * u, 0, 7); g.fill() }
  const line = (y, c, t) => { g.fillStyle = c; g.fillRect(X(-SIDE - R), Y(y) - t / 2, (SIDE + R) * 2 * u, t) }
  line(HOG, '#dc2430', 3); line(0, '#10264d66', 1); line(BACK, '#10264d99', 1)
  g.save(); g.beginPath(); g.rect(0, 4, w, h - 8); g.clip()
  if (aim.on) {
    const x = aim.x + sway()
    g.strokeStyle = '#ff7a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), Y(START)); g.lineTo(X(x), Y(0)); g.stroke()
    g.beginPath(); g.arc(X(x), Y(0), 4, 0, 7); g.stroke()
    if (!aim.s) { g.setLineDash([3, 4]); g.strokeStyle = '#0b2a66'; g.beginPath(); for (const [a, b] of path()) g.lineTo(X(a), Y(b)); g.stroke(); g.setLineDash([]) }
  }
  const now = game(), list = run ? run.slide.s : now ? (() => { const st = replay(now.moves, now.rule); return Date.now() < hold || now.result ? st.scored?.stones ?? st.stones : st.stones })() : []
  for (const o of list) if (o.on) {
    g.fillStyle = '#' + TEAM[o.c].toString(16).padStart(6, '0'); g.strokeStyle = '#26303c'; g.lineWidth = 1.5
    g.beginPath(); g.arc(X(o.x), Y(o.y), Math.max(3.4, R * u), 0, 7); g.fill(); g.stroke()
  }
  g.restore()
}

function plates(g) {
  const st = shown(g), turn = g.result || (busy() && !run) ? 0 : st.turn, each = RULES[g.rule].each
  const rows = room
    ? [{ c: room.myColor, name: room.name, tag: '나' }, { c: 3 - room.myColor, name: room.peer.name, bad: room.gone ? '나갔어요' : room.connected ? '' : '연결이 끊겼어요' }]
    : solo.cpu ? [{ c: 1, name: nick(), tag: '나' }, { c: 2, name: '컴퓨터' }] : [{ c: 1, name: '빨강' }, { c: 2, name: '노랑' }]
  // 하우스 안에서 지금 이기고 있는 쪽
  const now = run || st.scored || g.result || st.tie ? { c: 0 } : count(st.stones)
  rows.forEach((r, i) => {
    const el = $('p' + (i + 1)), on = turn === r.c
    el.classList.toggle('on', on || (!!g.result && !busy() && g.result.winner === r.c))
    el.style.setProperty('--c', '#' + TEAM[r.c].toString(16).padStart(6, '0'))
    el.querySelector('b').textContent = r.name
    el.querySelector('strong').textContent = st.score[r.c]
    // 이번 엔드에 남은 스톤
    const thrown = st.stones.length, mine = st.first === r.c ? Math.ceil(thrown / 2) : Math.floor(thrown / 2), left = st.tie ? (st.tie.d[r.c] === null ? 1 : 0) : each - mine, all = st.tie ? 1 : each
    const lf = el.querySelector('.left'), k = left + '/' + all
    if (lf.dataset.k !== k) { lf.dataset.k = k; lf.setAttribute('aria-label', `스톤 ${left}개 남음`); lf.replaceChildren(...Array.from({ length: all }, (_, q) => Object.assign(document.createElement('i'), { className: q < left ? '' : 'out' }))) }
    const sm = el.querySelector('small')
    sm.textContent = r.bad || (st.tie?.d[r.c] != null ? (st.tie.d[r.c] === 99 ? '하우스 밖' : `중심에서 ${Math.round(st.tie.d[r.c] * 100)}cm`) : now.c === r.c ? `지금 ${now.n}점 자리` : r.tag ?? '')
    sm.classList.toggle('bad', !!r.bad)
    const time = on && room && !run ? room.left : null
    el.querySelector('time').textContent = time == null ? '' : Math.ceil(time / 1000)
    el.querySelector('.bar').style.transform = `scaleX(${time == null ? (on ? 1 : 0) : time / TURN_MS})`
    el.classList.toggle('hurry', time != null && time <= 10000)
  })
  const ENDS = RULES[g.rule].ends, end = Math.min(ENDS, st.ends.length + 1)
  scene.setBoard(rows.map((r) => ({ name: r.name, c: r.c, total: st.score[r.c], ends: st.ends.map((e) => String(e.c === r.c ? e.n : 0)) })), st.tie ? '승부 던지기' : `${end}엔드 / ${ENDS}`, ENDS)
}

function status() {
  const g = game()
  if (!g) return
  const st = shown(g), ENDS = RULES[g.rule].ends, end = st.tie ? '승부 던지기' : `${Math.min(ENDS, st.ends.length + 1)}엔드`
  let t = ''
  if (!g.result && !busy()) {
    if (aim.on && aim.s > 0) { const p = toP(aim.s); t = p < powerFor(HOG - 0.2) ? '너무 약해요' : p < powerFor(HOUSE + 0.1) ? '하우스 앞 (가드)' : p < powerFor(BACK) ? '하우스' : p < 2300 ? '쳐내기' : '세게 쳐내기' }
    else if (!g.canPlay) t = `${end} · ${room ? '상대가' : '컴퓨터가'} 조준 중이에요`
    else t = `${end} · ${room || solo.cpu ? '' : NAME[st.turn] + ': '}${st.tie ? '중심에 가까운 쪽이 이겨요' : '좌우로 끌어 조준하세요'}`
  }
  $('status').textContent = t
}

let overT, overKey = null
function over(g) {
  const key = g.result && !busy() ? `${g.id}:${g.moves.length}` : null
  if (!key) { overKey = dismissed = null; clearTimeout(overT); $('over').hidden = true; return }
  const s = replay(g.moves, g.rule).score
  if (room) {
    const won = g.result.winner === room.myColor
    $('overTitle').textContent = !g.result.winner ? '비겼어요' : won ? '이겼어요' : '졌어요'
    const reason = {
      score: `${s[room.myColor]} 대 ${s[3 - room.myColor]}`, tie: won ? '승부 던지기에서 더 가까웠어요' : '승부 던지기에서 상대가 더 가까웠어요', draw: '승부 던지기로도 못 가렸어요',
      resign: won ? '상대가 기권했어요' : '기권했어요',
      time: won ? '상대의 시간이 다 됐어요' : '시간이 다 됐어요',
      left: '상대가 나갔어요',
    }[g.result.type]
    $('overText').textContent = room.gone ? (g.result.type === 'left' ? reason : reason + '. 상대는 나갔어요') : room.peerAgain && !room.again ? '상대가 한 판 더 하자고 해요' : reason
    $('again').textContent = room.gone ? '새 상대 찾기' : room.again ? '상대를 기다리는 중' : '한 판 더'
    $('again').disabled = room.again && !room.gone
  } else {
    $('overTitle').textContent = !g.result.winner ? '비겼어요' : solo.cpu ? (g.result.winner === 1 ? '이겼어요' : '졌어요') : `${NAME[g.result.winner]} 승리`
    $('overText').textContent = g.result.type === 'tie' ? '승부 던지기에서 갈렸어요' : g.result.type === 'draw' ? '승부 던지기로도 못 가렸어요' : `${s[1]} 대 ${s[2]}`
    $('again').textContent = '한 판 더'; $('again').disabled = false
  }
  if (room?.peerAgain && !room.again) dismissed = null
  if (key !== overKey) {
    overKey = key; clearTimeout(overT)
    overT = setTimeout(() => { $('over').hidden = false }, g.moves.length ? 700 : 300)
  } else if (dismissed === key) $('over').hidden = true
  else if (room?.peerAgain) $('over').hidden = false
}

// ---------- 온라인 ----------
let online = false
const net = new Net((ok) => { online = ok; if (ok) room?.broadcast() })
const lobby = new Lobby({
  id: me,
  send: (rule, m) => net.pub('lobby/' + rule, m),
  newRoom: () => rand(12),
  onCount: () => {
    for (const el of document.querySelectorAll('[data-wait]')) {
      const n = lobby.count(el.dataset.wait)
      el.textContent = n ? `${n}명 기다리는 중` : ''
    }
  },
  onMatch: (m) => { matchedAt = Date.now(); enter({ ...m, code: m.room, kind: 'quick' }) },
})
for (const r of Object.keys(RULES)) net.sub('lobby/' + r, (m) => lobby.receive(r, m))

function enter({ code, host, rule, expect = null, kind, saved }) {
  roomKind = kind
  roomTopic = 'room/' + code
  // Room 생성자가 바로 send를 부르므로 구독을 먼저 건다
  net.sub(roomTopic, (m) => room?.receive(m))
  const topic = roomTopic
  room = new Room({ id: me, name: nick(), host, rule, expect, saved, isOnline: () => online, send: (m) => net.pub(topic, m), onChange: onRoom, onLive: live, watch: (dur) => (run ? Math.max(0, dur - run.slide.n * STEP) * 1000 + 600 : dur * 1000) })
  onRoom()
}
function onRoom() {
  if (!room) return
  if (room.full) { quit(); return toast('이미 두 사람이 하고 있는 방이에요') }
  session.set('room', { id: me, code: roomTopic.slice(5), kind: roomKind, state: room.snapshot() })
  if (room.g) render()
  else if (room.gone) { quit(); toast('상대가 나갔어요') }
}
function dropRoom() {
  if (!room) return
  room.leave()
  net.unsub(roomTopic)
  room = null
  session.set('room', null)
}
function quit() {
  lobby.stop(); dropRoom()
  solo = null; drawn = {}; turnKey = null; run = null; hold = 0; aim.on = false; clearTimeout(cpuT); clearTimeout(holdT); overKey = dismissed = null; matchedAt = 0
  clearTimeout(overT); $('over').hidden = true
  newDemo()
  show('home')
}

function seek(rule) {
  waiting('상대를 찾고 있어요', `${RULES[rule].name}로 기다리는 중이에요. 누가 들어오면 바로 시작돼요.`)
  lobby.seek(rule)
}
function waiting(title, text, link) {
  $('waitTitle').textContent = title
  $('waitText').textContent = text
  $('linkBox').hidden = !link
  $('link').value = link ?? ''
  show('wait')
}
const linkFor = (code) => `${location.origin}${location.pathname}?room=${code}`
function hostInvite(code, rule, saved) {
  waiting('친구를 불러오세요', `이 링크를 열면 바로 ${RULES[rule].name}로 시작돼요.`, linkFor(code))
  enter({ code, host: true, rule, kind: 'invite', saved })
}

// ---------- 버튼 ----------
const rule = () => document.querySelector('[name=rule]:checked').value
const nick = () => cleanName($('nick').value)
$('nick').value = local.get('nick') ?? '손님' + (100 + Math.floor(Math.random() * 900))
local.set('nick', $('nick').value)
$('nick').onchange = () => { $('nick').value = nick(); local.set('nick', nick()) }
document.querySelector(`[value=${savedTheme}]`).checked = true
document.querySelectorAll('[name=theme]').forEach((r) => { r.onchange = () => { local.set('theme', r.value); scene.setTheme(r.value); newDemo() } })
const savedRule = local.get('rule')
if (Object.hasOwn(RULES, savedRule ?? '')) document.querySelector(`[value=${savedRule}]`).checked = true
document.querySelectorAll('[name=rule]').forEach((r) => { r.onchange = () => { local.set('rule', rule()); if (document.body.dataset.screen === 'home') newDemo() } })

$('quick').onclick = () => seek(rule())
$('invite').onclick = () => hostInvite(rand(8), rule())
const begin = (cpu) => { run = null; hold = 0; solo = { rule: rule(), moves: [], n: (solo?.n ?? 0) + 1, cpu }; render() }
$('local').onclick = () => begin(false)
$('cpu').onclick = () => begin(true)
$('cancel').onclick = quit
$('copy').onclick = async () => {
  const url = $('link').value
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return await navigator.share({ title: '포켓볼 한 판 칠래?', url }) } catch (e) { if (e.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요') } catch { $('link').select(); toast('링크를 길게 눌러 복사해 주세요') }
}
function setView2(house) {
  wantHouse = house
  scene.setView(house ? 'house' : 'aim')
  $('view').textContent = house ? '던지는 곳 보기' : '하우스 보기'
}
$('view').onclick = () => { if (aim.on) setView2(!wantHouse) }

// 세기: 아래로 당겼다가 놓으면 던진다
function setPower(s) {
  aim.s = s
  const el = $('power')
  el.querySelector('.fill').style.transform = `scaleY(${s})`
  el.querySelector('.grip').style.top = `calc(${s} * (100% - 30px))`
  el.querySelector('span').hidden = s > 0
  el.setAttribute('aria-valuenow', Math.round(s * 100))
}
{
  const el = $('power'), at = (y) => `calc(${fromP(powerFor(y))} * (100% - 30px) + 15px)`, z = el.querySelector('.zone')
  z.style.top = at(HOUSE); z.style.bottom = `calc(100% - ${at(BACK)})`; el.querySelector('em').style.top = at(0)
  let from = null
  el.onpointerdown = (e) => { if (aim.on && from === null) { from = e.clientY; el.setPointerCapture(e.pointerId) } }
  el.onpointermove = (e) => {
    if (from === null || !aim.on) return
    setPower(Math.max(0, Math.min(1, (e.clientY - from) / (el.clientHeight - 30))))
    status()
  }
  el.onpointerup = () => {
    if (from === null) return
    from = null
    if (aim.s >= 0.05) throwStone() // 끝까지 되돌리면 취소
    setPower(0); status()
  }
  el.onpointercancel = () => { from = null; setPower(0); status() }
}
function setSpin(s) {
  if (aim.spin !== s) aim.x = -aim.x // 반대로 휘니 조준도 뒤집어 같은 곳을 노린다
  aim.spin = s
  $('spin').className = s === 1 ? '' : 'l'
  $('spin').querySelector('span').textContent = s === 1 ? '오른쪽 휨' : '왼쪽 휨'
}
$('spin').onclick = () => setSpin(-aim.spin)
setSpin(1)

// 빙판: 조준할 때는 좌우로 끌고, 미끄러질 때는 문질러서 닦는다
{
  let id = null, lx = 0, rub = []
  $('stage').addEventListener('pointerdown', (e) => { if (id === null) { id = e.pointerId; lx = e.clientX } })
  addEventListener('pointermove', (e) => {
    if (run?.mine) {
      const now = performance.now()
      rub = rub.filter((r) => now - r.t < 160)
      rub.push({ t: now, d: Math.hypot(e.movementX, e.movementY) })
      if (e.pointerType !== 'mouse' || e.buttons) if (rub.reduce((a, r) => a + r.d, 0) > 26) sweepUntil = now + 190
    } else if (e.pointerId === id && aim.on) {
      aim.x = Math.max(-2.6, Math.min(2.6, aim.x + (e.clientX - lx) * 0.005)); lx = e.clientX
    }
  })
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.pointerId === id) id = null })
}
// 키보드: 좌우 조준, 상하 세기, R 회전, 스페이스로 던지고 누르고 있으면 닦기
addEventListener('keyup', (e) => { if (e.key === ' ') spaceDown = false })
addEventListener('blur', () => { spaceDown = false })
addEventListener('keydown', (e) => {
  if (document.body.dataset.screen !== 'game' || e.target.closest?.('button, input')) return
  const step = e.shiftKey ? 0.15 : 0.02
  if (e.key === ' ' && run?.mine) { if (!e.repeat) spaceDown = true }
  else if (!aim.on) return
  else if (e.key === 'ArrowLeft') aim.x = Math.max(-2.6, aim.x - step)
  else if (e.key === 'ArrowRight') aim.x = Math.min(2.6, aim.x + step)
  else if (e.key === 'ArrowDown') { setPower(Math.min(1, aim.s + 0.01)); status() }
  else if (e.key === 'ArrowUp') { setPower(Math.max(0, aim.s - 0.01)); status() }
  else if (e.key === 'r' || e.key === 'R' || e.key === 'ㄱ') setSpin(-aim.spin)
  else if (e.key === ' ' && aim.s >= 0.05 && !e.repeat) { throwStone(); setPower(0); status() }
  else return
  e.preventDefault()
})
const soundLabel = () => { $('sound').textContent = sound ? '소리 끄기' : '소리 켜기' }
$('sound').onclick = () => { sound = !sound; local.set('sound', sound); soundLabel() }
soundLabel()

// 기권과 대국 중 나가기는 한 번 더 눌러야 실행
function confirmTwice(btn, label, need, run) {
  let t = 0
  btn.onclick = () => {
    if (!need() || t) { clearTimeout(t); t = 0; btn.textContent = label; return run() }
    btn.textContent = '정말요?'
    t = setTimeout(() => { t = 0; btn.textContent = label }, 2500)
  }
}
confirmTwice($('resign'), '기권', () => true, () => room?.resign())
confirmTwice($('leave'), '나가기', () => room?.playing, quit)
$('again').onclick = () => {
  if (solo) return begin(solo.cpu)
  if (room.gone) { const r = room.rule; quit(); return seek(r) }
  room.rematch()
}
$('look').onclick = () => { dismissed = overKey; $('over').hidden = true }
$('home2').onclick = quit

// ---------- 시간 ----------
ticker(() => {
  if (document.hidden && run) advance(1) // 탭이 가려져도 돌은 계속 간다
  lobby.tick()
  room?.tick()
  if (room?.g) { plates(game()); over(game()) }
  // 짝은 지어졌는데 상대가 사라졌으면 다시 찾는다
  if (room && !room.g && roomKind === 'quick' && Date.now() - matchedAt > 12000) { const r = room.rule; dropRoom(); seek(r) }
  if (document.body.dataset.screen === 'wait' && !online && performance.now() > 12000) $('waitText').textContent = '서버에 연결하는 중이에요. 인터넷 연결을 확인해 주세요.'
})
let demoN = 0, demoRule = 'quick'
function newDemo() { demo = []; demoN++; demoRule = rule(); run = null; hold = 0; scene.place([]); nextDemo = Date.now() + 600 }
let nextDemo = 0
setInterval(() => {
  if (document.body.dataset.screen === 'game' || document.hidden || run || Date.now() < Math.max(hold, nextDemo)) return
  const st = replay(demo, demoRule)
  if (st.winner || st.draw) return newDemo()
  const move = aiShot(demo, demoRule)
  start({ id: 'd' + demoN, moves: demo, rule: demoRule, shot: move, bits: decode(move).sweep, move, commit: (m) => { demo = [...demo, m] } })
}, 400)
newDemo()

// ---------- 시작 ----------
const code = new URLSearchParams(location.search).get('room')
const saved = session.get('room')
if (code) history.replaceState(null, '', location.pathname)
if (code && /^[a-z0-9]{4,20}$/.test(code) && saved?.code !== code) {
  waiting('친구 방에 들어가는 중', '방을 만든 친구가 접속해 있으면 바로 시작돼요.')
  enter({ code, host: false, rule: 'quick', kind: 'invite' })
} else if (saved?.state) {
  me = lobby.id = saved.id
  matchedAt = Date.now()
  const { host, rule: r, expect } = saved.state
  if (host && saved.kind === 'invite' && !saved.state.g) hostInvite(saved.code, r, saved.state)
  else {
    if (!saved.state.g) waiting('상대와 연결하는 중', '잠시만 기다려 주세요.')
    enter({ code: saved.code, host, rule: r, expect, kind: saved.kind, saved: saved.state })
  }
} else show('home')

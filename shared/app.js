// 네 게임이 같이 쓰는 대국 진행: 상대 찾기, 친구 초대, 컴퓨터, 둘이서, 다시 이어 하기
import { Room, Lobby, cleanName } from './match.js'
import { Net, rand, ticker } from './net.js'
import { Stage, hex } from './stage.js'
import './base.css'

const $ = (id) => document.getElementById(id)

const shell = (G) => `
<div id="stage" aria-hidden="true"></div>
<main id="home" class="panel">
  <h1>${G.title}</h1>
  <p class="lead">${G.lead}</p>
  <fieldset class="rules"><legend>경기</legend>
    ${Object.entries(G.rules.RULES).map(([k, r], i) => `<label><input type="radio" name="rule" value="${k}" ${i ? '' : 'checked'}><span class="rname">${r.name}</span><span class="wait" data-wait="${k}"></span><span class="rdesc">${r.desc}</span></label>`).join('')}
  </fieldset>
  <fieldset class="themes" style="--n:${Object.keys(G.themes).length}"><legend>디자인</legend>
    ${Object.entries(G.themes).map(([k, t], i) => `<label><input type="radio" name="theme" value="${k}" ${i ? '' : 'checked'}><i style="background-image:${t.swatch}"></i><span>${t.name}</span></label>`).join('')}
  </fieldset>
  <label class="nick">닉네임 <input id="nick" maxlength="10" autocomplete="off" spellcheck="false"></label>
  <button id="quick" class="primary">상대 찾기</button>
  <div class="row"><button id="invite">친구 초대</button><button id="cpu">컴퓨터랑</button><button id="local">둘이서</button></div>
  <a class="more" href="../">다른 게임</a>
</main>
<section id="wait" class="panel" aria-live="polite">
  <div class="pulse" aria-hidden="true"><i></i><i></i></div>
  <h2 id="waitTitle"></h2><p id="waitText"></p>
  <div id="linkBox"><input id="link" readonly aria-label="초대 링크"><button id="copy" class="primary">링크 복사</button></div>
  <button id="cancel">그만두기</button>
</section>
<section id="game">
  ${[1, 2].map((i) => `<div class="plate" id="p${i}"><i class="dot"></i><div><b></b><small></small></div><strong></strong><time></time><span class="left"></span><span class="bar"></span></div>`).join('')}
  <div id="status" role="status"></div>
  <div id="hud">${G.hud ?? ''}</div>
  <nav>${G.nav ?? ''}<button id="sound">소리 끄기</button><button id="resign">기권</button><button id="leave">나가기</button></nav>
</section>
<section id="over" role="dialog" aria-labelledby="overTitle" hidden>
  <h2 id="overTitle"></h2><p id="overText"></p>
  <button id="again" class="primary">한 판 더</button>
  <div class="row"><button id="look">판 보기</button><button id="home2">처음으로</button></div>
</section>
<div id="toast" role="alert"></div>`

/** 간단한 소리: 음 몇 개와 잡음 */
let sound = true, ac
addEventListener('pointerdown', () => { ac ??= new AudioContext(); ac.resume() })
export function tone(notes, { type = 'triangle', noise = 0, cut = 1200, len = 0.2 } = {}) {
  if (!sound || !ac || document.hidden || document.body.dataset.screen !== 'game') return
  const t = ac.currentTime
  for (const [f, d, v, at = 0, to] of notes) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type
    o.frequency.setValueAtTime(f, t + at); if (to) o.frequency.exponentialRampToValueAtTime(to, t + at + d)
    g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(v, t + at + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + at + d)
    o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + d)
  }
  if (noise) {
    const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), q = b.getChannelData(0)
    for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 2
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = noise
    s.connect(f).connect(g).connect(ac.destination); s.start(t)
  }
}
export const sfx = {
  tick: (v = 1) => tone([[900 + Math.random() * 300, 0.05, 0.12 * v]]),
  wood: (v = 1) => tone([[430 + Math.random() * 260, 0.08, 0.3 * v], [1250, 0.04, 0.14 * v]], { noise: 0.12 * v, cut: 2600, len: 0.05 }),
  good: () => tone([[660, 0.3, 0.16], [880, 0.35, 0.16, 0.09], [1320, 0.6, 0.14, 0.18]]),
  great: () => tone([[523, 0.3, 0.16], [659, 0.3, 0.16, 0.09], [784, 0.3, 0.16, 0.18], [1047, 0.9, 0.18, 0.27]]),
  bad: () => tone([[300, 0.35, 0.18, 0, 150]]),
  boom: (v = 1) => tone([[110, 0.7, 0.5 * v, 0, 34]], { type: 'sine', noise: 0.7 * v, cut: 900, len: 0.9 }),
  shoot: () => tone([[260, 0.22, 0.35, 0, 60]], { noise: 0.35, cut: 2200, len: 0.2 }),
  splash: () => tone([[500, 0.3, 0.1, 0, 180]], { noise: 0.4, cut: 1500, len: 0.5 }),
}

export function run(G) {
  const { RULES, replay, ai } = G.rules, turnMs = G.turnMs ?? 45000, NAME = G.names, K = G.key
  const store = (s) => ({
    get: (k) => { try { return JSON.parse(s.getItem(`${K}:${k}`)) } catch { return null } },
    set: (k, v) => { try { v == null ? s.removeItem(`${K}:${k}`) : s.setItem(`${K}:${k}`, JSON.stringify(v)) } catch {} },
  })
  const local = store(localStorage), session = store(sessionStorage)
  document.body.dataset.screen = 'home'
  document.body.insertAdjacentHTML('afterbegin', shell(G))
  sound = local.get('sound') ?? true

  let me = rand(12), room = null, roomTopic = null, roomKind = null, solo = null, demo = null
  let disp = { id: '', moves: [] } // 화면에 다 보여 준 데까지
  // 숨긴 패가 있는 게임: 색마다 비밀을 쥔 딜러. 온라인에서는 내 것만 있다
  let hands = {}, handsId = null, peerDeck = null
  const dealers = (g) => {
    if (!G.Dealer) return {}
    const id = `${g.id}|${g.seed}`
    if (handsId !== id) {
      handsId = id
      if (room?.g) { const kept = session.get('hand'); hands = { [room.myColor]: new G.Dealer(kept?.id === g.seed ? kept : undefined, (h) => session.set('hand', h)) } } else hands = { 1: new G.Dealer(), 2: new G.Dealer() }
    }
    return hands
  }
  const hole = (st, c) => { const g = game(); return g ? dealers(g)[c]?.hole(st, c) ?? null : null }
  let act = null // 지금 보여 주는 장면 { t, dur, update, n }
  let dismissed = null, overKey = null, overT, turnKey = null, cpuT, matchedAt = 0
  const screen = () => document.body.dataset.screen

  // ---------- 장면 ----------
  const stage = new Stage($('stage'))
  const api = { stage, $, sfx, toast, narrow: () => innerWidth < 760, play: (m) => commit(m), live: (d) => room?.live(d), refresh: () => { if (screen() === 'game') { plates(); status() } },
    who: (c) => (room ? (c === room.myColor ? '내' : '상대') : solo?.cpu ? (c === 1 ? '내' : '컴퓨터') : NAME[c]), hole, get demo() { return !room?.g && !solo }, get hotseat() { return !!solo && !solo.cpu }, get busy() { return !!act }, get mine() { return room ? room.myColor : solo?.cpu ? 1 : 0 } }
  const view = new G.View(api)
  const themeOf = (k) => (Object.hasOwn(G.themes, k ?? '') ? k : Object.keys(G.themes)[0])
  const setTheme = (k) => { stage.setTheme(G.themes[k], (T) => view.build(T)); act = null; turnKey = null; const g = game(); view.place(g ? at(g, disp.moves) : replay([], rule(), 'demo'), true) }
  stage.onTick = (dt) => { advance(dt); view.tick?.(dt) }
  stage.onResize = () => view.resize?.()

  function game() {
    if (room?.g) return { id: 'r' + room.g, rule: room.rule, seed: room.seed, moves: room.moves, result: room.result, can: room.myTurn }
    const s = solo ?? demo
    if (!s) return null
    const r = replay(s.moves, s.rule, s.seed), result = r.winner ? { winner: r.winner, type: r.why ?? 'win' } : r.draw ? { winner: 0, type: 'draw' } : null
    return { id: (solo ? 's' : 'd') + s.n, rule: s.rule, seed: s.seed, moves: s.moves, result, can: !!solo && !result && !(s.cpu && r.turn === 2) }
  }
  const at = (g, moves = g.moves) => replay(moves, g.rule, g.seed)

  function advance(dt) {
    if (!act) return
    act.t += dt
    act.update?.(Math.min(act.t, act.dur), dt)
    if (act.t < act.dur) return
    const g = game(); act.end?.(); disp = { id: act.id, moves: act.moves }; act = null
    if (g) view.place(at(g, disp.moves))
    pump()
  }
  /** 아직 안 보여 준 수가 있으면 하나씩 보여 주고, 다 보여 줬으면 차례를 연다 */
  function pump() {
    const g = game()
    if (!g) return
    if (act && act.id === g.id && act.moves.every((m, i) => m === g.moves[i])) return refresh()
    if (act) { act = null; disp = { id: '', moves: [] } }
    const n = disp.moves.length, same = disp.id === g.id && n <= g.moves.length && disp.moves.every((m, i) => m === g.moves[i])
    if (!same || g.moves.length - n > 6) { disp = { id: g.id, moves: g.moves }; turnKey = null; view.place(at(g), true) } else if (n < g.moves.length) {
      const moves = g.moves.slice(0, n + 1), next = at(g, moves), prev = at(g, disp.moves)
      if (G.Dealer && room && prev.turn !== room.myColor && !dealers(g)[room.myColor].honest(prev, g.moves[n], room.myColor)) { quit(); return toast('상대 카드가 섞은 것과 달라서 경기를 끝냈어요') }
      turnKey = null; clearTimeout(cpuT); view.turn(at(g, disp.moves), 'busy')
      act = { ...view.play(at(g, disp.moves), moves[n], next, n), id: g.id, moves, t: 0 }
      return refresh()
    }
    if (G.Dealer && !g.result && at(g).phase !== 'bet') {
      // 섞고 나누고 뒤집는 일은 사람 대신 딜러가 한다
      const st = at(g), c = st.turn, d = dealers(g)[c]
      if (turnKey !== 'auto' + g.moves.length) { turnKey = 'auto' + g.moves.length; clearTimeout(cpuT); view.turn(st, 'deal') }
      if (d && (!room || c === room.myColor)) {
        if (st.phase === 'Q') d.take(st, c, room ? peerDeck : dealers(g)[3 - c].deck)
        const m = d.auto(st, c)
        if (m && room) return void room.play(m)
        if (m) { const q = solo ?? demo; q.moves = [...q.moves, m]; return pump() }
      }
      return refresh()
    }
    const mode = g.result ? 'end' : g.can ? 'me' : 'peer', key = `${g.id}|${g.moves.length}|${mode}`
    if (key !== turnKey) {
      turnKey = key; clearTimeout(cpuT); view.turn(at(g), mode)
      const s = solo ?? (room?.g ? null : demo)
      if (s && mode === 'peer') cpuT = setTimeout(() => { if ((solo ?? demo) === s && !document.hidden) { const st = at(game()); s.moves = [...s.moves, G.Dealer ? ai(s.moves, s.rule, s.seed, hole(st, st.turn)) : ai(s.moves, s.rule, s.seed)]; pump() } else turnKey = null }, demo && !solo ? 1100 : G.think ?? 900)
      if (!solo && !room?.g && mode === 'end') cpuT = setTimeout(newDemo, 4000)
    }
    refresh()
  }
  function commit(m) {
    const g = game()
    if (!g?.can || act || disp.moves.length !== g.moves.length) return false
    if (room) return room.play(m)
    if (!replay([...solo.moves, m], solo.rule, solo.seed)) return false
    solo.moves = [...solo.moves, m]; pump()
    return true
  }
  function refresh() {
    const g = game()
    if (!g || (!room && !solo)) return
    if (screen() !== 'game') show('game')
    $('resign').hidden = !!solo || !!g.result
    plates(); status(); over(g)
  }

  function plates() {
    const g = game()
    if (!g) return
    const st = at(g, act ? act.moves.slice(0, -1) : disp.moves), turn = g.result ? 0 : st.turn
    const rows = room
      ? [{ c: room.myColor, name: room.name, tag: '나' }, { c: 3 - room.myColor, name: room.peer.name, bad: room.gone ? '나갔어요' : room.connected ? '' : '연결이 끊겼어요' }]
      : solo?.cpu ? [{ c: 1, name: nick(), tag: '나' }, { c: 2, name: '컴퓨터' }] : [{ c: 1, name: NAME[1] }, { c: 2, name: NAME[2] }]
    rows.forEach((r, i) => {
      const el = $('p' + (i + 1)), on = turn === r.c, p = view.plate(st, r.c)
      el.classList.toggle('on', on || (!act && g.result?.winner === r.c)); el.style.setProperty('--c', hex(G.colors[r.c]))
      el.querySelector('b').textContent = r.name; el.querySelector('strong').textContent = p.score
      const lf = el.querySelector('.left'), k = p.pips ? p.pips.join('/') : ''
      if (lf.dataset.k !== k) { lf.dataset.k = k; lf.replaceChildren(...Array.from({ length: p.pips?.[1] ?? 0 }, (_, q) => Object.assign(document.createElement('i'), { className: q < p.pips[0] ? '' : 'out' }))) }
      const sm = el.querySelector('small'); sm.textContent = r.bad || p.sub || (r.tag ?? ''); sm.classList.toggle('bad', !!r.bad)
      const time = on && room && !act ? room.left : null
      el.querySelector('time').textContent = time == null ? '' : Math.ceil(time / 1000)
      el.querySelector('.bar').style.transform = `scaleX(${time == null ? (on ? 1 : 0) : time / turnMs})`
      el.classList.toggle('hurry', time != null && time <= 10000)
    })
  }
  function status() {
    const g = game()
    if (!g) return
    let t = ''
    if (!g.result && !act) { const st = at(g); t = g.can && !(G.Dealer && st.phase !== 'bet') ? (room || solo?.cpu ? '' : NAME[st.turn] + ': ') + view.status(st) : `${G.Dealer && at(g).phase !== 'bet' ? '카드를 나누는 중' : `${room ? '상대' : '컴퓨터'} 차례예요`}` }
    $('status').textContent = t
  }
  function over(g) {
    const key = g.result && !act ? `${g.id}:${g.moves.length}` : null
    if (!key) { overKey = dismissed = null; clearTimeout(overT); $('over').hidden = true; return }
    const w = g.result.winner, mine = api.mine, won = w === mine, st = at(g)
    $('overTitle').textContent = !w ? '비겼어요' : mine ? (won ? '이겼어요' : '졌어요') : `${NAME[w]} 승리`
    const reason = { resign: won ? '상대가 기권했어요' : '기권했어요', time: won ? '상대의 시간이 다 됐어요' : '시간이 다 됐어요', left: '상대가 나갔어요' }[g.result.type] ?? view.result(st, mine || 1)
    if (room) {
      $('overText').textContent = room.gone ? (g.result.type === 'left' ? reason : reason + '. 상대는 나갔어요') : room.peerAgain && !room.again ? '상대가 한 판 더 하자고 해요' : reason
      $('again').textContent = room.gone ? '새 상대 찾기' : room.again ? '상대를 기다리는 중' : '한 판 더'; $('again').disabled = room.again && !room.gone
    } else { $('overText').textContent = reason; $('again').textContent = '한 판 더'; $('again').disabled = false }
    if (room?.peerAgain && !room.again) dismissed = null
    if (key !== overKey) {
      overKey = key; clearTimeout(overT)
      if (w && (won || !mine)) { sfx.great(); view.cheer?.(w) } else if (w) sfx.bad()
      overT = setTimeout(() => { $('over').hidden = false }, 900)
    } else if (dismissed === key) $('over').hidden = true
    else if (room?.peerAgain) $('over').hidden = false
  }

  function show(s) { document.body.dataset.screen = s; layout(); view.screen?.(s) }
  function layout() {
    const s = screen(), narrow = innerWidth < 760
    if (s === 'game') stage.setInset(view.inset?.(narrow) ?? (narrow ? { left: 0, right: 0, top: 122, bottom: 76 } : { left: 0, right: 0, top: innerHeight < 480 ? 50 : 84, bottom: innerHeight < 480 ? 46 : 74 }))
    else if (narrow) stage.setInset({ left: 0, right: 0, top: 0, bottom: Math.min($(s).offsetHeight - 60, innerHeight * 0.68) })
    else stage.setInset({ left: 400, right: 0, top: 0, bottom: 0 })
  }
  addEventListener('resize', layout)
  let toastT
  function toast(text) { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), 2200) }

  // ---------- 온라인 ----------
  let online = false
  const net = new Net((ok) => { online = ok; if (ok) room?.broadcast() })
  const lobby = new Lobby({
    id: me, rules: Object.keys(RULES), send: (r, m) => net.pub(`${K}/lobby/${r}`, m), newRoom: () => rand(12),
    onCount: () => { for (const el of document.querySelectorAll('[data-wait]')) { const n = lobby.count(el.dataset.wait); el.textContent = n ? `${n}명 기다리는 중` : '' } },
    onMatch: (m) => { matchedAt = Date.now(); enter({ ...m, code: m.room, kind: 'quick' }) },
  })
  for (const r of Object.keys(RULES)) net.sub(`${K}/lobby/${r}`, (m) => lobby.receive(r, m))
  function enter({ code, host, rule, expect = null, kind, saved }) {
    roomKind = kind; const topic = roomTopic = `${K}/room/${code}`
    net.sub(topic, (m) => room?.receive(m))
    room = new Room({ id: me, name: nick(), host, rule, expect, saved, game: G.rules, turnMs, isOnline: () => online, send: (m) => net.pub(topic, m), onChange: onRoom, onLive: (d) => { if (!act) view.live?.(d) }, ...(G.Dealer ? { extra: () => hands[room?.myColor]?.deck ?? null, onExtra: (x) => { if (x !== peerDeck) { peerDeck = x; setTimeout(pump) } } } : {}) })
    onRoom()
  }
  function onRoom() {
    if (!room) return
    if (room.full) { quit(); return toast('이미 두 사람이 하고 있는 방이에요') }
    session.set('room', { id: me, code: roomTopic.split('/').at(-1), kind: roomKind, state: room.snapshot() })
    if (room.g) pump()
    else if (room.gone) { quit(); toast('상대가 나갔어요') }
  }
  function dropRoom() { if (!room) return; room.leave(); net.unsub(roomTopic); room = null; peerDeck = null; hands = {}; handsId = null; session.set('room', null); session.set('hand', null) }
  function quit() {
    lobby.stop(); dropRoom(); solo = null; act = null; turnKey = null; overKey = dismissed = null; matchedAt = 0
    clearTimeout(cpuT); clearTimeout(overT); $('over').hidden = true
    show('home'); newDemo()
  }
  function seek(r) { clearDemo(); waiting('상대를 찾고 있어요', `${RULES[r].name}로 기다리는 중이에요. 누가 들어오면 바로 시작돼요.`); lobby.seek(r); newDemo() }
  function waiting(title, text, link) { $('waitTitle').textContent = title; $('waitText').textContent = text; $('linkBox').hidden = !link; $('link').value = link ?? ''; show('wait') }
  function hostInvite(code, r, saved) {
    waiting('친구를 불러오세요', `이 링크를 열면 바로 ${RULES[r].name}로 시작돼요.`, `${location.origin}${location.pathname}?room=${code}`)
    enter({ code, host: true, rule: r, kind: 'invite', saved })
  }

  // ---------- 버튼 ----------
  const rule = () => document.querySelector('[name=rule]:checked').value, nick = () => cleanName($('nick').value)
  $('nick').value = local.get('nick') ?? '손님' + (100 + Math.floor(Math.random() * 900)); local.set('nick', $('nick').value)
  $('nick').onchange = () => { $('nick').value = nick(); local.set('nick', nick()) }
  const theme = themeOf(local.get('theme'))
  document.querySelector(`[name=theme][value=${theme}]`).checked = true
  document.querySelectorAll('[name=theme]').forEach((r) => { r.onchange = () => { local.set('theme', r.value); setTheme(r.value); newDemo() } })
  if (Object.hasOwn(RULES, local.get('rule') ?? '')) document.querySelector(`[name=rule][value=${local.get('rule')}]`).checked = true
  document.querySelectorAll('[name=rule]').forEach((r) => { r.onchange = () => { local.set('rule', rule()); newDemo() } })
  $('quick').onclick = () => seek(rule()); $('invite').onclick = () => hostInvite(rand(8), rule()); $('cancel').onclick = quit
  const begin = (cpu) => { clearDemo(); solo = { rule: rule(), moves: [], n: (begin.n = (begin.n ?? 0) + 1), cpu, seed: rand(10) }; pump() }
  $('local').onclick = () => begin(false); $('cpu').onclick = () => begin(true)
  $('copy').onclick = async () => {
    const url = $('link').value
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { return await navigator.share({ title: `${G.title} 한 판 할래?`, url }) } catch (e) { if (e.name === 'AbortError') return } }
    try { await navigator.clipboard.writeText(url) } catch { $('link').select(); document.execCommand('copy') }
    $('copy').textContent = '복사했어요'; setTimeout(() => { $('copy').textContent = '링크 복사' }, 1600)
  }
  const soundLabel = () => { $('sound').textContent = sound ? '소리 끄기' : '소리 켜기' }
  $('sound').onclick = () => { sound = !sound; local.set('sound', sound); soundLabel() }; soundLabel()
  function twice(btn, label, need, go) { let t = 0; btn.onclick = () => { if (!need() || t) { clearTimeout(t); t = 0; btn.textContent = label; return go() } btn.textContent = '정말요?'; t = setTimeout(() => { t = 0; btn.textContent = label }, 2500) } }
  twice($('resign'), '기권', () => true, () => room?.resign()); twice($('leave'), '나가기', () => room?.playing, quit)
  $('again').onclick = () => { if (solo) return begin(solo.cpu); if (room.gone) { const r = room.rule; quit(); return seek(r) } room.rematch() }
  $('look').onclick = () => { dismissed = overKey; $('over').hidden = true }; $('home2').onclick = quit

  // ---------- 시간 ----------
  ticker(() => {
    if (document.hidden && act) advance(1)
    lobby.tick(); room?.tick()
    if (room?.g) refresh()
    if (!act && !document.hidden && (turnKey === null || String(turnKey).startsWith('auto')) && game()) pump()
    if (room && !room.g && roomKind === 'quick' && Date.now() - matchedAt > 12000) { const r = room.rule; dropRoom(); seek(r) }
    if (screen() === 'wait' && !online && performance.now() > 12000) $('waitText').textContent = '서버에 연결하는 중이에요. 인터넷 연결을 확인해 주세요.'
  })
  const clearDemo = () => { demo = null; act = null; turnKey = null; clearTimeout(cpuT) }
  function newDemo() { if (solo || room?.g) return; const n = (newDemo.n = (newDemo.n ?? 0) + 1); clearDemo(); demo = { rule: rule(), moves: [], n, cpu: true, seed: rand(8) }; pump() }

  setTheme(theme)
  if (import.meta.env.DEV) window.__g = { stage, view, api, pump, get room() { return room }, get solo() { return solo }, get act() { return act }, state: () => { const g = game(); return g && at(g) }, game, ai, replay }
  const code = new URLSearchParams(location.search).get('room'), saved = session.get('room')
  if (code) history.replaceState(null, '', location.pathname)
  if (code && /^[a-z0-9]{4,20}$/.test(code) && saved?.code !== code) {
    waiting('친구 방에 들어가는 중', '방을 만든 친구가 접속해 있으면 바로 시작돼요.')
    enter({ code, host: false, rule: Object.keys(RULES)[0], kind: 'invite' })
  } else if (saved?.state) {
    me = lobby.id = saved.id; matchedAt = Date.now()
    const { host, rule: r, expect } = saved.state
    if (host && saved.kind === 'invite' && !saved.state.g) hostInvite(saved.code, r, saved.state)
    else { if (!saved.state.g) waiting('상대와 연결하는 중', '잠시만 기다려 주세요.'); enter({ code: saved.code, host, rule: r, expect, kind: saved.kind, saved: saved.state }) }
  } else show('home')
  newDemo()
  stage.renderer.setAnimationLoop(() => stage.frame())
}

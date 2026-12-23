// 여러 명이 하는 게임의 진행: 사람 모으기, 친구 초대, 컴퓨터, 한 화면에서, 다시 이어 하기
import { cleanName } from './match.js'
import { Net, rand, ticker } from './net.js'
import { Stage, hex } from './stage.js'
import { sfx, setSound } from './app.js'
import './base.css'
import './crowd.css'

const $ = (id) => document.getElementById(id), make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
const shell = (G) => `
<div id="stage" aria-hidden="true"></div>
<main id="home" class="panel">
  <h1>${G.title}</h1><p class="lead">${G.lead}</p>
  <fieldset class="rules"><legend>경기</legend>
    ${Object.entries(G.RULES).map(([k, r], i) => `<label><input type="radio" name="rule" value="${k}" ${i ? '' : 'checked'}><span class="rname">${r.name}</span><span class="wait" data-wait="${k}"></span><span class="rdesc">${r.desc}</span></label>`).join('')}
  </fieldset>
  <fieldset class="themes" style="--n:${Object.keys(G.themes).length}"><legend>디자인</legend>
    ${Object.entries(G.themes).map(([k, t], i) => `<label><input type="radio" name="theme" value="${k}" ${i ? '' : 'checked'}><i style="background-image:${t.swatch}"></i><span>${t.name}</span></label>`).join('')}
  </fieldset>
  <label class="nick">닉네임 <input id="nick" maxlength="10" autocomplete="off" spellcheck="false"></label>
  <div class="go"><button id="quick" class="primary">같이 할 사람 찾기</button><button id="invite">친구 초대</button></div>
  <div class="count"><span id="countL">인원</span><div role="group" aria-labelledby="countL"><button id="less" aria-label="한 명 줄이기">−</button><output id="count"></output><button id="more1" aria-label="한 명 늘리기">+</button></div><button id="cpu">컴퓨터랑</button><button id="local">한 화면에서</button></div>
  <a class="more" href="../">다른 게임</a>
</main>
<section id="wait" class="panel" aria-live="polite">
  <h2 id="waitTitle"></h2><p id="waitText"></p>
  <ul id="who"></ul>
  <div id="linkBox"><input id="link" readonly aria-label="초대 링크"><button id="copy" class="primary">링크 복사</button></div>
  <div id="hostBox"><button id="mix">팀 섞기</button><div class="row"><button id="bot">컴퓨터 넣기</button><button id="nobot">컴퓨터 빼기</button></div><button id="start" class="primary">시작하기</button></div>
  <button id="cancel">그만두기</button>
</section>
<section id="game">
  <div id="seats">${Array.from({ length: G.max }, () => '<div class="seat" hidden><i class="dot"></i><b></b><strong></strong><small></small><em></em><span class="bar"></span></div>').join('')}</div>
  <div id="status" role="status"></div><div id="hud">${G.hud ?? ''}</div>
  <nav>${G.nav ?? ''}<button id="sound">소리 끄기</button><button id="leave">나가기</button></nav>
</section>
<section id="over" role="dialog" aria-labelledby="overTitle" hidden>
  <h2 id="overTitle"></h2><ol id="overList"></ol><button id="again" class="primary">한 판 더</button>
  <div class="row"><button id="look">판 보기</button><button id="home2">처음으로</button></div>
</section>
<div id="toast" role="alert"></div>`

export function runCrowd(G) {
  const { RULES, Table, max } = G, K = G.net, turnMs = G.turnMs ?? 30000
  const store = (s) => ({ get: (k) => { try { return JSON.parse(s.getItem(`${K}:${k}`)) } catch { return null } }, set: (k, v) => { try { v == null ? s.removeItem(`${K}:${k}`) : s.setItem(`${K}:${k}`, JSON.stringify(v)) } catch {} } })
  const local = store(localStorage), session = store(sessionStorage)
  document.body.dataset.screen = 'home'; document.body.insertAdjacentHTML('afterbegin', shell(G))
  if (G.teams) $('nick').parentElement.before(make('div', { className: 'count team' }, ...document.querySelector('.count').childNodes)), document.querySelector('.count:not(.team)').remove(), document.querySelector('.go').after(make('div', { className: 'row' }, $('cpu'), $('local')))
  let me = rand(12), table = null, mode = null, demo = null, topic = null // mode: online, cpu, local
  let disp = null, queue = [], act = null, turnKey = null, holes = {}, dismissed = null, overKey = null, overT, seeking = null, joinedAt = 0
  const screen = () => document.body.dataset.screen, playing = () => !!table?.on, cur = () => (playing() ? table : demo)

  // ---------- 장면 ----------
  const stage = new Stage($('stage'))
  const api = {
    live: (d) => table?.live(d), stage, $, sfx, toast, refresh, play: (m) => { if (act || queue.length || !canPlay()) return false; const ok = table.play(m); if (ok) turnKey = null; return ok },
    get mine() { return playing() && mode !== 'local' ? table.seat : -1 }, get demo() { return !playing() }, get hotseat() { return mode === 'local' && playing() }, get busy() { return !!act }, get pending() { return !!table?.pending },
    hole: (i) => holes[(act ?? disp)?.key]?.[i] ?? null, name: (i) => cur()?.seats[i]?.name ?? '', seats: () => [...document.querySelectorAll('.seat')], rebuild: () => setTheme(themeKey),
  }
  const canPlay = () => playing() && disp && disp.key === table.handKey && disp.n === table.moves.length && disp.st.turn >= 0 && (mode === 'local' || disp.st.turn === table.seat) && !table.pending
  const view = new G.View(api)
  let themeKey = Object.hasOwn(G.themes, local.get('theme') ?? '') ? local.get('theme') : Object.keys(G.themes)[0]
  const setTheme = (k) => { themeKey = k; stage.setTheme(G.themes[k], (T) => view.build(T)); act = null; turnKey = null; if (cur()) jump() }
  stage.onTick = (dt) => { advance(dt); view.tick?.(dt) }; stage.onResize = () => view.resize?.()

  const at = (t, n = t.moves.length) => t.replay(t.before, t.moves.slice(0, n))
  function jump() { const t = cur(); act = null; queue = []; keep(t); disp = { key: t.handKey, n: t.moves.length, st: t.state }; turnKey = null; view.place(disp.st, true); pump() }
  function keep(t) { // 다음 판 카드가 지난 판 장면에 섞이지 않게 판마다 따로 기억한다
    if (!t.hole) return
    const h = (holes[t.handKey] ??= {}); t.seats.forEach((_, i) => { if (!h[i] && (t !== table || mode === 'local' || i === t.seat)) h[i] = t.hole(i) }); const ks = Object.keys(holes); if (ks.length > 4) delete holes[ks[0]]
  }
  function feed() {
    const t = cur(); if (!t?.on) return
    keep(t); const key = t.handKey; let last = queue.at(-1) ?? act ?? disp
    if (!last || (last.key !== key && t.moves.length > 3) || (last.key === key && t.moves.length - last.n > 8)) return jump()
    if (last.key !== key) { last = { key, n: 0, st: at(t, 0), deal: true }; queue.push(last) }
    for (let n = last.n + 1; n <= t.moves.length; n++) queue.push({ key, n, m: t.moves[n - 1], prev: at(t, n - 1), st: at(t, n) })
  }
  function advance(dt) {
    if (!act) return
    act.t += dt * (queue.length > 2 ? 2.2 : 1); act.update?.(Math.min(act.t, act.dur), dt)
    if (act.t < act.dur) return
    act.end?.(); disp = { key: act.key, n: act.n, st: act.st }; act = null; view.place(disp.st); pump()
  }
  function pump() {
    feed()
    if (act) return refresh()
    const q = queue.shift()
    if (q) { turnKey = null; view.turn(q.prev ?? q.st, 'busy'); act = { ...q, t: 0, dur: q.st.dur }; if (q.deal && !view.deal) view.place(q.st, true); Object.assign(act, q.deal ? view.deal?.(q.st) : view.play(q.prev, q.m, q.st)); return refresh() }
    if (!disp) return
    const how = disp.st.phase === 'end' ? 'end' : canPlay() ? 'me' : 'peer', key = `${disp.key}|${disp.n}|${how}`
    if (key !== turnKey) { turnKey = key; view.turn(disp.st, how) }
    refresh()
  }
  function refresh() {
    if (!playing() || !disp) return
    if (screen() !== 'game') show('game')
    const st = act?.st ?? disp.st, turn = act ? act.prev?.turn ?? -1 : st.turn
    api.seats().forEach((el, i) => {
      const s = table.seats[i]; el.hidden = !s; if (!s) return
      const p = view.plate(st, i), on = i === turn && st.phase !== 'end', q = [el.querySelector('b'), el.querySelector('strong'), el.querySelector('small'), el.querySelector('em')], away = table.isAway(s.id) && !st.gone?.[i], text = [s.name, p.score, away ? '연결 끊김' : p.sub, p.tag ?? '']
      q.forEach((e, k) => { if (e.textContent !== String(text[k])) e.textContent = text[k] }); el.style.setProperty('--c', hex(G.colors[i]))
      el.className = ['seat', on && 'on', i === table.seat && mode !== 'local' && 'mine', p.dim && 'dim', p.win && 'win', away && 'away'].filter(Boolean).join(' ')
      const time = on && mode === 'online' && !act ? table.left : null; el.querySelector('.bar').style.transform = `scaleX(${time == null ? (on ? 1 : 0) : time / turnMs})`; el.classList.toggle('hurry', time != null && time < 10000)
    })
    $('status').textContent = view.status(st); over()
  }
  /** 컴퓨터랑 할 때는 내가 떨어지면 거기서 끝 */
  const lost = () => mode === 'cpu' && disp && G.isOut?.(disp.st, table.seat)
  function over() {
    const end = !act && !queue.length && disp && (disp.st.phase === 'end' || lost()), key = end ? disp.key : null
    if (!key) { overKey = dismissed = null; clearTimeout(overT); $('over').hidden = true; return }
    const r = G.ranks(disp.st), mine = api.mine, first = r.flatMap((v, i) => (v === 1 ? [i] : [])), names = first.map(api.name).join(', '), won = mine >= 0 && r[mine] === 1
    $('overTitle').textContent = mine < 0 ? `${names} 승리` : won ? (first.length > 1 && !G.teams ? '공동 1등이에요' : '이겼어요') : G.lostText?? `${r[mine]}등이에요`
    const wait = mode === 'online' && !table.host; $('again').disabled = wait; $('again').textContent = wait ? '방장이 시작하길 기다리는 중' : '한 판 더'
    if (key === overKey) { if (dismissed === key) $('over').hidden = true; return }
    overKey = key; clearTimeout(overT)
    $('overList').replaceChildren(...r.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map(([v, i]) => make('li', { className: i === mine ? 'mine' : '' }, make('span', { textContent: G.teams ? G.teams[i % 2] : `${v}등` }), make('b', { textContent: api.name(i) }), make('span', { textContent: view.final(disp.st, i) }))))
    if (won || mine < 0) { sfx.great(); view.cheer?.(first[0]) } else sfx.bad()
    overT = setTimeout(() => { $('over').hidden = false }, 900)
  }
  function show(s) { document.body.dataset.screen = s; layout(); view.screen?.(s) }
  function layout() {
    const s = screen(), narrow = innerWidth < 760
    if (s === 'game') stage.setInset(view.inset(narrow)); else if (narrow) stage.setInset({ left: 0, right: 0, top: 0, bottom: Math.min($(s).offsetHeight - 60, innerHeight * 0.68) }); else stage.setInset({ left: 400, right: 0, top: 0, bottom: 0 })
  }
  addEventListener('resize', layout)
  let toastT
  function toast(text) { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), 2200) }

  // ---------- 사람 모으기 ----------
  let online = false
  const net = new Net((ok) => { online = ok; if (ok) table?.broadcast() }), open = Object.fromEntries(Object.keys(RULES).map((r) => [r, new Map()])), say = (r, m) => net.pub(`${K}/lobby/${r}`, { ...m, from: me })
  for (const r of Object.keys(RULES)) net.sub(`${K}/lobby/${r}`, (m) => { if (m.from === me) return; if (m.t === 'open' && /^[a-z0-9]{4,20}$/.test(m.room) && Number.isInteger(m.n) && open[r].size < 200) open[r].set(m.room, { n: m.n, size: m.size ?? max, at: Date.now() }); else if (m.t === 'shut') open[r].delete(m.room) })
  function enter({ code, host, r, kind, size, saved }) {
    quitTable(); mode = 'online'; topic = `${K}/room/${code}`; joinedAt = Date.now()
    table = new Table({ id: me, name: nick(), code, host, rule: r, kind, size, saved, turnMs, isOnline: () => online, send: (m) => net.pub(topic, m), onChange }); table.onLive = (d) => { if (!act && !queue.length) view.live?.(d) }; net.sub(topic, (m) => table?.receive(m)); onChange()
  }
  let was = false
  function onChange() {
    const t = table; if (!t) return
    if (mode === 'online') {
      if (t.full) { quit(); return toast('자리가 다 찼어요') }
      session.set('room', { id: me, code: t.code, kind: t.kind, state: t.snapshot() })
      if (!t.on) { if (was) { was = false; reset() } return waitRoom() }
    }
    if (!was) { was = true; reset() }
    setTimeout(pump)
  }
  function reset() { act = null; queue = []; disp = null; holes = {}; // 시연 판의 패가 진짜 경기에 섞이지 않게 비운다
    turnKey = null; $('over').hidden = true; overKey = dismissed = null; if (!playing()) newDemo() }
  function waitRoom() {
    const t = table, n = t.players.length, max = t.size, invite = t.kind === 'invite', s = t.startAt ? Math.ceil(Math.max(0, t.startAt - Date.now()) / 1000) : null
    $('waitTitle').textContent = !t.hostId ? '들어가는 중' : invite ? '친구를 불러오세요' : '사람을 모으는 중'
    $('waitText').textContent = !online && performance.now() > 12000 ? '서버에 연결하는 중이에요. 인터넷 연결을 확인해 주세요.' : !t.hostId ? '방을 만든 친구가 접속해 있으면 바로 들어가요.' : s != null ? `${s}초 뒤에 시작해요. ${G.teams && max > 2 ? '모자란 자리는 컴퓨터가 채워요.' : `최대 ${max}명까지 들어올 수 있어요.`}` : `${RULES[t.rule].name}, 최대 ${max}명. ${t.host ? (invite ? '링크를 보내고 다 모이면 시작하세요.' : '한 명만 더 오면 시작할 수 있어요.') + (G.teams && max > 2 ? ' 모자라면 컴퓨터가 채워요.' : '') : '방장이 시작하면 바로 시작돼요.'}`
    $('who').replaceChildren(...t.players.map((p, i) => make('li', { className: p.away ? 'away' : '' }, make('b', { textContent: p.name }), make('span', { textContent: [G.teams?.[i % 2], p.id === me && '나', p.id === t.hostId && '방장', p.bot && '컴퓨터', p.away && '연결 끊김'].filter(Boolean).join(' · ') }))))
    $('linkBox').hidden = !invite || !t.hostId; $('link').value = `${location.origin}${location.pathname}?room=${t.code}`; $('hostBox').hidden = !t.host; $('start').disabled = t.players.filter((p) => !p.away).length < 2; $('mix').hidden = !G.teams || n < 2; $('bot').disabled = n >= max; $('nobot').disabled = !t.players.some((p) => p.bot)
    if (screen() !== 'wait') show('wait')
  }
  function seek(r, size = seats()) { quitTable(); seeking = { r, size, at: Date.now() }; $('waitTitle').textContent = '사람을 찾고 있어요'; $('waitText').textContent = '열려 있는 테이블을 찾는 중이에요.'; $('who').replaceChildren(); $('linkBox').hidden = $('hostBox').hidden = true; show('wait') }
  /** 열린 테이블이 있으면 들어가고, 없으면 새로 연다. 혼자 연 테이블끼리는 하나로 합친다 */
  function find() {
    const n = Date.now(); for (const m of Object.values(open)) for (const [k, v] of m) if (n - v.at > 7000) m.delete(k)
    for (const el of document.querySelectorAll('[data-wait]')) { const c = [...open[el.dataset.wait].values()].reduce((a, v) => a + v.n, 0); el.textContent = c ? `${c}명 기다리는 중` : '' }
    const pick = (r, size, bad) => [...open[r]].filter(([k, v]) => v.size === size && v.n < size && k !== bad).sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1))[0]
    if (seeking && n - seeking.at > 2600 && online) { const { r, size, bad } = seeking, t = pick(r, size, bad); seeking = null; enter(t ? { code: t[0], host: false, r, size, kind: 'quick' } : { code: rand(12), host: true, r, size, kind: 'quick' }) }
    if (table?.kind !== 'quick' || mode !== 'online' || table.on) return
    if (!table.hostId) { if (n - joinedAt > 9000) { const { rule: r, code, size } = table; seek(r, size); seeking.bad = code } return }
    if (!table.host) return
    if (table.people.length === 1 && !table.players.some((p) => p.bot)) { const o = pick(table.rule, table.size, table.code); if (o && (o[1].n > 1 || o[0] < table.code)) return enter({ code: o[0], host: false, r: table.rule, size: table.size, kind: 'quick' }) }
    if (n - (find.last ?? 0) > 2000) { find.last = n; say(table.rule, { t: 'open', room: table.code, n: table.people.length, size: table.size }) }
  }
  function quitTable() {
    seeking = null; if (table && mode === 'online') { table.leave(); if (table.host) say(table.rule, { t: 'shut', room: table.code }); net.unsub(topic); session.set('room', null) }
    table = null; mode = null; was = false
  }
  function quit() { quitTable(); clearTimeout(overT); show('home'); reset() }

  // ---------- 혼자, 한 화면에서 ----------
  function begin(kind) {
    quitTable(); mode = kind; table = solo(kind, count()); table.onChange = onChange; table.start()
  }
  function solo(kind, n) {
    const t = new Table({ id: me, name: kind === 'local' ? G.localName(0) : kind === 'demo' ? '알파' : nick(), code: 'solo', host: true, rule: rule(), turnMs: Infinity, open: kind === 'local', size: n })
    for (let i = 1; i < n; i++) if (kind === 'local') t.players.push({ id: 'p' + i, name: G.localName(i), bot: false, pub: '', away: false }); else t.addBot()
    if (kind === 'demo') t.players[0] = { ...t.players[0], id: 'bot9', bot: true }
    return t
  }
  function newDemo() { if (playing()) return; demo = solo('demo', count()); demo.onChange = () => { if (!playing()) setTimeout(pump) }; demo.start(); act = null; queue = []; disp = null; holes = {}; pump() }

  // ---------- 버튼 ----------
  const rule = () => document.querySelector('[name=rule]:checked').value, nick = () => cleanName($('nick').value), sizes = G.sizes, count = () => sizes[size], seats = () => (G.teams ? count() : max) // 팀전은 고른 인원으로 방을 연다
  let size = Math.max(0, sizes.indexOf(local.get('count') ?? G.size)); const setSize = (v) => { size = Math.min(sizes.length - 1, Math.max(0, v)); $('count').textContent = G.teams ? (count() > 2 ? '2대2' : '1대1') : `${count()}명`; $('less').disabled = !size; $('more1').disabled = size === sizes.length - 1; local.set('count', count()) }
  $('less').onclick = () => { setSize(size - 1); newDemo() }; $('more1').onclick = () => { setSize(size + 1); newDemo() }; setSize(size)
  $('nick').value = local.get('nick') ?? '손님' + (100 + Math.floor(Math.random() * 900)); local.set('nick', $('nick').value); $('nick').onchange = () => { $('nick').value = nick(); local.set('nick', nick()) }
  document.querySelector(`[name=theme][value=${themeKey}]`).checked = true
  document.querySelectorAll('[name=theme]').forEach((r) => { r.onchange = () => { local.set('theme', r.value); setTheme(r.value) } })
  if (Object.hasOwn(RULES, local.get('rule') ?? '')) document.querySelector(`[name=rule][value=${local.get('rule')}]`).checked = true
  document.querySelectorAll('[name=rule]').forEach((r) => { r.onchange = () => { local.set('rule', rule()); newDemo() } })
  $('quick').onclick = () => seek(rule()); $('invite').onclick = () => enter({ code: rand(8), host: true, r: rule(), size: seats(), kind: 'invite' }); $('cancel').onclick = quit; $('cpu').onclick = () => begin('cpu'); $('local').onclick = () => begin('local')
  $('bot').onclick = () => table?.addBot(); $('nobot').onclick = () => table?.dropBot(); $('start').onclick = () => table?.start(); $('mix').onclick = () => table?.mix()
  $('copy').onclick = async () => {
    const url = $('link').value
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { return await navigator.share({ title: `${G.title} 같이 할래?`, url }) } catch (e) { if (e.name === 'AbortError') return } }
    try { await navigator.clipboard.writeText(url) } catch { $('link').select(); document.execCommand('copy') }
    $('copy').textContent = '복사했어요'; setTimeout(() => { $('copy').textContent = '링크 복사' }, 1600)
  }
  let sound = local.get('sound') ?? true; const soundLabel = () => { setSound(sound); $('sound').textContent = sound ? '소리 끄기' : '소리 켜기' }; $('sound').onclick = () => { sound = !sound; local.set('sound', sound); soundLabel() }; soundLabel()
  let sure = 0; $('leave').onclick = () => { clearTimeout(sure); if (!sure && mode === 'online' && table.state?.phase !== 'end' && api.mine >= 0) { $('leave').textContent = '정말요?'; sure = setTimeout(() => { sure = 0; $('leave').textContent = '나가기' }, 2500); return } sure = 0; $('leave').textContent = '나가기'; quit() }
  $('again').onclick = () => { if (mode !== 'online') return begin(mode); if (!table.start()) { table.lobby(); toast('같이 할 사람이 모이면 시작할 수 있어요') } }
  $('look').onclick = () => { dismissed = overKey; $('over').hidden = true }; $('home2').onclick = quit

  // ---------- 시간 ----------
  let beat = 0
  ticker(() => {
    beat++
    if (document.hidden && act) advance(0.25)
    if (mode === 'online' || (table && !document.hidden && !lost())) table?.tick()
    if (demo && !playing() && !document.hidden) { demo.tick(); if (demo.state.phase === 'end' && !act && !queue.length && demo.now() - demo.ready > 4000) newDemo() }
    if (beat % 4 === 0) { find(); if (table && !table.on && mode === 'online') waitRoom() }
    if (playing()) refresh()
  }, 250)

  const link = new URLSearchParams(location.search).get('room'), saved = session.get('room')
  if (link) history.replaceState(null, '', location.pathname)
  setTheme(themeKey); newDemo()
  if (import.meta.env.DEV) window.__g = { stage, view, api, pump, get table() { return table }, get demo() { return demo }, get act() { return act }, get disp() { return disp }, get queue() { return queue }, state: () => (act?.st ?? disp?.st) }
  if (link && /^[a-z0-9]{4,20}$/.test(link) && saved?.code !== link) enter({ code: link, host: false, r: Object.keys(RULES)[0], kind: 'invite' })
  else if (saved?.state) { me = saved.id; enter({ code: saved.code, host: saved.state.host, r: saved.state.rule, kind: saved.kind, saved: saved.state }) } else show('home')
  stage.renderer.setAnimationLoop(() => stage.frame())
}

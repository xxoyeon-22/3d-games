import { Renderer, TIERS } from './engine/render.js'
import { World, LIM } from './engine/world.js'
import { Player } from './engine/player.js'
import { Person } from './engine/people.js'
import { Audio } from './engine/audio.js'
import { Game } from './engine/game.js'
import { UI, h } from './engine/ui.js'
import { Pad } from './engine/pad.js'
import { PAT, NAME, alive, load as burn, lasts, hope, fresh as blank } from './engine/fuel.js'
import { DOCS, TRUTH } from './story/docs.js'
import { STORY, label } from './story/index.js'
const el = document.getElementById('view'), q = new URLSearchParams(location.search), touch = matchMedia('(pointer: coarse)').matches
const load = h('div', { id: 'load' }, h('div', {}, '문을 여는 중', h('i', {}, h('b')))); document.body.append(load)
const fail = (m) => { load.replaceChildren(h('div', {}, m)) }
let R; try { R = new Renderer(el) } catch { fail('이 기기에서는 3D 화면을 열 수 없어요.'); throw new Error('no webgl2') }
const W = new World(R), P = new Player(R, W, el), A = new Audio(W), ui = new UI(), g = new Game(R, W, P, A, ui); g.story = STORY
if (touch) document.body.classList.add('touch')
// ---------- 설정 ----------
const S = g.save_.set; Object.assign(S, { tier: 'auto', sens: 1, bright: 1, music: 0.8, voice: 0.7, text: 1, shake: 1, diff: 'normal', ...S })
const autoTier = () => { const m = navigator.deviceMemory ?? 8, gl = R.r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; if (/swiftshader|llvmpipe|software/i.test(n)) return 'low'; if (!touch) return /intel/i.test(n) && !/arc|iris/i.test(n) ? 'mid' : 'high'; if (/adreno.*(7[3-9]\d|8\d\d)|apple|immortalis|mali-g(71[05]|72\d|9\d\d)|xclipse/i.test(n)) return 'mid'; return m >= 6 ? 'mid' : 'low' }
const apply = () => { const t = S.tier === 'auto' ? autoTier() : S.tier; if (t !== R.tierName) R.tier(t); A.lite = t === 'low'; P.sens = S.sens; R.grade.exposure = 1.15 * S.bright; document.documentElement.style.setProperty('--k', S.text); P.shakeK = S.shake; if (A.c) { A.setVol('music', S.music); A.setVol('voice', S.voice) } else { A.vol.music = S.music; A.vol.voice = S.voice } g.write({ set: S }) }
apply()
// ---------- 메뉴 ----------
const li = (t, sub, on, dis) => { const b = h('button', { class: 'li', onclick: on }, t, sub ? h('small', {}, sub) : null); if (dis) b.disabled = true; return b }
const menu = (solid, ...c) => { ui.menu.classList.toggle('solid', !!solid); ui.menu.replaceChildren(h('div', {}, ...c)); ui.menu.classList.add('on') }, noMenu = () => ui.menu.classList.remove('on')
let state = 'load', paused = false
const go = async (id, b = 0, o = {}) => { A.start(); apply(); if (touch) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); noMenu(); state = 'play'; paused = false; g.truth = !!o.truth; const K = o.K ?? g.save_.K ?? blank(); g.write({ truth: g.truth, ch: id, beat: b, K, ...(o.K ? { flags: {} } : {}) }); P.lock(); ui.card.classList.remove('on'); g.fadeV = 0; g.start(g.index(id), b) }
const has = () => !!g.save_.ch, known = () => !!g.save_.cleared || (g.save_.ch && g.index(g.save_.ch) > g.index('N5')), name = (id) => label(STORY[g.index(id)], known()), back = (f) => { const b = li('돌아가기', null, f); b.dataset.back = 1; return b }
const DIFF = { easy: ['하', '여자가 천천히 알아챈다. 숨은 연료가 넉넉하고, 할 일마다 갈 곳이 함께 적힌다.'], normal: ['중', '권하는 난이도.'], hard: ['상', '여자가 멀리서 알아채고 빨리 걷는다. 연료가 빠듯하고, 힌트가 없다.'] }, ENDS = [['A', '이상 없음'], ['B', '이상 있음'], ['C', '여덟째 날'], ['D', '넉 줄'], ['E', '첫째 밤']]
function home() {
  state = 'title'; paused = false; g.cut(); ui.show(false); g.lock(true); document.exitPointerLock?.(); scene(); const s = g.save_, n = Object.keys(s.ends ?? {}).length, begin = () => tune(() => level(() => { wipe(); go('P', 0, { K: blank() }) }))
  menu(0, h('h1', {}, '이상 없음'), h('p', {}, '문 닫은 병원에서 보내는 일곱 밤'), has() ? li('이어하기', `${name(s.ch)}${s.truth ? ' · 눈을 뜨고' : ''} · 난이도 ${DIFF[S.diff][0]}`, () => go(s.ch, s.beat ?? 0, { truth: s.truth })) : null, li(has() ? '처음부터' : '시작', has() ? null : '두 시간 남짓. 헤드폰을 쓰고, 불을 끄고', () => (has() && !s.cleared ? menu(1, h('h2', {}, '처음부터 시작할까요?'), h('p', { class: 'note' }, '지금까지의 진행은 지워져요.'), li('처음부터', null, begin), back(home)) : begin())), s.cleared ? li('기록', `본 결말 ${n} / 5`, records) : null, li('설정', null, () => settings(home)), h('p', { class: 'note' }, touch ? '왼쪽을 끌어 걷고, 오른쪽을 끌어 둘러봅니다.' : 'WASD 걷기 · 마우스 보기 · E 또는 클릭으로 만지기 · 게임패드도 됩니다', h('br'), '중환자와 죽음을 다룹니다. 갑자기 큰 소리가 나는 장면은 거의 없지만, 마음이 힘든 날에는 다음에 해 주세요.'))
}
const wipe = () => { g.docs.clear(); g.write({ docs: [], snaps: {} }) }
/** 난이도 고르기 */
const level = (then) => menu(1, h('h2', {}, '난이도'), ...Object.entries(DIFF).map(([k, [t, d]]) => li(t, d, () => { S.diff = k; apply(); then() })), h('p', { class: 'note' }, '이야기는 모두 같아요. 하다가 설정에서 바꿀 수 있어요.'), back(home))
/** 끝을 본 뒤에 열리는 기록 */
function records() {
  const e = g.save_.ends ?? {}, only = Object.keys(e).some((k) => k !== 'E'); menu(1, h('h2', {}, '기록'), h('div', { class: 'ends' }, ...ENDS.map(([k, t], i) => h('div', { class: e[k] ? 'on' : '' }, h('small', {}, '결말 ' + (i + 1)), e[k] ? t : '———'))), li('날짜 고르기', '그날의 선택부터 다시', days), li('그 이레 동안', only ? '정말로 있었던 일' : '아직 다 보지 못했어요', truthPage, !only), li('눈을 뜨고 다시', '처음부터. 이번에는 전부 보입니다', () => level(() => { wipe(); go('P', 0, { truth: true, K: blank() }) })), back(home))
}
const days = () => { const sn = g.save_.snaps ?? {}, L = STORY.filter((c) => sn[c.id] && !c.end); menu(1, h('h2', {}, '날짜 고르기'), h('p', { class: 'note', style: 'margin:0 0 14px' }, '고른 날부터 이어집니다. 그 뒤의 선택은 새로 하게 돼요.'), ...(L.length ? L.map((c) => { const K = sn[c.id], n = alive(K).length, no = c.id !== 'P' && !hope(K, c.id, S.diff); return li(label(c, true), `연료 ${K.fuel}칸 · 불이 켜진 병실 ${n}` + (no ? ' · 연료가 모자란다' : ''), () => go(c.id, 0, { K, truth: g.save_.truth })) }) : [h('p', { class: 'note' }, '아직 없어요.')]), back(records)) }
const truthPage = () => menu(1, h('h2', {}, '그 이레 동안'), ...TRUTH.map(([a, b]) => h('div', { class: 'fact' }, h('b', {}, a), b)), back(records))
const range = (k, t, a, b) => { const i = h('input', { type: 'range', min: a, max: b, step: 0.05, value: S[k], 'aria-label': t }); i.oninput = () => { S[k] = +i.value; apply() }; return h('div', { class: 'row' }, t, i) }
/** 처음 한 번, 뒤에 보이는 복도로 화면 밝기를 맞춘다 */
const tune = (then) => { if (S.tuned) return then(); W.light('c3', 0.32, 0); menu(0, h('h2', {}, '밝기'), h('p', { class: 'ask' }, '복도 끝의 문이 겨우 보일 만큼 맞춰 주세요.'), range('bright', '밝기', 0.6, 2.2), li('이대로 시작', '나중에 설정에서 바꿀 수 있어요', () => { S.tuned = 1; apply(); then() })) }
function settings(to) {
  const seg = (k, t, o) => { const bs = o.map(([v, n]) => { const b = h('button', { onclick: () => { S[k] = v; apply(); bs.forEach((x, i) => x.classList.toggle('on', o[i][0] === v)) } }, n); if (S[k] === v) b.className = 'on'; return b }); return h('div', { class: 'row' }, t, h('div', { class: 'seg' }, ...bs)) }
  menu(1, h('h2', {}, '설정'), seg('diff', '난이도', Object.entries(DIFF).map(([k, v]) => [k, v[0]])), seg('tier', '화질', [['auto', '자동'], ...Object.entries(TIERS).map(([k, v]) => [k, v.name])]), range('bright', '밝기', 0.6, 2.2), range('sens', touch ? '시점 감도' : '마우스 감도', 0.3, 2.5), range('music', '음악', 0, 1), range('voice', '목소리', 0, 1), seg('text', '글자 크기', [[0.9, '작게'], [1, '보통'], [1.2, '크게'], [1.4, '아주 크게']]), seg('shake', '화면 흔들림', [[1, '켬'], [0, '끔']]), back(to))
}
function pause() {
  if (state !== 'play' || paused || g.modal || ui.menu.classList.contains('on')) return; paused = true; P.reset?.(); document.exitPointerLock?.(); A.c?.suspend()
  menu(1, h('h2', {}, g.chap ? label(g.chap, known()) : ''), cont(), g.hint && S.diff !== 'hard' ? li('힌트', null, (e) => { e.currentTarget.replaceChildren('힌트', h('small', {}, g.hint)) }) : null, li('마지막 저장부터 다시', null, () => { resume(); g.retry() }), li('설정', null, () => settings(() => { paused = false; pause() })), li('처음 화면으로', '진행은 저장되어 있어요', () => { A.c?.resume(); home() }))
}
const cont = () => { const b = li('계속하기', null, resume); b.dataset.back = 1; return b }
const resume = () => { noMenu(); paused = false; A.c?.resume(); P.lock() }
P.onPause = pause; addEventListener('visibilitychange', () => { if (document.hidden) pause() })
// ---------- 수첩 ----------
P.onNotes = ui.pN.onclick = () => { if (state === 'play' && !g.modal && g.ctl) book() }
function book(tab = 0) {
  A.play('paper0', { vol: 0.5 }); ui.modal(ui.book, (done) => {
    const body = h('div', { class: 'body' }), T = ['할 일', '사람들', '모은 종이', '안내도'], bs = T.map((t, i) => h('button', { onclick: () => show(i) }, t)); const show = (i) => {
      bs.forEach((b, k) => b.classList.toggle('on', k === i)); body.replaceChildren()
      if (i === 0) { const t = [...new Map(g.tasks.map((x) => [x.t, x])).values()], cur = g.goalText; body.append(h('div', { class: 'do' }, ...t.map((x) => (x.t === cur ? h('div', {}, '· ' + x.t) : h('div', {}, h('s', {}, '· ' + x.t))))), h('p', { class: 'note' }, S.diff === 'hard' ? '' : g.hint ?? '')) }
      if (i === 1) people(body)
      if (i === 2) { const ids = Object.keys(DOCS).filter((k) => g.docs.has(k)); body.append(...(ids.length ? ids.map((k) => li(DOCS[k].title, label(STORY[g.index(DOCS[k].chap ?? 'N' + DOCS[k].n)], 1), () => { done(); setTimeout(() => ui.doc(g.docOf(k)), 60) })) : [h('p', { class: 'note' }, '아직 없다.')])) }
      if (i === 3) { const c = h('canvas'); body.append(c); requestAnimationFrame(() => plan(c, P.level())) }
    }; setTimeout(() => show(tab)); return h('div', {}, h('div', { class: 'seg' }, ...bs), body, h('div', { class: 'foot' }, h('button', { class: 'close', onclick: done }, '덮는다'), h('button', { class: 'close', onclick: () => { done(); setTimeout(pause, 80) } }, '멈춤 · 설정')))
  })
}
/** 사람들: 방마다 켜진 불과 남은 연료 */
const ABOUT = { 301: '일흔여덟. 붉은 목도리를 뜬다. 넉 줄 남았다.', 302: '예순셋. 광부였다. 쿵, 쿵, 쿵은 ‘괜찮다’.', 303: '서른넷. 라디오 진행자였다. 눈으로 말한다.', 304: '마흔다섯. 삼 년째 잔다. 남편이 매일 두 시에 온다.', 305: '쉰여덟. 수진 씨의 어머니.', 306: '아홉 살. 벽을 세 번 치면 ‘잘 자’.', 307: '여덟 살. 9월 9일이 생일.' }
function people(body) {
  const K = g.K, eye = g.knows() || g.isDay, n = burn(K), d = lasts(K, Math.max(1, g.night)), met = g.night > 0 || g.beat > 2; body.append(...[...PAT, '307'].map((r) => { const on = K.on[r], z = r === '307' && !g.knows(); return h('div', { class: 'who' + (on ? '' : ' off') }, h('b', {}, r), h('span', {}, z ? '윤하은' : met ? NAME[r] : '—', h('small', {}, z ? (g.isDay ? '자고 있다.' : '잠겨 있다.') : met ? ABOUT[r] : '아직 만나지 못했다.')), h('i', {}, on ? '켜짐' : eye ? `${['', '첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째'][K.at?.[r] ?? +r - 300]} 밤` : '꺼짐')) }), h('p', { class: 'note', style: 'margin-top:18px' }, g.night > 0 ? `남은 연료 ${K.fuel}칸. 켜진 방 하나가 하루에 한 칸을 먹는다.${g.night < 6 ? ` 지금 ${n}칸씩이니, 9월 ${Math.min(9, Math.max(3 + g.night - (g.isDay ? 0 : 1), d))}일까지 간다.` : ''}` : '연료 스물여덟 칸. 켜진 방 하나가 하루에 한 칸을 먹는다.'))
}
function plan(c, l) {
  const w = c.clientWidth, H = c.clientHeight, d = Math.min(2, devicePixelRatio); c.width = w * d; c.height = H * d; const x = c.getContext('2d'); x.scale(d, d); const k = Math.min((w - 20) / 58, (H - 60) / 20), ox = 10, oy = 40 + 6.8 * k; x.font = `${Math.max(9, k * 1.02)}px Gothic`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#c9c6bc'; x.save(); x.textAlign = 'left'; x.font = '20px Myeongjo'; x.fillText(['지하 1층', '1층', '2층', '3층'][l], ox, 16); x.restore()
  for (const r of W.M.rooms) if (r.l === l) { const [a, b, e, f] = r.r, seen = W.roomAt(l, P.p.x, P.p.z) === r; x.strokeStyle = '#c9c6bc66'; x.lineWidth = 1; x.fillStyle = seen ? '#c9c6bc22' : '#0000'; x.beginPath(); x.rect(ox + a * k, oy + b * k, (e - a) * k, (f - b) * k); x.fill(); x.stroke(); x.fillStyle = '#c9c6bc'; const t = r.id[0] === 'c' && r.id.length === 2 ? '' : r.name; x.fillText(t.length * k > (e - a) * k * 0.98 ? t.slice(0, 2) : t, ox + (a + e) / 2 * k, oy + (b + f) / 2 * k) }
  x.save(); x.translate(ox + P.p.x * k, oy + P.p.z * k); x.rotate(-P.yaw); x.fillStyle = '#e0a070'; x.beginPath(); x.moveTo(0, -8); x.lineTo(5, 6); x.lineTo(-5, 6); x.fill(); x.restore()
}
// ---------- 만지기 ----------
let tap = 0; P.act = (t) => { g.skipSay = true; if (g.handlers.beat) { P.press(1); tap = 5; return } if (t === 1 && P.hot && !P.hot.hold) { P.press(1); tap = 2 } }
const hold = (b, on, off) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture?.(e.pointerId); on(e) }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => off?.()) }
hold(ui.pA, () => { g.skipSay = true; P.press(1) }, () => P.press(0)); hold(ui.pL, () => P.flip()); hold(ui.pC, () => { P.toggleCrouch(); ui.pC.classList.toggle('on', P.crouch) }); hold(ui.pR, () => { P.runBtn = g.hidden ? true : !P.runBtn; ui.pR.classList.toggle('on', P.runBtn) }, () => { if (g.hidden) { P.runBtn = false; ui.pR.classList.remove('on') } })
// ---------- 첫 화면 배경 ----------
const scene = () => { g.isDay = false; g.chap = null; g.truth = false; g.daylight = false; g.portrait = 0; g.sets.hide(); g.cine(false); g.light(3); g.night = 1; g.K = blank(); g.flags = {}; g.base(1); g.night = 0; P.fixed = null; P.fov = 68; ui.beat(0, 0); R.u.uDecay.value = 1; W.light('307', 0, 0); W.door('305', true, true); W.light('305', 0, 1); W.light('c3', 0.34, 0, 'bad'); P.torch.on = false; W.show(3); for (const p of Object.values(g.people)) p.gone(); g.her.leave(true); if (A.c) { A.score('m_box', 0.4, 3); A.vents = {} } }
const titleCam = (t, dt) => { P.on = false; P.p.set(22 + Math.sin(t * 0.045) * 1.6, 11.4, 1.55); P.yaw = -Math.PI / 2 + Math.sin(t * 0.07) * 0.04 + (innerWidth > innerHeight ? 0.3 : 0); P.pitch = 0.01; g.fadeV = Math.min(1, g.fadeV + dt * 0.4) }
// ---------- 돌리기 ----------
let last = performance.now(), acc = 0, n = 0, slow = 0
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (state === 'load' || window.__stop) return; const dt = Math.min(0.05, raw); gp.tick(dt); if (!paused) step(dt); if (!paused || n % 6 === 0) draw(dt); n++
  acc += raw; if (n % 45 === 0 && !paused) { const f = 45 / acc; acc = 0; if (f < 33 && R.scale > 0.55) { if (++slow > 1) { R.scale = Math.max(0.55, R.scale - 0.1); R.resize(); slow = 0 } } else if (f > 55 && R.scale < 1 && ++slow < -99) slow = 0; else if (f > 50) slow = Math.max(0, slow - 0.5) }
}
const box = () => (ui.menu.classList.contains('on') ? ui.menu : [ui.paper, ui.book, ui.panel].find((e) => e.classList.contains('on') && e.firstChild) ?? null), gp = new Pad(P, { box, back: (b) => b.querySelector('[data-back],.close')?.click() })
function step(dt) { if (state === 'title') titleCam(g.t, dt); if (tap && !--tap) P.press(0); g.tick(dt); const c = R.cam.position, f = P.dir; A.tick(dt, { l: P.level(), x: c.x, y: c.y, z: c.z, f }) }
const draw = (dt) => { R.dt = dt; if (!P.shakeK) P.shake = 0; const T = P.torch; R.draw({ on: T.on, p: T.p, t: T.t, k: T.k * (T.f ?? 1) }) }
g.onEnd = () => home()
{ const t = S.tier === 'auto' ? autoTier() : S.tier; if (touch || t === 'low') { LIM.lm = 1024; LIM.tex = t === 'low' ? 1024 : 2048 } }
try { let k = 0; const bar = load.querySelector('b'); await W.load(() => { bar.style.width = (++k / (W.total ?? 60)) * 100 + '%' }); g.docs = new Set(g.save_.docs ?? []); await g.hand.load(); await document.fonts?.load('20px Myeongjo', '이상 없음').catch(() => {}) } catch (e) { console.error(e); fail('파일을 다 불러오지 못했어요. 인터넷을 확인하고 새로고침해 주세요.'); throw e }
load.style.opacity = 0; setTimeout(() => load.remove(), 1300); home()
if (q.has('dev')) window.__h = { R, W, P, A, g, ui, Person, go, home, step, draw, ppl: [], ready: 1, frame(dt = 0.016) { g.tick(dt); this.ppl.forEach((p) => p.tick(dt)); draw(dt) } }
requestAnimationFrame(frame)

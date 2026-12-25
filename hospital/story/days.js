// 낮. 밤과 밤 사이의 병원
import { THREE } from '../engine/render.js'
import { BED, LIE } from '../engine/game.js'
import { STAND, FOLD, GIVE, COVER, SEAT, FLOOR, BEDSIT, KNIT } from '../engine/people.js'
import { PAT, NAME, alive } from '../engine/fuel.js'
import { cable } from './nights.js'
const V3 = THREE.Vector3, Y = -300
// ---------- 도구 ----------
const headOf = (p) => { const h = p.b.head.getWorldPosition(new V3()); return { l: p.lv, x: h.x, y: h.y - p.lv * 3.8, z: h.z } }
/** 말을 걸 때까지 기다렸다가, 마주 보고 이야기한다 */
const meet = async (g, p, label, fn, o = {}) => { await g.use(headOf(p), label, { r: o.r ?? 2.4, cone: 0.78, pri: 0.7 }); await g.talkTo(p, fn, o) }
const voice = (g) => (who, t, w = 0.25, o) => g.say(who, t, o ?? (who === 'me' ? { aloud: true } : {})).then(() => g.wait(w))
const LAMP = ['c1', 'c2', 'c3', 'station', 'day', 'lobby', ...PAT]
const lamps = (g, v, fl) => { for (const r of LAMP) g.W.light(r, v * (PAT.includes(r) ? 0.75 : 1), 0, fl) }
const lockAll = (g, open) => { const k = new Set([...open, 'guard', 'sa0', 'sa1', 'sa2', 'sa3', 'sb0', 'sb1', 'sb2', 'sb3', '307']); for (const id in g.W.doors) if (!k.has(id)) g.shut(id, '지금은 볼일이 없다.') }
/** 누워 있거나 앉아 있는 사람들. 살아 있는 사람만 */
async function ward(g, o = {}) {
  await g.living(g.night, { 301: { base: KNIT }, 302: { base: BEDSIT }, 306: { base: BEDSIT } }); const C = g.cast, L = g.liv; for (const [r, k] of [['301', 'old'], ['302', 'miner'], ['303', 'jw'], ['304', 'miran'], ['305', 'mom'], ['306', 'boy']]) if (L[r]) { C[k] = L[r]; if (r !== '304' && !(r === '301')) L[r].look = g.eyes_() } if (L['305']) L['305'].mood = { smile: 0.3 }; if (o.sujin) await nurse(g, ...o.sujin)
}
const nurse = async (g, l, x, z, rot, base = STAND) => { const p = await g.bring('nurse', l, x, z, rot); p.base = base; p.look = g.eyes_(); return (g.cast.sujin = p) }
/** 콘센트를 보고 소리 내어 말한다 */
const plug = async (g, r) => { const b = BED[r]; await g.use({ l: 3, x: b.x - 0.72, y: 0.75, z: b.z - 0.95 }, '콘센트를 본다', { r: 2.7, cone: 0.8 }); await g.say('me', `${r}호, 이상 없음.`, { aloud: true }) }
/** 바깥에서 본 병원 */
async function facade(g, o = {}) {
  const S = g.sets; S.show('yard'); const v = o.on ?? [...PAT, '307'].map((r) => +!!g.K.on[r]); S.Yu.on.value = v; S.Yu.day.value = o.day ?? 0.6; g.side(g.fade(1, 1.4)); const [a, b] = o.cam ?? [{ p: [44, Y + 1.6, 33], t: [24, Y + 6.2, 0], fov: 46 }, { p: [40, Y + 1.6, 28], t: [26, Y + 6.8, 0], fov: 43 }]; g.side(g.shot(0, o.sec ?? 9, a, b, { set: 1, dof: 0, lin: 1 })); await o.during?.(v); await g.fade(0, 1.1); S.hide(); g.cine(false); g.lock(true); await g.wait(0.4)
}
/** 저녁: 창밖이 어두워지고 형광등만 남는다 */
function dusk(g, k = 0.16) { const u = g.R.u; g.day(k); g.portrait = 1.7; u.uD.value.set(0.56, 0.68, 0.96).multiplyScalar(k); u.uOver.value = 0.25; g.R.grade.key = 1.45; g.R.grade.tint.set(1.02, 1, 0.98); lamps(g, 0.42) }
/** 들리지 않는 말. 입은 움직이는데, 귀에는 곧은 소리만 난다 */
async function deaf(g, p, k = 1, sec = 3.4) {
  const q = g.R.grade; g.flat = 0.004; g.ui.subtitle('── ─── ──── ── ───', '한수진'); p.sayT = sec + 1; g.side(g.anim(1.1, (x) => { g.flat = 0.004 + 0.17 * k * x; q.blur = 0.24 * k * x })); await g.wait(sec); g.ui.subtitle(''); p.sayT = 0; await g.anim(1.6, (x) => { g.flat = 0.17 * k * (1 - x) + 0.002; q.blur = 0.24 * k * (1 - x) }); g.flat = undefined
}
/** 당직실에서 눈을 뜬다 */
async function rise(g) {
  const P = g.P; g.lock(true); P.place(1, 5.2, -4.2, 20, 0); P.fixed = { p: [4.05, 3.8 + 0.72, -5.5], eye: 0.7 }; P.yaw = Math.PI * 0.94; P.pitch = 1.0; g.W.show(1); g.side(g.fade(1, 2.6)); await g.wait(1.8); const y0 = P.yaw, p0 = P.pitch; await g.anim(2.2, (k) => { P.pitch = p0 * (1 - k); P.yaw = y0 + (Math.PI * 0.14 - y0) * k; P.fixed.p = [4.05 + 1.15 * k, 3.8 + 0.72 + 0.88 * k, -5.5 + 1.3 * k] }); P.fixed = null; P.eye = 1.6; P.p.set(5.2, 3.8, -4.2); g.lock(false)
}
const dream = async (g, date) => { await g.card(`<small>열두 해 전, ${date}</small>꿈`, 3.2); g.ui.card.classList.remove('on') }
/** 하루의 끝. 꿈은 늘 비슷한 데서 끊긴다 */
const doze = async (g, t) => { g.lock(true); g.side(g.fade(0, 4)); g.A.score(null, 0, 4); await g.think(t); await g.wait(2.4) }
const pick = (g, id, opts, text = '', o) => g.choose(id, text, opts, o)
const at3 = (x, z, yaw = 180) => [3, x, z, yaw]
/** 켜 둔 방의 사람들과 나누는 말. 살아 있는 동안만 들을 수 있다 */
const TALK = {
  301: { 2: [['old', '춥지. 그래도 손을 놀리면 좀 나아.'], ['old', '어젯밤에도 왔다 갔어, 그 사람. 문 앞에서 한참 숨만 쉬다가.']], 3: [['old', '이거 다 뜨면 끝이라고 생각하니까, 자꾸 천천히 뜨게 돼.'], ['me', '천천히 뜨세요.'], ['old', '그래. 천천히 뜰게. 넉 줄 남겨 놓고, 천천히.']], 4: [['old', '기사 양반, 밥은 먹고 다녀?'], ['me', '먹었습니다.'], ['old', '거짓말하는 사람 얼굴은 내가 칠십 년을 봤어.']], 5: [['old', '넉 줄은, 그 애 앞에서 뜨려고.'], ['old', '…그 애가 이제 안 온다는 거, 나도 알아. 수진이 얼굴 보고 알았어.'], ['old', '그래도 넉 줄은 남겨 둘 거야. 누구든 마저 뜨면 되지.']] },
  302: { 3: [['miner', '굴에서 제일 무서운 게 뭔지 아나. 깜깜한 게 아니야.'], ['miner', '누가 말을 안 하고 일어서는 거. 그게 제일 무서워.']], 4: [['miner', '자네, 손이 떨리는구먼.'], ['me', '추워서요.'], ['miner', '(쿵. 쿵. 쿵.)'], ['miner', '이게 괜찮다는 소리야. 자네한테 하는 소리야, 지금.']], 5: [['miner', '스물여덟 칸이라며. 정 모자라면 내 걸 끄게.'], ['me', '…'], ['miner', '아니. 자네가 정하지 말고, 나한테 물어보라고. 물어보면 내가 대답할 거 아니야.']] },
  303: { 4: [['me', '(눈을 깜박인다. 가5. 다1. 가1…)', {}], ['me', '(오. 늘. 은. 안. 잠. 겼. 네. 요.)', {}], ['me', '네. 자물쇠를 뺐습니다.'], ['me', '(잘. 됐. 다. 번. 호. 가. 너. 무. 슬. 펐. 어. 요.)', {}]], 5: [['me', '(천. 장. 거. 울. 로. 다. 봤. 어. 요.)', {}], ['me', '…왜 아무한테도 말 안 하셨어요.'], ['me', '(안. 껐. 으. 니. 까. 요.)', {}]] },
  304: { 5: [['me', '(미란 씨의 손가락이, 테이프가 도는 동안만 조금 펴진다.)', {}], ['me', '상민 씨 오실 겁니다. 걸어서라도 온다고 했으니까.']] },
}
/** 오늘 말을 걸 수 있는 사람들 */
function chats(g) { for (const r of PAT) { const T = TALK[r]?.[g.night], p = g.liv?.[r]; if (!T || !p) continue; g.on(headOf(p), '말을 건다', async (t) => { t.gone(); await g.talkTo(p, () => g.talk(T)) }, { r: 2.3, cone: 0.8, pri: -0.1 }) } }
const sheet = (g, r) => { const b = BED[r]; return g.put('sheetbody', b.l, b.x, b.l === 2 ? 0.86 : 0.66, b.z, b.rot) }

// ==================== 9월 3일 ====================
const P0 = {
  id: 'P', n: 0, kind: 'day', name: '태풍이 오던 날',
  async setup(g, b) {
    lockAll(g, ['gen', ...PAT, 'linen']); g.storm = 0.5; await ward(g); if (b < 1) { lamps(g, 0); g.W.light('gen', 0, 0.6, 'dying') } else { g.flags.gen = 1; lamps(g, 0.5); g.W.light('gen', 1, 0.6) } g.A.preload(['valve', 'crank1', 'tubeon', 'tape'])
    if (g.liv['304']) { const o = await g.bring('oh', 3, 29.75, -2.35, -125); o.base = STAND; g.cast.oh = o; if (b > 5) g.away('oh') } if (b >= 8) dusk(g, b > 8 ? 0.05 : 0.3)
  },
  beats: [
    { at: [0, 9.2, -1.3, 78], dark: 1, async run(g) { // 정전
      const S = voice(g), R = (t, w = 0.5) => g.say('reporter', t, { vol: 0.6 }).then(() => g.wait(w)); g.A.score('m_safe', 0.22, 3); await g.card('<small>9월 3일</small>태풍이 오던 날', 3.2); g.ui.card.classList.remove('on')
      await facade(g, { on: [0, 0, 0, 0, 0, 0, 0], day: 0.55, sec: 16, cam: [{ p: [50, Y + 1.5, 36], t: [25, Y + 5.2, 0], fov: 48 }, { p: [41, Y + 1.6, 29], t: [27, Y + 6, 0], fov: 44 }], during: async () => { await g.wait(1.6); await R('제십이 호 태풍이 오늘 새벽 무진 앞바다에 상륙했습니다.'); await R('무진군 전역의 전기가 끊겼으며, 무진대교는 오후 네 시부터 통제됩니다.'); await R('외딴 곳에 계신 주민들께서는 지금 바로 대피하시기 바랍니다.', 1) } })
      const seo = await g.bring('seo', 0, 6.0, -1.5, 95); seo.base = STAND; seo.look = g.eyes_(); g.cast.seo = seo; g.P.place(0, 9.2, -1.3, 82, -0.02); await g.fade(1, 1.6)
      await g.talkTo(seo, async () => { await S('seo', '위층 호흡기가 전부 배터리로 돌고 있어요. 길어야 십오 분입니다.'); await S('seo', '되겠습니까, 기사님.'); await S('me', '밸브 열고, 예열하고, 시동. 금방 겁니다.') })
      g.goal('발전기를 돌린다', { hint: '연료 밸브 → 예열 → 시동 순서.' }); for (const [id, x, y, z] of [['gf', 6.15, 0.95, -3.2], ['gp', 8.0, 1.2, -3.2], ['gs', 8.75, 1.1, -3.2]]) g.spotAt(id, 0, x, y, z); await g.use('gf', '연료 밸브를 연다', { hold: 1, r: 1.9 }); g.A.play('valve', { vol: 0.7 }); await g.use('gp', '예열 단추를 누른다', { hold: 2, r: 1.9 }); g.A.play('click'); await g.use('gs', '시동을 당긴다', { hold: 1, r: 1.9 }); g.A.play('crank1', { vol: 0.95 }); g.P.shake = 0.3; await g.wait(3.4); g.flags.gen = 1; g.P.shake = 0.5; g.W.light('gen', 1, 0.6); g.A.play('tubeon', { vol: 0.6 }); await g.wait(1.4); g.lock(true); await g.fade(0, 0.5); lamps(g, 0.5)
      await facade(g, { on: [0, 0, 0, 0, 0, 0, 0], day: 0.35, sec: 7.5, cam: [{ p: [15, Y + 1.6, 27], t: [33, Y + 7.6, 0], fov: 42 }, { p: [18, Y + 1.6, 25], t: [33, Y + 7.8, 0], fov: 40 }], during: async (v) => { await g.wait(1.5); for (let i = 0; i < 7; i++) { g.A.play('tubeon', { vol: 0.25 + i * 0.03, rate: 0.9 + i * 0.04 }); for (const k of [0.7, 0.2, 1]) { v[i] = k; await g.wait(0.07) } await g.wait(0.36) } await g.wait(1.6) } }); g.P.place(0, 8.4, -1.4, 72); await g.fade(1, 1)
    }, done(g) { g.flags.gen = 1; lamps(g, 0.5); g.W.light('gen', 1, 0.6) } },
    { at: [0, 8.4, -1.4, 72], async run(g) { // 스물여덟 칸
      const S = voice(g); let seo = g.cast.seo; if (!seo) { seo = g.cast.seo = await g.bring('seo', 0, 6.0, -1.5, 95); seo.base = STAND; seo.look = g.eyes_() }
      await g.talkTo(seo, async () => {
        seo.mood = { smile: 0.5 }; await S('seo', '…살았다.'); await S('seo', '방금 일곱 사람이, 한꺼번에 숨을 쉰 겁니다.', 0.6); seo.mood = {}; await S('seo', '기름은 얼마나 있습니까.'); await S('me', '드럼통 하나요. 눈금으로 스물여덟 칸입니다.'); await S('seo', '호흡기 한 대가 하루에 한 칸쯤 먹어요. 일곱 대니까…'); await S('me', '나흘입니다.', 0.5)
        await S('seo', '넉넉하네요. 태풍은 내일이면 지나간다니까.'); if (await pick(g, 'p_fuel', ['모자라면 어떡합니까.', '나흘이면 충분하죠.']) === 0) { seo.mood = { sad: 0.3 }; await S('seo', '…모자랄 일은 없어야죠.'); await S('seo', '기사님은 벌써 그런 생각까지 하세요?'); await S('me', '기계 보는 사람은, 맨날 그 생각만 합니다.') } else { await S('seo', '그렇죠.', 0.5); await S('seo', '그래야죠.') }
        await S('seo', '저는 아래층부터 볼게요. 기사님은 3층 콘센트 좀 봐 주시겠어요? 전부 빨간 데 꽂혀 있는지.')
      }); g.side(g.stroll(seo, 11.8, -0.9).then(() => g.stroll(seo, 11.3, 1.2)).then(() => g.away('seo'))); g.cast.seo = null
      g.goal('벽에 남은 칸을 적는다', { hint: '발전기 뒤쪽 벽.' }); g.spotAt('chalk', 0, 8.2, 1.5, -6.4); await g.use('chalk', '분필로 적는다', { r: 3.4, hold: 1 }); g.A.play('pen', { vol: 0.6 }); await g.wait(1.2); await g.think('일곱 개씩 네 줄. 스물여덟.'); await g.think('하루에 한 줄씩 지우면 된다.') } },
    { at: [0, 8.2, -1.2, 180], async run(g) { // 이상 없음
      const S = voice(g), n = await nurse(g, 3, 19.4, 1.5, 100); g.goal('3층 콘센트를 점검한다', { hint: '지하 서쪽 끝 A계단으로 3층까지. 가운데 간호사실에 수진 씨가 있다.' }); await g.area(3, 0, 0, 50, 2.8); g.A.score('m_safe', 0.28, 4)
      await meet(g, n, '말을 건다', async () => { n.mood = { smile: 0.8 }; await S('sujin', '기사님! 방금 불 들어올 때, 저 여기서 혼자 박수 쳤어요.'); await S('sujin', '빨간 콘센트가 발전기 쪽이에요. 301호부터 하나씩만 봐 주세요.'); await S('sujin', '이상 없으면 “이상 없음” 하고 크게 말해 주세요. 제가 듣고 인계장에 적게요.'); await S('me', '…이상 없음.', 0.5); await S('sujin', '더 크게요. 저 귀 어두워요.'); n.mood = { smile: 0.4 }; await S('sujin', '다들 하루 종일 심심하시니까, 말도 좀 걸어 주시고요.') }) }, done: (g) => nurse(g, 3, 19.4, 1.5, 100) },
    { at: at3(17, 1.4, 90), async run(g) { // 301 박순례
      const S = voice(g), p = g.liv['301']; g.goal('301호를 점검한다', { hint: '3층 서쪽, 301호 박순례 씨.' }); g.door('301', true); await meet(g, p, '인사한다', async () => {
        p.mood = { smile: 0.7 }; p.look = g.eyes_(); await S('old', '아이고, 기사 양반. 전깃불이 들어오니까 살겠네.'); await S('old', '손이 안 보여서, 코를 세 번이나 빠뜨렸어.'); await S('me', '뭐 뜨세요?'); await S('old', '목도리. 307호 아기 거. 엿새 뒤가 생일이래.'); p.look = null; await S('old', '근데 실이 여기까지야. 딱 넉 줄이 모자라.')
        p.look = g.eyes_(); if (await pick(g, 'yarn', ['실을 찾아다 드릴게요.', '생일까지는 넉넉하네요.']) === 0) { await S('old', '그래 줄래? 린넨실 바구니에 붉은 실이 남아 있을 거야.') } else { await S('old', '그럼. 넉 줄인데, 급할 거 없지.'); await S('old', '원래 끝은 좀 남겨 두는 거야. 그래야 내일 또 뜨지.') }
      })
      if (g.K.f.yarn === 0) { g.goal('린넨실에서 붉은 실을 찾는다', { hint: '301호 맞은편 린넨실, 안쪽 선반.' }); const y = g.put('yarn', 3, 5.6, 0.86, 8.85, 20); g.spotAt('yarn', 3, 5.6, 0.95, 8.7); await g.use('yarn', '실뭉치를 집는다', { r: 2.1 }); g.W.remove(y); g.A.play('paper1', { vol: 0.4 }); await g.think('붉은 실. 조금 남았다. 넉 줄은 되겠다.'); g.goal('실을 가져다드린다', { hint: '301호.' }); await meet(g, p, '실을 드린다', async () => { p.mood = { smile: 1 }; await S('old', '아이고, 고마워라. 이거면 되겠다.'); await S('old', '기사 양반 것도 떠 줄게. 무슨 색 좋아해?'); await S('me', '저는 됐습니다. 아이 것부터요.'); await S('old', '…그래. 아이 것부터.') }) }
      g.goal('콘센트를 확인한다', { hint: '침대 머리맡, 호흡기 뒤쪽.' }); await plug(g, '301') } },
    { at: at3(9.3, 1.3, -90), async run(g) { // 302 최만석
      const S = voice(g), p = g.liv['302']; g.goal('302호를 점검한다', { hint: '바로 옆, 302호 최만석 씨.' }); g.door('302', true); await g.room('302', 0.4); for (let i = 0; i < 3; i++) { g.A.play('pipe' + i, { at: { l: 3, x: 11.3, y: 0.8, z: -3.5 }, vol: 0.6 }); await g.wait(0.6) } await meet(g, p, '인사한다', async () => {
        await S('miner', '쿵, 쿵, 쿵. 이게 ‘괜찮다’는 말이야. 간호사들도 다 알아.'); await S('me', '어디서 배우셨어요?'); await S('miner', '굴에서. 무너져서 아흐레를 갇혀 있었어. 셋이서.'); await S('miner', '공기가, 둘 몫밖에 없더라고.', 0.8)
        if (await pick(g, 'mine', ['그래서 어떻게 하셨어요?', '…힘드셨겠어요.']) === 0) { p.mood = { smile: 0.3 }; await S('miner', '셋이 앉아서 정했지. 돌아가면서 숨을 아끼기로.'); await S('miner', '한 놈이 자면 둘이 덜 쉬고, 또 바꾸고.'); await S('miner', '대장이 정해 준 게 아니야. 같이 정했어. 그래서 셋 다 나왔지.', 0.6) } else { await S('miner', '힘든 건 지나가. 안 물어본 게 남지.'); await S('miner', '궁금하면 언제든 물어봐. 여기 누워 있으니까.') }
      }); g.goal('콘센트를 확인한다', { hint: '침대 머리맡, 호흡기 뒤쪽.' }); await plug(g, '302') } },
    { at: at3(16.6, 1.3, -90), async run(g) { // 303 이정우
      const S = voice(g), p = g.liv['303'], blink = async () => { p.shut = 1; await g.wait(0.35); p.shut = 0; await g.wait(0.4) }; g.goal('303호를 점검한다', { hint: '간호사실 건너편, 303호 이정우 씨.' }); g.door('303', true); g.A.hold('dj', 'a_static', { at: { l: 3, x: 21.6, y: 0.9, z: -2.75 }, vol: 0.12, ref: 1.2 }); await meet(g, p, '인사한다', async () => {
        await blink(); await g.think('눈을 한 번 감았다 뜬다. 안녕하세요, 라는 뜻이다.'); await S('me', '라디오가 안 나오네요. 방송국도 정전인가 봐요.'); await blink(); await blink(); await g.think('벽의 글자판을 손으로 짚어 준다. 맞는 칸에서 눈을 감는다.'); await g.think('(신. 청. 곡.)'); await S('me', '저보고 고르라고요?'); await blink()
        const c = await pick(g, 'song', ['피아노가 나오는 곡이요.', '바다 소리 나는 걸로요.', '정우 씨가 고른 걸로요.']); p.mood = { smile: 0.6 }; await blink(); await g.think(['(접. 수.)', '(접. 수. 바. 다. 좋. 죠.)', '(책. 임. 이. 무. 겁. 네. 요.)'][c]); await g.think('(다. 음. 방. 송. 때. 틀. 게. 요.)'); await g.wait(0.6); await g.think('정우 씨는 전직 라디오 진행자다. 다음 방송은 없다. 둘 다 그걸 안다.')
      }); g.A.hold('dj', null); g.goal('콘센트를 확인한다', { hint: '침대 머리맡, 호흡기 뒤쪽.' }); await plug(g, '303') } },
    { at: at3(25.4, 1.3, -90), async run(g) { // 304 정미란과 오상민
      const S = voice(g), o = g.cast.oh, at = { l: 3, x: 27.85, y: 0.9, z: -2.75 }; g.goal('304호를 점검한다', { hint: '303호 옆, 304호 정미란 씨.' }); g.door('304', true); o.look = g.eyes_(); await meet(g, o, '인사한다', async () => {
        o.mood = { smile: 0.5 }; await S('oh', '기사님. 이거 녹음이 어느 단추예요? 맨날 간호사님이 눌러 주셔서.'); await S('me', '빨간 거요. …지금 돕니다.'); g.A.play('tape', { at, vol: 0.7 }); g.A.hold('hs', 'a_hiss', { at, vol: 0.3 }); o.look = headOf3(g.liv['304']); g.side(g.aimAt(o, headOf(g.liv['304']))); await g.wait(0.9); g.focus = null; await S('oh', '미란아. 9월 3일이야.', 0.5); await S('oh', '비가 많이 오네. 버스가 끊긴다고 빨리 가래.', 0.5); await S('oh', '내일은 못 올지도 모른다는데, 나 올 거야. 걸어서라도 와.', 0.7); await S('oh', '그러니까 조금만 기다려. 내일 갈게.', 0.9); g.A.play('tape', { at, vol: 0.6 }); g.A.hold('hs', null); g.focus = o; o.look = g.eyes_(); g.side(g.aimAt(o, g.P.p)); await S('oh', '삼 년째 이러고 있어요. 웃기죠. 자는 사람한테.')
        if (await pick(g, 'oh', ['다 듣고 계실 겁니다.', '오늘은 여기서 주무시죠.']) === 0) { o.mood = { smile: 0.4, sad: 0.4 }; await S('oh', '…그죠? 선생님도 그러시더라고요. 다 들린다고.'); await S('oh', '진작 알았으면, 더 재밌는 얘기를 할걸.') } else { await S('oh', '아이, 안 돼요. 집에 강아지가 혼자 있어서.'); await S('oh', '대신 내일 휴가 냈어요. 내일은 하루 종일 있을 거예요.') } await S('oh', '막차 놓치겠다. 미란아, 나 간다.', 0.4)
      }); g.side(g.stroll(o, 31.6, -1.4).then(() => g.stroll(o, 32.3, 1.4)).then(() => g.stroll(o, 41.9, 1.2)).then(() => g.away('oh'))); g.cast.oh = null; await g.wait(1.4); await g.think('미란 씨의 손가락이 움직인 것 같다. 아마, 아닐 것이다.'); g.goal('콘센트를 확인한다', { hint: '침대 머리맡, 호흡기 뒤쪽.' }); await plug(g, '304') } },
    { at: at3(31.6, 1.3, -90), async run(g) { // 305 한명자와 수진
      const S = voice(g), p = g.liv['305'], n = await nurse(g, 3, 36.3, -2.5, -120, FOLD); n.look = headOf3(p); g.goal('305호를 점검한다', { hint: '304호 옆, 305호 한명자 씨.' }); g.door('305', true); await meet(g, n, '말을 건다', async () => {
        n.look = g.eyes_(); await S('sujin', '엄마, 기사님 오셨어. 우리 병원 전기 살려 주신 분.'); await S('me', '어머니셨어요?'); await S('sujin', '특별 대우는 하지 말라세요. 그래서 제일 마지막에 와요.', 0.5); g.focus = p; { const h = headOf(p); g.side(g.face({ ...h }, 0.8)) } await g.wait(0.9); p.sayT = 1; await g.think('입술이 천천히 움직인다. 소리는 나지 않는다.'); g.focus = n; { const h = headOf(n); g.side(g.face({ ...h }, 0.8)) } n.mood = { smile: 0.6 }; await S('sujin', '밥 먹었냐고요. 엄마는 아무한테나 그것만 물어봐요.')
        if (await pick(g, 'meal', ['아직이요. 수진 씨는요?', '먹었습니다.']) === 0) { await S('sujin', '저요? …저도 아직이요.'); await S('sujin', '이따가 죽이라도 끓일게요. 같이 먹어요.') } else { await S('sujin', '엄마가 거짓말이래요.'); await S('sujin', '이따가 죽이라도 끓일게요. 안 드시면 엄마한테 이를 거예요.') }
      }); g.goal('콘센트를 확인한다', { hint: '침대 머리맡, 호흡기 뒤쪽.' }); await plug(g, '305') }, done: (g) => nurse(g, 3, 36.3, -2.5, -120, FOLD) },
    { at: at3(37.6, 1.3, -90), async run(g) { // 306 강이준과 벽
      const S = voice(g), p = g.liv['306'], wall = { l: 3, x: 49.7, y: 1.1, z: -2.6 }, three = async (at, v = 0.6, r = 1.3) => { for (let i = 0; i < 3; i++) { g.A.play('knock' + i, { at, vol: v, rate: r }); await g.wait(0.42) } }; g.goal('306호를 점검한다', { hint: '동쪽 계단 너머, 306호 강이준.' }); g.door('306', true); await meet(g, p, '인사한다', async () => {
        p.mood = { smile: 1 }; await S('boy', '기사님! 저 비밀 하나 알려 줄까요?'); await S('boy', '벽을 세 번 치면 ‘잘 자’예요. 옆방 애랑 저만 아는 거예요.'); await S('me', '이제 나도 아는데.'); await S('boy', '기사님은 괜찮아요. 걔도 된다고 할걸요.', 0.4)
      })
      if (await pick(g, 'knock', ['벽을 쳐 본다', '지금은 낮이라고 한다']) === 0) { g.goal('벽을 세 번 두드린다', { hint: '306호 동쪽 벽. 그 너머가 307호다.' }); await g.use(wall, '벽을 두드린다', { r: 1.9 }); await three(wall, 0.75, 1.1); await g.wait(2.2); await three({ l: 3, x: 50.8, y: 0.9, z: -2.6 }, 0.6, 1.5); await g.wait(0.9); g.lock(true); await g.talkTo(p, async () => { p.mood = { smile: 1 }; await S('boy', '어, 기사님한테도 대답했다!'); await S('boy', '원래 저한테만 하는데.') }) } else { await g.talkTo(p, async () => { await S('boy', '걔는 낮에도 자야 된대요. 맨날 자요.'); await S('boy', '그래서 하루에 몇 번씩 잘 자, 해 줘요.') }) }
      g.goal('콘센트를 확인한다', { hint: '침대 머리맡, 호흡기 뒤쪽.' }); await plug(g, '306') } },
    { at: at3(47.6, 1.4, -90), async run(g) { // 307
      const S = voice(g), P = g.P; g.goal('307호', { hint: '복도 끝, 마지막 방.' }); g.want = { kind: 'go', l: 3, x: 48.9, z: 1.4 }; await g.until(() => P.level() === 3 && P.p.x > 48); g.want = null; g.lock(true); await g.face({ l: 3, x: 50, y: 1.3, z: 1.4 }, 1); await g.wait(0.6); g.A.play('vent', { at: { l: 3, x: 52, y: 1, z: 0 }, vol: 0.3 }); await g.think('문 너머에서 고른 숨소리가 난다. 하루 종일 앓다가, 이제 막 잠들었다고 했다.')
      if (await pick(g, 'peek', ['살짝 들여다본다', '깨우지 않는다']) === 0) { g.A.play('slide1', { vol: 0.35 }); await g.fade(0, 0.8); await g.wait(1); g.A.play('vent', { vol: 0.45 }); await g.think('자고 있다. 이마에 손을 대 본다. 뜨겁다.', { gap: 0.8 }); await g.think('이불을 끌어 올려 주고, 소리 안 나게 문을 닫았다.'); g.A.play('slide0', { vol: 0.35 }); await g.fade(1, 1) } else { await g.think('손잡이에서 손을 뗀다. 자게 두자.'); await g.think('내일 봐도 된다. 내일이 있으니까.') }
      await S('me', '307호, 이상 없음.', 1); g.lock(false)
      g.A.play('thunder2', { vol: 1, rate: 0.55 }); g.P.shake = 1.1; g.flash(1, 9); await g.wait(1); lamps(g, 0.3, 'dying'); await g.wait(1.4); await g.think('…천둥이 아니다. 뭔가 큰 것이 무너지는 소리다.'); await g.wait(0.8); lamps(g, 0.5) } },
    { at: at3(47, 1.4, 90), async run(g) { // 다리
      const S = voice(g); dusk(g, 0.3); g.A.score('m_piano', 0.2, 5); const seo = (g.cast.seo = await g.bring('seo', 1, 22.4, 9.4, 150)); seo.base = STAND; const n = await nurse(g, 1, 24.0, 9.0, -150, FOLD); n.mood = { fear: 0.4 }; n.look = headOf3(seo); seo.look = headOf3(n); g.goal('1층 현관으로 내려간다', { hint: '1층 로비, 현관 유리문 앞.' }); await g.room('lobby', 0.6); await meet(g, seo, '무슨 일인지 묻는다', async () => {
        await S('seo', '무진대교가 내려앉았습니다.'); await S('sujin', '전화가 안 돼요. 무전도요. 아무도 안 받아요.', 0.6); await S('seo', '산을 넘으면 면사무소까지, 걸어서 열 시간쯤. 제가 가겠습니다.')
        const c = await pick(g, 'seo', ['제가 가겠습니다.', '이 비에, 혼자서요?', '나흘 안에 못 오시면요?']); if (c === 0) { await S('seo', '기사님은 안 됩니다. 발전기를 살릴 줄 아는 사람이 여기 한 분뿐이에요.'); await S('seo', '…그리고, 곁에 계셔야죠.', 0.6) } else if (c === 1) { await S('seo', '둘이 가면, 환자 일곱에 수진 씨 하나입니다.'); await S('seo', '그건 안 되잖아요.', 0.6) } else { seo.mood = { sad: 0.5 }; await S('seo', '…', 0.9); await S('seo', '그 생각은 제가 걸으면서 하겠습니다.'); await S('seo', '기사님은 하지 마세요. 절대로.', 0.8) } seo.mood = {}
        seo.base = GIVE; const t = seo.torch ??= seo.hold('torch'); t.visible = true; await S('seo', '이거 받으세요. 밤에는 손전등이 있어야 합니다.'); t.visible = false; seo.base = STAND; g.A.play('click', { vol: 0.6 }); await g.wait(0.5); await S('seo', '나흘입니다. 나흘 안에, 반드시 사람을 데리고 오겠습니다.', 0.5); await S('seo', '기사님.', 0.5); await S('seo', '기계 말고, 사람부터 보세요.', 0.8)
      }, { keep: 1 }); seo.look = null; g.lock(true); g.side(g.stroll(seo, 23, 11.5, 0.95)); await g.wait(0.6); await g.face({ l: 1, x: 23, y: 1.4, z: 11.8 }, 1.2); g.A.play('swing1', { vol: 0.8 }); const w = g.A.play('a_wind', { vol: 0.5 }); await g.wait(1.6); await g.fade(0, 1.6); g.away('seo'); w.stop(2); g.A.play('swing0', { vol: 0.8 }); g.cast.seo = null
      await facade(g, { on: [1, 1, 1, 1, 1, 1, 1], day: 0.12, sec: 6.5, cam: [{ p: [29, Y + 1.7, 14], t: [29, Y + 3.4, 0], fov: 50 }, { p: [29, Y + 2.2, 34], t: [29, Y + 6.4, 0], fov: 50 }], during: () => g.wait(5.2) }) }, done(g) { g.away('nurse') } },
    { at: at3(22, 1.5, 90), dark: 1, async run(g) { // 밤 열한 시
      const S = voice(g); dusk(g, 0.03); g.A.score('m_safe', 0.2, 4); const n = await nurse(g, 3, 19.6, 1.5, 90, FOLD); await g.card('밤 열한 시', 2.2); g.ui.card.classList.remove('on'); g.P.place(3, 22, 1.5, 90); await g.fade(1, 1.6); await g.talkTo(n, async () => {
        await S('sujin', '오늘 밤은 제가 볼게요. 세 시에 교대해요.'); if (await pick(g, 'shift', ['세 시에 꼭 깨워 주세요.', '발전기 소리 들으면서 잘게요.']) === 0) { await S('sujin', '네. 꼭 깨울게요.', 0.4) } else { await S('sujin', '그 시끄러운 걸 들으면서 잠이 와요?'); await S('me', '소리가 나면 괜찮은 겁니다. 안 나면 깨는 거고요.'); n.mood = { smile: 0.5 }; await S('sujin', '…그거 좋네요. 소리가 나면, 괜찮은 거.', 0.6) }
        await S('sujin', '기사님. 오늘, 이상 없었죠?'); await S('me', '이상 없음.', 0.4); n.mood = { smile: 0.9 }; await S('sujin', '이제 크게 하시네요.')
      }); g.goal('당직실에서 눈을 붙인다', { hint: '1층 서쪽 끝, 당직실 침대.' }); await g.room('guard', 0.3); await g.use({ l: 1, x: 4.2, y: 0.55, z: -5.2 }, '눕는다', { r: 2.2 }); g.lock(true); const P = g.P; P.fixed = { p: [4.05, 3.8 + 0.72, -5.5], eye: 0.7 }; P.yaw = Math.PI * 0.94; await g.anim(1.6, (k) => { P.pitch = 1.0 * k }); g.A.score(null, 0, 5); await g.think('비가 온다. 발전기가 돈다.'); await g.think('일곱 사람이 숨을 쉰다.'); await g.wait(0.6); g.side(g.fade(0, 5)); await g.think('세 시까지만.'); await g.wait(4); for (let i = 0; i < 5; i++) { g.A.play('alarm', { vol: 0.02 + i * 0.022, lp: 700 + i * 260, rev: 1 }); await g.wait(2.3) } await g.wait(1) } },
  ],
}

// ==================== 9월 4일 ====================
const D1 = {
  id: 'D1', n: 1, kind: 'day', name: '열두 해 전, 9월 4일',
  async setup(g, b) { lockAll(g, [...PAT, 'lounge', 'linen']); g.flags.gen = 1; lamps(g, 0.5); g.storm = 0.35; g.unlock('guard'); await ward(g); chats(g); if (!g.K.on['301'] && b < 2) g.shroud = sheet(g, '301') },
  beats: [
    { at: [1, 5.2, -4.2, 20], dark: 1, async run(g) {
      const at = { l: 1, x: 8.2, y: 1.2, z: 0.4 }; g.A.score('m_safe', 0.2, 4); await dream(g, '9월 4일'); await rise(g); await g.think('또 그 병원이다. 벽이 하얗고, 불이 들어오고, 사람이 산다.'); for (let i = 0; i < 3; i++) { g.A.play('knock' + i, { at, vol: 0.8 }); await g.wait(0.3) } await g.say('sujin', '기사님. 기사님, 주무세요?', { at, vol: 0.8, lp: 2600 }); await g.wait(0.4); await g.say('sujin', '위에… 잠깐만 와 주세요. 301호요.', { at, vol: 0.8, lp: 2600 }); g.goal('301호로 올라간다', { hint: '3층 301호. 당직실을 나가 서쪽 A계단.' }); await g.area(3, 0, 0, 50, 2.8) } },
    { at: at3(1.7, 1.3, -90), async run(g) {
      const S = voice(g), on = g.K.on['301']; g.door('301', true); if (!on) {
        const n = await nurse(g, 3, 6.3, -2.7, -110, COVER); n.look = null; g.A.score('m_piano', 0.2, 3); await g.room('301', 0.5); await g.wait(0.6); await g.think('어젯밤에 내가 불을 끈 방이다.'); await meet(g, n, '곁에 선다', async () => {
          await S('sujin', '알람이, 안 울렸어요.', 0.6); n.base = FOLD; n.look = g.eyes_(); n.mood = { cry: 0.8 }; await S('sujin', '울렸으면 제가 들었을 텐데. 저 바로 앞에 있었는데.'); await S('sujin', '제가 졸았나 봐요. 잠깐, 진짜 잠깐이었는데.', 0.5)
          const c = await pick(g, 'd1a', ['수진 씨 잘못이 아니에요.', '알람은 왜 안 울렸을까요.', '(목도리를 본다)']); if (c === 0) { await S('sujin', '…그럼 누구 잘못이에요.', 1) } else if (c === 1) { await S('sujin', '기계가 오래됐어요. 열네 해나 썼으니까.'); await S('sujin', '…그렇게 생각하고 싶은 건지도 모르고요.', 0.6) } else { await g.think('바늘이 꽂힌 채다. 넉 줄이 남아 있다.'); await S('sujin', '생일까지 다 뜨신다고 하셨는데.', 0.8) }
          await S('sujin', '지하까지, 같이 모셔다드려요.')
        }, { nolook: 1 }); g.lock(true); await g.fade(0, 1.6); g.away('nurse'); g.W.remove(g.shroud); await g.think('엘리베이터가 서 있어서 계단으로 내려갔다. 할머니는 가벼웠다.', { gap: 0.8 }); await g.think('여기는 꿈속이고, 열두 해 전이다. 그런데 어젯밤 내가 끈 불이, 여기서 꺼져 있다.', { gap: 0.8 }); g.P.place(3, 8.8, 1.4, 180); await g.fade(1, 1.4); g.lock(false)
      } else {
        const p = g.liv['301'], n = await nurse(g, 3, 6.9, -2.4, -110, FOLD); await g.room('301', 0.5); await meet(g, p, '인사한다', async () => {
          p.look = g.eyes_(); await S('old', '기사 양반. 어젯밤에 왜 그러고 서 있었어?'); await S('me', '제가요?'); await S('old', '불빛이 들어와서 깼는데, 누가 저 스위치 앞에 한참 서 있데.'); await S('old', '손을 올렸다가, 내렸다가.', 0.6); const c = await pick(g, 'd1a', ['꿈꾸셨나 봐요.', '…어떤 사람이었어요?']); if (c === 0) await S('old', '그런가. 이 나이엔 꿈이 자주 섞여.'); else { await S('old', '몰라. 손전등이 눈부셔서 얼굴은 못 봤어.'); await S('old', '근데 숨소리가, 우는 사람 숨소리였어.') } p.mood = { smile: 0.5 }; await S('old', '하여튼 고맙더라고. 그냥 가 줘서.', 0.8)
        }); await g.think('어젯밤에 내가 불을 끄지 않은 방이다. 그 방이, 여기서도 켜져 있다.') }
    }, done(g) { if (!g.K.on['301'] && g.shroud) g.W.remove(g.shroud) } },
    { at: at3(9.2, 1.5, -90), async run(g) {
      const S = voice(g), n = await nurse(g, 3, 15.2, 1.4, -90, FOLD); g.A.score('m_safe', 0.18, 5); g.goal('수진 씨에게 간다', { hint: '3층 복도, 간호사실 쪽.' }); await meet(g, n, '말을 건다', async () => {
        n.mood = { sad: 0.7 }; await S('sujin', '기사님. 307호 말인데요.'); await S('sujin', '새벽 세 시 십칠 분에', 0, { gap: 0 }); await deaf(g, n, 0.7); await g.wait(0.7); await S('sujin', '…들으셨어요?'); const c = await pick(g, 'd1b', ['죄송해요. 뭐라고 하셨어요?', '자고 있어요. 깨우지 마세요.']); n.mood = { sad: 1 }; if (c === 0) { await S('sujin', '…', 0.8); await S('sujin', '아니에요. 나중에요.') } else { await S('sujin', '…네.', 0.8); await S('sujin', '네. 안 깨울게요.') } await S('sujin', '기사님, 손이 왜 이렇게 차요. 좀 앉으세요.', 0.6); n.mood = { sad: 0.3 }
        await S('sujin', '…밤에 복도가 너무 깜깜해요. 손전등은 하나뿐이고, 그건 기사님이 쓰셔야 하니까.'); await S('sujin', '2층 휴게실, 제 사물함에 생일 초가 한 갑 있어요. 좀 갖다주시겠어요?'); await S('me', '생일 초요?'); await S('sujin', '307호 거요. 9일에 쓰려고 사 뒀는데… 괜찮아요. 또 사면 되니까요.', 0.6)
      }) }, done: (g) => nurse(g, 3, 20.6, 1.5, -90, FOLD) },
    { at: at3(14, 1.5, 90), async run(g) {
      const S = voice(g), n = await nurse(g, 3, 20.6, 1.5, -90, FOLD); g.goal('수진 씨의 사물함에서 초를 꺼낸다', { hint: '2층 동쪽, 휴게실. 창가 쪽 사물함.' }); await g.room('lounge', 0.4); await g.use('nlocker', '사물함을 연다', { r: 2, hold: 0.8 }); g.A.play('rattle', { vol: 0.5 }); await g.wait(0.6); await g.think('작은 초 여덟 개. 포장지에 볼펜으로 적혀 있다. ‘하나는 내년 거.’'); await g.think('컵 바닥에 촛농을 떨어뜨리고, 초를 세웠다. 이러면 들고 다닐 수 있다.'); g.goal('초를 가져다준다', { hint: '3층 간호사실 앞의 수진 씨.' }); await meet(g, n, '초를 건넨다', async () => {
        n.look = null; n.base = GIVE; const q = (n.cand ??= n.hold('candle', false)); q.visible = true; g.A.play('match', { vol: 0.5 }); await g.wait(1.1); g.light(0, { x: 20.0, y: 3 * 3.8 + 1.35, z: 1.6 }, [0.9, 0.46, 0.18], 5); n.look = g.eyes_(); n.mood = { smile: 0.5 }; await S('sujin', '따뜻하네요.', 0.6); await S('sujin', '이제 기사님은 손전등, 저는 촛불.'); await S('sujin', '깜깜해도, 멀리서 누가 누군지 알겠어요.', 0.9)
      }) } },
    { at: at3(24, 1.5, -90), async run(g) {
      const S = voice(g), p = g.liv['306'], w = { l: 3, x: 49.7, y: 1.1, z: -2.6 }; g.door('306', true); g.goal('306호에 들른다', { hint: '3층 동쪽, 306호 이준이.' }); await meet(g, p, '말을 건다', async () => {
        if (!g.K.on['301']) { await S('boy', '기사님, 301호 할머니 어디 갔어요?'); const c = await pick(g, 'd1c', ['집에 가셨어.', '돌아가셨어.', '수진 누나한테 물어볼까.']); p.mood = { sad: 0.6 }; if (c === 0) { await S('boy', '…신발은 그냥 있던데.', 0.8) } else if (c === 1) { await S('boy', '…', 0.8); await S('boy', '그럼 목도리는 누가 떠요.', 0.6) } else { await S('boy', '물어봤어요. 누나는 울기만 해요.', 0.6) } }
        p.mood = {}; await S('boy', '어젯밤에 삐 소리가 엄청 크게 났잖아요.'); await S('boy', '근데 갑자기 딱, 꺼졌어요.', 0.6); await S('boy', '그다음부터 옆방 애가 대답을 안 해요.', 0.6)
      }, { keep: 1 }); p.look = null; for (let i = 0; i < 3; i++) { g.A.play('knock' + i, { at: w, vol: 0.6, rate: 1.3 }); await g.wait(0.42) } await g.wait(3.2); await g.think('아무 소리도 돌아오지 않는다.'); p.look = g.eyes_(); if (await pick(g, 'd1d', ['자는 거야. 자게 두자.', '한 번 더 쳐 볼까.']) === 0) await S('boy', '…맨날 자네.', 0.6); else { for (let i = 0; i < 3; i++) { g.A.play('knock' + i, { at: w, vol: 0.7, rate: 1.1 }); await g.wait(0.42) } await g.wait(4); await S('boy', '…삐졌나 봐요.', 0.6) } await doze(g, '꿈은 늘 이쯤에서 끊긴다.') } },
  ],
}

// ==================== 9월 5일 ====================
const cold = (g) => !!g.K.found.kero
const D2 = {
  id: 'D2', n: 2, kind: 'day', name: '열두 해 전, 9월 5일',
  async setup(g, b) { lockAll(g, [...PAT, 'store', 'laundry', 'boiler', 'gen']); g.flags.gen = 1; lamps(g, 0.5); g.W.light('gen', 1, 0.6); g.W.light('store', 0.8, 0); g.W.light('laundry', 0.8, 0); g.W.light('c0', 0.8, 0); g.storm = 0.3; await ward(g); chats(g); if (!g.K.on['302'] && b < 2) g.shroud = sheet(g, '302') },
  beats: [
    { at: [1, 5.2, -4.2, 20], dark: 1, async run(g) {
      g.A.score('m_safe', 0.16, 4); await dream(g, '9월 5일'); await rise(g); await g.think(cold(g) ? '춥다. 입김이 난다. 보일러가 밤새 꺼져 있었던 모양이다.' : '어깨에 담요가 덮여 있다. 여기서는 누가 덮어 주었는지 안다.'); if (cold(g)) await g.think('어젯밤에 내가 등유를 뺐다. 저쪽에서. 그런데 추운 건, 여기다.'); g.goal('302호로 올라간다', { hint: '3층 302호.' }); await g.area(3, 0, 0, 50, 2.8) } },
    { at: at3(1.7, 1.3, -90), async run(g) {
      const S = voice(g), on = g.K.on['302']; g.door('302', true); if (!on) {
        const n = await nurse(g, 3, 12.6, -2.55, -80); n.look = null; g.A.score('m_piano', 0.18, 3); await g.room('302', 0.5); await g.think('침대 난간이 조용하다.'); await meet(g, n, '말을 건다', async () => {
          n.mood = { firm: 0.6, fear: 0.4 }; await S('sujin', '기계가 꺼져 있었어요.', 0.5); await S('sujin', '고장이 아니에요. 스위치가 내려가 있었어요.', 0.5); await S('sujin', '누가, 껐어요.', 0.9); await S('sujin', '…이 병원에서 두 발로 걷는 사람은, 기사님이랑 저뿐인데.', 0.8)
          const c = await pick(g, 'd2a', ['저는 밤새 잤습니다.', '누가 들어온 걸지도 모릅니다.', '스위치에 자물쇠를 답시다.']); if (c === 0) { await S('sujin', '…네. 저도요. 저도 잠깐, 졸았어요.', 0.5) } else if (c === 1) { n.mood = { fear: 0.6 }; await S('sujin', '…그렇죠. 누가 들어온 거죠.'); await S('sujin', '그렇죠?', 0.8) } else { await S('sujin', '…네.', 0.5) } if (c !== 2) await S('me', '스위치에 자물쇠를 답시다.')
          await S('sujin', '지하 창고에 번호 자물쇠가 있어요. 오실 때 세탁실에서 담요도 좀요. 다들 추워하세요.')
        }); g.lock(true); await g.fade(0, 1.6); g.away('nurse'); g.W.remove(g.shroud); await g.think('굴에서 아흐레를 버틴 사람을, 지하로 모셨다. 난간을 세 번 두드려 드렸다.', { gap: 0.8 }); g.P.place(3, 16.4, 1.4, 90); await g.fade(1, 1.4); g.lock(false)
      } else {
        const p = g.liv['302']; await meet(g, p, '인사한다', async () => {
          await S('miner', '윤 기사. 이리 좀 와 봐.', 0.4); await S('miner', '굴에서는 말이야, 깜깜하니까 발소리로 사람을 알아.'); await S('miner', '어젯밤에 온 거, 자네 발소리였어.', 0.9); const c = await pick(g, 'd2a', ['저는 밤새 잤는데요.', '제가… 뭘 하던가요.']); if (c === 0) { await S('miner', '그래. 자고 있었겠지.'); await S('miner', '눈은 떴는데, 자는 사람 같았어.', 0.6) } else { await S('miner', '스위치에 손을 얹고, 한참 있다가 갔어.'); await S('miner', '내가 난간을 쳤거든. 괜찮다고. 그랬더니 울더구먼.', 0.8) }
          await S('miner', '수진이한테는 말 안 했어. 자네한테 먼저 하는 거야.', 0.8)
        }); const n = await nurse(g, 3, 16.6, 0.9, 200, FOLD); await meet(g, n, '말을 건다', async () => { n.mood = { fear: 0.4 }; await S('sujin', '밤에 누가 돌아다녀요. 불빛을 봤어요.'); await S('sujin', '스위치에 자물쇠를 달면 어떨까요. 지하 창고에 번호로 된 게 있어요.'); await S('sujin', '오실 때 세탁실에서 담요도 좀요. 다들 추워하세요.') })
      } }, done(g) { if (!g.K.on['302'] && g.shroud) g.W.remove(g.shroud); g.away('nurse') } },
    { at: at3(16.4, 1.4, 90), async run(g) {
      g.A.score('m_safe', 0.2, 5); g.goal('지하 창고에서 자물쇠를 찾는다', { hint: '지하 1층 동쪽 끝 창고. B계단이 가깝다.' }); g.side(async () => { await g.pass(0, 0, 0, 50, 2.8); await g.think('여기서는 바닥이 말라 있다. 벽에 금도 없다.') }); await g.room('store', 0.3); const k = g.put('lock', 0, 46.1, 0.86, -5.9, 0); await g.use({ l: 0, x: 46.1, y: 1, z: -5.9 }, '자물쇠를 집는다', { r: 2.1 }); g.W.remove(k); g.A.play('rattle', { vol: 0.5 }); await g.think('번호 자물쇠. 네 자리.')
      g.goal('세탁실에서 담요를 가져온다', { hint: '지하 1층 서쪽, 세탁실. 가는 길에 기계실과 발전기실이 있다.' }); g.side(async () => { await g.by(0, 28, 1.4, 4); await g.think(cold(g) ? '기계실이 조용하다. 보일러 뚜껑이 열려 있고, 등유 냄새가 난다.' : '기계실에서 보일러가 낮게 운다. 아직은 따뜻하다.') }); await g.room('laundry', 0.3); const q = g.put('blanket', 0, 10.4, 0.76, 6, 0); await g.use({ l: 0, x: 10.4, y: 0.9, z: 6 }, '담요를 챙긴다', { r: 2.2 }); g.W.remove(q); g.A.play('paper1', { vol: 0.5 }); await g.think(`마른 담요 ${['', '한', '두', '세', '네', '다섯', '여섯'][alive(g.K).length] ?? '여러'} 장. 사람 수만큼.`) } },
    { at: [0, 10, 3.8, 0], async run(g) {
      g.door('303', true); const S = voice(g), A = alive(g.K), W0 = { 301: ['old', '아이고, 폭신해라. 손만 내놓고 뜨면 되겠네.'], 302: ['miner', '담요가 다 있고. 호텔이구먼.'], 303: ['me', '(고. 마. 워. 요.)'], 304: ['me', '미란 씨 손이 차다. 담요 안으로 넣어 준다.'], 305: ['me', '입술이 움직인다. 이번에는 알아들었다. ‘밥은?’'], 306: ['boy', '기사님, 이거 하나는 옆방에 주면 안 돼요?'] }; g.goal('담요를 덮어 드린다', { hint: '3층 병실마다. 불이 켜진 방으로.' }); for (const r of A) { g.door(r, true); const p = g.liv[r]; await g.use(headOf(p), '담요를 덮어 준다', { r: 2.4, cone: 0.78, pri: 0.7 }); g.A.play('paper1', { vol: 0.3 }); g.lock(true); await g.face(headOf(p), 0.7); const [w, t] = W0[r]; if (w === 'me') await g.think(t); else await S(w, t); if (r === '306') { await S('me', '…내가 갖다줄게.', 0.3); await g.think('307호 담요는, 문고리에 걸어 두었다.') } g.lock(false) } } },
    { at: at3(25.6, 1.4, 90), async run(g) {
      const S = voice(g), p = g.liv['303'], n = await nurse(g, 3, 22.4, -2.0, 20, FOLD); g.A.score('m_safe', 0.14, 4); g.door('303', true); g.goal('303호 스위치에 자물쇠를 단다', { hint: '3층 303호. 수진 씨가 기다린다.' }); await g.use('sw303', '자물쇠를 단다', { r: 1.7, hold: 1.4 }); g.A.play('clunk', { vol: 0.5 }); const k = g.put('lock', g.W.spots.sw303.l, g.W.spots.sw303.x, g.W.spots.sw303.y, g.W.spots.sw303.z, g.W.spots.sw303.rot); await g.talkTo(n, async () => {
        await S('sujin', '번호는 정우 씨가 정해 주시기로 했어요. 눈으로요.'); await S('sujin', '기사님은… 잠깐만 돌아서 계실래요.', 0.6); const c = await pick(g, 'd2b', ['(돌아선다)', '번호를 알아야 제가 열죠.']); if (c === 1) { n.mood = { sad: 0.6 }; await S('sujin', '아무도 모르는 게 좋겠어요.', 0.4); await S('sujin', '그 사람이, 절대로 못 누를 번호로요.', 0.8) }
      }); g.lock(true); await g.face({ l: 3, x: 24.4, y: 1.5, z: 1.2 }, 1.2); const at = { l: 3, x: 22.2, y: 1.4, z: -2.4 }, Q = (t, w) => g.say('sujin', t, { at, vol: 0.55 }).then(() => g.wait(w)); await g.wait(0.8); await Q('가… 다섯. 다, 하나. 가, 하나.', 0.8); await Q('가, 둘. 라… 넷.', 1); await Q('…네. 계속하세요.', 1.2); await Q('나, 하나. 라, 셋. 가, 넷.', 2); await Q('…정우 씨.', 1.2); await Q('이건 너무, 잔인하잖아요.', 1.4); g.A.play('clunk', { vol: 0.6 }); await g.wait(0.8); await g.think('등 뒤에서 자물쇠가 잠겼다.'); g.lock(false) }, done(g) { const s = g.W.spots.sw303; g.temps.some((m) => m.userData.kind === 'lock') || g.put('lock', s.l, s.x, s.y, s.z, s.rot) } },
    { at: at3(24.4, 1.4, -90), async run(g) {
      const S = voice(g), n = await nurse(g, 3, 31.2, 6.0, 180, FOLD); dusk(g, 0.4); g.goal('수진 씨가 할 말이 있다고 한다', { hint: '3층 휴게 공간, 창가 탁자.' }); await meet(g, n, '마주 선다', async () => {
        n.mood = { firm: 0.4, sad: 0.6 }; await S('sujin', '오늘은 꼭 들으셔야 해요.', 0.6); await S('sujin', '기사님. 첫날 밤에 울린 경보, 7번이었어요.', 0.3); await S('sujin', '307호요. 그 애가', 0, { gap: 0 }); await deaf(g, n, 1, 4.2); await g.wait(1); await g.think('입이 움직인다. 알아들을 수가 없다. 뭐라도 대답해야 한다.')
        const c = await pick(g, 'd2c', ['보일러는 제가 봐 놨습니다.', '생일 선물은 벌써 샀어요.', '비가 좀 줄었네요.']); n.mood = { cry: 0.8 }; await g.wait(1); if (c === 0) await S('sujin', '…네. 보일러요.', 0.8); else if (c === 1) { await S('sujin', '…선물이요.', 1); await S('sujin', '뭐 사셨어요?'); await S('me', '눈 내리는 바다요. 흔들면 내려요.', 1.2) } else await S('sujin', '…네. 조금 줄었네요.', 0.8)
        n.base = COVER; n.look = null; await g.wait(1.6)
      }, { keep: 1 }); await doze(g, '왜 우는지 물어보고 싶었다. 꿈은 늘, 그 앞에서 끊긴다.') } },
  ],
}

// ==================== 9월 6일 ====================
const HIDE4 = [['toolbox', '공구함 맨 아래 칸에 숨긴다', '내가 제일 자주 여는 데. 그래서 여기 있을 거라고는 생각 못 할 거다.'], [{ l: 0, x: 5.3, y: 0.9, z: 8.3 }, '세탁기 안에 숨긴다', '매일 지나가면서 한 번도 열어 본 적 없는 데.'], ['keybox', '열쇠함 맨 뒷줄에 숨긴다', '제일 먼저 뒤질 데. 그러니까 한 번 보고 나면, 다시는 안 볼 데.']]
const D3 = {
  id: 'D3', n: 3, kind: 'day', name: '열두 해 전, 9월 6일',
  async setup(g, b) { lockAll(g, [...PAT, 'director', 'office', 'laundry']); g.flags.gen = 1; lamps(g, 0.5); for (const r of ['director', 'office', 'laundry', 'c0']) g.W.light(r, 0.5, 0); g.storm = 0.25; await ward(g); chats(g); if (!g.K.on['303'] && b < 2) g.shroud = sheet(g, '303') },
  beats: [
    { at: [1, 5.2, -4.2, 20], dark: 1, async run(g) { g.A.score('m_safe', 0.13, 4); await dream(g, '9월 6일'); await rise(g); await g.think('오늘은 아무도 문을 두드리지 않는다.'); await g.think('나흘이면 온다고 했다. 오늘이 나흘째다.'); g.goal('303호로 올라간다', { hint: '3층 303호.' }); await g.area(3, 0, 0, 50, 2.8) } },
    { at: at3(1.7, 1.3, -90), async run(g) {
      const S = voice(g), on = g.K.on['303']; g.door('303', true); if (!on) {
        const n = await nurse(g, 3, 24.0, -2.9, 28, FLOOR); n.look = null; g.A.score('m_piano', 0.16, 3); await g.room('303', 0.5); await g.think('수진 씨가 바닥에 앉아 있다. 자물쇠는 부서지지 않았다. 열려 있다.'); await meet(g, n, '곁에 쪼그려 앉는다', async () => {
          g.P.crouch = true; await S('sujin', '눌렀어요.', 0.6); await S('sujin', '부순 게 아니라, 번호를 눌렀어요. 네 자리를, 하나씩.', 0.6); n.look = g.eyes_(); n.mood = { fear: 0.8 }; await S('sujin', '기사님은, 번호 모르시죠?', 1); const c = await pick(g, 'd3a', ['모릅니다.', '…몇 번인데요?', '꿈에서 본 것 같습니다.']); if (c === 0) await S('sujin', '…네. 모르시죠.', 0.8); else if (c === 1) { await S('sujin', '공구, 공구요.', 1); await g.think('구월 구일. 누구 생일이더라.') } else { await S('sujin', '…꿈이요.', 1.2); await S('sujin', '어떤 꿈이요?', 0.8); await S('me', '기억이 잘 안 납니다.') } await S('sujin', '…정우 씨는, 눈을 뜨고 계셨어요. 끝까지 다 보셨을 거예요.', 0.8)
        }, { fix: 1, nolook: 1 }); g.P.crouch = false; g.lock(true); await g.fade(0, 1.6); g.away('nurse'); g.W.remove(g.shroud); await g.think('지하로 모시는 동안, 수진 씨는 한 번도 나를 보지 않았다.', { gap: 0.8 }); g.P.place(3, 26, 1.4, 90); await g.fade(1, 1.4); g.lock(false)
      } else {
        const p = g.liv['303'], n = await nurse(g, 3, 23.4, -2.0, -140, FOLD); n.look = headOf3(p); await meet(g, n, '말을 건다', async () => {
          await S('sujin', '자물쇠가 열려 있었어요. 근데 불은, 켜져 있고요.', 0.5); await S('sujin', '정우 씨, 누가 왔었어요? 봤어요?', 0.8); { const h = headOf(p); g.focus = p; g.side(g.face(h, 0.9)) } await g.wait(1.2); await g.think('정우 씨가 천장 거울로 나를 본다. 한참을 본다.'); p.shut = 1; await g.wait(0.4); p.shut = 0; await g.wait(1); { const h = headOf(n); g.focus = n; g.side(g.face(h, 0.8)) } await S('sujin', '나… 하나. 라, 셋…', 0.6); await S('sujin', '‘모르겠어요’래요.', 0.8); await g.think('그는 봤다. 봤는데, 모른다고 했다.'); const c = await pick(g, 'd3a', ['(정우 씨에게 고개를 숙인다)', '(아무것도 못 본 척한다)']); p.shut = 1; await g.wait(0.5); p.shut = 0; if (c === 0) await g.think('눈이 한 번 감겼다 떠졌다. 괜찮아요, 라는 뜻이다.'); else await g.think('거울 속의 눈이, 오래 나를 따라왔다.')
        }, { keep: 1 }) }
    }, done(g) { if (!g.K.on['303'] && g.shroud) g.W.remove(g.shroud); g.away('nurse') } },
    { at: at3(26, 1.4, 90), async run(g) {
      const S = voice(g), n = await nurse(g, 3, 20.6, 1.5, -90, FOLD); g.A.score('m_safe', 0.16, 4); await meet(g, n, '말을 건다', async () => { await S('sujin', '2층 원장실에 무전기가 있어요. 건전지를 갈아 끼워 봤는데, 저는 잡음밖에 못 들었어요.'); await S('sujin', '그리고 서 선생님 차가 아직 주차장에 있어요.', 0.4); await S('sujin', '기름이… 한 칸은 될 거예요.') })
      const car = async () => { g.lock(true); const c = await pick(g, 'car', ['기름을 뺀다', '돌아올 때 쓰라고 남겨 둔다'], '서 선생의 차. 약속한 나흘이 오늘이다.', { def: g.autoPick?.fuel ?? 0 }); if (c === 0) { await g.fade(0, 0.9); g.A.play('swing1', { vol: 0.6 }); await g.wait(1); g.A.play('water', { vol: 0.6 }); await g.wait(2.6); await g.think('조수석에 우산이 그대로 있었다. 비가 이렇게 오는데, 두고 갔다.'); await g.fade(1, 1); g.gain('car') } else await g.think('돌아오면, 써야 할 차다. 돌아오면.'); g.lock(false) }
      if (g.K.f.car === undefined) { g.goal('현관 밖 주차장을 살핀다', { hint: '1층 로비 현관 유리문.' }); await g.use({ l: 1, x: 23, y: 1.2, z: 11.7 }, '밖으로 나가 본다', { r: 2.2 }); await car() } } },
    { at: [1, 23, 9, 0], async run(g) {
      const S = voice(g); g.door('director', true); g.goal('원장실 무전기를 켜 본다', { hint: '2층 서쪽, 원장실 책상 위.' }); const m = g.put('radio', 2, 7.4, 0.76, 7.6, 190); await g.use({ l: 2, x: 7.4, y: 0.95, z: 7.6 }, '무전기를 켠다', { r: 2, hold: 0.8 }); g.lock(true); const at = { l: 2, x: 7.4, y: 1, z: 7.6 }; g.A.hold('rad', 'a_static', { at, vol: 0.45, ref: 1.5 }); await g.face(at, 0.8); await g.wait(1.4); await S('me', '여기는 무진의료원입니다. 들리면 대답해 주세요. 환자들이 있습니다.', 1.6); await S('me', '아무나, 들리면 대답해 주세요.', 2.2); await g.say('phone', '…무진의료원 상황실입니다.', { at }); await g.wait(1.2); await g.think('사람 목소리다.'); await S('me', '상황실이요? 여기가 무진의료원인데요.', 1.2); await g.say('phone', '안에는, 아무도 없습니다.', { at }); await g.wait(0.8); await g.say('phone', '아무도 없다고 생각하시면 됩니다.', { at }); await g.wait(1); g.A.hold('rad', null, 0.3); g.A.play('click', { vol: 0.6 }); await g.wait(1.4); g.W.remove(m); g.lock(false); g.temps.push(g.put('radio', 2, 7.4, 0.76, 7.6, 190)); await g.think('이 목소리를 안다. 어디서 들었더라.') } },
    { at: [2, 7.6, 4.6, 0], async run(g) {
      const S = voice(g), n = await nurse(g, 3, 29.6, -1.7, 10, FOLD); g.door('304', true); g.goal('304호로 간다', { hint: '3층 304호. 수진 씨가 기다린다.' }); await meet(g, n, '말을 건다', async () => {
        await S('sujin', '무전기, 뭐 들리셨어요?'); if (await pick(g, 'd3b', ['잡음뿐이었습니다.', '사람 목소리가 났습니다.']) === 0) await S('sujin', '…그렇죠. 저도 그랬어요.', 0.4); else { n.mood = { fear: 0.5 }; await S('sujin', '…그 무전기요.', 0.6); await S('sujin', '안테나 선이 끊어져 있었는데.', 0.9) } n.mood = { firm: 0.3 }
        await S('sujin', '오늘은 번호 말고 열쇠로 해요. 304호에요.'); await S('sujin', '열쇠는 기사님이 숨겨 주세요. 저한테도 말하지 마시고요.'); await S('me', '저도 어디 뒀는지 잊어버릴게요.', 0.4); n.mood = { smile: 0.4, sad: 0.6 }; await S('sujin', '…네. 꼭 잊어버리세요.', 0.6)
      }); await g.use('sw304', '자물쇠를 채운다', { r: 1.7, hold: 1.4 }); { const s = g.W.spots.sw304; g.put('lock', s.l, s.x, s.y, s.z, s.rot) } g.A.play('clunk', { vol: 0.7 }); g.A.play('keys', { vol: 0.6 }); await g.think('붉은 털실에 묶어 둔 열쇠 하나. 밤의 누군가가 못 찾을 곳.') } },
    { at: at3(31.6, 1.3, 90), async run(g) {
      g.goal('열쇠를 숨길 곳을 정한다', { hint: '당직실 공구함, 지하 세탁실의 세탁기, 1층 원무과 열쇠함. 셋 중 한 곳.' }); g.ui.toast('숨길 곳은 세 군데 중에 고를 수 있다'); let hit = -1; const w = g.autoPick?.key304 ?? 0, T = HIDE4.map(([id, label], i) => { const t = g.target(id, label, { r: 2, hold: 1, pri: 0.7 }); t.go = () => { hit = i }; return t }); g.want = { kind: 'use', t: T[w] }; await g.until(() => hit >= 0); g.want = null; T.forEach((t) => t.gone()); g.K.f.key304 = hit; g.A.play('keys', { vol: 0.5 }); await g.wait(0.6); await g.think(HIDE4[hit][2]) } },
    { at: [1, 8.2, 1.3, -90], async run(g) {
      const S = voice(g), n = await nurse(g, 3, 48.2, 2.0, -120, FOLD); dusk(g, 0.35); g.A.score('m_piano', 0.13, 5); g.goal('307호 앞에 수진 씨가 서 있다', { hint: '3층 복도 동쪽 끝.' }); await meet(g, n, '곁에 선다', async () => {
        n.mood = { sad: 0.9 }; await S('sujin', '기사님. 저랑 같이 들어가요.', 0.5); await S('sujin', '문 열고, 같이 봐요. 제가 옆에 있을게요.', 0.8); const c = await pick(g, 'd3c', ['손잡이를 잡는다', '지금은 자고 있어요.']); if (c === 0) { g.focus = null; await g.face({ l: 3, x: 50, y: 1.1, z: 1.1 }, 0.9); await g.think('손이 손잡이 위에 있다. 움직이지 않는다.', { gap: 0.6 }); await g.think('내 손인데, 내 말을 듣지 않는다.', { gap: 0.6 }); g.focus = n; await g.face(headOf(n), 0.8) } else await S('sujin', '…', 0.8)
        n.mood = { cry: 0.9 }; await S('sujin', '첫날이었어요. 새벽 세 시 십칠 분.', 0.4); await S('sujin', '제가 갔을 때는 벌써', 0, { gap: 0 }); await deaf(g, n, 1.1, 5); await g.wait(1.2); await S('me', '…수진 씨, 많이 피곤하신가 봐요.', 0.8); await S('sujin', '…', 1.2); await S('sujin', '네. 피곤한가 봐요.', 0.8)
      }); await doze(g, '이 사람은 매일 같은 말을 하는 것 같다. 나는 매일, 못 듣는다.') } },
  ],
}

// ==================== 9월 7일 ====================
const D4 = {
  id: 'D4', n: 4, kind: 'day', name: '열두 해 전, 9월 7일',
  async setup(g, b) { lockAll(g, PAT); g.flags.gen = 1; lamps(g, 0.45); g.storm = 0.2; g.W.light('guard', 0.45, 0); await ward(g); chats(g); if (!g.K.on['304']) g.shroud = sheet(g, '304') },
  beats: [
    { at: [1, 5.2, -4.2, 20], dark: 1, async run(g) { g.A.score('m_safe', 0.1, 4); await dream(g, '9월 7일'); await rise(g); await g.think('이상하다. 꿈이 점점 또렷해진다. 밤이 오히려 흐릿하다.'); g.goal('304호로 올라간다', { hint: '3층 304호.' }); await g.area(3, 0, 0, 50, 2.8) } },
    { at: at3(1.7, 1.3, -90), async run(g) {
      const S = voice(g), on = g.K.on['304'], n = await nurse(g, 3, 30.0, -2.3, -110, FOLD); g.door('304', true); n.look = null; if (!on) {
        g.A.score('m_piano', 0.14, 3); await g.room('304', 0.5); await meet(g, n, '말을 건다', async () => { await S('sujin', '이상해요. 이제 눈물이 안 나요.', 0.8); await S('sujin', '상민 씨가 오시면, 뭐라고 하죠.', 0.6); n.look = g.eyes_(); await S('sujin', '내일 온다고, 매일 녹음하셨는데.', 0.6); const c = await pick(g, 'd4a', ['제가 말씀드리겠습니다.', '…열쇠는 숨겼습니다. 분명히.']); if (c === 0) { n.mood = { sad: 0.8 }; await S('sujin', '…기사님이요?', 0.9); await S('sujin', '네. 기사님이 하세요. 그게 맞겠어요.', 0.8) } else { await S('sujin', '네. 저는 어딘지 몰라요.', 0.8); await S('sujin', '숨긴 사람만 아는 거잖아요.', 1) } })
      } else { await g.room('304', 0.5); await meet(g, n, '말을 건다', async () => { n.look = g.eyes_(); n.mood = { smile: 0.3 }; await S('sujin', '테이프가 끝까지 감겨 있었어요. 세 개 다요.', 0.4); await S('sujin', '밤에 누가 와서, 언니한테 다 틀어 주고 갔나 봐요.', 0.6); await S('sujin', '불은 안 끄고.', 0.8); const c = await pick(g, 'd4a', ['좋은 사람인가 봅니다.', '…왜 안 껐을까요.']); if (c === 0) { n.mood = { sad: 0.6 }; await S('sujin', '…네. 좋은 사람이에요. 그건 알아요.', 0.8) } else { await S('sujin', '듣고 나면, 못 끄죠.', 0.6); await S('sujin', '사람 목소리를 듣고 나면요.', 0.8) } }) }
    } },
    { at: at3(31, 1.4, 90), async run(g) {
      const S = voice(g), n = await nurse(g, 3, 29.6, 1.9, 120, FOLD); g.A.score('m_safe', 0.12, 4); n.look = g.eyes_(); await meet(g, n, '말을 건다', async () => { await S('sujin', '이제 자물쇠는 소용없는 것 같아요.', 0.4); await S('sujin', '깡통을 줄에 꿰어서 복도에 걸어 둘래요. 건드리면 소리가 나게.'); await S('sujin', '기사님도 밤에 나오시면 조심하세요. 앉아서 지나가면 안 걸려요.', 0.4); await S('sujin', '이준이한테 시켜 봤거든요.') })
      for (const [i, x] of [27.2, 36.6].entries()) { g.goal(i ? '깡통 줄을 하나 더 건다' : '복도에 깡통 줄을 건다', { hint: `3층 복도, ${i ? '305' : '304'}호 앞.` }); await g.use({ l: 3, x, y: 0.5, z: 1.4 }, '줄을 묶는다', { r: 2.2, hold: 2 }); [0.7, 1.0, 1.4, 1.8, 2.2].forEach((z) => g.put('cup', 3, x, 0.12, z, 40 * z)); g.A.play('cans', { at: { l: 3, x, y: 0.2, z: 1.4 }, vol: 0.4 }) } await g.think('내가 만든 걸, 내가 피하게 될 것 같은 기분이 든다.') } },
    { at: at3(35, 1.8, 0), async run(g) {
      const S = voice(g), n = await nurse(g, 3, 31.2, 6.0, 180, FOLD); g.put('bowl', 3, 31.0, 0.76, 7.1, 0); g.put('bowl', 3, 31.5, 0.76, 7.1, 0); g.goal('같이 죽을 먹는다', { hint: '3층 휴게 공간 탁자.' }); await meet(g, n, '마주 앉는다', async () => {
        n.mood = { smile: 0.3 }; await S('sujin', '기사님은, 밤에 잘 주무세요?', 0.4); if (await pick(g, 'dream', ['꿈을 꿉니다. 매일, 같은 꿈이요.', '푹 잡니다.']) === 1) { await S('sujin', '…다행이네요. 꿈도 안 꾸시고요?', 0.5); await S('me', '꿈은 꿉니다. 매일 같은 꿈이요.') }
        await S('sujin', '…어떤 꿈인데요?', 0.4); await S('me', '열두 해 뒤에, 여기가 폐병원이 돼 있어요.'); await S('me', '저는 야간 경비고요. 아무도 없는 병원을, 밤마다 혼자 돕니다.', 0.4); await S('sujin', '아무도 없어요?'); await S('me', '귀신이 하나 있습니다. 흰옷을 입고, 촛불을 들고 다녀요.', 0.8); n.mood = { sad: 0.6 }; await S('sujin', '…무섭겠다.', 0.5); await S('sujin', '거기서 기사님은 뭘 하시는데요?', 0.6); await S('me', '불을 끕니다.', 0.6); await S('me', '하루에 하나씩. 빈방에 켜진 불을요.', 1.8); g.A.score(null, 0, 2); g.A.play('click', { vol: 0.4 }); n.mood = { fear: 1 }; await g.think('수진 씨의 숟가락이 멈췄다.', { gap: 1.2 }); await S('sujin', '…빈방이요.', 1.6); await S('me', '네. 아무도 없는 방이요.', 1.2); n.mood = { cry: 0.5, smile: 0.2 }; await S('sujin', '…죽 식겠어요. 드세요, 기사님.', 1)
      }) } },
    { at: at3(33, 3.4, -90), async run(g) {
      const S = voice(g), p = g.liv['306']; g.door('306', true); g.A.score('m_safe', 0.1, 5); g.goal('306호 이준이에게 간다', { hint: '3층 동쪽, 306호. 보여 줄 게 있다고 했다.' }); await meet(g, p, '말을 건다', async () => {
        p.mood = {}; await S('boy', '기사님, 저 밤에 오는 사람 그렸어요.'); await g.read_('drawing'); await g.think('크레용 그림이다. 까만 사람이 노란 손전등을 들고 있다.'); await S('boy', '얼굴은 눈부셔서 못 봤고, 신발만 봤어요.', 0.4); await g.think('그림 속 신발은 갈색이고, 왼쪽 끈이 빨간색이다.'); p.look = null; await g.wait(0.6); await S('boy', '…', 0.6); await S('boy', '기사님도 끈이 빨간색이네요.', 1); p.look = g.eyes_()
        const c = await pick(g, 'shoes', ['비슷한 신발이 많아.', '수진 누나한테도 보여 줬어?', '그 사람, 무서웠어?']); if (c === 0) { await S('boy', '그렇구나.', 0.5); await S('boy', '그럼 됐어요.', 0.6) } else if (c === 1) { await S('boy', '네. 누나가 아무한테도 보여 주지 말래요.', 0.5); await S('boy', '근데 기사님은 괜찮잖아요.', 0.8) } else { await S('boy', '네.', 0.4); await S('boy', '근데 그 사람, 하은이 방 앞에서 울었어요.', 0.8); await g.think('하은이. 이 꿈에서 그 이름을 들은 건 처음이다.') }
        p.mood = { smile: 0.6 }; await S('boy', '이 그림 기사님 줄게요. 방에 붙여 놓으세요.')
      }) } },
    { at: at3(46, 1.4, 90), async run(g) {
      const S = voice(g), n = await nurse(g, 1, 8.9, 1.4, -90, FOLD); dusk(g, 0.3); g.goal('당직실로 돌아간다', { hint: '1층 서쪽 끝.' }); await g.area(1, 0, 0, 50, 2.8); await meet(g, n, '말을 건다', async () => { await S('sujin', '기사님 방에도 빗장을 달아요. 안에서 잠그게.'); await S('me', '저는 괜찮습니다.'); await S('sujin', '아니요. 다세요.', 0.5); n.mood = { sad: 0.8 }; await S('sujin', '밤에는… 나오지 마세요. 무슨 소리가 나도요.', 0.6); await S('sujin', '부탁이에요.', 0.8) }); g.goal('문 안쪽에 빗장을 단다', { hint: '당직실 문.' }); await g.room('guard', 0.35); g.door('guard', false); await g.use({ l: 1, x: 7.85, y: 1.05, z: -0.15 }, '빗장을 박는다', { hold: 2, r: 2.2, pri: 2 }); g.A.play('clunk', { vol: 0.8 }); await g.wait(0.6); await g.think('튼튼하다. 밖에서는 아무도 못 연다.'); await g.think('안에서는, 손가락 하나로 열린다.'); g.door('guard', false); g.away('nurse'); g.goal('이준이 그림을 벽에 붙인다', { hint: '당직실 안쪽 벽.' }); await g.use({ l: 1, x: 3.6, y: 1.55, z: -4.6 }, '그림을 붙인다', { r: 2.2 }); g.A.play('paper0', { vol: 0.5 }); g.picture(1, 3.415, 1.55, -4.6, 90); g.side(g.face({ l: 1, x: 3.42, y: 1.55, z: -4.6 }, 0.8)); await g.wait(0.5); await g.think('까만 사람. 노란 손전등. 빨간 끈.'); await doze(g, '눈을 감는다. 이제 곧, 열두 해 뒤로 간다.') } },
  ],
}

// ==================== 9월 8일 ====================
const D5 = {
  id: 'D5', n: 5, kind: 'day', name: '9월 8일, 낮',
  async setup(g, b) { lockAll(g, [...PAT, 'gen', 'surgery']); g.flags.gen = 1; lamps(g, 0.45); g.W.light('guard', 0.45, 0); g.W.light('gen', 1, 0.6); g.W.light('surgery', 0.5, 0); g.W.light('c0', 0.8, 0); g.storm = 0.1; g.flat = 0; await ward(g); chats(g); for (const r of ['304', '305']) if (!g.K.on[r]) sheet(g, r); if (b > 3) await tosurg(g) },
  beats: [
    { at: [1, 5.2, -4.2, 20], dark: 1, async run(g) {
      g.A.score(null, 0, 1); await g.card('<small>9월 8일, 낮</small><s>꿈</s>', 3.6); g.ui.card.classList.remove('on'); await rise(g); await g.wait(1); await g.think('벽이 하얗다. 불이 들어온다. 빗소리가 가늘다.'); await g.wait(0.6); await g.think('이제 안다. 이건 꿈이 아니다.'); await g.wait(0.5); await g.think('낮의 나는 밤을 꿈이라고 했고, 밤의 나는 낮을 꿈이라고 했다.', { gap: 0.8 }); await g.think('둘 다, 나였다.', { gap: 0.8 }); g.A.score('m_broken', 0.14, 6); g.goal('305호로 올라간다', { hint: '3층 305호. 어젯밤에 다녀온 방.' }); await g.area(3, 0, 0, 50, 2.8) } },
    { at: at3(1.7, 1.3, -90), async run(g) { // 고백
      const S = voice(g), on = g.K.on['305'], n = await nurse(g, 3, 36.2, -2.4, -110, FOLD); g.door('305', true); n.look = null; await g.room('305', 0.5); await g.wait(0.6); await meet(g, n, '다가간다', async () => {
        n.look = g.eyes_(); n.mood = { smile: 0.8, fear: 0.5 }; await S('sujin', '기사님. 잘 주무셨어요?', 0.8); await g.think('웃는다. 웃는데, 손이 떨리고 있다.'); await g.think('이 사람은 나를 무서워하고 있다. 매일 아침, 이렇게 웃었다.', { gap: 0.6 }); if (on) { n.mood = { smile: 0.4 }; await S('sujin', '어젯밤에 그게 엄마 방까지 왔었어요.'); await S('sujin', '근데, 그냥 갔어요. 엄마가 살아 있어요.', 0.8) } else { n.mood = { smile: 0.3, cry: 0.5 }; await S('sujin', '엄마는… 자다가 가셨나 봐요. 편한 얼굴이에요.', 0.8); await g.think('나한테 거짓말을 한다. 나를 위해서.', { gap: 0.6 }) }
        const c = await pick(g, 'confess', ['제가, 그것입니다.', '(말하지 못한다)'], '', { sec: 4 }); if (c === 0) {
          g.A.score('m_piano', 0.24, 3); n.mood = { fear: 0.6 }; await S('sujin', '…', 1.8); n.mood = { cry: 0.8 }; await S('sujin', '알아요.', 1.2); await S('me', '언제부터요.', 0.5); await S('sujin', '번호를 누르고 들어온 날부터요.', 0.5); await S('sujin', '그 번호는, 기사님만 누를 수 있으니까요. 기사님만 못 누를 번호니까.', 1); await S('me', '왜 말 안 했습니까.', 0.6); await S('sujin', '말하면, 발전기를 돌릴 사람이 없잖아요.', 0.8); await S('sujin', '…그리고 낮의 기사님은 모르시니까요. 정말로 모르는 얼굴이니까.', 1); await S('me', '오늘 밤에는, 저를 묶어 주세요.', 1); await S('sujin', '…매듭은, 기사님이 가르쳐 주신 것밖에 몰라요.', 0.8); await S('me', '그걸로요.', 1)
        } else { await S('sujin', '…발전기 소리가 어제랑 좀 달라요. 봐 주실래요?', 0.6); n.mood = { smile: 0.6, sad: 0.6 }; await S('sujin', '기사님밖에, 볼 줄 아는 사람이 없어서요.', 0.8); await g.think('알고 있다. 알면서 맡긴다. 그것밖에 방법이 없어서.') }
      }, { fov: 42 }) } },
    { at: at3(38.4, 1.4, 90), async run(g) { // 계산
      g.goal('발전기를 본다', { hint: '지하 1층 서쪽, 발전기실.' }); await g.room('gen', 0.5); g.spotAt('gf', 0, 6.15, 0.95, -3.2); await g.use('gf', '필터를 턴다', { hold: 1.6, r: 1.9 }); g.A.play('valve', { vol: 0.5 }); await g.wait(0.8); await g.think(`남은 연료, ${g.K.fuel}칸.`); g.spotAt('chalk', 0, 8.2, 1.5, -6.4); await g.use('chalk', '벽의 분필 자국을 본다', { r: 3.4 }); g.A.score('m_broken', 0.2, 3); await g.think('일곱 개씩 네 줄. 첫날 낮에 내가 그었다.'); await g.wait(0.6); await g.think('그 옆에 다른 줄이 있다. 일곱, 여섯, 다섯, 넷, 셋, 둘, 하나.', { gap: 0.6 }); await g.think('더하면 똑같이 스물여덟. 하루에 하나씩 끄면, 이레.', { gap: 0.8 }); await g.think('이것도 내 글씨다. 첫날 밤에 쓴.', { gap: 0.8 }); await g.think('맨 밑의 하나에, 동그라미가 여러 번 그려져 있다. 분필이 부러질 만큼.') } },
    { at: [0, 7.4, -1.2, 180], skip: (g) => false, async run(g) { // 이준이를 옮긴다
      const S = voice(g), p = g.liv['306'], n = await nurse(g, 3, 47.2, -2.0, -100, FOLD); g.A.score('m_safe', 0.16, 4); g.door('306', true); g.goal('306호로 간다', { hint: '3층 306호. 수진 씨가 이준이를 옮기려고 한다.' }); await meet(g, n, '말을 건다', async () => { n.look = g.eyes_(); await S('sujin', '이준이를 2층 수술실로 옮기려고요. 거기는 안에서 잠기거든요.', 0.4); if (g.K.f.confess === 0) { await S('me', '저는 오늘 밤, 그 문 앞에 못 가게 해 주세요.', 0.4); await S('sujin', '네. 안에서 막을게요. 뭐가 와도 안 열 거예요.', 0.6) } else { await S('sujin', '전기는 여기서 끌어가야 해요. 전선 좀 봐 주세요, 기사님.', 0.5) } })
      await meet(g, p, '이준이와 이야기한다', async () => { await S('boy', '기사님, 종이배 접을 줄 알아요?'); await S('me', '알지.', 0.3); await g.wait(1.4); g.A.play('paper0', { vol: 0.5 }); await g.think('일지 뒷장을 뜯어 접었다. 하은이한테 백 번도 더 접어 준 배다.'); await S('boy', '이름 써 주세요. 배는 이름이 있어야 된대요.'); const c = await pick(g, 'boat', ['‘하은이 배’라고 쓴다', '‘이준이 배’라고 쓴다', '비워 둔다']); p.mood = { smile: 0.9 }; if (c === 0) { await S('boy', '하은이 거예요? 그럼 제가 갖고 있다가 줄게요.', 0.6); await S('boy', '대답하면요.', 0.8) } else if (c === 1) { await S('boy', '와. 이거 진짜 뜨는 거죠?', 0.5); await S('me', '바다에서도 떠.', 0.6) } else { await S('boy', '왜 안 써요?', 0.4); await S('me', '네가 나중에 써. 누구 태우고 싶은지 정하고.', 0.8) } })
      g.goal('전선을 끌어 2층 수술실까지 잇는다', { hint: '306호 콘센트에서 복도, B계단, 2층 수술실로.' }); await g.use({ l: 3, x: 48.6, y: 0.6, z: -1.2 }, '전선을 꽂는다', { r: 2.2, hold: 1 }); g.A.play('clunk', { vol: 0.5 }); cable(g); await g.use({ l: 3, x: 43.0, y: 0.6, z: 0.6 }, '계단으로 내린다', { r: 2.2, hold: 1 }); g.A.play('squeak', { vol: 0.4 }); g.lock(true); await g.fade(0, 1); await g.think('침대를 밀고, 기계를 들고, 한 층을 내려왔다. 이준이는 한 번도 무섭다고 하지 않았다.', { gap: 0.6 }); await tosurg(g); g.P.place(2, 27, 1.4, 180); g.door('surgery', true); await g.fade(1, 1.2); g.lock(false); await g.use({ l: 2, x: 26.2, y: 0.8, z: -5.0 }, '호흡기를 잇는다', { r: 2.7, hold: 1.2 }); g.A.play('tubeon', { vol: 0.4 }); g.A.play('vent', { vol: 0.5 }); await g.wait(1); await g.think('숨이 이어진다.') }, async done(g) { cable(g) } },
    { at: [2, 27, 1.4, 180], async run(g) { // 막는다
      const S = voice(g), n = await nurse(g, 2, 28.6, -1.6, -160, FOLD); await meet(g, n, '수진 씨에게 간다', async () => { n.look = g.eyes_(); await S('sujin', '문은 안에서 침대로 막을 거예요.', 0.5); n.mood = { sad: 0.7 }; await S('sujin', '기사님은 번호도, 열쇠도, 빗장도 다 아시지만. 이건 힘으로 미는 거니까.', 0.8); if (g.K.f.confess !== 0) await g.think('‘기사님은’이라고 했다. 말해 놓고, 본인도 놀란 얼굴이다.', { gap: 0.6 }); await S('sujin', '이준이 하나는, 지켜야죠.', 0.6); await S('me', '…네.', 0.8) })
      g.goal('밤의 나에게 쪽지를 쓴다', { hint: '1층 당직실 책상.' }); await g.room('guard', 0.35); await g.use({ l: 1, x: 6.95, y: 0.85, z: -5.75 }, '쪽지를 쓴다', { r: 1.9 }); await pick(g, 'note', ['아무 데도 가지 마라.', '28 나누기 7은 4.', '하은이한테 먼저 가라.'], '밤의 나는 이걸 읽을까.'); g.A.play('pen', { vol: 0.6 }); await g.wait(2.2); await g.think('접어서, 손전등 밑에 눌러 두었다.') } },
    { at: [1, 6.4, -4.4, 180], async run(g) { // 저녁
      const S = voice(g), P = g.P; dusk(g, 0.28); g.A.score('m_piano', 0.12, 5); g.goal('307호 앞까지 가 본다', { hint: '3층 복도 동쪽 끝.' }); g.want = { kind: 'go', l: 3, x: 48.6, z: 1.4 }; await g.until(() => P.level() === 3 && P.p.x > 47.6); g.want = null; g.lock(true); await g.face({ l: 3, x: 50, y: 1.2, z: 1.4 }, 1); g.A.play('vent', { at: { l: 3, x: 52, y: 1, z: 0 }, vol: 0.35 }); await g.wait(1.6); await g.think('숨소리가 난다. 고르다. 하은이는 자고 있다.', { gap: 0.8 }); await g.think('자고 있다.', { gap: 1.2 }); await g.think('…그런데 왜, 낮에도 이 문을 못 여는 거지.', { gap: 1.2 })
      if (g.K.f.confess === 0) { await g.fade(0, 1.6); const n = await nurse(g, 1, 5.0, -4.2, -160, FOLD); P.place(1, 4.3, -5.2, 0); P.fixed = { p: [4.1, 3.8 + 1.0, -5.3], eye: 1 }; P.yaw = -2.6; P.pitch = 0.2; await g.fade(1, 1.4); await g.talkTo(n, async () => { n.mood = { cry: 0.6 }; g.A.play('squeak', { vol: 0.3 }); await S('sujin', '…안 아프세요?', 0.5); await S('me', '더 세게요.', 0.8); await S('sujin', '아침에 풀어 드릴게요.', 0.6); await S('me', '제가 뭐라고 해도, 풀지 마세요.', 1); await S('sujin', '…내일은, 비가 그친대요.', 0.6); await S('me', '누가요?', 0.4); n.mood = { smile: 0.5, cry: 0.5 }; await S('sujin', '제가요.', 1.2) }); P.fixed = null; g.lock(true) } await doze(g, g.K.f.confess === 0 ? '내가 가르친 매듭이다. 푸는 법도, 내가 안다.' : '눈을 감는다. 이제는 어디로 가는지 안다.') } },
  ],
}
/** 이준이와 기계를 수술실로 */
async function tosurg(g) { const b = BED.surgery, p = await g.lie('p306', 'surgery', { base: LIE }); g.liv['306'] = p; g.cast.boy = p; p.look = g.eyes_(); p.lv = b.l; g.W.light('306', 0.1, 0); g.flags.six = 1; g.vents(); return p }
const headOf3 = (p) => ({ get x() { return p.b.head.getWorldPosition(new V3()).x }, get y() { return p.b.head.getWorldPosition(new V3()).y }, get z() { return p.b.head.getWorldPosition(new V3()).z } })
export const DAYS = { P: P0, D1, D2, D3, D4, D5 }
export { headOf, headOf3, meet, voice, facade, dusk, deaf, rise, dream, doze, pick, at3, chats, sheet, ward, nurse, lockAll, lamps, LAMP, TALK }

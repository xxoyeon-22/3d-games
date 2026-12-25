// 연료와 불. 스물여덟 칸, 호흡기 한 대가 하루에 한 칸
export const PAT = ['301', '302', '303', '304', '305', '306'], ALL = [...PAT, '307']
export const NAME = { 301: '박순례', 302: '최만석', 303: '이정우', 304: '정미란', 305: '한명자', 306: '강이준', 307: '윤하은' }
/** 첫째 밤이 시작될 때의 상태. 9월 3일 하루에 일곱 칸을 썼다 */
export const fresh = () => ({ on: Object.fromEntries(ALL.map((r) => [r, 1])), fuel: 21, found: {}, f: {} })
export const load = (K) => ALL.filter((r) => K.on[r]).length
export const alive = (K) => PAT.filter((r) => K.on[r])
export const dead = (K) => PAT.filter((r) => !K.on[r])
/** 하루가 지난다. 모자라면 false */
export const spend = (K) => { K.fuel -= load(K); return K.fuel >= 0 }
/** n번째 밤에 서명할 때, 이대로면 9월 며칠까지 가는지 */
export const lasts = (K, n) => 3 + n - 1 + Math.floor(K.fuel / Math.max(1, load(K)))
// 찾을 수 있는 연료. [쉬움, 보통, 어려움]
export const FIND = { jerry: [3, 1, 1], kero: [2, 2, 2], ambul: [2, 2, 1], hall: [2, 2, 2], cooler: [1, 1, 1], stove: [1, 1, 1], hands: [1, 1, 1], car: [1, 1, 1] }
export const DIFF = ['easy', 'normal', 'hard']
export const worth = (id, diff) => FIND[id][Math.max(0, DIFF.indexOf(diff))]
/** 마지막 아침. seven: 307호를 껐는가 */
export const ending = (K, seven) => { const n = alive(K).length; if (n > K.fuel) return 'E'; if (!seven) return 'A'; return n >= 4 ? 'D' : n ? 'B' : 'C' }
/** 연료가 나오는 밤 */
const WHEN = { jerry: 1, kero: 2, car: 3, ambul: 4, hall: 4, cooler: 4, stove: 5, hands: 6 }
/** 이 장(P, D3, N4…)을 시작할 때 아직 불을 꺼뜨리지 않을 길이 있는가 */
export const hope = (K0, id, diff) => {
  const K = { on: { ...K0.on }, fuel: K0.fuel, found: { ...K0.found } }, d = +id.slice(1) || 0, n0 = id[0] === 'D' ? d + 1 : Math.max(1, d); if (id === 'N7') return alive(K).length <= K.fuel
  for (let n = n0; n <= 6; n++) { for (const k in WHEN) if (WHEN[k] <= n && !K.found[k] && !(k === 'car' && n0 > 4) && !(WHEN[k] < n0 && k !== 'ambul')) { K.found[k] = 1; if (k !== 'hands') K.fuel += worth(k, diff) } PAT.forEach((r, i) => { if (i < n) K.on[r] = 0 }); if (n < 6 && !spend(K)) return false } return alive(K).length <= K.fuel
}
/** 예전 저장(밤 번호만 있던 것)을 새 틀로 옮긴다 */
export const migrate = (s) => {
  if (s.v === 2) return s; const n = s.night; if (n) { const K = fresh(); for (let i = 1; i < n; i++) { if (i <= 5 || s.keep?.six) K.on[PAT[i - 1]] = 0; spend(K) } K.fuel = Math.max(K.fuel, 1); s.ch = 'N' + n; s.beat = 0; s.K = K; s.snaps = { ['N' + n]: K }; s.flags = {} } delete s.night; delete s.keep; s.v = 2; return s
}

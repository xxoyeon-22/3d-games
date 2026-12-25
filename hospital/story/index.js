// 장의 차례. 낮과 밤이 번갈아 온다
import { NIGHTS } from './nights.js'
import { DAYS } from './days.js'
import { E } from './ends.js'
const { P, D1, D2, D3, D4, D5 } = DAYS, { N1, N2, N3, N4, N5, N6, N7 } = NIGHTS
export const STORY = [P, N1, D1, N2, D2, N3, D3, N4, D4, N5, D5, N6, N7, E]
/** 장 고르기에 보이는 이름. 낮은 다섯째 밤을 넘기기 전까지 꿈으로만 적힌다 */
export const label = (c, known) => (c.id === 'P' ? '9월 3일' : c.kind === 'day' ? (known || c.id === 'D5' ? `9월 ${c.n + 3}일, 낮` : `꿈, 9월 ${c.n + 3}일`) : c.name)

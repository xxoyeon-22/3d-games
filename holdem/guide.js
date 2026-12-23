// 처음 하는 사람을 위한 족보와 진행 방법
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' }
/** 약한 것부터. 이름은 rules.js의 HANDS와 같은 순서. 뒤쪽 카드 중 *는 족보에 들지 않는 카드 */
export const EXAMPLES = [
  ['As Jh* 9d* 5c* 3s*', '아무것도 안 맞으면 가장 높은 카드로 겨뤄요'],
  ['Ks Kh 9d* 5c* 3s*', '같은 숫자 두 장'],
  ['Qs Qh 7d 7c 3s*', '같은 숫자 두 장이 두 쌍'],
  ['8s 8h 8d Kc* 4s*', '같은 숫자 세 장'],
  ['5s 6h 7d 8c 9s', '숫자 다섯 개가 이어짐. A는 맨 앞이나 맨 뒤'],
  ['Ah Jh 8h 6h 2h', '같은 무늬 다섯 장'],
  ['10s 10h 10d 4c 4s', '트리플에 원페어까지'],
  ['9s 9h 9d 9c Ks*', '같은 숫자 네 장'],
  ['6s 7s 8s 9s 10s', '무늬가 같은 스트레이트. 10부터 A까지면 로열 플러시'],
]
const card = (t) => { const off = t.endsWith('*'), q = t.replace('*', ''), s = q.at(-1); return `<i class="${'hd'.includes(s) ? 'red' : ''}${off ? ' off' : ''}">${q.slice(0, -1)}<b>${SUIT[s]}\uFE0E</b></i>` }
export function guide(HANDS) {
  const d = document.createElement('dialog')
  d.id = 'guide'; d.setAttribute('aria-label', '족보와 하는 법')
  d.innerHTML = `<header><div class="tabs"><button data-tab="rank" aria-pressed="true">족보</button><button data-tab="how" aria-pressed="false">하는 법</button></div><button class="x">닫기</button></header>
<section data-page="rank"><p id="mine"></p><ol>${EXAMPLES.map(([c, t], k) => `<li data-k="${k}"><div><strong>${HANDS[k]}</strong><small>${t}</small></div><span aria-hidden="true">${c.split(' ').map(card).join('')}</span></li>`).reverse().join('')}</ol><p>위에 있을수록 세요. 같은 족보면 숫자가 높은 쪽이 이기고, A가 가장 높아요. 무늬끼리는 세고 약한 게 없어요.</p></section>
<section data-page="how" hidden>
<p>내 카드 두 장과 바닥 카드 다섯 장, 모두 일곱 장 중에서 가장 좋은 다섯 장으로 겨뤄요. 나머지가 모두 포기하면 카드를 안 보여주고도 이겨요.</p>
<h3>한 판의 순서</h3>
<ol class="steps"><li>딜러(D 표시) 다음 두 사람이 정해진 칩(블라인드)을 먼저 내고, 모두 카드를 두 장씩 받아요. 딜러는 판마다 옆으로 넘어가요.</li><li>한 명씩 돌아가며 칩을 걸지 정해요.</li><li>바닥에 세 장이 깔리고 다시 걸어요.</li><li>네 번째, 다섯 번째 카드도 한 장씩 깔리고 그때마다 걸어요.</li><li>두 명 이상 남아 있으면 카드를 보여주고, 가장 센 사람이 팟(모인 칩)을 가져가요.</li></ol>
<h3>버튼 뜻</h3>
<dl><dt>체크</dt><dd>칩을 안 걸고 넘어가요. 아무도 건 게 없을 때만 돼요.</dd><dt>벳</dt><dd>먼저 칩을 걸어요.</dd><dt>콜</dt><dd>앞사람이 건 만큼 맞춰 내고 계속해요.</dd><dt>레이즈</dt><dd>앞사람이 건 것보다 더 올려요.</dd><dt>폴드</dt><dd>이번 판을 포기해요. 이미 낸 칩은 잃지만 더 잃지는 않아요.</dd><dt>올인</dt><dd>남은 칩을 전부 걸어요. 이기면 상대마다 내가 낸 만큼만 가져오고, 나머지는 사이드팟으로 따로 겨뤄요.</dd></dl>
<h3>처음이라면</h3>
<ul><li>받은 두 장이 같은 숫자거나 둘 다 10 이상이면 좋은 출발이에요. 사람이 많을수록 더 좋은 패만 남는 게 안전해요.</li><li>아무것도 안 맞았는데 상대가 크게 걸면 폴드해도 괜찮아요.</li><li>공짜로 볼 수 있을 때(체크)는 폴드할 필요가 없어요.</li></ul>
</section>`
  const tab = (k) => { for (const b of d.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === k); for (const s of d.querySelectorAll('section')) s.hidden = s.dataset.page !== k; d.scrollTop = 0 }
  d.onclick = (e) => { const b = e.target.closest('button'); if (e.target === d || b?.className === 'x') d.close(); else if (b) tab(b.dataset.tab) }
  document.body.append(d)
  return { get open() { return d.open }, mark(k) { for (const l of d.querySelectorAll('[data-k]')) l.classList.toggle('on', +l.dataset.k === k); const m = d.querySelector('#mine'); m.hidden = k < 0; m.textContent = k < 0 ? '' : `지금 내 패는 ${HANDS[k]}` }, show(k) { tab(k); if (!d.open) d.showModal() } }
}

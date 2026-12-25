// 게임패드. 걷기와 보기는 게임으로, 나머지는 화면의 단추로 보낸다
export class Pad {
  constructor(P, o) { this.P = P; this.o = o; this.b = []; this.rep = 0; this.used = false }
  get() { try { return [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.axes.length >= 2) } catch { return null } }
  key(type, code) { dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true })) }
  tick(dt) {
    const p = this.get(), P = this.P; if (!p) { if (this.was) { this.was = false; P.pad = null } return } this.was = true; const b = p.buttons.map((q) => q.pressed), hit = (i) => b[i] && !this.b[i], up = (i) => !b[i] && this.b[i], ax = (i) => { const v = p.axes[i] ?? 0, a = Math.abs(v); return a < 0.16 ? 0 : Math.sign(v) * ((a - 0.16) / 0.84) }
    if (b.some(Boolean) || p.axes.some((v) => Math.abs(v) > 0.3)) { if (!this.used) { this.used = true; document.body.classList.add('pad') } }
    const box = this.o.box(); if (box) { P.pad = null; this.menu(box, hit, up, b, ax, dt) } else {
      P.pad = { x: ax(0), y: ax(1), run: b[4] || b[6] || b[10] }; const l = (v) => v * Math.abs(v) ** 0.7; if (P.on) P.turn(l(ax(2)) * dt * 2.7, l(ax(3)) * dt * 2.1)
      if (hit(0)) { P.press(1); P.act?.() } if (up(0)) P.press(0); if (hit(2)) P.flip(); if (hit(1)) P.toggleCrouch(); if (hit(3)) P.onNotes?.(); if (hit(9)) P.onPause?.(); if (hit(8)) P.onNotes?.()
    } this.b = b
  }
  menu(box, hit, up, b, ax, dt) {
    const L = [...box.querySelectorAll('button:not([disabled]),input')].filter((e) => e.offsetParent !== null), i = L.indexOf(document.activeElement), y = (b[13] ? 1 : 0) - (b[12] ? 1 : 0) + Math.round(ax(1)), x = (b[15] ? 1 : 0) - (b[14] ? 1 : 0) + Math.round(ax(0)); this.rep -= dt; if (!x && !y) this.rep = 0
    const sc = box.querySelector('.sheet,.body'); if (sc && Math.abs(ax(3)) > 0.1) sc.scrollTop += ax(3) * dt * 700
    if ((x || y) && this.rep <= 0) { this.rep = 0.24; const e = L[i]; if (e?.type === 'range' && x) { e.value = +e.value + x * 0.1; e.dispatchEvent(new Event('input')) } else if (i < 0) L[0]?.focus(); else { const r = e.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2; let best = null, bs = 1e9; for (const q of L) { if (q === e) continue; const s = q.getBoundingClientRect(), dx = s.x + s.width / 2 - cx, dy = s.y + s.height / 2 - cy, f = dx * x + dy * y, o = Math.abs(dx * y) + Math.abs(dy * x); if (f < 4) continue; const k = f + o * 2.2; if (k < bs) { bs = k; best = q } } best?.focus(); best?.scrollIntoView({ block: 'nearest' }) } }
    if (box.querySelector('.log')) { if (hit(0)) this.key('keydown', 'KeyE'); if (up(0)) this.key('keyup', 'KeyE'); return } if (hit(0)) { if (i >= 0) L[i].click(); else if (L.length === 1) L[0].click(); else L[0]?.focus() } if (hit(1) || (hit(9) && box.id === 'menu')) this.o.back(box)
  }
}

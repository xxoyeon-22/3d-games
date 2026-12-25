// 자동 플레이: 이야기가 기다리는 곳(g.want)까지 스스로 걸어가 만진다. 막히는 장면과 걸리는 시간을 잰다
export function makeBot(h, o = {}) {
  const { g, P, W } = h, st = { log: [], stuck: 0, path: null, key: '', caught: 0, lastBeat: '' }, D = Math.PI / 180, hyp = Math.hypot
  g.auto = true; h.A.start = () => {}; h.A.load = () => Promise.resolve(null); P.lock = () => {}; h.R.draw = o.draw ? h.R.draw : () => {}
  const face = (x, y, z) => { const e = h.R.cam.position, dx = x - e.x, dz = z - e.z; P.yaw = Math.atan2(-dx, -dz); if (y !== undefined) P.pitch = Math.max(-1.3, Math.min(1.3, Math.atan2(y - e.y, hyp(dx, dz)))); else P.pitch *= 0.8 }
  const stop = () => { P.k = {} }
  const stairs = (from, to) => { const ok = ['a', 'b'].filter((s) => !W.doors[`s${s}${from}`].locked && !W.doors[`s${s}${to}`].locked), mid = { a: 1.7, b: 41.9 }; if (!ok.length) return null; ok.sort((p, q) => Math.abs(P.p.x - mid[p]) - Math.abs(P.p.x - mid[q])); const x0 = ok[0] === 'a' ? 0 : 40.2, pts = [{ x: x0 + 1.7, z: 1.1 }, { x: x0 + 1.7, z: -0.75 }]; for (let l = from; l !== to; l += Math.sign(to - from)) { const L = to > from ? [0.85, 2.55] : [2.55, 0.85]; pts.push({ x: x0 + L[0], z: -1.0 }, { x: x0 + L[0], z: -5.7 }, { x: x0 + L[1], z: -5.7 }, { x: x0 + L[1], z: -1.0 }) } pts.push({ x: x0 + 1.7, z: -0.75 }, { x: x0 + 1.7, z: 1.3 }); return { door: { x: x0 + 1.7, z: 1.3 }, pts } }
  // 목적지까지 한 걸음. 도착하면 true
  const walk = (l, x, z, r = 0.35, run) => {
    const me = P.level(); if (st.climb) { const q = st.climb[0]; if (!q) { st.climb = null; return false } if (hyp(q.x - P.p.x, q.z - P.p.z) < 0.4) { st.climb.shift(); return false } return go(q, run) }
    if (me !== l) { const s = stairs(me, l); if (!s) return st.why = `계단이 없다 ${me}→${l}`, false; if (hyp(s.door.x - P.p.x, s.door.z - P.p.z) < 0.5 || W.inStair(P.p.x, P.p.z)) { st.climb = s.pts; st.path = null; return false } x = s.door.x; z = s.door.z; r = 0.4 }
    if (hyp(x - P.p.x, z - P.p.z) < r) { stop(); return me === l }
    const key = `${me}|${x.toFixed(1)}|${z.toFixed(1)}`; if (key !== st.key || !st.path || g.t - st.pt > 4) { st.key = key; st.pt = g.t; const Q = W.path(me, P.p, { x, z }, (d) => d.locked); if (!Q) { st.why = `길이 없다 ${key}`; stop(); return false } st.path = Q.slice(1); st.why = '' }
    while (st.path.length > 1 && hyp(st.path[0].x - P.p.x, st.path[0].z - P.p.z) < 0.22) st.path.shift(); const q = st.path[0] ?? { x, z }; return go(q, run), false
  }
  const go = (q, run) => {
    const l = P.level(); for (const d of W.L[l].doors) { if (d.k > 0.6 || d.to > 0.5) continue; const dx = d.cx - P.p.x, dz = d.cz - P.p.z, n = hyp(dx, dz); if (n > 1.25) continue; if (d.side === 'e' ? (P.p.x - d.cx) * (q.x - d.cx) > 0 : (P.p.z - d.cz) * (q.z - d.cz) > 0) continue; if (d.locked) { st.why = `잠긴 문 ${d.id}`; } stop(); face(d.cx, l * W.M.H + 1.05, d.cz); if (P.hot?.door === d) tap(); return }
    face(q.x, undefined, q.z); P.k = { f: 1, run: run ? 1 : 0 }
  }
  const tap = () => { if (st.tap === g.t) return; if (P.act_ && !P.hot?.hold) P.press(0); else if (!P.act_) P.press(1); st.tap = g.t }
  const use = (t, run) => { if (P.fixed && !t.hide) { stop(); return } if (t.hide && P.fixed) { face(t.x, t.y, t.z); if (P.hot === t) tap(); return } const e = P.p, d = hyp(t.x - e.x, t.z - e.z); if (P.level() === t.l && d < (t.r ?? 1.7) * 0.82 && W.sees(t.l, e, { x: t.x + (e.x - t.x) * 0.3, z: t.z + (e.z - t.z) * 0.3 })) { stop(); face(t.x, t.y, t.z); if (P.hot === t) { tap(); st.miss = 0 } else { P.press(0); if (++st.miss > 40) { st.miss = 0; st.why = `안 잡힌다 ${t.label} hot=${P.hot?.label ?? P.hot?.door?.id}`; P.k = { f: 1 } } } } else { P.press(0); walk(t.l, t.x, t.z, 0.2, run) } }
  st.step = () => {
    const w = g.want; if (w?.kind === 'beat') { stop(); P.press((g.beatK ?? 0) > 0.76 && !g.pressed ? 1 : 0); return } if (!P.on) { stop(); return }
    // 진짜로 숨어 다닐 때의 유인: 벨을 누르고 책상 밑에 숨어, 여자가 지나간 뒤에 간다
    if (o.sneak && w?.kind === 'lure' && g.flags.bell && !st.past) { const H = g.her; if (g.hidden) { P.k = { run: hyp(H.x - P.p.x, H.z - P.p.z) < 2.6 ? 1 : 0 }; if (H.x < 13 && P.hot === g.outT) { tap(); st.past = 1 } return } const t = P.targets.find((q) => q.nook && Math.abs(q.x - 20.6) < 0.1); if (t) { use(t); return } } if (g.hidden && !g.hidden.drawer && g.outT) { P.k = { run: g.her.on && hyp(g.her.x - P.p.x, g.her.z - P.p.z) < 2.6 && (g.air ?? 1) > 0.05 ? 1 : 0 }; const H = g.her; if (!H.on || H.l !== P.level() || (hyp(H.x - P.p.x, H.z - P.p.z) > 9 && w?.kind !== 'hide')) { if (P.hot === g.outT) tap() } return }
    // 진짜로 숨어 다닐 때: 손전등을 끄고 앉아서, 여자가 이쪽을 보는 동안은 멈춘다
    if (o.sneak && !g.flags.chase && !(w?.kind === 'lure' && st.past)) { const H = g.her, d = hyp(H.x - P.p.x, H.z - P.p.z), on = H.on && !H.blind && H.l === P.level() && H.mode !== 'script' && d < 15; if (on !== !!st.low) { st.low = on; P.flip(!on); if (P.crouch !== on) P.toggleCrouch() } if (on && !g.hidden) { const a = Math.atan2(P.p.x - H.x, P.p.z - H.z) / D, off = Math.abs(((a - H.rot + 540) % 360) - 180); if (d < 6.5 && off < 85 && W.sees(H.l, H, P.p)) { const k = P.k; stop(); P.press(0); if (d < 4.6) { const dx = P.p.x - H.x, dz = P.p.z - H.z; face(P.p.x + dx, undefined, P.p.z + dz); P.k = { f: 1 } } return } } }
    if (!w) { stop(); if (!P.hot) P.press(0); return } const run = !!g.flags.chase
    if (o.fuel && !run && !g.hidden && !P.fixed && ['use', 'go', 'door'].includes(w.kind)) { const t = P.targets.find((q) => q.fuel && !g.K.found[q.fuel] && q.l === P.level() && !(st.skip ??= new Set()).has(q.fuel)); if (t) { st.ft ??= g.t; if (g.t - st.ft > 60) { st.skip.add(t.fuel); st.ft = null; st.log.push(['연료 못 집음', t.fuel, st.why]) } else return use(t) } else st.ft = null }
    if (w.kind === 'use') use(w.t, run); else if (w.kind === 'hide') { const t = P.targets.filter((q) => q.nook).sort((a, b) => hyp(a.x - P.p.x, a.z - P.p.z) - hyp(b.x - P.p.x, b.z - P.p.z))[0]; if (t && !g.hidden) use(t) } else if (w.kind === 'look') { stop(); face(w.x, w.y, w.z) } else if (w.kind === 'go') { P.press(0); walk(w.l, w.x, w.z, 0.3, run) } else if (w.kind === 'door') { const d = W.doors[w.id], t = P.targets.find((q) => q.door === d); const x = d.id === '307' ? 49.2 : d.cx, z = d.id === '307' ? 1.4 : d.cz + (d.cz > 1 ? -1 : 1); if (P.level() === d.l && hyp(P.p.x - x, P.p.z - z) < 0.5) { stop(); face(t.x, t.y, t.z); if (P.hot === t) tap() } else { P.press(0); walk(d.l, x, z, 0.4) } } else if (w.kind === 'valves') { if (!g.puzzle) return; const { valves, want, v } = g.puzzle, i = want.findIndex((q, k) => q !== v[k]); if (i >= 0) use(valves[i]) } else if (w.kind === 'lure') { if (!g.flags.bell) { const t = P.targets.find((q) => q.label === '호출벨을 누른다' && q.x < 5); use(t) } else { st.lt ??= g.t; if (g.t - st.lt > 14) { if (Math.abs(P.p.x - 27.2) < 1.6 || Math.abs(P.p.x - 36.6) < 1.6) P.crouch = true; else P.crouch = false; walk(3, 36.6, -2, 0.4) } } }
  }
  /** 게임 시계로 max초까지. 이야기가 멈추면 이유를 적고 끝낸다 */
  st.run = async (max = 600, stopAt) => {
    const t0 = g.t, real = performance.now(); let n = 0, k0 = ''; st.at = g.t
    while (g.t - t0 < max && performance.now() - real < (o.real ?? 60000)) {
      const b = `${g.chap?.id}-${g.beat}`; if (b !== st.lastBeat) { st.log.push([b, Math.round(g.t)]); st.lastBeat = b; st.lt = null; st.bt = g.t; if (stopAt && stopAt(b)) break } st.step(); h.step(1 / 30); if (o.each) o.each(g, st); if (++n % 3 === 0) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) })
      if (g.error) { st.log.push(['오류', g.error.stack?.slice(0, 500) ?? String(g.error)]); break } const key = `${b}|${g.want?.kind}|${g.want?.t?.label ?? ''}|${g.goalText}|${h.ui.sub.textContent}`; if (key !== k0) { k0 = key; st.at = g.t } if (g.t - st.at > (o.stuck ?? 150)) { st.log.push(['막힘', key, st.why, P.p.toArray().map((v) => +v.toFixed(2)), 'hot ' + (P.hot?.label ?? P.hot?.door?.id), 'on ' + P.on]); break } if (h.ended) { st.log.push(['끝', h.ended]); break }
    } return { log: st.log, t: Math.round(g.t - t0), b: st.lastBeat, why: st.why, real: Math.round(performance.now() - real) }
  }
  return st
}

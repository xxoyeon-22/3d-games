import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { R, START, HOG, BACK, HOUSE } from './rules.js'

const BG = 0x060d22
export const TEAM = { 1: 0xe5262f, 2: 0xffc41f }
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647
const V = (x, y, z) => new THREE.Vector3(x, y, z)

function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
  return t
}
/** 경기장 디자인. 보이는 것만 다르고 물리는 같으므로 상대와 달라도 된다 */
export const THEMES = {
  night: {
    name: '나이트 아레나', bg: 0x060d22, ice: 0xe6f3ff, clear: 0.76, base: '#f0f8ff', rings: ['#1463c8', '#f7fbff', '#dc2430', '#f7fbff'], ink: 0x10264d, hog: 0xdc2430,
    wall: 0x0d2b6b, led: 0x5fd0ff, floor: 0x08153a, crowd: [0x5fd0ff, 0xffffff, 0xff6f86, 0xffd27a], pools: [0x4ab6ff, 0xffffff, 0x8f7dff], glint: 0xffffff,
    env: { sky: 0x0d1c3e, lamp: 0xeaf6ff, back: 0x3aa8ff, left: 0xff4668, right: 0xffc24a, ice: 0xa9cbe6 }, key: 3.1, stone: 'granite',
  },
  aurora: {
    name: '오로라 호수', bg: 0x051a2c, ice: 0xbfeaf5, clear: 0.66, base: '#e2f8fb', rings: ['#0d8f8c', '#effffb', '#7440c9', '#effffb'], ink: 0x0b3a4d, hog: 0x7440c9,
    wall: 0xdff3fb, led: 0x7dffc8, floor: 0xb9d8ea, crowd: null, pools: [0x46ffb0, 0x9b6bff, 0x3fd8ff], glint: 0xd8fff2,
    env: { sky: 0x0a2c44, lamp: 0xd6fff0, back: 0x3dffab, left: 0x9b5cff, right: 0x37d6ff, ice: 0xa6dbe6 }, key: 2.3, stone: 'ice',
  },
  neon: {
    name: '네온', bg: 0x0a0418, ice: 0x3a3560, clear: 0.7, base: '#8f8ac0', rings: ['#ff2fa8', '#17102e', '#19e6ff', '#fff36b'], glow: true, ink: 0x9d7bff, hog: 0xff2fa8,
    wall: 0x140a30, led: 0xff2fd0, floor: 0x0a0520, crowd: [0xff2fd0, 0x19e6ff, 0x8a5bff, 0xfff36b], pools: [0xff2fd0, 0x19e6ff, 0x7a4dff], glint: 0xffc4f4,
    env: { sky: 0x12082c, lamp: 0xff9df0, back: 0x19e6ff, left: 0xff2fd0, right: 0x7a4dff, ice: 0x3a2a78 }, key: 2.1, stone: 'neon',
  },
  gold: {
    name: '로열 골드', bg: 0x1c0a10, ice: 0xfff3df, clear: 0.78, base: '#fffaf0', rings: ['#7d1230', '#fff6e2', '#d59a2c', '#fff6e2'], ink: 0x6b3a18, hog: 0xb8791a,
    wall: 0x5a0f22, led: 0xffcf6a, floor: 0x2c0c16, crowd: [0xffd27a, 0xffe9b8, 0xffb04a, 0xfff6df], pools: [0xffd27a, 0xffb865, 0xffe9c4], glint: 0xffe3a0,
    env: { sky: 0x2e1418, lamp: 0xffe2ac, back: 0xffb84a, left: 0xff8a4a, right: 0xffd98a, ice: 0xe6d3b8 }, key: 2.9, stone: 'gold',
  },
}
/** 얼음과 돌에 비칠 경기장: 어두운 천장에 줄지은 조명 */
function arena(T) {
  const s = new THREE.Scene(), E = T.env
  s.background = new THREE.Color(E.sky)
  const card = (w, h, color, k, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m)
  }
  for (const x of [-9, -3, 3, 9]) for (const z of [-14, -5, 5]) card(1.6, 0.7, E.lamp, 24, x, 11, z)
  card(16, 2.4, E.back, 3.6, 0, 3.4, -16); card(1.4, 6, E.left, 5, -15, 4, -7); card(1.4, 6, E.right, 5, 15, 4, -7)
  const ice = new THREE.Mesh(new THREE.CircleGeometry(14, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: E.ice }))
  ice.position.y = -2; s.add(ice)
  return s
}

export class Scene {
  constructor(el, { tick, theme }) {
    Object.assign(this, { el, tick })
    this.inset = { left: 0, right: 0, top: 0, bottom: 0 }
    this.view = 'idle' // idle | aim | house | slide
    this.stones = []; this.aim = null; this.active = -1; this.sweeping = false
    this.t = 0; this.prev = performance.now()
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    r.setPixelRatio(Math.min(devicePixelRatio, 2))
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
    el.append(r.domElement)
    const s = this.scene = new THREE.Scene()
    s.background = new THREE.Color(BG); s.fog = new THREE.Fog(BG, 28, 66)
    s.environmentIntensity = 0.65
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120)
    this.look = V(0, 0, 1)
    this.camera.position.set(0, 12, 12)

    const key = this.key = new THREE.DirectionalLight(0xf4faff, 3.3)
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 7, bottom: -7, near: 1, far: 30 })
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01; key.shadow.radius = 4
    const l = new THREE.DirectionalLight(0x4aa8ff, 0.9), l2 = new THREE.DirectionalLight(0xff8a70, 0.5)
    l.position.set(-10, 4, -6); l2.position.set(10, 4, 4)
    s.add(key, key.target, l, l2)

    this.side = [l, l2]
    this.common(); this.helpers(); this.setTheme(theme)
    new ResizeObserver(() => this.resize()).observe(el)
    this.resize()
    r.setAnimationLoop(() => this.frame())
  }

  /** 디자인을 바꾼다. 놓인 돌은 다시 놓아야 한다 */
  setTheme(name) {
    const T = this.T = THEMES[name] ?? THEMES.night, s = this.scene
    this.clear()
    if (this.deco) {
      s.remove(this.deco)
      this.deco.traverse((m) => { if (m.isSprite) { m.material.dispose(); return } m.geometry?.dispose(); if (m.material) { if (m.material.map && !this.shared.has(m.material.map)) m.material.map.dispose(); m.material.dispose() } })
    }
    // under: 얼음 아래에 뒤집어 둔 빛들. 반투명한 얼음에 비쳐 보인다
    this.deco = new THREE.Group(); this.under = new THREE.Group(); this.under.scale.y = -1
    this.deco.add(this.under); s.add(this.deco)
    this.anim = []
    s.background.set(T.bg); s.fog.color.set(T.bg)
    this.envMap?.dispose()
    const pm = new THREE.PMREMGenerator(this.renderer); this.envMap = pm.fromScene(arena(T), 0.006); pm.dispose()
    s.environment = this.envMap.texture
    this.key.intensity = T.key; this.side[0].color.set(T.env.back); this.side[1].color.set(T.env.left)
    this.boardKey = ''
    this.ice(); this.hall(); this.makeStones(); this.shine()
    document.documentElement.style.setProperty('--bg', '#' + T.bg.toString(16).padStart(6, '0'))
    this.resize()
  }
  /** 위아래로 똑같이 넣어 얼음에 비치게 한다 */
  both(make) { const a = make(), b = make(); this.deco.add(a); this.under.add(b); return [a, b] }

  ice() {
    const T = this.T
    const L = START + 7, mid = (START + 3 - 4) / 2 // z: -4 ~ START+3
    const pebble = canvas(512, 512, (g, w) => {
      const r = rng(5)
      g.fillStyle = T.base; g.fillRect(0, 0, w, w)
      for (let i = 0; i < 5200; i++) { const a = r(); g.fillStyle = a < 0.5 ? `rgba(150,190,225,${0.1 + r() * 0.2})` : `rgba(255,255,255,${0.4 + r() * 0.5})`; g.beginPath(); g.arc(r() * w, r() * w, 0.8 + r() * 1.7, 0, 7); g.fill() }
      for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(120,165,205,${r() * 0.16})`; g.lineWidth = 0.6; const x = r() * w, y = r() * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 60, y + r() * 200); g.stroke() }
    })
    pebble.wrapS = pebble.wrapT = THREE.RepeatWrapping; pebble.repeat.set(2.4, L / 2)
    // 반투명한 얼음 아래에 뒤집힌 돌을 두어 반사처럼 보이게 한다
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.75, L).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: pebble, color: T.ice, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: T.clear }))
    m.position.set(0, 0, mid); m.receiveShadow = true; m.renderOrder = 0
    this.deco.add(m)

    // 하우스와 선은 얼음 속에 그려진 것처럼
    const S = 4.4, art = canvas(2048, 2048, (g, w) => {
      const u = w / S, c = w / 2
      for (const [r, col] of [[1.83, T.rings[0]], [1.22, T.rings[1]], [0.61, T.rings[2]], [0.15, T.rings[3]]]) {
        g.beginPath(); g.arc(c, c, r * u, 0, 7)
        if (T.glow) { g.fillStyle = '#140c2a'; g.fill(); g.lineWidth = 26; g.strokeStyle = col === T.rings[1] ? '#8a5bff' : col; g.shadowColor = g.strokeStyle; g.shadowBlur = 70; g.beginPath(); g.arc(c, c, Math.max(20, r * u - 15), 0, 7); g.stroke(); g.stroke(); g.shadowBlur = 0 }
        else { g.fillStyle = col; g.fill() }
        if (T.stone === 'gold') { g.lineWidth = 12; g.strokeStyle = '#c98f2e'; g.stroke() }
      }
      const r = rng(3); g.globalCompositeOperation = 'source-atop'
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.2})`; g.beginPath(); g.arc(r() * w, r() * w, 1 + r() * 4, 0, 7); g.fill() }
    })
    const decal = (geo, mat, x, z, y = 0.002) => { const d = new THREE.Mesh(geo.rotateX(-Math.PI / 2), mat); d.position.set(x, y, z); d.receiveShadow = true; d.renderOrder = 1; this.deco.add(d); return d }
    decal(new THREE.PlaneGeometry(S, S), T.glow ? new THREE.MeshBasicMaterial({ map: art, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }) : new THREE.MeshPhysicalMaterial({ map: art, transparent: true, opacity: 0.86, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.09, depthWrite: false }), 0, 0)
    const ink = (color, opacity = 0.85) => new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.3, depthWrite: false })
    const line = (z, h, c) => decal(new THREE.PlaneGeometry(4.75, h), ink(c), 0, z, 0.004)
    line(HOG, 0.1, T.hog); line(START - 1.2, 0.1, T.hog); line(0, 0.018, T.ink); line(BACK, 0.018, T.ink)
    decal(new THREE.PlaneGeometry(0.018, L), ink(T.ink, 0.6), 0, mid, 0.004)

    // 양옆 칸막이와 LED 줄
    const wall = new THREE.MeshPhysicalMaterial({ color: T.wall, roughness: 0.25, clearcoat: 1, metalness: T.stone === 'gold' ? 0.3 : 0 }), led = new THREE.MeshBasicMaterial({ color: T.led, toneMapped: false })
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.2, L, 3, 0.05), wall); b.position.set(s * 2.46, 0.08, mid); b.castShadow = b.receiveShadow = true
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, L), led); e.position.set(s * 2.46, 0.185, mid)
      this.deco.add(b, e)
      const e2 = e.clone(); this.under.add(e2)
    }
    const end = new THREE.Mesh(new RoundedBoxGeometry(5.08, 0.2, 0.16, 3, 0.05), wall); end.position.set(0, 0.08, -4); this.deco.add(end)
  }

  /** 디자인과 상관없이 쓰는 그림들 */
  common() {
    const radial = (stops, n = 64) => canvas(n, n, (g) => {
      const c = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
      for (const [k, a] of stops) c.addColorStop(k, `rgba(255,255,255,${a})`)
      g.fillStyle = c; g.fillRect(0, 0, n, n)
    })
    this.soft = radial([[0, 1], [0.6, 0.7], [1, 0]]); this.haze = radial([[0, 1], [0.4, 0.45], [1, 0]], 128)
    this.star = canvas(128, 128, (g) => {
      const c = g.createRadialGradient(64, 64, 0, 64, 64, 24)
      c.addColorStop(0, '#fff'); c.addColorStop(0.3, 'rgba(255,255,255,.5)'); c.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = c; g.fillRect(0, 0, 128, 128)
      for (const [a, l, w] of [[0, 62, 2.6], [Math.PI / 2, 62, 2.6], [Math.PI / 4, 30, 1.6], [-Math.PI / 4, 30, 1.6]]) {
        g.save(); g.translate(64, 64); g.rotate(a)
        const q = g.createLinearGradient(-l, 0, l, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = q; g.beginPath(); g.moveTo(-l, 0); g.lineTo(0, w); g.lineTo(l, 0); g.lineTo(0, -w); g.fill(); g.restore()
      }
    })
    this.beamTex = canvas(64, 256, (g, w, h) => {
      const c = g.createLinearGradient(0, 0, 0, h); c.addColorStop(0, 'rgba(255,255,255,.85)'); c.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = c; g.fillRect(0, 0, w, h)
    })
    this.boardTex = canvas(1024, 420, () => {})
    this.shared = new Set([this.soft, this.haze, this.star, this.beamTex, this.boardTex])
  }
  glowMat(map, color, opacity, Mat = THREE.SpriteMaterial) { return new Mat({ map, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }) }
  sprite(map, color, opacity) { const m = new THREE.Sprite(this.glowMat(map, color, opacity)); this.scene.add(m); return m }

  hall() {
    const T = this.T, snow = T.stone === 'ice', r = rng(17)
    // 바닥은 빙판 아래를 비워 둔다. 거기에 반사가 들어간다
    const fm = new THREE.MeshStandardMaterial({ color: T.floor, roughness: snow ? 0.95 : 0.7 })
    const slab = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), fm); m.position.set(x, snow ? 0.02 : -0.02, z); m.receiveShadow = true; this.deco.add(m) }
    slab(45, 90, -25, 6); slab(45, 90, 25, 6); slab(5.2, 40, 0, -24)
    if (snow) this.lake(r)
    else {
      const frameM = new THREE.MeshPhysicalMaterial({ color: T.stone === 'gold' ? 0xd9a23a : 0x0a1230, metalness: T.stone === 'gold' ? 1 : 0, roughness: 0.22, clearcoat: 1 })
      this.both(() => {
        const g = new THREE.Group(), frame = new THREE.Mesh(new RoundedBoxGeometry(8.4, 3.7, 0.3, 4, 0.12), frameM), face = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.28), new THREE.MeshBasicMaterial({ map: this.boardTex, toneMapped: false, fog: false }))
        const rim = new THREE.Mesh(new RoundedBoxGeometry(8.56, 3.86, 0.1, 3, 0.05), new THREE.MeshBasicMaterial({ color: T.led, toneMapped: false, fog: false }))
        frame.position.set(0, 2.75, -9); face.position.set(0, 2.75, -8.84); rim.position.set(0, 2.75, -9.1); g.add(frame, face, rim); g.userData.board = true
        return g
      })
      // 관중석 불빛
      for (let i = 0; i < 130; i++) {
        const side = i % 3, p = side === 2 ? [(r() - 0.5) * 44, 1 + r() * 8, -16 - r() * 8] : [(side ? 1 : -1) * (11 + r() * 9), 0.5 + r() * 7, -14 + r() * 40], o = 0.1 + r() * 0.4, k = 0.12 + r() * 0.55
        const [a] = this.both(() => { const m = new THREE.Sprite(this.glowMat(this.soft, T.crowd[i % 4], o)); m.position.set(...p); m.scale.setScalar(k); return m })
        if (i % 3 === 0) this.anim.push((t) => { a.material.opacity = o * (0.55 + 0.45 * Math.sin(t * (1 + (i % 7) * 0.3) + i)) })
      }
      // 움직이는 빛기둥
      ;[[-7, 0], [7, 0], [-4.6, 1], [4.6, 1], [-10, 2], [10, 2]].forEach(([x, c], i) => {
        const ms = this.both(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 1.5, 12, 32, 1, true).translate(0, -6, 0), Object.assign(this.glowMat(this.beamTex, T.pools[c], 0.2, THREE.MeshBasicMaterial), { side: THREE.DoubleSide })); m.position.set(x, 10, -7 - c * 1.5); return m })
        this.anim.push((t) => { for (const b of ms) { b.rotation.z = Math.sin(t * 0.4 + i * 1.7) * 0.3; b.rotation.x = 0.25 } })
      })
    }
    if (T.glow) {
      // 네온: 천장까지 이어지는 빛 아치
      for (let i = 0; i < 6; i++) this.both(() => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.045, 8, 60, Math.PI), new THREE.MeshBasicMaterial({ color: [0xff2fd0, 0x19e6ff][i % 2], toneMapped: false }))
        m.position.set(0, 0, -6 + i * 4.4); return m
      })
      const grid = new THREE.GridHelper(90, 60, 0x7a2fd0, 0x3a1a80); grid.position.set(0, -0.01, 6)
      grid.material.transparent = true; grid.material.opacity = 0.6; this.deco.add(grid)
    }
    if (T.stone === 'gold') {
      // 샹들리에와 금기둥
      const gold = new THREE.MeshPhysicalMaterial({ color: 0xffc45a, metalness: 1, roughness: 0.16, clearcoat: 0.6, envMapIntensity: 1.6, emissive: 0x6b3f08, emissiveIntensity: 0.7 }), lamp = new THREE.MeshBasicMaterial({ color: 0xfff2d0, toneMapped: false })
      for (const x of [-1, 1]) for (let i = 0; i < 6; i++) this.both(() => {
        const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 6, 20), new THREE.MeshPhysicalMaterial({ color: 0xf6e8d4, roughness: 0.25, clearcoat: 1 }))
        c.position.y = 3; g.add(c)
        for (const y of [0.2, 5.8]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.4, 24), gold); q.position.y = y; g.add(q) }
        const h = new THREE.Sprite(this.glowMat(this.haze, 0xffc870, 0.5)), b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), lamp)
        b.position.set(-x * 0.42, 3, 0); h.position.copy(b.position); h.scale.setScalar(1.7); g.add(b, h)
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), this.glowMat(this.haze, 0xffb450, 0.35, THREE.MeshBasicMaterial)); pool.position.y = 0.01; g.add(pool)
        g.position.set(x * 4.6, 0, -7 + i * 5); return g
      })
      for (const z of [-5, 4]) this.both(() => {
        const g = new THREE.Group()
        for (const [R0, y, n] of [[1.5, 0, 14], [0.95, 0.5, 9], [0.45, 0.95, 5]]) {
          const t = new THREE.Mesh(new THREE.TorusGeometry(R0, 0.045, 10, 48).rotateX(Math.PI / 2), gold); t.position.y = y; g.add(t)
          for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, h = new THREE.Sprite(this.glowMat(this.star, 0xffe2a0, 0.9)); h.position.set(Math.cos(a) * R0, y + 0.1, Math.sin(a) * R0); h.scale.setScalar(0.55); g.add(h) }
        }
        g.position.set(0, z < 0 ? 5.9 : 7.5, z - 4); return g
      })
    }
  }
  /** 오로라가 뜬 산속 호수 */
  lake(r) {
    const stars = new Float32Array(500 * 3)
    for (let i = 0; i < 500; i++) { const a = -Math.PI * (0.02 + r() * 0.96), e = r() * 0.9 + 0.06; stars.set([Math.cos(a) * 60 * Math.cos(e), 60 * Math.sin(e), Math.sin(a) * 60 * Math.cos(e)], i * 3) }
    this.both(() => new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(stars, 3)), new THREE.PointsMaterial({ map: this.soft, size: 0.35, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })))
    for (const [d, h, col, seed] of [[46, 11, 0x17425e, 5], [38, 7.5, 0x0f3049, 9]]) {
      const q = rng(seed), sh = new THREE.Shape(); sh.moveTo(-70, 0)
      for (let x = -70; x <= 70; x += 3.5) sh.lineTo(x, h * (0.35 + q() * 0.65) * (0.55 + Math.min(1, Math.abs(x) / 22) * 0.6))
      sh.lineTo(70, 0)
      this.both(() => { const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.position.set(0, -0.1, -d); return m })
    }
    // 오로라: 물결치는 커튼
    const time = { value: 0 }
    this.anim.push((t) => { time.value = t })
    for (const [z, y, sp, a, b] of [[-50, 5, 1, 0x2dff9a, 0x8a4dff], [-54, 9, 0.7, 0x29d8ff, 0xd04dff]]) this.both(() => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(110, 21, 120, 1), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, sp: { value: sp } },
        vertexShader: 'uniform float time, sp; varying vec2 u; void main(){ u = uv; vec3 p = position; p.z += sin(p.x*.13 + time*.25*sp)*5.; p.y += sin(p.x*.09 - time*.2*sp)*2.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
        fragmentShader: 'uniform float time, sp; uniform vec3 a, b; varying vec2 u; void main(){ float x = u.x*110.; float ray = .55 + .25*sin(x*1.7 + time*.9*sp) + .2*sin(x*3.9 - time*1.3*sp); float band = .5 + .5*sin(x*.11 + time*.17*sp); float v = smoothstep(0., .16, u.y) * pow(1. - u.y, 1.5); gl_FragColor = vec4(mix(a, b, smoothstep(.15, .85, u.y)) * v * ray * (.35 + band), 1.); }',
      }))
      m.position.set(0, y + 6, z); return m
    })
    // 눈 덮인 나무
    const leaf = new THREE.MeshStandardMaterial({ color: 0x1e5a58, roughness: 0.9 }), cap = new THREE.MeshStandardMaterial({ color: 0xeaf7ff, roughness: 0.8 })
    for (let i = 0; i < 40; i++) {
      const g = new THREE.Group(), k = 0.7 + r() * 1.1
      for (const [y, w] of [[0.7, 0.8], [1.35, 0.6], [1.95, 0.4]]) {
        const a = new THREE.Mesh(new THREE.ConeGeometry(w, 1.1, 9), leaf), c = new THREE.Mesh(new THREE.ConeGeometry(w * 0.62, 0.62, 9), cap)
        a.position.y = y; c.position.y = y + 0.27; g.add(a, c)
      }
      g.scale.setScalar(k); g.position.set((i % 2 ? 1 : -1) * (4.6 + r() * 12), 0, -14 + r() * 36); this.deco.add(g)
    }
    // 눈
    const n = 380, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(r() - 0.5) * 24, r() * 9, -10 + r() * 38], i * 3)
    const at = new THREE.BufferAttribute(p, 3), f = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', at), new THREE.PointsMaterial({ map: this.soft, size: 0.075, transparent: true, opacity: 0.85, depthWrite: false }))
    f.frustumCulled = false; this.deco.add(f)
    this.anim.push((t, dt) => { for (let i = 0; i < n; i++) { let y = p[i * 3 + 1] - dt * (0.35 + (i % 5) * 0.07); if (y < 0.02) y += 9; p[i * 3 + 1] = y; p[i * 3] += Math.sin(t * 0.6 + i) * dt * 0.12 } at.needsUpdate = true })
  }
  /** 얼음 위의 빛: 돌아다니는 조명 자국, 반짝이는 알갱이, 돌의 섬광 */
  shine() {
    const T = this.T, r = rng(23)
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), this.glowMat(this.haze, T.pools[i % 3], T.glow ? 0.3 : 0.2, THREE.MeshBasicMaterial))
      m.position.y = 0.006; m.renderOrder = 2; this.deco.add(m)
      this.anim.push((t) => { m.position.x = Math.sin(t * (0.21 + i * 0.03) + i * 2.1) * 0.95; m.position.z = (i / 6) * START + Math.sin(t * 0.17 + i * 1.3) * 3.2 - 1 })
    }
    const n = 420, p = new Float32Array(n * 3), ph = new Float32Array(n)
    for (let i = 0; i < n; i++) { p.set([(r() - 0.5) * 4.5, 0.012, -3.8 + r() * (START + 6)], i * 3); ph[i] = r() * 100 }
    const uniforms = { time: { value: 0 }, map: { value: this.star }, color: { value: new THREE.Color(T.glint) }, px: { value: 1 } }
    this.glints = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('ph', new THREE.BufferAttribute(ph, 1)), new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      // 보는 각도에 따라 켜지는 때가 달라 카메라가 움직이면 함께 반짝인다
      vertexShader: 'attribute float ph; uniform float time, px; varying float k; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.); float s = sin(time*1.1 + ph + cameraPosition.x*2.3 + cameraPosition.z*1.7 + position.x*4.); k = pow(max(0., s), 14.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(px * .3 * (.5 + .5*k) / -q.z, 3., 64.) * step(.02, k); }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 color; varying float k; void main(){ gl_FragColor = vec4(color, texture2D(map, gl_PointCoord).a * k); }',
    }))
    this.glints.renderOrder = 4; this.glints.frustumCulled = false; this.glints.visible = !calm; this.deco.add(this.glints)
    this.anim.push((t) => { uniforms.time.value = t; uniforms.px.value = this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) })
  }

  /** 전광판: rows [{ name, c, ends: [], total }] */
  setBoard(rows, title, cols) {
    const key = JSON.stringify([rows, title, cols])
    if (key === this.boardKey) return
    this.boardKey = key
    // 글꼴이 늦게 오면 다시 그린다
    const text = title + rows.map((q) => q.name).join('') + '0123456789·'
    if (!this.fonts?.has(text)) { (this.fonts ??= new Set()).add(text); document.fonts?.load("48px 'Black Han Sans'", text).then((f) => { if (f.length && this.boardKey === key) { this.boardKey = ''; this.setBoard(rows, title, cols) } }).catch(() => {}) }
    const g = this.boardTex.image.getContext('2d'), F = "'Black Han Sans', 'IBM Plex Sans KR', sans-serif"
    g.fillStyle = '#040a1c'; g.fillRect(0, 0, 1024, 420)
    g.fillStyle = '#8fdcff'; g.font = `44px ${F}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(title, 44, 56)
    const w = Math.min(86, 380 / cols)
    rows.forEach((r, i) => {
      const y = 178 + i * 140
      g.fillStyle = '#' + TEAM[r.c].toString(16).padStart(6, '0'); g.fillRect(44, y - 46, 14, 92)
      g.fillStyle = '#fff'; g.font = `54px ${F}`; g.textAlign = 'left'; g.fillText(r.name, 80, y, 340)
      g.font = `48px ${F}`; g.textAlign = 'center'
      for (let k = 0; k < cols; k++) { const e = r.ends[k]; g.fillStyle = e ? '#fff' : '#4a68a0'; g.fillText(e ?? '·', 470 + w * k, y) }
      g.fillStyle = '#ffd95a'; g.font = `96px ${F}`; g.fillText(r.total, 940, y)
    })
    // 점묘 LED 느낌
    g.fillStyle = 'rgba(0,0,0,.28)'
    for (let y = 0; y < 420; y += 4) g.fillRect(0, y, 1024, 1.4)
    this.boardTex.needsUpdate = true
  }

  makeStones() {
    const kind = this.T.stone, granite = canvas(512, 256, (g, w, h) => {
      const r = rng(41)
      g.fillStyle = { granite: '#7d8791', ice: '#cfeaf5', neon: '#0e0a1c', gold: '#15100f' }[kind]; g.fillRect(0, 0, w, h)
      if (kind === 'gold') { // 금맥이 흐르는 검은 대리석
        for (let i = 0; i < 26; i++) { let x = r() * w, y = r() * h; g.strokeStyle = r() < 0.6 ? 'rgba(232,178,84,.8)' : 'rgba(240,230,215,.35)'; g.lineWidth = 0.5 + r() * 2.2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) g.lineTo(x += (r() - 0.35) * 40, y += (r() - 0.5) * 34); g.stroke() }
      } else if (kind === 'ice') { // 금이 간 얼음 결정
        for (let i = 0; i < 70; i++) { let x = r() * w, y = r() * h; g.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '90,170,205'},${0.2 + r() * 0.6})`; g.lineWidth = 0.6 + r() * 2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x += (r() - 0.5) * 70, y += (r() - 0.5) * 70); g.stroke() }
      } else if (kind === 'neon') { for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,80,220' : '70,230,255'},${r() * 0.7})`; g.fillRect(r() * w, r() * h, 1.5, 1.5) } }
      else for (let i = 0; i < 9000; i++) { const a = r(); g.fillStyle = a < 0.4 ? `rgba(35,42,52,${0.3 + r() * 0.5})` : a < 0.8 ? `rgba(214,222,230,${0.2 + r() * 0.5})` : `rgba(120,150,175,.6)`; g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * 2, 0, 7); g.fill() }
    })
    granite.wrapS = granite.wrapT = THREE.RepeatWrapping; granite.repeat.set(3, 1)
    const P = (l) => l.map(([x, y]) => new THREE.Vector2(x, y))
    const body = new THREE.LatheGeometry(P([[0, 0.004], [0.066, 0], [0.09, 0.006], [0.128, 0.022], [0.146, 0.044], [0.15, 0.06], [0.146, 0.077], [0.13, 0.096], [0.1, 0.108], [0, 0.112]]), 56)
    const belt = new THREE.CylinderGeometry(R + 0.0006, R + 0.0006, 0.018, 56, 1, true).translate(0, 0.06, 0)
    const cap = new THREE.LatheGeometry(P([[0, 0.128], [0.072, 0.127], [0.086, 0.12], [0.09, 0.108], [0, 0.108]].reverse()), 48)
    const grip = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.12, 0.052), V(0, 0.158, 0.046), V(0, 0.178, 0.015), V(0, 0.18, -0.045), V(0, 0.176, -0.085)]), 28, 0.0125, 12).scale(1.25, 1, 1)
    const tip = new THREE.SphereGeometry(0.0145, 16, 12).translate(0, 0.176, -0.085)
    const rock = new THREE.MeshPhysicalMaterial({ map: granite, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4, ...(kind === 'ice' ? { emissive: 0x2a7f9c, emissiveIntensity: 0.35, iridescence: 1, iridescenceIOR: 1.5 } : {}) })
    // 허리띠: 디자인에 따라 거친 돌, 빛나는 띠, 금테
    const belts = Object.fromEntries([1, 2].map((c) => [c, kind === 'granite' ? new THREE.MeshStandardMaterial({ color: 0xb9c3cc, roughness: 0.75 }) : kind === 'gold' ? new THREE.MeshPhysicalMaterial({ color: 0xffc45a, metalness: 1, roughness: 0.15, envMapIntensity: 1.8, emissive: 0x6b3f08 }) : new THREE.MeshBasicMaterial({ color: TEAM[c], toneMapped: false })]))
    const trim = new THREE.TorusGeometry(0.0905, 0.0045, 10, 56).rotateX(Math.PI / 2).translate(0, 0.111, 0), chrome = new THREE.MeshPhysicalMaterial({ color: kind === 'gold' ? 0xffc45a : 0xe8f0f8, metalness: 1, roughness: 0.1, envMapIntensity: 1.6 })
    const paint = Object.fromEntries([1, 2].map((c) => [c, new THREE.MeshPhysicalMaterial({ color: TEAM[c], roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.3, ...(kind === 'neon' ? { emissive: TEAM[c], emissiveIntensity: 0.55 } : {}) })]))
    this.build = (c) => {
      const make = () => {
        const g = new THREE.Group()
        for (const [geo, mat] of [[body, rock], [belt, belts[c]], [trim, chrome], [cap, paint[c]], [grip, paint[c]], [tip, paint[c]]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m) }
        return g
      }
      const up = make(), down = make()
      down.scale.y = -1; down.traverse((m) => { m.castShadow = m.receiveShadow = false })
      // 네온과 얼음 스톤은 바닥에 팀 색 빛이 번진다
      const halo = new THREE.Mesh(this.haloGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.glowMat(this.haze, TEAM[c], kind === 'neon' ? 0.75 : kind === 'ice' ? 0.4 : 0.12, THREE.MeshBasicMaterial))
      halo.position.y = 0.007; halo.renderOrder = 2; up.add(halo)
      this.scene.add(up, down)
      return { up, down, c, rot: 0, out: 0 }
    }
  }

  helpers() {
    const flat = (geo, color, opacity) => {
      const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }))
      m.visible = false; m.renderOrder = 3; m.position.y = 0.008; this.scene.add(m); return m
    }
    this.line = flat(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), 0xff7a1a, 0.8)
    this.mark = flat(new THREE.RingGeometry(0.13, 0.175, 40), 0xff7a1a, 0.95)
    this.dots = Array.from({ length: 34 }, () => flat(new THREE.CircleGeometry(0.035, 14), 0x0b2a66, 0.75))
    this.rings = Array.from({ length: 12 }, () => flat(new THREE.RingGeometry(R + 0.03, R + 0.075, 44), 0x18e08a, 0.95))
    this.flare = [0, 1, 2].map((i) => { const m = this.sprite(this.star, 0xffffff, 1); m.visible = false; m.userData = { t: i * 0.6, n: -1 }; return m })
    this.trail = Array.from({ length: 26 }, () => { const m = this.sprite(this.star, 0xffffff, 1); m.visible = false; return m })
    // 빗자루 두 개
    const stick = new THREE.MeshPhysicalMaterial({ color: 0x10151f, roughness: 0.3, clearcoat: 1 }), pad = new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 0.9 })
    this.brooms = [-1, 1].map((s) => {
      const g = new THREE.Group(), head = new THREE.MeshPhysicalMaterial({ color: TEAM[1], roughness: 0.3, clearcoat: 1 })
      const h = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.035, 0.075, 3, 0.012).translate(0, 0.04, 0), head), p = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.022, 0.065, 2, 0.008).translate(0, 0.014, 0), pad)
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 1.5, 14).translate(0, 0.75, 0), stick)
      b.position.y = 0.05; b.rotation.set(-0.35, 0, -s * 0.75)
      for (const m of [h, p, b]) { m.castShadow = true; g.add(m) }
      g.rotation.y = s * 0.25; g.visible = false; g.userData = { s, head }; this.scene.add(g); return g
    })
    this.bits = Array.from({ length: 70 }, () => { const m = this.sprite(this.soft, 0xffffff, 0.8); m.visible = false; return m })
    this.flash = this.sprite(this.soft, 0xffffff, 0); this.flash.visible = false
  }
  /** 얼음 조각이나 색종이를 뿌린다 */
  spray(x, z, n, { up = 1, wide = 1, size = 0.05, life = 0.5, colors = [0xe8f6ff] } = {}) {
    if (calm) return
    for (const m of this.bits) if (!m.visible && n-- > 0) {
      const a = Math.random() * 6.28, v = Math.random() * wide
      m.visible = true; m.material.color.set(colors[Math.floor(Math.random() * colors.length)])
      m.position.set(x, 0.03, z)
      m.userData = { t: 0, life: life * (0.6 + Math.random() * 0.7), size: size * (0.5 + Math.random()), v: V(Math.cos(a) * v, up * (0.4 + Math.random()), Math.sin(a) * v) }
    }
  }

  // ---------- 상태 반영 ----------
  /** 애니메이션 없이 그대로 놓는다. next가 있으면 던질 돌을 출발선에 둔다 */
  place(list, next = 0) {
    this.clear()
    this.stones = list.map((o, i) => { const s = this.build(o.c); s.rot = i * 2.1; s.on = o.on; this.pos(s, o.x, o.y); if (!o.on) s.up.visible = s.down.visible = false; return s })
    this.active = -1; this.mine = null
    if (next) { this.mine = this.build(next); this.pos(this.mine, 0, START) }
    this.highlight([])
  }
  clear() { for (const s of [...this.stones, this.mine]) if (s) this.scene.remove(s.up, s.down); this.stones = []; this.mine = null }
  pos(s, x, z) { s.up.position.set(x, 0, z); s.down.position.set(x, -0.001, z); s.up.rotation.y = s.down.rotation.y = s.rot }
  /** 던지기 시작. slide.s와 같은 순서로 돌을 맞춘다 */
  launch(slide) {
    const c = slide.s[slide.me].c
    this.place(slide.s.slice(0, -1), c)
    this.stones.push(this.mine); this.mine.on = true; this.mine = null
    this.active = slide.me; this.touched = false
    for (const b of this.brooms) b.userData.head.color.set(TEAM[c])
  }
  /** 미끄러지는 상태를 화면에 옮긴다 */
  follow(slide, dt) {
    slide.s.forEach((o, i) => {
      const s = this.stones[i], v = Math.hypot(o.vx, o.vy)
      if (!s) return
      if (o.on) {
        const w = i === slide.me && slide.spin ? -slide.spin * 0.9 : Math.min(3, v) * (i % 2 ? 0.8 : -0.8)
        if (v > 0.01) s.rot += w * dt
        s.vx = o.vx; s.vy = o.vy
        this.pos(s, o.x, o.y)
      }
    })
  }
  event(e) {
    if (e.type === 'out') { const s = this.stones[e.i]; s.on = false; s.out = 0.0001 }
    else {
      this.touched = true
      this.spray(e.x, e.y, Math.min(26, 5 + e.v * 6), { up: 1.2, wide: 0.6 + e.v * 0.5, size: 0.06 })
      this.flash.visible = true; this.flash.position.set(e.x, 0.1, e.y); this.flash.userData = { t: 0, v: Math.min(1, e.v / 4) }
    }
  }
  highlight(idx) { this.rings.forEach((r, k) => { const s = this.stones[idx[k]]; r.visible = !!s; if (s) r.position.set(s.up.position.x, 0.009, s.up.position.z) }) }
  cheer() { for (let i = 0; i < 4; i++) this.spray((i - 1.5) * 0.8, 0, 16, { up: 3.4, wide: 1.4, size: 0.11, life: 1.5, colors: [0xffd95a, 0x5fd0ff, 0xff5a6e, 0xffffff] }) }
  /** 조준 표시: { x, path: [[x,y]..] } 또는 null */
  setAim(a) {
    this.aim = a
    this.line.visible = this.mark.visible = !!a
    if (a) {
      const len = Math.hypot(a.x, START)
      this.line.position.set(0, 0.008, START); this.line.scale.set(0.035, 1, len); this.line.rotation.y = -Math.atan2(a.x, START)
      this.mark.position.set(a.x, 0.009, 0)
    }
    this.dots.forEach((d, k) => { const p = a?.path?.[k]; d.visible = !!p; if (p) d.position.set(p[0], 0.0085, p[1]) })
  }

  // ---------- 카메라 ----------
  setInset(i) { this.inset = { ...this.inset, ...i }; this.resize() }
  setView(v, now) { this.view = v; if (now || calm) this.jump = true }
  pose() {
    const tall = this.vh > this.vw * 1.1
    const tan = Math.tan((this.camera.fov * Math.PI) / 360), kx = tan * (this.vw / this.h), ky = tan * (this.vh / this.h)
    const el = this.view === 'idle' ? 0.62 : 0.86, zc = this.view === 'idle' ? 0.4 : 1.5
    const d = Math.max(2.65 / kx + (tall ? 1 : 3), ((this.view === 'idle' ? 2.6 : 4.1) * Math.sin(el)) / ky + 2.4)
    const a = this.view === 'idle' && !calm ? Math.sin(this.t * 0.16) * 0.55 : 0
    const house = { p: V(Math.sin(a) * Math.cos(el) * d, Math.sin(el) * d, zc + Math.cos(a) * Math.cos(el) * d), t: V(0, 0, zc) }
    if (this.view === 'aim') return { p: V(0, tall ? 2.7 : 1.9, START + (tall ? 8.8 : 6.8)), t: V((this.aim?.x ?? 0) * 0.3, 0.2, START - (tall ? 5 : 7)) }
    const s = this.stones[this.active]
    if (this.view === 'slide' && s) {
      const { x, z } = s.up.position, back = tall ? 6.2 : 4.6, k = THREE.MathUtils.smoothstep(12 - z, 0, 6)
      const f = { p: V(x * 0.5, back * 0.5, z + back), t: V(x * 0.6, 0, z - 3) }
      return { p: f.p.lerp(house.p, k), t: f.t.lerp(house.t, k) }
    }
    return house
  }
  resize() {
    const w = this.w = this.el.clientWidth || 1, h = this.h = this.el.clientHeight || 1
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    const { left, right, top, bottom } = this.inset
    this.vw = Math.max(120, w - left - right); this.vh = Math.max(120, h - top - bottom)
    this.deco?.traverse((m) => { if (m.userData.board) m.visible = w >= 760 }) // 폰에서는 미니맵과 겹친다
    this.camera.setViewOffset(w, h, -(left - right) / 2, -(top - bottom) / 2, w, h)
  }

  /** 돌 위의 섬광과, 미끄러지는 돌 뒤에 남는 반짝임 */
  flares(a, dt) {
    const T = this.T
    for (const m of this.flare) {
      const u = m.userData; u.t += dt / 0.75
      if (u.t > 1.5) { u.t = 0; const on = this.stones.filter((s) => s.on); u.s = on[Math.floor(Math.random() * on.length)] ?? this.mine; u.a = Math.random() * 6.28; m.material.color.set(T.glint) }
      const k = u.s?.up.visible && u.s.up.parent && u.t < 1 ? Math.sin(u.t * Math.PI) : 0
      m.visible = k > 0.02
      if (m.visible) { m.position.copy(u.s.up.position); m.position.x += Math.cos(u.a) * 0.09; m.position.z += Math.sin(u.a) * 0.09; m.position.y = 0.13; m.scale.setScalar(0.42 * k); m.material.rotation = u.t * 0.8 }
    }
    const v = a?.on ? Math.hypot(a.vx ?? 0, a.vy ?? 0) : 0
    if (v > 0.3 && Math.random() < dt * (8 + v * 7)) {
      const m = this.trail.find((q) => !q.visible)
      if (m) { m.visible = true; m.material.color.set(Math.random() < 0.5 ? T.glint : TEAM[a.c]); m.position.set(a.up.position.x + (Math.random() - 0.5) * 0.28, 0.02 + Math.random() * 0.05, a.up.position.z + 0.15); m.userData = { t: 0, s: 0.12 + Math.random() * 0.26 } }
    }
    for (const m of this.trail) if (m.visible) { const u = m.userData; u.t += dt / 0.9; m.scale.setScalar(Math.max(0.001, u.s * Math.sin(Math.min(1, u.t * 1.3 + 0.1) * Math.PI))); m.material.rotation += dt * 1.5; if (u.t >= 0.75) m.visible = false }
  }

  frame() {
    const now = performance.now(), real = Math.min((now - this.prev) / 1000, 0.25), dt = Math.min(real, 0.05)
    this.prev = now; this.t += dt
    this.tick(real)
    // 치워지는 돌: 밀려 나가며 가라앉는다
    for (const s of this.stones) if (s.out > 0 && s.up.visible) {
      s.out += dt / 0.5
      this.pos(s, s.up.position.x + (s.vx ?? 0) * dt * 0.6, s.up.position.z + (s.vy ?? 0) * dt * 0.6)
      const k = Math.max(0.01, 1 - s.out); s.up.scale.setScalar(k); s.down.scale.set(k, -k, k)
      if (s.out >= 1) s.up.visible = s.down.visible = false
    }
    const a = this.stones[this.active], go = a?.on && !this.touched && Math.hypot(a.vx ?? 0, a.vy ?? 0) > 0.05 && a.up.position.z < START - 0.6
    for (const b of this.brooms) {
      b.visible = !!go
      if (!go) continue
      const { s } = b.userData, sw = this.sweeping, p = this.t * 34 + s
      b.position.set(a.up.position.x + s * 0.1 + (sw ? Math.sin(p) * 0.1 : s * 0.14), sw ? 0 : 0.1, a.up.position.z - (s > 0 ? 0.3 : 0.42))
      if (sw && Math.random() < 0.5) this.spray(b.position.x, b.position.z, 1, { up: 0.5, wide: 0.5, size: 0.04, life: 0.35 })
    }
    for (const m of this.bits) if (m.visible) {
      const u = m.userData; u.t += dt; u.v.y -= 4.5 * dt
      m.position.addScaledVector(u.v, dt); if (m.position.y < 0.01) m.position.y = 0.01
      m.scale.setScalar(Math.max(0.001, u.size * (1 - u.t / u.life))); if (u.t >= u.life) m.visible = false
    }
    if (this.flash.visible) { const f = this.flash.userData; f.t += dt * 5; this.flash.scale.setScalar(0.3 + f.t * (0.4 + f.v)); this.flash.material.opacity = 0.8 * Math.max(0, 1 - f.t); if (f.t >= 1) this.flash.visible = false }
    if (this.aim) this.mark.scale.setScalar(calm ? 1 : 1 + Math.sin(this.t * 5) * 0.08)
    for (const r of this.rings) if (r.visible) r.material.opacity = calm ? 0.9 : 0.65 + Math.sin(this.t * 6) * 0.3
    if (!calm || !this.settled) for (const f of this.anim) f(this.t, dt)
    this.settled = true
    if (!calm) this.flares(a, dt)

    const { p, t } = this.pose(), k = this.jump ? 1 : 1 - Math.exp(-dt * (this.view === 'slide' ? 5 : 3.2))
    this.jump = false
    this.camera.position.lerp(p, k); this.look.lerp(t, k); this.camera.lookAt(this.look)
    const fz = this.view === 'aim' ? START - 3 : this.view === 'slide' && a ? Math.max(1.5, a.up.position.z - 1) : 1.5
    this.key.position.set(-3.5, 11, fz - 4); this.key.target.position.set(0, 0, fz)
    this.renderer.render(this.scene, this.camera)
  }
}

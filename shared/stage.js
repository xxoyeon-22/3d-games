// 네 게임이 같이 쓰는 3D 무대: 조명, 비치는 바닥, 반짝임, 폭죽
import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
export { THREE }
export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
export const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647
export const V = (x, y, z) => new THREE.Vector3(x, y, z)
export const hex = (n) => '#' + n.toString(16).padStart(6, '0')
export const lerp = (a, b, k) => a + (b - a) * k
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k) }
export const easeOut = (k) => 1 - (1 - clamp(k)) ** 3
export function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
const radial = (stops, n = 64) => canvas(n, n, (g) => {
  const c = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
  for (const [k, a] of stops) c.addColorStop(k, `rgba(255,255,255,${a})`)
  g.fillStyle = c; g.fillRect(0, 0, n, n)
})

export class Stage {
  constructor(el) {
    this.el = el; this.t = 0; this.prev = performance.now(); this.inset = { left: 0, right: 0, top: 0, bottom: 0 }
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
    el.append(r.domElement)
    this.scene = new THREE.Scene(); this.scene.environmentIntensity = 0.7
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.5, 260); this.camera.layers.enable(1) // 1번 층은 바닥에 비치지 않는다
    this.pos = V(0, 9, 11); this.look = V(0, 0, 0); this.want = { p: V(0, 9, 11), t: V(0, 0, 0) }; this.speed = 3.2; this.shakeAmt = 0
    const key = this.key = new THREE.DirectionalLight(0xffffff, 3)
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4
    this.side = [new THREE.DirectionalLight(0xffffff, 0.9), new THREE.DirectionalLight(0xffffff, 0.6)]
    this.side[0].position.set(-10, 4, -6); this.side[1].position.set(10, 4, 4)
    this.scene.add(key, key.target, ...this.side); this.shadow(6)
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
    this.shared = new Set([this.soft, this.haze, this.star])
    this.bits = Array.from({ length: 170 }, () => { const m = this.sprite(this.star, 0xffffff, 1); m.visible = false; m.userData.v = V(0, 0, 0); this.scene.add(m); return m })
    this.sparkle = [] // 섬광이 앉을 물체들
    this.flare = [0, 1, 2, 3].map((i) => { const m = this.sprite(this.star, 0xffffff, 1); m.visible = false; m.userData = { t: i * 0.4 }; this.scene.add(m); return m })
    new ResizeObserver(() => this.resize()).observe(el)
  }
  /** 그림자가 닿는 범위. 빛의 위치도 정한다 */
  shadow(size, at = V(0, 0, 0), from = V(-0.35, 1, 0.45)) {
    const k = this.key, c = k.shadow.camera
    k.target.position.copy(at); k.position.copy(from).normalize().multiplyScalar(size * 2.4).add(at)
    Object.assign(c, { left: -size, right: size, top: size, bottom: -size, near: 0.5, far: size * 5 }); c.updateProjectionMatrix()
  }
  glowMat(map, color, opacity, Mat = THREE.SpriteMaterial) { return new Mat({ map, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }) }
  sprite(map, color, opacity) { return new THREE.Sprite(this.glowMat(map, color, opacity)) }

  /** 디자인을 바꾼다. build가 그 게임의 물건을 deco에 놓는다 */
  setTheme(T, build) {
    this.T = T
    if (this.deco) {
      this.scene.remove(this.deco)
      this.deco.traverse((m) => {
        if (m.isReflector) return m.dispose()
        if (!m.isSprite) m.geometry?.dispose()
        for (const q of [m.material].flat()) if (q) { for (const k of ['map', 'emissiveMap', 'bumpMap']) if (q[k] && !this.shared.has(q[k])) q[k].dispose(); q.dispose() }
      })
    }
    this.deco = new THREE.Group(); this.scene.add(this.deco); this.anim = []; this.sparkle = []; this.settled = false
    for (const b of this.bits) b.visible = false
    this.key.color.set(T.keyColor ?? 0xffffff); this.key.intensity = T.key ?? 3
    this.side[0].color.set(T.env.back); this.side[1].color.set(T.env.left)
    this.envMap?.dispose()
    const pm = new THREE.PMREMGenerator(this.renderer); this.envMap = pm.fromScene(this.room(T), 0.008); pm.dispose()
    this.scene.environment = this.envMap.texture; this.scene.environmentIntensity = T.envK ?? 0.7
    this.scene.fog = T.fog ? new THREE.Fog(T.sky[1], T.fog[0], T.fog[1]) : null
    this.sky(T); build(T)
    document.documentElement.style.setProperty('--bg', T.ui ?? '#060d22')
    this.resize()
  }
  room(T) {
    const s = new THREE.Scene(), E = T.env
    s.background = new THREE.Color(E.sky)
    const card = (w, h, color, k, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
    for (const x of [-9, -3, 3, 9]) for (const z of [-13, -5, 5]) card(1.6, 0.7, E.lamp, 22, x, 11, z)
    card(16, 2.6, E.back, 3.6, 0, 3.6, -16); card(1.6, 7, E.left, 5, -15, 4, -5); card(1.6, 7, E.right, 5, 15, 4, -5)
    const f = new THREE.Mesh(new THREE.CircleGeometry(14, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: E.floor })); f.position.y = -2; s.add(f)
    return s
  }
  sky(T) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(T.sky[0]) }, b: { value: new THREE.Color(T.sky[1]) }, c: { value: new THREE.Color(T.sky[2]) } },
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 a,b,c; varying vec3 p; void main(){ float h = p.y; vec3 q = h > 0. ? mix(b, a, smoothstep(0., .65, h)) : mix(b, c, smoothstep(0., -.5, h)); gl_FragColor = vec4(q, 1.); #include <colorspace_fragment>\n }'.replace(' #include', '\n#include'),
    }))
    m.renderOrder = -10; this.deco.add(m)
    const r = rng(11)
    if (T.stars) {
      const n = 700, p = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { const a = r() * 6.283, e = r() ** 1.4 * 1.35 + 0.04; p.set([Math.cos(a) * Math.cos(e) * 170, Math.sin(e) * 170, Math.sin(a) * Math.cos(e) * 170], i * 3) }
      this.deco.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)), Object.assign(this.glowMat(this.soft, 0xffffff, 0.9, THREE.PointsMaterial), { size: 0.9 })))
    }
  }
  /** 배경에 흐릿한 빛망울 */
  bokeh(colors, { n = 70, r0 = 12, r1 = 26, y0 = -2, y1 = 11, size = 1, front = false } = {}) {
    const r = rng(29)
    for (let i = 0; i < n; i++) {
      const a = front ? r() * 6.283 : Math.PI + r() * Math.PI, d = r0 + r() * (r1 - r0), o = 0.12 + r() * 0.4, m = this.sprite(this.soft, colors[i % colors.length], o)
      m.position.set(Math.cos(a) * d, y0 + r() * (y1 - y0), Math.sin(a) * d); m.scale.setScalar(size * (0.15 + r() * 0.8)); this.deco.add(m)
      if (i % 2) this.anim.push((t) => { m.material.opacity = o * (0.55 + 0.45 * Math.sin(t * (0.8 + (i % 7) * 0.25) + i)) })
    }
  }
  /** 진짜로 비치는 평면. 위에 반투명한 재질을 한 겹 덮는다 */
  mirror(geo, y, cover, tint = 0xffffff) {
    const g = geo.clone(), px = Math.min(1024, Math.round((this.w || 800) * 0.8)), m = new Reflector(g, { textureWidth: px, textureHeight: Math.round(px * (this.h || 600) / (this.w || 800)), clipBias: 0.001, color: tint, multisample: 2 })
    m.rotation.x = -Math.PI / 2; m.position.y = y
    const c = new THREE.Mesh(geo, cover); c.rotation.x = -Math.PI / 2; c.position.y = y + 0.004; c.receiveShadow = true
    cover.transparent = true; cover.envMap = this.envMap.texture; cover.envMapIntensity = 0.1
    this.deco.add(m, c)
    return [m, c]
  }
  /** 표면의 반짝이는 알갱이. at(r)가 자리를 준다 */
  glints(n, at, color, size = 0.3) {
    const r = rng(23), p = new Float32Array(n * 3), ph = new Float32Array(n)
    for (let i = 0; i < n; i++) { p.set(at(r), i * 3); ph[i] = r() * 100 }
    const uniforms = { time: { value: 0 }, map: { value: this.star }, color: { value: new THREE.Color(color) }, px: { value: 1 }, size: { value: size } }
    const m = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('ph', new THREE.BufferAttribute(ph, 1)), new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float ph; uniform float time, px, size; varying float k; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.); float s = sin(time*1.1 + ph + cameraPosition.x*2.3 + cameraPosition.z*1.7 + position.x*4.); k = pow(max(0., s), 14.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(px * size * (.5 + .5*k) / -q.z, 3., 64.) * step(.02, k); }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 color; varying float k; void main(){ gl_FragColor = vec4(color, texture2D(map, gl_PointCoord).a * k); }',
    }))
    m.frustumCulled = false; m.visible = !calm; m.renderOrder = 4; this.deco.add(m)
    this.anim.push((t) => { uniforms.time.value = t; uniforms.px.value = this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) })
    return m
  }
  /** 불꽃을 뿌린다 */
  spray(p, { n = 16, up = 3, wide = 1.6, size = 0.16, life = 1, g = 7, colors = [0xffd95a, 0xffffff] } = {}) {
    if (calm) n = Math.min(n, 4)
    for (const m of this.bits) {
      if (!n) break
      if (m.visible) continue
      n--; m.visible = true; m.position.copy(p); m.material.color.set(colors[Math.floor(Math.random() * colors.length)])
      const a = Math.random() * 6.283, w = wide * (0.3 + Math.random() * 0.8)
      m.userData.v.set(Math.cos(a) * w, up * (0.45 + Math.random() * 0.7), Math.sin(a) * w)
      Object.assign(m.userData, { t: 0, life: life * (0.6 + Math.random() * 0.6), s: size * (0.6 + Math.random()), g })
    }
  }
  cheer(p = V(0, 0.3, 0), k = 1) { for (let i = 0; i < 5; i++) setTimeout(() => this.spray(V(p.x + (Math.random() - 0.5) * 5 * k, p.y, p.z + (Math.random() - 0.5) * 2 * k), { n: 20, up: 6 * k, wide: 2.4 * k, size: 0.3 * k, life: 1.6, colors: [0xffd95a, 0x5fd0ff, 0xff5a8e, 0xffffff, 0x7dffc8] }), i * 130) }
  shake(k) { if (!calm) this.shakeAmt = Math.max(this.shakeAmt, k) }

  /** 카메라가 갈 곳 */
  cam(p, t, { speed = 3.2, jump = false } = {}) {
    this.want.p.copy(p); this.want.t.copy(t); this.speed = speed
    if (jump || calm) { this.pos.copy(p); this.look.copy(t) }
  }
  setInset(i) { Object.assign(this.inset, i); this.resize() }
  resize() {
    const w = this.w = this.el.clientWidth || 1, h = this.h = this.el.clientHeight || 1, { left, right, top, bottom } = this.inset
    this.renderer.setSize(w, h); this.camera.aspect = w / h
    this.vw = Math.max(120, w - left - right); this.vh = Math.max(120, h - top - bottom)
    this.camera.setViewOffset(w, h, -(left - right) / 2, -(top - bottom) / 2, w, h)
    this.onResize?.()
  }
  /** 가로 w, 세로 h 크기가 화면의 빈 곳에 다 들어오는 거리 */
  fit(w, h) { const f = Math.tan((this.camera.fov * Math.PI) / 360) * 2 / this.h; return Math.max(w / (f * this.vw), h / (f * this.vh)) }
  /** 눕힌 판(가로 w, 세로 d)이 다 보이게 내려다본다. tilt는 눕힌 각도 */
  frameFlat(c, w, d, tilt, opt) {
    const D = Math.max(this.fit(w, 0), this.fit(0, d * Math.sin(tilt))) + d * Math.cos(tilt) * 0.42
    this.cam(V(c.x, c.y + Math.sin(tilt) * D, c.z + Math.cos(tilt) * D), c, opt)
  }
  /** 화면 좌표 → y 높이 평면의 점 */
  ground(e, y = 0, axis = 'y') {
    const b = this.renderer.domElement.getBoundingClientRect()
    this.ray ??= new THREE.Raycaster(); this.ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.camera)
    const { origin: o, direction: d } = this.ray.ray, k = (y - o[axis]) / d[axis]
    return k > 0 ? o.clone().addScaledVector(d, k) : null
  }
  /** 3D 점 → 화면 픽셀 */
  project(p) { const q = p.clone().project(this.camera); return [((q.x + 1) / 2) * this.w, ((1 - q.y) / 2) * this.h] }
  /** 누른 곳에서 가장 가까운 것 */
  pick(e, list, px = 40) {
    const b = this.renderer.domElement.getBoundingClientRect(); let best = null, d = px
    for (const o of list) { const [x, y] = this.project(o.p), q = Math.hypot(x - (e.clientX - b.left), y - (e.clientY - b.top)); if (q < d) { d = q; best = o } }
    return best
  }
  frame() {
    const n = performance.now(), dt = Math.min(0.1, (n - this.prev) / 1000); this.prev = n; this.t += dt
    this.onTick?.(dt)
    if (!calm || !this.settled) for (const f of this.anim) f(this.t, dt)
    this.settled = true
    const k = 1 - Math.exp(-dt * this.speed)
    this.pos.lerp(this.want.p, k); this.look.lerp(this.want.t, k)
    this.camera.position.copy(this.pos); this.shakeAmt *= Math.exp(-dt * 5)
    if (this.shakeAmt > 0.002) { this.camera.position.x += Math.sin(this.t * 61) * this.shakeAmt; this.camera.position.y += Math.sin(this.t * 73 + 1) * this.shakeAmt }
    this.camera.lookAt(this.look)
    for (const m of this.bits) if (m.visible) {
      const u = m.userData; u.t += dt / u.life
      if (u.t >= 1) { m.visible = false; continue }
      u.v.y -= u.g * dt; m.position.addScaledVector(u.v, dt); m.scale.setScalar(Math.max(0.001, u.s * (1 - u.t * u.t))); m.material.rotation += dt * 2
    }
    if (!calm) for (const m of this.flare) {
      const u = m.userData; u.t += dt / 0.8
      if (u.t > 1.7) { u.t = 0; u.o = this.sparkle[Math.floor(Math.random() * this.sparkle.length)]; u.a = Math.random() * 6.28; m.material.color.set(this.T.glint) }
      const o = u.o, s = o?.m.visible && o.m.parent && u.t < 1 ? Math.sin(u.t * Math.PI) : 0
      m.visible = s > 0.02
      if (m.visible) { o.m.getWorldPosition(m.position); m.position.x += Math.cos(u.a) * o.r; m.position.z += Math.sin(u.a) * o.r; m.position.y += o.y ?? o.r; m.scale.setScalar((o.s ?? o.r * 3.4) * s); m.material.rotation = u.t * 0.8 }
    }
    this.renderer.render(this.scene, this.camera)
  }
}

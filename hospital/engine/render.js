// 그리는 순서: 손전등 그림자 → 바닥 반사 → 장면(HDR) → 공기 중 빛줄기 → 번짐 → 필름
import * as THREE from 'three'
import { ROOMS, PTS, vert, frag, glassVert, glassFrag, waterFrag } from './shader.js'
const V3 = THREE.Vector3
export const TIERS = {
  ultra: { name: '최상', px: 2, msaa: 4, sh: 4096, mir: 0.75, vol: 24, dust: 1000, ao: 12 },
  high: { name: '높음', px: 1.5, msaa: 4, sh: 2048, mir: 0.6, vol: 18, dust: 700, ao: 8 },
  mid: { name: '보통', px: 1.15, msaa: 2, sh: 1024, mir: 0.4, vol: 10, dust: 400 },
  low: { name: '가볍게', px: 0.8, msaa: 0, sh: 768, mir: 0, vol: 6, dust: 150 },
}
const quadV = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
export class Renderer {
  constructor(el) {
    const r = this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false }); r.autoClear = true; r.info.autoReset = false
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = false; el.append(r.domElement); this.el = el
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0); this.cam = new THREE.PerspectiveCamera(68, 1, 0.05, 90); this.cam.layers.enable(1); this.mcam = new THREE.PerspectiveCamera(); this.tcam = new THREE.PerspectiveCamera(74, 1, 0.12, 40)
    const n = (v) => ({ value: v }), blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true
    this.u = { // 모든 재질이 함께 보는 값
      uScale: n(new THREE.Vector4(1, 1, 1, 1)), uA: n(new V3(1, 1, 1)), uD: n(new V3(0, 0, 0)), uRoom: n(Array.from({ length: ROOMS }, () => new THREE.Vector2(0, 0))), uColB: n(new V3(1, 1, 1)), uColC: n(new V3(1, 1, 1)), uDecay: n(1), uTime: n(0),
      uTp: n(new V3()), uTc: n(new V3()), uTM: n(new THREE.Matrix4()), uCookie: n(blank), uShadow: n(null), uShT: n(0.0016), uPL: n(Array.from({ length: PTS }, () => new THREE.Vector4(0, 0, 0, 1))), uPC: n(Array.from({ length: PTS }, () => new V3())),
      uFog: n(new V3(0.004, 0.006, 0.008)), uFogK: n(0.035), uMin: n(0.0006), uMirror: n(0), uMask: n(blank), uGrunge: n(blank), uMir: n(blank), uMirM: n(new THREE.Matrix4()), uMirK: n(1), uFlo: n(1), uRain: n(1), uFlash: n(0), uDawn: n(0), uOver: n(0),
    }
    this.grade = { exposure: 1.15, tint: new V3(0.96, 1.0, 1.03), lift: new V3(0.0, 0.0012, 0.002), sat: 0.86, grain: 1, vig: 1, fade: 1, white: 0, blur: 0, ca: 1, pulse: 0 }
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera()
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', uniforms: this.u, side: THREE.DoubleSide, colorWrite: false })
    this.mirror = { on: true, y: 0, wall: null }; this.vol = { value: 1 }; this.passes(); this.tier('mid'); new ResizeObserver(() => this.resize()).observe(el)
  }
  mat(kind, extra = {}, defs = {}, opt = {}) { return new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...this.u, ...extra }, defines: { [kind]: 1, ...(this.q?.vol < 8 ? { LOWSH: 1 } : {}), ...defs }, ...opt }) }
  glass(n) { return new THREE.ShaderMaterial({ vertexShader: glassVert, fragmentShader: glassFrag, uniforms: { ...this.u, uGN: { value: n } }, side: THREE.DoubleSide }) }
  water() { return new THREE.ShaderMaterial({ vertexShader: glassVert, fragmentShader: waterFrag, uniforms: this.u, transparent: true, depthWrite: true }) }
  /** 거울: 반대편에서 그린 장면을 그대로 붙인다 */
  mirrorMat() { return (this._mm ??= new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'varying vec3 vP; varying vec2 vUv; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'precision highp float; varying vec3 vP; varying vec2 vUv; uniform sampler2D uMir, uGrunge; uniform mat4 uMirM; uniform float uMirK, uMirror, uDecay; void main() { if (uMirror > .5) discard; vec4 q = uMirM * vec4(vP, 1.); vec3 g = texture2D(uGrunge, vUv * .7).rgb; float d = smoothstep(.45, .8, g.r) * uDecay + smoothstep(.06, 0., min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y))) * .5 * uDecay; vec3 c = uMirK > 0. ? textureLod(uMir, q.xy / q.w, d * 3.).rgb : vec3(.01, .012, .013); gl_FragColor = vec4(c * vec3(.82, .88, .86) * (1. - d * .55) + d * .004, 1.); }' })) }
  passes() {
    const m = (fs, u) => new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + fs, uniforms: u, depthTest: false, depthWrite: false }), n = (v) => ({ value: v }), u = this.u
    this.pVol = m(/* glsl */`
      uniform highp sampler2D uDepth; uniform highp sampler2DShadow uShadow; uniform sampler2D uCookie, uGrunge; uniform mat4 uInv, uTM; uniform vec3 uCam, uTp, uTc; uniform float uTime, uSteps, uVol; uniform vec4 uPL[${PTS}]; uniform vec3 uPC[${PTS}];
      float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main() { float z = texture2D(uDepth, vUv).r; vec4 w = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 P = w.xyz / w.w, d = P - uCam; float L = min(length(d), 13.); d = normalize(d); float n = uSteps, dt = L / n, t = dt * hash(floor(gl_FragCoord.xy) + floor(fract(uTime * 3.7) * 64.) * 5.588238); vec3 o = vec3(0.);
        for (int i = 0; i < 24; i++) { if (float(i) >= n) break; vec3 p = uCam + d * t; vec4 q = uTM * vec4(p, 1.); vec3 c = q.xyz / q.w;
          if (uTc.r > 0. && q.w > 0. && min(c.x, c.y) > 0. && max(c.x, c.y) < 1.) { vec3 k = texture2D(uCookie, c.xy).rgb; float d2 = dot(uTp - p, uTp - p), nz = .55 + .9 * texture2D(uGrunge, p.xz * .13 + vec2(p.y * .21, uTime * .012)).r; o += k * k * uTc * texture(uShadow, vec3(c.xy, c.z - .0006)) * nz / (.9 + d2 * .55) * dt; }
          for (int j = 0; j < ${PTS}; j++) { vec3 e = uPL[j].xyz - p; float d2 = dot(e, e); o += uPC[j] * dt * .35 / (.25 + d2) * smoothstep(uPL[j].w, 0., sqrt(d2)); } t += dt; }
        gl_FragColor = vec4(o * .011 * uVol, 1.); }`, { uDepth: n(null), uShadow: u.uShadow, uCookie: u.uCookie, uGrunge: u.uGrunge, uInv: n(new THREE.Matrix4()), uTM: u.uTM, uCam: n(new V3()), uTp: u.uTp, uTc: u.uTc, uTime: u.uTime, uSteps: n(12), uVol: this.vol, uPL: u.uPL, uPC: u.uPC })
    this.pAO = m(/* glsl */`
      uniform highp sampler2D uDepth; uniform mat4 uIP; uniform vec2 px, uPr; uniform float uN;
      float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      vec3 vp(vec2 u) { vec4 w = uIP * vec4(u * 2. - 1., texture2D(uDepth, u).r * 2. - 1., 1.); return w.xyz / w.w; }
      void main() { vec3 P = vp(vUv); if (P.z < -26.) { gl_FragColor = vec4(1.); return; } vec3 a = vp(vUv + vec2(px.x, 0.)) - P, b = P - vp(vUv - vec2(px.x, 0.)), c = vp(vUv + vec2(0., px.y)) - P, d = P - vp(vUv - vec2(0., px.y)); vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d)); float o = 0., an = hash(gl_FragCoord.xy) * 6.283, R = .34;
        for (float i = 0.; i < 12.; i++) { if (i >= uN) break; float t = (i + .5) / uN, r = sqrt(t) * R, f = an + i * 2.4; vec2 u = vUv + vec2(cos(f), sin(f)) * r * uPr / -P.z * .5; vec3 v = vp(u) - P; float l = length(v); o += max(0., dot(N, v) / (l + .001) - .12) * smoothstep(R * 1.6, R * .3, l); }
        gl_FragColor = vec4(vec3(clamp(1. - o / uN * 2.1, 0., 1.)), 1.); }`, { uDepth: n(null), uIP: n(new THREE.Matrix4()), px: n(new THREE.Vector2()), uPr: n(new THREE.Vector2()), uN: n(8) })
    this.pSoft = m('uniform sampler2D t; uniform vec2 px; void main() { vec3 c = vec3(0.); for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) c += texture2D(t, vUv + (vec2(float(i), float(j)) - 1.) * 2. * px + .5 * px).rgb; gl_FragColor = vec4(c / 9., 1.); }', { t: n(null), px: n(new THREE.Vector2()) })
    this.pDown = m('uniform sampler2D t; uniform vec2 px; uniform float th; void main() { vec3 c = texture2D(t, vUv).rgb * 4.; c += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv - vec2(px.x, -px.y)).rgb; c *= .125; c = min(c, vec3(24.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(th * .4, th * 1.6 + .0001, l); gl_FragColor = vec4(c, 1.); }', { t: n(null), px: n(new THREE.Vector2()), th: n(0) })
    this.pUp = m('uniform sampler2D t, b; uniform vec2 px; uniform float k; void main() { vec3 c = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; c += texture2D(t, vUv + vec2(cos(a), sin(a)) * px * 1.4).rgb; } gl_FragColor = vec4(c * .125 * k + texture2D(b, vUv).rgb, 1.); }', { t: n(null), b: n(null), px: n(new THREE.Vector2()), k: n(0.85) })
    this.pExp = m('uniform sampler2D t, p; uniform float k, kk; void main() { float s = 0., hi = 0., w = 0.; for (int j = 0; j < 7; j++) for (int i = 0; i < 9; i++) { vec2 u = (vec2(float(i), float(j)) + .5) / vec2(9., 7.); float g = 1. - dot(u - .5, u - .5) * 1.6; vec3 c = min(textureLod(t, u, 0.).rgb, vec3(6.)); float y = dot(c, vec3(.3, .59, .11)); s += log(y + .004) * g; hi += y * y * g; w += g; } float a = exp(s / w) * .75 + sqrt(hi / w) * .16, q = texture2D(p, vec2(.5)).r; float e = clamp(.082 * kk / (a + .022), .34 * kk, 1.7 * kk); gl_FragColor = vec4(q <= 0. || k >= 1. ? e : q + (e - q) * k); }', { t: n(null), p: n(null), k: n(1), kk: n(1) })
    this.ex = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.first = true
    this.pFinal = m(/* glsl */`
      uniform sampler2D tS, tV, tB, tE, tA; uniform highp sampler2D tD; uniform vec2 px, nf; uniform float dof, foc, ao; uniform vec3 tint, lift; uniform float uTime, expo, sat, grain, vig, fade, white, blur, ca, pulse, aa;
      float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
      vec3 film(vec3 x) { float m = max(x.r, max(x.g, x.b)); x = mix(x, vec3(m), smoothstep(.8, 7., m) * .55); x *= .66; vec3 y = clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); return y * .985; }
      vec3 S(vec2 u) { if (aa > .5) { vec3 c = texture2D(tS, u).rgb, a = texture2D(tS, u + px * vec2(.5, .25)).rgb, b = texture2D(tS, u - px * vec2(.5, .25)).rgb; return c * .5 + (a + b) * .25; } return texture2D(tS, u).rgb; }
      float dz(vec2 u) { float z = texture2D(tD, u).r; return nf.x * nf.y / (nf.y - z * (nf.y - nf.x)); }
      float coc(float z) { return clamp((abs(z - foc) - foc * .07) / z, 0., 1.) * dof; }
      void main() { vec2 q = vUv - .5; float r2 = dot(q, q); vec2 u = vUv + q * r2 * .035 * ca; u += q * pulse * .02 * sin(uTime * 7.) * r2 * 4.; vec3 c; vec2 e = q * r2 * .011 * ca * (1. + pulse * 3.); c = vec3(S(u + e).r, S(u).g, S(u - e).b);
        if (dof > .01) { float c0 = coc(dz(u)); vec3 b = c; float w = 1.; for (int i = 0; i < 26; i++) { float a = float(i) * 2.39996, s = sqrt((float(i) + .5) / 26.); vec2 v = u + vec2(cos(a), sin(a)) * s * px * 26. * dof * (1. / (px.y * 900.)); float z = dz(v), k = coc(z); k = z > foc ? min(k, max(c0, .0) + .02) : k; k = smoothstep(s * dof - .16, s * dof + .06, k); vec3 t = min(texture2D(tS, v).rgb, vec3(9.)); b += t * k * (1. + max(t.r, t.g) * .35); w += k * (1. + max(t.r, t.g) * .35); } c = b / w; }
        if (ao > .01) { float o = 0.; for (int i = 0; i < 4; i++) o += texture2D(tA, u + (vec2(float(i / 2), float(i - i / 2 * 2)) - .5) * px * 3.).r; c *= mix(1., o * .25, ao); }
        if (blur > .001) { vec3 b = vec3(0.); for (int i = 0; i < 16; i++) { float a = float(i) * 2.4, s = sqrt(float(i) + .5) * blur * 7.; b += texture2D(tS, u + vec2(cos(a), sin(a)) * s * px).rgb; } c = mix(c, b / 16., min(blur * 2., 1.)); }
        vec3 v = vec3(0.); for (int i = 0; i < 4; i++) v += texture2D(tV, u + (vec2(float(i / 2), float(i - i / 2 * 2)) - .5) * px * 3.).rgb; c += v * .25; c += texture2D(tB, u).rgb * .085; c *= expo * texture2D(tE, vec2(.5)).r;
        c = film(c * tint + lift); float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, sat + l * .16); c = mix(c, c * vec3(.94, 1.01, 1.04), 1. - smoothstep(0., .35, l)); c = pow(max(c, 0.), vec3(1. / 2.2)); float g = hash(vUv * 917. + fract(uTime * 7.13)) - .5; c += g * (.05 * (1. - l) + .012) * grain * .8 * (.3 + smoothstep(0., .12, l) * .7); c *= 1. - vig * smoothstep(.12, .62, r2 * 1.35) * .85; c = mix(c, vec3(.93, .95, .94), white); gl_FragColor = vec4(c * fade, 1.); }`,
    { tS: n(null), tV: n(null), tB: n(null), tE: n(null), px: n(new THREE.Vector2()), tint: n(this.grade.tint), lift: n(this.grade.lift), uTime: u.uTime, expo: n(1), sat: n(1), grain: n(1), vig: n(1), fade: n(1), white: n(0), blur: n(0), ca: n(1), pulse: n(0), aa: n(0), tA: n(null), tD: n(null), nf: n(new THREE.Vector2()), dof: n(0), foc: n(2), ao: n(0) })
  }
  tier(k) {
    const q = this.q = TIERS[k]; this.tierName = k; this.sh?.dispose(); this.first = true; const dt = new THREE.DepthTexture(q.sh, q.sh, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter
    this.sh = new THREE.WebGLRenderTarget(q.sh, q.sh, { depthTexture: dt }); this.u.uShadow.value = dt; this.r.setRenderTarget(this.sh); this.r.clear(); this.r.setRenderTarget(null); this.u.uShT.value = 2.6 / 2048; this.scale = 1; this.scene.traverse((o) => { for (const m of [].concat(o.material ?? [])) if (m.defines && m.fragmentShader === frag && !!m.defines.LOWSH !== q.vol < 8) { if (q.vol < 8) m.defines.LOWSH = 1; else delete m.defines.LOWSH; m.needsUpdate = true } }); this.resize()
  }
  resize() {
    const w = Math.max(2, this.el.clientWidth), h = Math.max(2, this.el.clientHeight), q = this.q, k = (q.ao > 8 ? Math.min(2, Math.max(devicePixelRatio, 1.2)) : Math.min(devicePixelRatio, q.px)) * this.scale, W = Math.max(2, Math.round(w * k)), Hh = Math.max(2, Math.round(h * k)); this.r.setPixelRatio(1); this.r.setSize(W, Hh, false); this.W = W; this.Hh = Hh; this.cam.aspect = w / h; this.portrait = h > w
    for (const t of [this.aoT, this.aoS, this.hdr, this.volT, this.mirT, ...(this.bl ?? [])]) t?.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: false }
    const dt = new THREE.DepthTexture(W, Hh, THREE.UnsignedIntType); this.hdr = new THREE.WebGLRenderTarget(W, Hh, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: dt }); this.volT = new THREE.WebGLRenderTarget(W >> 1, Hh >> 1, o); this.volS = this.volT.clone(); this.aoT = q.ao ? new THREE.WebGLRenderTarget(W >> 1, Hh >> 1, { depthBuffer: false }) : null; this.aoS = this.aoT?.clone(); this.bl = []; let a = W >> 1, b = Hh >> 1; for (let i = 0; i < 6 && Math.min(a, b) > 3; i++) { this.bl.push(new THREE.WebGLRenderTarget(a, b, o)); a >>= 1; b >>= 1 } this.up = this.bl.slice(0, -1).map((t) => t.clone())
    this.mirT = q.mir ? new THREE.WebGLRenderTarget(Math.round(W * q.mir), Math.round(Hh * q.mir), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null
  }
  wallT() { return (this._wt ??= new THREE.WebGLRenderTarget(512, 384, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })) }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc) }
  /** 바닥(또는 벽거울)에 비친 모습. 카메라를 면 반대쪽으로 옮겨 그린다 */
  reflect() {
    const u = this.u, m = this.mirror; u.uMirK.value = 0; if (!(this.mirT ?? (m.wall && this.wallT())) || !m.on) return
    const c = this.mcam, cam = this.cam, n = m.wall ? m.wall.n : new V3(0, 1, 0), o = m.wall ? m.wall.p : new V3(0, m.y, 0), p = cam.position, dist = p.clone().sub(o).dot(n); if (dist < 0) return
    const rf = (v) => v.addScaledVector(n, -2 * v.dot(n)); c.position.copy(p).addScaledVector(n, -2 * dist); const f = rf(cam.getWorldDirection(new V3())), upv = rf(new V3(0, 1, 0).applyQuaternion(cam.quaternion)); c.up.copy(upv); c.lookAt(c.position.clone().add(f)); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix)
    // 면 뒤쪽은 자른다
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, m.wall ? o : new V3(0, m.y - 0.34, 0)).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = c.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    u.uMirM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(c.matrixWorldInverse); const keep = u.uMir.value; u.uMir.value = u.uMask.value; u.uMirror.value = 1; c.layers.mask = 3 | (m.wall ? 4 : 0); const T = this.mirT ?? this._wt; this.r.setRenderTarget(T); this.r.render(this.scene, c); u.uMirror.value = 0; u.uMir.value = T.texture; u.uMirK.value = 1; u.uFlo.value = m.wall ? 0 : 1
  }
  draw(torch) {
    const { r, u, cam, tcam } = this; r.info.reset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); r.autoClear = true
    if (torch.on) { tcam.position.copy(torch.p); tcam.up.set(0, 1, 0); tcam.lookAt(torch.t); tcam.updateMatrixWorld(); u.uTM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(tcam.projectionMatrix).multiply(tcam.matrixWorldInverse); u.uTp.value.copy(torch.p); u.uTc.value.set(1, 0.93, 0.8).multiplyScalar(torch.k)
      this.scene.overrideMaterial = this.depthMat; tcam.layers.mask = 1; const bg = this.scene.background; this.scene.background = null; r.setRenderTarget(this.sh); r.render(this.scene, tcam); this.scene.overrideMaterial = null; this.scene.background = bg } else u.uTc.value.set(0, 0, 0)
    this.reflect(); r.setRenderTarget(this.hdr); r.render(this.scene, cam)
    const v = this.pVol.uniforms; v.uDepth.value = this.hdr.depthTexture; v.uInv.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert(); v.uCam.value.copy(cam.position); v.uSteps.value = this.q.vol; this.pass(this.pVol, this.volS); const z = this.pSoft.uniforms; z.t.value = this.volS.texture; z.px.value.set(1 / this.volS.width, 1 / this.volS.height); this.pass(this.pSoft, this.volT)
    if (this.aoT && !this.noAO) { const a = this.pAO.uniforms, e = cam.projectionMatrix.elements; a.uDepth.value = this.hdr.depthTexture; a.uIP.value.copy(cam.projectionMatrix).invert(); a.px.value.set(1 / this.W, 1 / this.Hh); a.uPr.value.set(e[0], e[5]); a.uN.value = this.q.ao; this.pass(this.pAO, this.aoS); z.t.value = this.aoS.texture; z.px.value.set(1 / this.aoS.width, 1 / this.aoS.height); this.pass(this.pSoft, this.aoT) }
    let src = this.hdr; const d = this.pDown.uniforms; for (const [i, t] of this.bl.entries()) { d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.th.value = i ? 0 : 0.5; this.pass(this.pDown, t); src = t } const p = this.pUp.uniforms; for (let i = this.bl.length - 2; i >= 0; i--) { p.t.value = src.texture; p.b.value = this.bl[i].texture; p.px.value.set(1 / src.width, 1 / src.height); this.pass(this.pUp, this.up[i]); src = this.up[i] }
    const X = this.pExp.uniforms, [e0, e1] = this.ex; X.t.value = this.hdr.texture; X.kk.value = this.grade.key ?? 1; X.p.value = e0.texture; X.k.value = this.first ? 1 : Math.min(1, (this.dt ?? 0.016) * 2.2); this.first = false; this.pass(this.pExp, e1); this.ex.reverse()
    const f = this.pFinal.uniforms, g = this.grade; f.tS.value = this.hdr.texture; f.tV.value = this.volT.texture; f.tB.value = src.texture; f.tE.value = e1.texture; f.px.value.set(1 / this.W, 1 / this.Hh); f.expo.value = g.exposure; for (const k of ['sat', 'grain', 'vig', 'fade', 'white', 'blur', 'ca', 'pulse']) f[k].value = g[k]; f.aa.value = this.q.msaa ? 0 : 1; f.tD.value = this.hdr.depthTexture; f.tA.value = this.aoT?.texture ?? null; f.ao.value = this.aoT && !this.noAO ? 0.75 : 0; f.nf.value.set(cam.near, cam.far); f.dof.value = this.q.vol < 8 ? 0 : g.dof ?? 0; f.foc.value = g.foc ?? 2; this.pass(this.pFinal, null)
  }
}
export { THREE }

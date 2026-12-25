// 모든 표면이 같이 쓰는 셰이더. 구운 빛(A 밤하늘, B 형광등, C 방 램프, D 새벽) + 손전등 + 작은 불빛 몇 개
export const ROOMS = 48, PTS = 4
const common = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform vec4 uScale; uniform vec3 uA, uD; uniform vec2 uRoom[${ROOMS}]; uniform vec3 uColB, uColC; uniform float uDecay, uTime;
vec3 sq(vec3 v) { return v * v; }
`
export const vert = common + /* glsl */`
attribute vec4 ext;
varying vec3 vP, vN;
#include <skinning_pars_vertex>
#ifdef ARCH
attribute vec2 lm; varying vec2 vUv, vLm; varying vec2 vW;
#endif
#ifdef PROP
attribute vec4 lA, lB, lC, lD, col, mat; varying vec3 vL; varying vec4 vC, vM; varying float vE;
#endif
#ifdef DYN
attribute vec4 col, mat; varying vec4 vC, vM; varying float vE; varying vec3 vO;
#endif
#if defined(SKIN) || defined(DECAL)
varying vec2 vUv;
#endif
#ifdef DECAL
attribute vec3 lA, lB, lC, lD; varying vec3 vL;
#endif
void main() {
  vec3 objectNormal = normal; vec3 transformed = position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal);
  #ifdef ARCH
  vUv = uv; vLm = lm; vW = vec2(uRoom[int(ext.w * 255. + .5)].x, uRoom[int(ext.x * 255. + .5)].y);
  #endif
  #ifdef PROP
  vec2 r = uRoom[int(ext.x * 255. + .5)]; vL = sq(lA.rgb) * uScale.x * uA + sq(lB.rgb) * uScale.y * r.x * uColB + sq(lC.rgb) * uScale.z * r.y * uColC + sq(lD.rgb) * uScale.w * uD;
  vC = col; vM = mat; int e = int(mat.w * 255. + .5); vE = e == 1 ? r.x : e == 2 ? r.y : e > 2 ? 1. : 0.;
  #endif
  #ifdef DYN
  vC = col; vM = mat; vE = mat.w > .001 ? 1. : 0.; vO = position;
  #endif
  #if defined(SKIN) || defined(DECAL)
  vUv = uv;
  #endif
  #ifdef DECAL
  vec2 r = uRoom[int(ext.x + .5)]; vL = lA * uA + lB * r.x * uColB + lC * r.y * uColC + lD * uD;
  if (uDecay < ext.y - .003 || uDecay > ext.z + .003) w.xyz = vec3(0., -99., 0.);
  #else
  if (uDecay < ext.y - .003 || uDecay > 1. - ext.z + .003) w.xyz = vec3(0., -99., 0.);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`
export const light = /* glsl */`
uniform vec3 uTp, uTc; uniform mat4 uTM; uniform sampler2D uCookie; uniform highp sampler2DShadow uShadow; uniform float uShT; uniform vec4 uPL[${PTS}]; uniform vec3 uPC[${PTS}];
uniform vec3 uFog; uniform float uFogK, uMin, uMirror;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float shade1(vec3 c) {
  #ifdef LOWSH
  return texture(uShadow, c);
  #else
  float a = hash(gl_FragCoord.xy + fract(uTime) * 61.) * 6.283, s = 0.; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  for (int i = 0; i < 7; i++) { float f = float(i) + .5, t = f * 2.4; s += texture(uShadow, vec3(c.xy + r * vec2(cos(t), sin(t)) * sqrt(f / 7.) * uShT, c.z)); }
  return s / 7.;
  #endif
}
vec3 torch(vec3 P, out vec3 l, float bias) {
  l = uTp - P; float d2 = dot(l, l); l *= inversesqrt(d2); if (uTc.r <= 0.) return vec3(0.);
  vec4 q = uTM * vec4(P, 1.); if (q.w <= 0.) return vec3(0.); vec3 c = q.xyz / q.w; if (min(c.x, c.y) < 0. || max(c.x, c.y) > 1.) return vec3(0.);
  vec3 k = texture2D(uCookie, c.xy).rgb; k *= .35 + k * .65; return uTc * k * shade1(vec3(c.xy, c.z - bias)) / (1.6 + d2 * .2);
}
float D(float nh, float a) { a *= a; float d = nh * nh * (a - 1.) + 1.; return a / (3.1416 * d * d); }
vec3 brdf(vec3 N, vec3 V, vec3 l, vec3 dif, vec3 F0, float rough, float wrap) {
  float nl = dot(N, l), dl = max(0., (nl + wrap) / (1. + wrap)); nl = max(nl, 0.); vec3 h = normalize(l + V); float nh = max(dot(N, h), 0.), vh = max(dot(V, h), 0.), nv = max(dot(N, V), .02), a = max(rough * rough, .012);
  float k = a * .5; vec3 F = F0 + (1. - F0) * pow(1. - vh, 5.); return dif * dl + min(F * D(nh, a) * .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k)) * nl * 3.1416, vec3(9.));
}
vec3 shade(vec3 P, vec3 N, vec3 V, vec3 alb, float rough, float metal, vec3 L, float wrap) {
  vec3 F0 = mix(vec3(.04), alb, metal), dif = alb * (1. - metal); L += uMin; float nv = max(dot(N, V), 0.);
  vec3 o = L * dif + L * (F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.)) * .8, l; vec3 E = torch(P, l, .0004); if (E.r > 0.) o += E * brdf(N, V, l, dif, F0, rough, wrap);
  for (int i = 0; i < ${PTS}; i++) { if (uPC[i].r + uPC[i].b <= 0.) continue; vec3 q = uPL[i].xyz - P; float d2 = dot(q, q), f = 1. / (.12 + d2) * smoothstep(uPL[i].w, 0., sqrt(d2)); o += uPC[i] * f * brdf(N, V, normalize(q), dif, F0, max(rough, .3), max(wrap, .25)); }
  return o;
}
vec3 fogged(vec3 c, float d) { float f = 1. - exp(-d * uFogK); return mix(c, uFog, f * f); }
`
export const frag = common + light + /* glsl */`
varying vec3 vP, vN;
uniform sampler2D uMask, uGrunge, uMir; uniform mat4 uMirM; uniform float uMirK, uFlo;
#ifdef ARCH
varying vec2 vUv, vLm, vW; uniform sampler2D uC0, uN0, uC1, uN1, uLA, uLB, uLC, uLD;
#endif
#if defined(PROP) || defined(DYN)
varying vec4 vC, vM; varying float vE;
#endif
#if defined(PROP) || defined(DECAL)
varying vec3 vL;
#endif
#ifdef DYN
varying vec3 vO; uniform vec4 uTint;
#endif
#if defined(DYN) || defined(SKIN)
uniform vec3 uAmb[6];
vec3 amb(vec3 n) { vec3 s = n * n; return s.x * (n.x > 0. ? uAmb[0] : uAmb[1]) + s.y * (n.y > 0. ? uAmb[2] : uAmb[3]) + s.z * (n.z > 0. ? uAmb[4] : uAmb[5]); }
#endif
#if defined(SKIN) || defined(DECAL)
varying vec2 vUv; uniform sampler2D uMap; uniform float uRough, uAlpha, uSkin; 
#endif
void main() {
  vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec3 N = normalize(vN), L = vec3(0.), alb; float rough, metal = 0., wrap = 0.; vec3 em = vec3(0.); vec3 G = N;
  #ifdef ARCH
  bool fl = abs(N.y) > .5; vec2 mu = fl ? vP.xz * .083 : vec2(vP.x + vP.z + N.x * 3., vP.y) * .083; float m = texture2D(uMask, mu).r * .7 + texture2D(uMask, mu * 3.7 + .3).r * .3, old = smoothstep(-.05, .05, uDecay * 1.1 - .05 - m);
  vec3 c = vec3(0.), n = vec3(0.);
  if (old > .002) { c = texture2D(uC0, vUv).rgb * old; n = texture2D(uN0, vUv).rgb * old; }
  if (old < .998) { c += texture2D(uC1, vUv).rgb * (1. - old); n += texture2D(uN1, vUv).rgb * (1. - old); }
  float edge = old * (1. - old) * 4.; c *= 1. - edge * .25; alb = c * c * (c * .3 + .7); rough = n.z; n.xy = n.xy * 2. - 1.; n.z = 0.;
  vec3 T = abs(N.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), B = fl ? vec3(0., 0., 1.) : vec3(0., 1., 0.); N = normalize(N + T * n.x * 1.3 + B * n.y * 1.3);
  if (uA.g > 0.) L += sq(texture2D(uLA, vLm).rgb) * uScale.x * uA; if (vW.x > 0.) L += sq(texture2D(uLB, vLm).rgb) * uScale.y * vW.x * uColB; if (vW.y > 0.) L += sq(texture2D(uLC, vLm).rgb) * uScale.z * vW.y * uColC; if (uD.r > 0.) L += sq(texture2D(uLD, vLm).rgb) * uScale.w * uD;
  #endif
  #if defined(PROP) || defined(DYN)
  alb = vC.rgb; alb = alb * alb * (alb * .3 + .7); metal = vM.x; rough = vM.y; vec3 q = abs(N);
  #ifdef DYN
  vec3 pp = vO;
  #else
  vec3 pp = vP;
  #endif
  vec2 gu = q.y > q.x && q.y > q.z ? pp.xz : q.x > q.z ? pp.zy : pp.xy; vec3 g = texture2D(uGrunge, gu * .9).rgb, g2 = texture2D(uGrunge, gu * 3.1 + .37).rgb;
  float a = vM.z * uDecay, r = smoothstep(.76 - a * .4, .98 - a * .24, g.r * .5 + g2.b * .34 + texture2D(uGrunge, gu * 9.7 + .71).b * .16 + q.y * .08 * a); vec3 dirt = mix(vec3(.052, .046, .038), mix(vec3(.12, .046, .018), vec3(.045, .022, .014), g2.r), metal > .25 ? 1. : .25 * vM.z);
  alb = mix(alb * (1. - a * .34 * g2.b), mix(alb * .3, dirt, .55 + .45 * smoothstep(.55, 1., r)), r * .84 * step(.04, a)); alb *= 1. - g.g * a * .3; rough = clamp(mix(rough, .92, r * a) + (g2.b - .5) * .22 + g.g * .1, .05, 1.); metal *= 1. - r * a; float lum = vM.w * 255.;
  if (lum > .5) { vec3 k = lum < 1.5 ? vec3(.86, 1., .97) * 3.4 : lum < 2.5 ? vec3(1., .72, .4) * 6. : lum < 3.5 ? vC.rgb * vC.rgb * 1.5 : vec3(.1, 1., .4) * 1.1; em = k * vE; }
  #endif
  #if defined(PROP) || defined(DECAL)
  L = vL;
  #endif
  #ifdef DYN
  alb *= uTint.rgb; L = amb(N);
  #endif
  #if defined(PROP) || defined(DYN)
  if (dot(N, V) < 0.) N = -N;
  #endif
  #if defined(SKIN) || defined(DECAL)
  vec4 t = texture2D(uMap, vUv); if (t.a < uAlpha) discard; alb = t.rgb * t.rgb * (t.rgb * .3 + .7); rough = uRough;
  if (!gl_FrontFacing) N = -N;
  #endif
  #ifdef SKIN
  L = amb(N); wrap = uSkin * .35; float rim = pow(1. - max(dot(N, V), 0.), 3.); alb = mix(alb, alb * vec3(1.12, .9, .86), uSkin * rim);
  #endif
  vec3 o = shade(vP, N, V, alb, rough, metal, L, wrap) + em;
  #ifdef FLOOR
  if (uMirK * uFlo > 0. && uMirror < .5) { vec4 mq = uMirM * vec4(vP + vec3(N.x, 0., N.z) * .22 * min(dist, 4.) * .3, 1.); float nv = max(dot(G, V), 0.), F = .035 + .8 * pow(1. - nv, 4.); float gl = 1. - rough; if (gl > .12) o += textureLod(uMir, mq.xy / mq.w, rough * 6.5).rgb * F * gl * gl * 1.7 * uMirK; }
  #endif
  o = fogged(o, dist);
  #ifdef DECAL
  gl_FragColor = vec4(o, t.a);
  #else
  gl_FragColor = vec4(o, 1.);
  #endif
}`
export const depthFrag = /* glsl */`void main() { gl_FragColor = vec4(1.); }`
/** 창밖: 비 내리는 산골. 유리에 맺힌 물방울까지 한 면에서 그린다 */
export const glassVert = /* glsl */`varying vec3 vP; varying vec2 vUv; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`
export const glassFrag = common + light + /* glsl */`
varying vec3 vP; varying vec2 vUv; uniform float uRain, uFlash, uDawn, uOver; uniform vec3 uGN;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
float fb(vec2 p) { return ns(p) * .5 + ns(p * 2.1 + 3.) * .27 + ns(p * 4.3 + 7.) * .15 + ns(p * 8.7) * .08; }
void main() {
  vec3 d = normalize(vP - cameraPosition); vec2 g = vUv; float dist = length(vP - cameraPosition);
  // 흘러내리는 물방울
  vec2 off = vec2(0.); float wet = 0.; for (int i = 0; i < 2; i++) { float s = i == 0 ? 9. : 17.; vec2 p = g * vec2(s, s * .55); float cx = floor(p.x), sp = .05 + h2(vec2(cx, 3.)) * .22; p.y += uTime * sp * uRain + h2(vec2(cx, 9.)) * 9.; vec2 id = vec2(cx, floor(p.y)), f = fract(p) - .5; f.x += (h2(id) - .5) * .6; float r = .1 + .16 * h2(id + 5.), q = smoothstep(r, r * .3, length(f * vec2(1., .7))); float tr = smoothstep(.05, 0., abs(f.x)) * step(0., f.y) * (.5 - f.y) * .8; off += f * q * 1.6 + vec2(f.x, 0.) * tr; wet += q + tr * .5; }
  d = normalize(d + vec3(off.x, off.y, off.x) * -.5); float az = atan(d.z, d.x), el = d.y / max(length(d.xz), .001);
  vec3 sky = mix(vec3(.052, .072, .098), vec3(.022, .032, .05), clamp(el * 1.6, 0., 1.)); vec3 dw = mix(vec3(1.25, .72, .42), vec3(.34, .46, .62), clamp(el * 2.2 + .12, 0., 1.)); dw = mix(vec3(.42, .5, .58), dw, smoothstep(-.5, 1., d.x)); dw = mix(dw, vec3(.4, .45, .49) * (1.1 - clamp(el, 0., 1.) * .5), uOver); sky = mix(sky, dw * 2.6, uDawn);
  float cl = fb(vec2(az * 3. + uTime * .01, el * 5. - uTime * .004)); sky *= .55 + cl; sky += vec3(.5, .62, .9) * uFlash * (.25 + cl * cl * 2.2);
  for (int i = 0; i < 3; i++) { float k = float(i), hh = .16 - k * .075 + .12 * fb(vec2(az * (2. + k * 1.7) + k * 9., 1.)) + (i == 2 ? .035 * ns(vec2(az * 60., 2.)) : 0.) - .05; float mist = .5 + .5 * fb(vec2(az * 2. - uTime * .012, k)); vec3 mc = mix(mix(sky * (.62 - k * .2), vec3(.02, .03, .035) * (.25 + uFlash * 2.), .5) * mist, mix(vec3(.62, .72, .8), vec3(.1, .15, .15), .3 + k * .28) * (.8 + .4 * mist), uDawn); sky = mix(sky, mc, smoothstep(.006, -.006, el - hh)); }
  float rn = 0.; for (int i = 0; i < 3; i++) { float s = 40. + float(i) * 34.; vec2 p = vec2(az * s, el * s * .12 + uTime * (3.4 + float(i))); rn += step(.93, h2(floor(p))) * smoothstep(.5, .1, abs(fract(p.x) - .5)); } sky += rn * uRain * (vec3(.026, .034, .044) + uDawn * .02 + uFlash * .12);
  float fr = smoothstep(.16, 0., min(min(g.x, 1. - g.x), min(g.y, 1. - g.y) * .8)) * (.4 + .6 * fb(g * 9.)); vec3 o = mix(sky * (1. + wet * .5), vec3(.02, .024, .026) * (1. + uDawn * 6.), fr * .75 * (.4 + uDecay * .6));
  vec3 l, V = -d, N = uGN; vec3 E = torch(vP, l, .001); N = normalize(N + vec3(off.x, off.y, off.x) * .8); o += E * (brdf(N, normalize(cameraPosition - vP), l, vec3(.012 + fr * .1), vec3(.05), .12, 0.)) * .9;
  gl_FragColor = vec4(fogged(o, dist * .4), 1.);
}`
export const waterFrag = common + light + /* glsl */`
varying vec3 vP; varying vec2 vUv; uniform sampler2D uMir, uGrunge; uniform mat4 uMirM; uniform float uMirK;
void main() {
  if (uMirror > .5) discard; vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec2 p = vP.xz; vec2 a = texture2D(uGrunge, p * .11 + uTime * vec2(.008, .005)).rb - .5, b = texture2D(uGrunge, p * .23 - uTime * vec2(.006, .011)).br - .5; vec3 N = normalize(vec3((a.x + b.x) * .26, 1., (a.y + b.y) * .26));
  vec4 q = uMirM * vec4(vP + vec3(N.x, 0., N.z) * .5, 1.); float F = .055 + .945 * pow(1. - max(dot(N, V), 0.), 4.2); vec3 r = uMirK > 0. ? textureLod(uMir, q.xy / q.w, 1.2).rgb : vec3(.004); vec3 l, E = torch(vP, l, .001);
  float scum = smoothstep(.55, .75, texture2D(uGrunge, p * .06).r); vec3 o = r * F * 1.7 + E * brdf(N, V, l, mix(vec3(.012, .013, .01), vec3(.05, .046, .034), scum), vec3(.03), .08 + scum * .4, 0.); gl_FragColor = vec4(fogged(o, dist), clamp(.8 + F + scum * .2, 0., 1.));
}`

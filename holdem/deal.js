// 방장이 딜러다. 카드는 방장 브라우저가 섞고, 각자의 패는 그 사람만 풀 수 있게 잠가서 보낸다(디피-헬먼 + SHA-256).
const P = 0xD8141A8750808EE9DB430EE75F4909654BF0ADB2786520F4A7FDF54FA3E54DDFn
function pow(b, e) { let r = 1n; b %= P; while (e) { if (e & 1n) r = (r * b) % P; b = (b * b) % P; e >>= 1n } return r }
const K = [], H0 = []
for (let n = 2; H0.length < 8 || K.length < 64; n++) { let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break } if (!p) continue; const frac = (x) => ((x - Math.floor(x)) * 4294967296) | 0; if (H0.length < 8) H0.push(frac(Math.sqrt(n))); K.push(frac(Math.cbrt(n))) }
/** 짧은 ASCII 글자의 SHA-256 (바이트 32개) */
export function sha(text) {
  const b = [...text].map((c) => c.charCodeAt(0) & 255), len = b.length * 8; b.push(128); while (b.length % 64 !== 56) b.push(0); b.push(0, 0, 0, 0, len >>> 24, (len >>> 16) & 255, (len >>> 8) & 255, len & 255)
  const h = [...H0], w = new Int32Array(64), rot = (x, n) => (x >>> n) | (x << (32 - n))
  for (let o = 0; o < b.length; o += 64) {
    for (let i = 0; i < 64; i++) w[i] = i < 16 ? (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3] : (w[i - 16] + (rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0
    let [a, c, d, e, f, g, i2, j] = h
    for (let i = 0; i < 64; i++) { const t = (j + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + ((f & g) ^ (~f & i2)) + K[i] + w[i]) | 0, u = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0; j = i2; i2 = g; g = f; f = (e + t) | 0; e = d; d = c; c = a; a = (t + u) | 0 }
    ;[a, c, d, e, f, g, i2, j].forEach((v, i) => { h[i] = (h[i] + v) | 0 })
  }
  return h.flatMap((v) => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255])
}
const num = (t) => { if (typeof t !== 'string' || !/^[0-9a-f]{1,64}$/.test(t)) return null; const v = BigInt('0x' + t); return v > 1n && v < P - 1n ? v : null }
export const newKey = () => [...crypto.getRandomValues(new Uint8Array(31))].map((v) => v.toString(16).padStart(2, '0')).join('')
export const pubOf = (key) => pow(4n, BigInt('0x' + key)).toString(16)
const memo = new Map()
function secret(key, pub) { const id = key + pub; if (!memo.has(id)) { const p = num(pub); memo.set(id, p && pow(p, BigInt('0x' + key)).toString(16)) } return memo.get(id) }
/** 두 장을 잠그거나 푼다(같은 계산). where는 방·경기·판·자리로, 매번 달라야 한다 */
export function lock(cards, key, pub, where) { const s = secret(key, pub); if (!s) return null; const h = sha(s + '|' + where); return cards.map((c, i) => c ^ h[i]) }
const below = (n) => { const lim = Math.floor(2 ** 32 / n) * n; for (;;) { const v = crypto.getRandomValues(new Uint32Array(1))[0]; if (v < lim) return v % n } }
export function shuffled() { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = below(i + 1); [d[i], d[j]] = [d[j], d[i]] } return d }

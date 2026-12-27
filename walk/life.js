// 活的东西：急水里的细丝（碱泉粉的，酸泉黄的）、毯子上的水蝇、一小堆一小堆的卵、幼虫。哪处有谁，写在 places.js 里
import { BASE, SKY, SHADE, hex } from './glsl.js';
import { EW, EH, OX, OZ, X0, Z0, CELL, fbm, clamp, smooth } from './land.js';
import { Shape, rand } from './props.js';
import { v3 } from './gl.js';

/* ── 粉色细丝：根扎在水底，先抬起来，再顺着水甩。远看一丛五根，凑近了换成三十根细的，几根几根并成一绺 ── */
const HAIR_VS = BASE + `in vec3 pos; in vec4 i0, i1, i2; uniform mat4 vp; uniform vec3 eye; uniform vec4 nearby; uniform float dark; out vec3 P, N, M; out float K;
vec3 at(float t, float r, float h, float lock){
  vec2 d = i1.xy, e = vec2(-d.y, d.x); float L = i0.w * (.55 + .45 * h), f = i2.y, k = t * (3.9 + 1.7 * i2.z), ph = i1.z + lock * 1.4 + h * .45, g = i1.w * (.16 + .62 * fract(lock * 3.71 + i2.z * 5.)) * (1. - exp(-3.2 * t)) + (h - .5) * .005 * t;
  float w = sin(time * 5.1 * f - k + ph) * .62 + sin(time * 2.1 * f - k * .55 + ph * 1.7) * .52 + sin(time * 8.3 * f - k * 1.8 + ph * 2.9) * .10, u = sin(time * 3.9 * f - k * 1.15 + ph * 2.3), side = mix(r, lock, smoothstep(.08, .85, t) * .68) - .5;
  vec2 q = i0.xz + d * L * t * .97 + e * (w * pow(t, 1.25) * L * .14 + side * (.009 + L * .32 * t)); return vec3(q.x, i0.y + g + u * t * i1.w * .10, q.y); }
void main(){
  float t = pos.y, r = fract(pos.z + i2.z), h = fract(r * 47.31 + i2.z * 3.1), lock = (floor(r * 4.) + .5) / 4.; vec3 p = at(t, r, h, lock), T = normalize(at(t + .05, r, h, lock) - p), S = normalize(cross(T, normalize(eye - p)));
  float w = i2.w * (.55 + .75 * h * h), far = length(eye - p) * .0007; if (dark > 0.) w = .0008 * step(r, .45); else w = max(w, far); if (nearby.z > 0.) w *= nearby.w * smoothstep(nearby.z, nearby.z * .6, distance(i0.xz, nearby.xy));
  K = sat(1.25 - far / i2.w * .30); P = p + S * pos.x * w * (.5 + .5 * smoothstep(0., .1, t)) * (1. - .62 * t); N = normalize(cross(S, T)); if (N.y < 0.) N = -N; N = normalize(N + S * pos.x * .7 + vec3(0., .55, 0.)); M = vec3(t, h, i2.x + (lock - .5) * .35); gl_Position = vp * vec4(P, 1.); }`;
// dye：酸泉的丝。细菌本来是白的，挂上硫磺才黄
const HAIR_FS = BASE + SKY + SHADE + `uniform vec3 eye; uniform float dye; in vec3 P, N, M; in float K; out vec4 o; void main(){ vec3 c = mix(mix(${hex('c98973')}, ${hex('ebbfab')}, M.y), mix(${hex('d9c3a6')}, ${hex('f6ebdd')}, M.y), smoothstep(.35, .85, M.z)); if (dye > .5) { float s = sat(M.z * .9 + (texture(tG, P.xz * 9.).r - .5) * 1.3 + .2 * M.x + (M.y - .5) * .5); c = mix(mix(${hex('f4f1e4')}, ${hex('f1e9bf')}, smoothstep(.1, .5, s)), mix(${hex('ecdc86')}, ${hex('dcc255')}, M.y), smoothstep(.55, 1., s)) * 1.08; } c *= mix(.80, 1.10, M.x); c = mix(${hex('cfc4b2')} * .82, c, .38 + .62 * K); float n = texture(tG, P.xz * 3.1 + time * .06).g, net = pow(1. - n, 4.); o = vec4(lit(c, P, normalize(N), normalize(eye - P), mix(.45, 1., shadow(P, vec3(0., 1., 0.))) * (.85 + .7 * net), .55 + .45 * M.x, 0., .85), 1.); }`;

// 石灰华台阶上的丝：贴着坡往下搭，水只有一层膜；白天米白，傍晚变粉
const drape = () => [HAIR_VS.replace('uniform float dark;', 'uniform float dark; uniform sampler2D tH;').replace('return vec3(q.x, i0.y + g + u * t * i1.w * .10, q.y);', 'float gy = hill(q) + textureLod(tH, ext(q), 0.).r; return vec3(q.x, gy + min(g + u * t * i1.w * .10, max(waterY(q) - gy, 0.) + .0008) + .0005, q.y);'),
  HAIR_FS.replace('c *= mix(.80, 1.10, M.x);', `c = mix(mix(${hex('d9cdb8')}, ${hex('f3ecdf')}, M.y), mix(${hex('c9908c')}, ${hex('e6bdb4')}, M.y), sat(day.y * 1.15)); c *= mix(.80, 1.12, M.x);`).replace('.55 + .45 * M.x, 0., .85)', '.55 + .45 * M.x, 0., mix(.80, .55, day.y))')];

/* ── 水蝇 ── 一只的尺寸按毫米捏，x 朝前 */
const FLY_VS = BASE + `in vec3 pos, nor; in vec4 uv, i0, i1, i2; uniform mat4 vp; out vec3 P, N, Q; out vec4 M;
void main(){
  vec3 p = pos, n = nor; float mat = uv.w, fly = i1.w;
  if (mat > 3.5) { float t = uv.x, ph = i1.x + uv.y; p.x += sin(ph) * .6 * t * i1.z; p.y += max(0., cos(ph)) * .5 * t * i1.z; float g = i1.y * step(uv.z, 1.5) * smoothstep(.2, 1., t); p = mix(p, vec3(2.25 + .28 * sin(time * 21. + uv.z * 3.14), .95, sign(pos.z) * .10), g); p = mix(p, vec3(pos.x * .8 - .5 * t, .55 + pos.y * .35, pos.z * .55), fly); }
  else if (mat > 1.5) { float sd = mat > 2.5 ? -1. : 1.; vec3 r = vec3(.45, 1.95, .28 * sd), q = p - r; float a = sd * 1.35 * fly, c = cos(a), s = sin(a); q.xz = vec2(q.x * c + q.z * s, -q.x * s + q.z * c); q.y += abs(q.z) * sin(time * 190. + i0.x * 40.) * .75 * fly; p = r + q; }
  vec3 up = normalize(vec3(i2.x, 1., i2.y)), f = vec3(cos(i0.w), 0., sin(i0.w)); f = normalize(f - up * dot(f, up)); vec3 z = cross(f, up); P = i0.xyz + (f * p.x + up * p.y + z * p.z) * .001 * i2.z; N = f * n.x + up * n.y + z * n.z; M = vec4(uv.xyz, mat); Q = vec3(pos.xz, i2.w); gl_Position = vp * vec4(P, 1.); }`;
const FLY_FS = BASE + SKY + SHADE + `uniform vec3 eye; in vec3 P, N, Q; in vec4 M; out vec4 o; void main(){
  float m = floor(M.w + .5), wet = .62, a = 1., ao = sat(.55 + .3 * normalize(N).y); vec3 V = normalize(eye - P), n = normalize(N), c; bool sp = Q.z > 1.5; if (dot(n, V) < 0. && m > 1.5 && m < 3.5) n = -n;
  if (sp) { c = m < .5 ? mix(${hex('3b3128')}, ${hex('8d7a5e')}, smoothstep(.35, .75, texture(tG, Q.xy * .11 + Q.z).r + .25 * step(abs(Q.y), .35))) : m < 1.5 ? ${hex('15110d')} : mix(${hex('6d5a42')}, ${hex('3a2f25')}, step(.5, fract(M.x * 3.2))); wet = .25; }
  else if (m < .5) { float b = smoothstep(.1, .22, abs(fract(Q.x * 1.45 + .3) - .5)); c = mix(${hex('2c261c')}, ${hex('57503a')}, Q.z * .6 + .25 * n.y) * mix(.6, 1., Q.x < 0. ? b : 1.); c += ${hex('2f5a4a')} * pow(1. - sat(dot(n, V)), 2.) * .35; } // 古铜色，侧着看有一点绿光
  else if (m < 1.5) { c = ${hex('6b2a18')}; wet = .8; } else if (m < 3.5) { float v = min(abs(M.y), min(abs(M.y - .42 + M.x * .16), abs(M.y + .40 - M.x * .12))); c = mix(${hex('4d4334')}, ${hex('d2cbbb')}, smoothstep(.02, .07, v)); a = mix(.75, .36, smoothstep(.02, .06, v)); wet = .9; ao = 1.; } else { c = ${hex('3a2a1b')}; wet = .3; }
  o = vec4(lit(c, P, n, V, shadow(P, n), ao, wet, m > 1.5 && m < 3.5 ? .6 : 0.), a); }`;

/* ── 卵 ── */
const EGG_VS = BASE + `in vec3 pos; in vec4 i0, i1; uniform mat4 vp; uniform float show; out vec3 P, N; out float K; void main(){ float c = cos(i0.w), s = sin(i0.w), a = cos(i1.x), b = sin(i1.x); vec3 r = vec3(.33, .15, .15) * i1.y * .001 * show, p = pos * r, n = normalize(pos / r); p.xy = vec2(p.x * a - p.y * b, p.x * b + p.y * a); n.xy = vec2(n.x * a - n.y * b, n.x * b + n.y * a); P = i0.xyz + vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); N = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c); K = i1.z; if (K > 1.5) P += vec3(sin(time * .43 + i1.w), 0., cos(time * .31 + i1.w * 1.7)) * .0016; gl_Position = vp * vec4(P, 1.); }`;
const EGG_FS = BASE + SKY + SHADE + `uniform vec3 eye; in vec3 P, N; in float K; out vec4 o; void main(){ vec3 n = normalize(N); o = vec4(lit(K > 1.5 ? ${hex('b8321c')} : mix(${hex('d98a62')}, ${hex('f7cdb0')}, K), P, n, normalize(eye - P), shadow(P, n), .45 + .55 * sat(n.y), .55, .8), 1.); }`;

function ball(s, [x, y, z], [a, b, c], mat, n = 9, m = 6) {
  const k = s.p.length / 3; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const t = j / m * Math.PI, f = i / n * 6.28319, q = [Math.cos(t), Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f)]; s.p.push(x + q[0] * a, y + q[1] * b, z + q[2] * c); s.n.push(...v3.unit([q[0] / a, q[1] / b, q[2] / c])); s.u.push(0, 0, 0, mat); if (i < n && j < m) { const e = k + j * (n + 1) + i; s.i.push(e, e + 1, e + n + 1, e + 1, e + n + 2, e + n + 1); } }
}
function flyShape() {
  const s = new Shape(); ball(s, [-1.25, 1.2, 0], [1.45, .68, .82], 0, 10, 8); ball(s, [.35, 1.38, 0], [1.02, .78, .76], 0, 10, 7); ball(s, [1.58, 1.3, 0], [.46, .6, .66], 0, 9, 6); for (const d of [-1, 1]) ball(s, [1.66, 1.42, .47 * d], [.34, .42, .27], 1, 8, 6);
  const leg = (id, hip, knee, shin, foot, off) => { const n0 = s.p.length / 3; s.tube([hip, knee, shin, foot], [.13, .10, .07, .045], 5, 4); const z0 = Math.abs(hip[2]), z1 = Math.abs(foot[2]); for (let k = n0; k < s.p.length / 3; k++) { s.u[k * 4] = clamp((Math.abs(s.p[k * 3 + 2]) - z0) / (z1 - z0)); s.u[k * 4 + 1] = off; s.u[k * 4 + 2] = id; } };
  for (const d of [1, -1]) { const o = d > 0 ? 0 : 1, A = [0, Math.PI]; leg(o, [.8, .95, .42 * d], [1.45, 1.42, 1.15 * d], [1.8, .7, 1.6 * d], [2.1, .03, 1.95 * d], A[o]); leg(2 + o, [.25, .9, .46 * d], [.3, 1.5, 1.5 * d], [.32, .75, 2.05 * d], [.35, .03, 2.5 * d], A[1 - o]); leg(4 + o, [-.3, .95, .44 * d], [-1.15, 1.5, 1.35 * d], [-1.75, .75, 1.8 * d], [-2.25, .03, 2.2 * d], A[o]); }
  { const n0 = s.p.length / 3; s.tube([[1.8, 1., 0], [1.98, .62, 0], [2.0, .3, 0]], [.16, .12, .17], 6, 0); void n0; } // 嘴，低头舔着吃
  for (const d of [1, -1]) { const mat = d > 0 ? 2 : 3, k = s.p.length / 3, N = 9; for (let i = 0; i <= N; i++) for (const e of [-1, 0, 1]) { const t = i / N, w = .82 * Math.pow(Math.sin(Math.PI * clamp(t * .86 + .1)), .7) * (t < .15 ? t / .15 * .7 + .3 : 1), z = (.28 - t * .34) * d + e * w * .92, y = 1.98 + (d > 0 ? .06 : 0) - .22 * t + .05 * Math.cos(e * 1.5) - (e ? .10 : 0); s.p.push(.45 - t * 4.1, y, z); s.n.push(...v3.unit([.05, 1, e * .18])); s.u.push(t, e * .9, 0, mat); } for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const a = k + i * 3 + j; s.i.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } } // 两片翅膀叠在背上
  return s;
}

// 蜘蛛：八条长腿，身子扁
function spiderShape() {
  const s = new Shape(); ball(s, [-2.1, 2.0, 0], [2.3, 1.35, 1.5], 0, 10, 8); ball(s, [1.2, 1.9, 0], [1.55, 1.0, 1.2], 0, 10, 7); for (const d of [-1, 1]) { ball(s, [2.45, 2.35, .42 * d], [.24, .26, .24], 1, 6, 5); ball(s, [2.55, 1.9, .75 * d], [.17, .17, .17], 1, 6, 5); s.tube([[2.4, 1.6, .5 * d], [3.2, 1.6, .75 * d], [3.7, .9, .7 * d]], [.2, .17, .12], 5, 0); }
  [[2.0, 4.6, 5.6, 0], [1.4, 1.7, 2.1, 1], [.8, -1.0, -1.6, 0], [.3, -4.0, -5.6, 1]].forEach(([x, k, f, o], j) => { for (const d of [1, -1]) { const w = [3.3, 4.6, 4.7, 3.7][j], n0 = s.p.length / 3; s.tube([[x, 1.8, .8 * d], [x + (k - x) * .45, 3.5, w * .5 * d], [x + (k - x) * .8, 2.5, w * .85 * d], [x + (f - x) * .97, .05, w * 1.12 * d]], [.30, .25, .17, .08], 5, 4); for (let i = n0; i < s.p.length / 3; i++) { s.u[i * 4] = clamp((Math.abs(s.p[i * 3 + 2]) - .8) / (w * 1.12 - .8)); s.u[i * 4 + 1] = (o ^ (d > 0)) * Math.PI; s.u[i * 4 + 2] = 5; } } }); return s;
}

/* ── 幼虫和蛹 ── x 顺着身子，从 -1 到 1 */
const GRUB_VS = BASE + `in vec3 pos; in vec4 i0, i1, i2; uniform mat4 vp; uniform float show; out vec3 P, N; out vec4 M;
out float W;
void main(){ float sol = step(1.5, i1.z), pupa = sol > .5 ? 0. : i1.z, L = i1.x * .001 * show, x = pos.x, r = mix(.115 * (1. - .22 * x * x) * smoothstep(1.02, .80, x) + .02, .23 * sqrt(max(0., 1. - x * x * .92)), pupa); r *= 1. + .10 * sin(x * 26.) * (1. - .5 * pupa); if (x < -.86) r *= mix(.42, .5, pupa); // 尾巴上细细一截是呼吸管
  float rw = r; if (sol > .5) { rw = (.128 * pow(max(0., 1. - x * x), .5) * mix(.50, 1., smoothstep(-1., .15, x)) + .014) * (1. + .085 * cos(x * 31.)); r = rw * .46; if (x < -.95) rw = .045; } // 水虻的幼虫：扁，一节一节，两头尖，尾巴上一圈细毛
  float w = (1. - pupa) * (.5 + .5 * sin(time * .37 + i1.y * 3.)), b = sin(time * 1.9 + x * 2.6 + i1.y) * .16 * w + .10 * sin(i1.y * 7. + x * 2.) * (1. - pupa); vec3 q = vec3(x * .5, pos.y * r + max(0., x - .3) * .10 * w * sin(time * 1.3 + i1.y * 2.), pos.z * rw + b * mix(.5, .34, sol));
  vec3 up = normalize(vec3(i2.x, 1., i2.y)), f = vec3(cos(i0.w), 0., sin(i0.w)); f = normalize(f - up * dot(f, up)); vec3 z = cross(f, up); P = i0.xyz + (f * q.x + up * q.y + z * q.z) * L; N = up * pos.y + z * pos.z + f * .25 * x; M = vec4(x, i1.z, i1.w, pos.y); W = pos.z; gl_Position = vp * vec4(P, 1.); }`;
const GRUB_FS = BASE + SKY + SHADE + `uniform vec3 eye; in vec3 P, N; in vec4 M; in float W; out vec4 o; void main(){ vec3 n = normalize(N), V = normalize(eye - P); if (M.y > 1.5) { vec3 b = mix(${hex('6a5a44')}, ${hex('9a8767')}, M.z); b = mix(b, ${hex('3a2f24')}, smoothstep(.16, .04, abs(abs(W) - .42)) * .75); b *= .72 + .28 * smoothstep(-.6, .5, cos(M.x * 31.)); b = mix(b, ${hex('2a1f16')}, smoothstep(.88, .97, M.x)); b = mix(b, ${hex('d8ccb0')}, step(M.x, -.94) * .8); o = vec4(lit(b, P, n, V, shadow(P, n), .5 + .5 * sat(M.w + .4), .60, .15), 1.); return; } vec3 a = mix(${hex('a99a7c')}, ${hex('ded4bd')}, M.z); a *= .78 + .22 * cos(M.x * 26.); a = mix(a, ${hex('5b4a30')}, smoothstep(.45, .0, abs(M.x + .1)) * .38 * (1. - M.y)); a = mix(a, ${hex('2b1c10')}, step(.90, M.x) * (1. - M.y)); a = mix(a, mix(${hex('5a3517')}, ${hex('8d5a2a')}, M.z) * (.8 + .2 * cos(M.x * 26.)), M.y); o = vec4(lit(a, P, n, V, shadow(P, n), .5 + .5 * sat(M.w + .4), .72, .5 * (1. - M.y)), 1.); }`;

/* ── 水蝇下水时裹着的那层空气 ── */
const AIR_VS = BASE + `in vec3 pos; in vec4 i0; uniform mat4 vp; out vec3 P, N; out float K; void main(){ vec3 r = vec3(3.0, 1.55, 1.75) * .001 * i0.w; float w = .06 * sin(time * 7. + pos.x * 4. + i0.x * 90.); P = i0.xyz + pos * r * (1. + w); N = normalize(pos / r); K = i0.w; gl_Position = vp * vec4(P, 1.); }`;
const AIR_FS = BASE + SKY + SHADE + `uniform vec3 eye; in vec3 P, N; out vec4 o; void main(){ vec3 V = normalize(eye - P), n = normalize(N); float f = pow(1. - abs(dot(n, V)), 1.6); vec3 c = heaven(reflect(-V, n) * vec3(1., 1., 1.)) * 1.15 + SUNC * pow(sat(dot(reflect(-V, n), sun)), 60.) * 2.; o = vec4(c, .10 + .85 * f + step(.93, dot(reflect(-V, n), sun))); }`;

const pick = k => { const a = Math.sin(k * 12.9898 + 4.1) * 43758.5453; return a - Math.floor(a); };
export class Life {
  constructor(view, { flies = view.place.life.flies ?? 260 } = {}) { Object.assign(this, { view, who: view.place.life, G: view.G, r: rand(4242), count: flies, show: 1, zoom: 0, flies: [], home: [], spots: [], dips: [], spiders: [], big: [], grubs: 0, tufts: 0 }); this.hair(); this.eggs(); this.brood(); this.swarm(); this.renew(); }
  // 水沟变了样（过了几天、换了季节）：重新看看哪儿有丝、有卵、有虫
  renew() { this.pickHair(); this.pickEggs(); this.pickBrood(); this.pickHomes(); }
  cell(x, z) { return clamp((z - Z0) / CELL | 0, 0, EH - 1) * EW + clamp((x - X0) / CELL | 0, 0, EW - 1); }
  // 这一格的虫有多密、多大岁数（天）
  young(i, j) { const s = this.view.s, x = i - OX, z = j - OZ; if (x < 0 || x >= 128 || z < 0 || z >= 56) return null; const n = z * 128 + x; return s.F[n] > .06 ? { f: s.F[n], g: s.G[n] } : null; }
  // 这一点能不能落脚：露出水面、够凉、有厚毯
  ok(x, z, hot = 40) { const [a] = this.view.raw, k = this.cell(x, z) * 4; return a[k] < hot && a[k] > 12 && this.who.mat(this.view.raw, k) && this.view.skin(x, z) > this.view.water(x, z) + (this.who.film ?? .0006); } // film：水膜多薄也算露在外头

  hair() {
    const { view, G } = this, MAX = this.maxHair = 3200, A = this.hA = new Float32Array(MAX * 4), B = this.hB = new Float32Array(MAX * 4), C = this.hC = new Float32Array(MAX * 4), life = this, dye = this.who.dye || 0;
    const strands = (K, N) => { const p = [], idx = []; for (let s = 0; s < K; s++) for (let t = 0; t <= N; t++) { const k = p.length / 3; p.push(-1, t / N, s / K + .03, 1, t / N, s / K + .03); if (t < N) idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } return [[3, new Float32Array(p)], new Uint16Array(idx)]; };
    const [HV, HF] = this.who.drape ? drape() : [HAIR_VS, HAIR_FS], P = G.prog('hair', HV, HF), D = G.prog('hairD', HV, 'void main(){}'), [p5, i5] = strands(5, 12), m = this.hairMesh = G.mesh({ pos: p5, i0: [4, A, 1], i1: [4, B, 1], i2: [4, C, 1] }, i5), none = [0, 0, 0, 0]; view.things.push({ shade: 2, late: true, draw(U, dark) { if (!life.tufts) return; (dark ? D : P).use(U, { nearby: none, dark: dark ? 1 : 0, dye }); m.draw(life.tufts); } });
    // 眼前二十厘米以内的那些丛，单独拿出来画细的
    const [p30, i30] = strands(30, 18), a0 = new Float32Array(MAX * 4), a1 = new Float32Array(MAX * 4), a2 = new Float32Array(MAX * 4), fine = G.mesh({ pos: p30, i0: [4, a0, 1], i1: [4, a1, 1], i2: [4, a2, 1] }, i30), R = .21; let at = [99, 99], few = 0;
    view.things.push({ late: true, draw(U) { const z = life.zoom, [fx, fz] = life.eye || at; if (z <= 0) return; if (life.newHair || Math.hypot(fx - at[0], fz - at[1]) > .02) { life.newHair = false; at = [fx, fz]; few = 0; for (let k = 0; k < life.tufts * 4; k += 4) if (Math.hypot(A[k] - fx, A[k + 2] - fz) < R + .03) { for (let j = 0; j < 4; j++) { a0[few * 4 + j] = A[k + j]; a1[few * 4 + j] = B[k + j]; a2[few * 4 + j] = C[k + j]; } few++; } if (few) { fine.put('i0', a0, few * 4); fine.put('i1', a1, few * 4); fine.put('i2', a2, few * 4); } } if (few) { P.use(U, { nearby: [fx, fz, R, z], dark: 0, dye }); fine.draw(few); } } });
  }
  pickHair() { // 每一格用自己固定的随机数，所以过了几天，还在的丝还在原处
    const { view, hA: A, hB: B, hC: C } = this, [, b, c] = view.raw; let n = 0; for (let j = 0; j < EH; j++) for (let i = this.who.hair?.[0] ?? 60, e = this.who.hair?.[1] ?? 170, m = this.who.hair?.[2] ?? 6; i < e; i++) { const cell = j * EW + i, k = cell * 4, S = b[k + 3]; if (S < .22) continue; for (let q = 0; q < m && n < this.maxHair; q++) { let w = cell * 71 + q * 13; const r = () => pick(w += 1.37), x = X0 + (i + r()) * CELL, z = Z0 + (j + r()) * CELL; if (r() > S * smooth(-.16, .22, fbm(x * 3.2 + 4, z * 7.5))) continue; const y = view.ground(x, z), up = view.water(x, z) - y; if (up < (this.who.hair?.[3] ?? .012)) continue; const l = Math.hypot(c[k + 1] + .004, c[k + 2]) || 1, g = r(); A.set([x, y - .001, z, (.035 + .085 * g * g + .03 * r()) * (this.who.dye ? 1.15 : this.who.drape ? .62 : 1)], n * 4); B.set([(c[k + 1] + .004) / l, c[k + 2] / l, r() * 6.28, Math.min(up, .05)], n * 4); C.set([clamp(.5 + 1.5 * fbm(x * 2 + 9, z * 3) + (r() - .5) * .4), .8 + .4 * r(), r(), (.00019 + .00013 * r()) * (this.who.dye ? .72 : 1)], n * 4); n++; } }
    this.tufts = n; this.newHair = true; if (n) { this.hairMesh.put('i0', A, n * 4); this.hairMesh.put('i1', B, n * 4); this.hairMesh.put('i2', C, n * 4); }
  }

  eggs() {
    const { view, G } = this, S = new Shape(), life = this; ball(S, [0, 0, 0], [1, 1, 1], 0, 7, 5); this.eA = new Float32Array(3600 * 4); this.eB = new Float32Array(3600 * 4); this.eggCount = 0;
    const m = this.eggMesh = G.mesh({ pos: [3, new Float32Array(S.p)], i0: [4, this.eA, 1], i1: [4, this.eB, 1] }, new Uint16Array(S.i)), P = G.prog('egg', EGG_VS, EGG_FS), D = G.prog('eggD', EGG_VS, 'void main(){}'); view.things.push({ shade: 2, late: true, draw(U, dark) { if (!life.eggCount || life.show < .02) return; (dark ? D : P).use(U, { show: life.show }); m.draw(life.eggCount); } });
  }
  // 卵堆在刚产过卵的格子里；不够十堆，就在旁边合适的毯子上补几堆（模型一格五厘米，数不清每一堆）
  pickEggs() {
    const { view, eA, eB } = this, [a] = view.raw, W = [], spots = this.spots = []; for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) { const c = j * EW + i, k = c * 4, x = X0 + (i + .5) * CELL, z = Z0 + (j + .5) * CELL; if (x < .2 || x > 6.6 || !this.who.mat(view.raw, k) || a[k] > 39 || a[k] < 15 || !this.ok(x, z) && !this.ok(x + .012, z + .012)) continue; const y = this.young(i, j), fresh = y && y.g < 5; W.push([x, z, (fresh ? 2 : y ? .1 : .4) * (z > 1.2 ? 1 : .6) * (.3 + .7 * pick(c)), fresh, c]); }
    W.sort((p, q) => q[2] - p[2]); let n = 0; for (const [x, z, , fresh, c] of W) { if (spots.length >= this.who.eggs) break; if (!fresh && spots.length >= Math.min(10, this.who.eggs) || spots.some(s => Math.hypot(s.x - x, s.z - z) < .13)) continue;
      let w = c * 3.7, best = -9; const r = () => pick(w += 1.91), s = { x, z }; for (let i = 0; i < 40; i++) { const X = x + (r() - .5) * .046, Z = z + (r() - .5) * .046, y = view.skin(X, Z) - view.water(X, Z) + (this.ok(X, Z) ? 0 : -1); if (y > best) { best = y; s.x = X; s.z = Z; } } if (best < 0) continue; s.y = view.skin(s.x, s.z); s.r = .0030 + .0014 * r(); spots.push(s);
      const put = (X, up, Z, yaw, tilt, size, K) => { if (n >= 3600) return; eA.set([X, view.skin(X, Z) + up, Z, yaw], n * 4); eB.set([tilt, size, K, r() * 6.28], n * 4); n++; }; for (let i = 0, m = 90 + r() * 50 | 0; i < m; i++) { const an = r() * 6.28, d = Math.sqrt(r()) * s.r; put(s.x + Math.cos(an) * d * 1.25, .00012 + (1 - (d / s.r) ** 2) * .0021 * r(), s.z + Math.sin(an) * d, r() * 6.28, (r() - .5) * .8, 1.25 + .3 * r(), r()); }
      if (this.who.mites) for (let i = 0, m = r() * 3.4 | 0; i < m; i++) { const an = r() * 6.28, d = s.r * (.5 + r()); put(s.x + Math.cos(an) * d, .0009, s.z + Math.sin(an) * d, r() * 6.28, 0, 2.5, 2); } } // 红的：来吃卵的水螨
    this.eggCount = n; if (n) { this.eggMesh.put('i0', eA, n * 4); this.eggMesh.put('i1', eB, n * 4); }
  }
  eggNear(x, z) { let d = 9, s = null; for (const e of this.spots) { const q = Math.hypot(e.x - x, e.z - z); if (q < d) { d = q; s = e; } } return { d, s }; }

  brood() {
    const { view, G } = this, p = [], idx = [], A = 15, B = 7, life = this; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const t = i / A * 2 - 1, a = j / B * 6.28319; p.push(t, Math.cos(a), Math.sin(a)); if (i < A && j < B) { const k = i * (B + 1) + j; idx.push(k, k + 1, k + B + 1, k + 1, k + B + 2, k + B + 1); } }
    const MAX = this.maxGrub = 1600; this.g0 = new Float32Array(MAX * 4); this.g1 = new Float32Array(MAX * 4); this.g2 = new Float32Array(MAX * 4); const m = this.grubMesh = G.mesh({ pos: [3, new Float32Array(p)], i0: [4, this.g0, 1], i1: [4, this.g1, 1], i2: [4, this.g2, 1] }, new Uint16Array(idx)), P = G.prog('grub', GRUB_VS, GRUB_FS), D = G.prog('grubD', GRUB_VS, 'void main(){}');
    view.things.push({ shade: 2, late: true, draw(U, dark) { if (!life.grubs || life.show < .02) return; (dark ? D : P).use(U, { show: life.show }); m.draw(life.grubs); } });
  }
  // 幼虫五天起，十七天化蛹（天数是调出来的）；越大的越长
  pickBrood() {
    const { view, g0, g1, g2 } = this; let n = 0; this.young1 = []; for (let j = OZ; j < OZ + 56; j++) for (let i = OX; i < OX + 128; i++) { const y = this.young(i, j); if (!y || y.g < 4) continue; const c = j * EW + i; for (let q = 0, m = 2 + y.f * 10 | 0; q < m && n < this.maxGrub; q++) { let w = c * 5.3 + q * 17.7; const r = () => pick(w += 1.73); let x, z, good = false; const u = r(), v = r(); for (let t = 0; t < 5 && !good; t++) { x = X0 + (i + .5 + (u - .5) * .9 + (r() - .5) * .8 * (t > 0)) * CELL; z = Z0 + (j + .5 + (v - .5) * .9 + (r() - .5) * .8 * (t > 0)) * CELL; good = this.ok(x, z, 43); } if (!good) continue;
        const e = .003, h = view.skin(x, z), X = (view.skin(x + e, z) - view.skin(x - e, z)) / (2 * e), Z = (view.skin(x, z + e) - view.skin(x, z - e)) / (2 * e), l = Math.max(1, Math.hypot(X, Z) / .8), age = y.g + (r() - .5) * 3, pupa = age > 17 ? 1 : 0; g0.set([x, h + (pupa ? .0004 : .00025), z, r() * 6.28], n * 4); g1.set([pupa ? 4.6 + r() : 2.4 + 6 * smooth(4, 15, age) + r(), r() * 6.28, pupa, r()], n * 4); g2.set([-X / l, -Z / l, 0, 0], n * 4); n++; this.young1.push([x, z, pupa]); } }
    if (this.who.soldiers) n = this.pickBig(n); this.grubs = n; if (n) { this.grubMesh.put('i0', g0, n * 4); this.grubMesh.put('i1', g1, n * 4); this.grubMesh.put('i2', g2, n * 4); }
  }
  // 水虻的幼虫：二十来度到三十来度的紫毡子里，稀稀拉拉二十几条（多少条、多大是估的）
  pickBig(n) {
    const { view, g0, g1, g2 } = this, [a, b, c] = view.raw, W = [], big = this.big = []; for (let j = 2; j < EH - 2; j++) for (let i = OX - 10; i < OX + 150; i++) { const q = j * EW + i, k = q * 4; if (c[k] > .5 && a[k] > 19 && a[k] < 34) W.push([pick(q * 1.31 + 7), i, j, q]); } W.sort((p, q) => p[0] - q[0]);
    for (const [, i, j, q] of W) { if (big.length >= 26 || n >= this.maxGrub) break; let w = q * 2.9; const r = () => pick(w += 1.57); let x, z, good = false; for (let t = 0; t < 6 && !good; t++) { x = X0 + (i + r()) * CELL; z = Z0 + (j + r()) * CELL; good = view.skin(x, z) > view.water(x, z) - .003; } if (!good || big.some(s => Math.hypot(s[0] - x, s[1] - z) < .10)) continue;
      const e = .006, h = (view.skin(x, z) + view.skin(x + e, z) + view.skin(x - e, z) + view.skin(x, z + e) + view.skin(x, z - e)) / 5, X = (view.skin(x + e, z) - view.skin(x - e, z)) / (2 * e), Z = (view.skin(x, z + e) - view.skin(x, z - e)) / (2 * e), l = Math.max(1, Math.hypot(X, Z) / .6); g0.set([x, h + .0004, z, r() * 6.28], n * 4); g1.set([12 + 6 * r(), r() * 6.28, 2, r()], n * 4); g2.set([-X / l, -Z / l, 0, 0], n * 4); n++; big.push([x, z]); }
    return n;
  }
  bigNear(x, z, d) { return this.big.some(g => Math.hypot(g[0] - x, g[1] - z) < d); }
  grubNear(x, z, d) { let n = 0; for (const g of this.young1) if (!g[2] && Math.hypot(g[0] - x, g[1] - z) < d) n++; return n; }

  swarm() {
    const { view, G, r } = this, S = flyShape(), c = this.count, gl = G.gl, life = this; for (let i = 0; i < c; i++) this.flies.push({ x: 0, z: 0, y: -9, nx: 0, nz: 0, h: r() * 6.28, st: 9, t: r() * 4, ph: r() * 6, amp: 0, groom: 0, wing: 0, turn: 0, air: 0, size: 1.05 + .35 * r(), tone: r() });
    this.a0 = new Float32Array(c * 4); this.a1 = new Float32Array(c * 4); this.a2 = new Float32Array(c * 4); const m = this.mesh = G.mesh({ pos: [3, new Float32Array(S.p)], nor: [3, new Float32Array(S.n)], uv: [4, new Float32Array(S.u)], i0: [4, this.a0, 1], i1: [4, this.a1, 1], i2: [4, this.a2, 1] }, new Uint16Array(S.i)), P = G.prog('fly', FLY_VS, FLY_FS), D = G.prog('flyD', FLY_VS, 'void main(){}'); this.live = 0;
    view.things.push({ shade: 2, late: true, draw(U, dark) { if (!life.live || life.show < .02) return; if (dark) { D.use(U); m.draw(life.live); return; } gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); P.use(U); m.draw(life.live); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); } });
    // 蜘蛛
    const K = 4, W = spiderShape(); this.s0 = new Float32Array(K * 4); this.s1 = new Float32Array(K * 4); this.s2 = new Float32Array(K * 4); const w = this.webs = G.mesh({ pos: [3, new Float32Array(W.p)], nor: [3, new Float32Array(W.n)], uv: [4, new Float32Array(W.u)], i0: [4, this.s0, 1], i1: [4, this.s1, 1], i2: [4, this.s2, 1] }, new Uint16Array(W.i)); for (let i = 0; i < K; i++) this.spiders.push({ x: 0, z: 0, y: -9, h: r() * 6.28, t: 2 + 4 * r(), run: 0, ph: 0, amp: 0, size: 1 + .35 * r(), prey: null, nx: 0, nz: 0, on: false });
    view.things.push({ shade: 2, late: true, draw(U, dark) { if (life.show < .02 || !life.spiders[0].on) return; (dark ? D : P).use(U); w.draw(K); } });
    // 气泡
    const O = new Shape(); ball(O, [0, 0, 0], [1, 1, 1], 0, 14, 10); this.b0 = new Float32Array(16 * 4); const b = this.bubbles = G.mesh({ pos: [3, new Float32Array(O.p)], i0: [4, this.b0, 1] }, new Uint16Array(O.i)), Q = G.prog('air', AIR_VS, AIR_FS); this.wet = 0; view.things.push({ late: true, draw(U) { if (!life.wet || life.show < .02) return; gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); Q.use(U); b.draw(life.wet); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); } });
  }
  pickHomes() {
    const { view, r } = this, [a] = view.raw, home = this.home = []; for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) { const k = (j * EW + i) * 4; if (!this.who.mat(view.raw, k) || a[k] > 40 || a[k] < 12) continue; for (let n = 0; n < 3; n++) { const x = X0 + (i + r()) * CELL, z = Z0 + (j + r()) * CELL; if (x > -.6 && x < 7.6 && this.ok(x, z)) home.push([x, z]); } }
    // 毯子边上，一步就能踩进四十多度水里的地方
    const dips = this.dips = []; if (this.who.dive) for (let i = 0; i < home.length * 3 && dips.length < 90; i++) { const h = home[r() * home.length | 0], an = r() * 6.28; for (let d = .008; d < .05; d += .004) { const x = h[0] + Math.cos(an) * d, z = h[1] + Math.sin(an) * d, up = view.skin(x, z) - view.water(x, z); if (up > -.0045) continue; const T = view.at(x, z, 0, 0); if (up > -.03 && T > 40.5 && T < 50 && view.at(x, z, 1, 0) > .25) dips.push({ x: h[0], z: h[1], wx: x, wz: z, T }); break; } }
    this.live = Math.min(this.count, Math.round(home.length * .8)); this.flies.forEach((f, i) => { if (i >= this.live) { f.st = 9; f.y = -9; return; } if (f.st < 3 && this.ok(f.x, f.z)) return this.sit(f); let h = home[r() * home.length | 0]; if (r() < .45 && this.spots.length) { const s = this.spots[r() * this.spots.length | 0]; for (let t = 0; t < 8; t++) { const x = s.x + (r() - .5) * .12, z = s.z + (r() - .5) * .12; if (this.ok(x, z)) { h = [x, z]; break; } } } f.x = h[0]; f.z = h[1]; f.st = 0; f.air = 0; f.dip = null; f.t = r() * 4; this.sit(f); });
    for (const s of this.spiders) { s.prey = null; s.on = !!this.who.spiders && home.length > 20; if (s.on && !(s.y > -5 && this.floor(s.x, s.z))) { const h = home[r() * home.length | 0]; s.x = h[0]; s.z = h[1]; } if (s.on) this.sit(s, true); else s.y = -9; } this.pack();
  }
  sit(f, wide = false) { const v = this.view, e = wide ? .005 : .0022, y = v.skin(f.x, f.z), X = v.skin(f.x + e, f.z) - v.skin(f.x - e, f.z), Z = v.skin(f.x, f.z + e) - v.skin(f.x, f.z - e), l = Math.max(1, Math.hypot(X, Z) / (2 * e) / (wide ? .5 : .8)); f.y = Math.max(y, (v.skin(f.x + e, f.z) + v.skin(f.x - e, f.z) + v.skin(f.x, f.z + e) + v.skin(f.x, f.z - e)) / 4); if (wide) f.y = Math.max(f.y, v.water(f.x, f.z)); f.nx = -X / (2 * e) / l; f.nz = -Z / (2 * e) / l; }
  floor(x, z) { const [a, b] = this.view.raw, k = this.cell(x, z) * 4; return b[k + 2] > .28 && a[k] < 52 && this.view.skin(x, z) > this.view.water(x, z) - .004; } // 蜘蛛能跑的地方：厚毯，沾一层水也不怕
  // 飞去别处。far 是想飞多远；avoid 是要躲开的点
  hop(f, far, avoid) { const { r, home, view } = this; for (let i = 0; i < 40; i++) { let x, z; if (far < .12) { const a = f.h + (r() - .5) * 2, d = far * (.4 + .8 * r()); x = f.x + Math.cos(a) * d; z = f.z + Math.sin(a) * d; } else { const h = home[r() * home.length | 0]; if (!h) return 0; x = h[0]; z = h[1]; const d = Math.hypot(x - f.x, z - f.z); if (d > far * (1 + i * .1) || d < .05) continue; } if (avoid && Math.hypot(x - avoid[0], z - avoid[2]) < .22 || !this.ok(x, z)) continue; return this.go(f, x, z); } return 0; }
  go(f, x, z) { f.from = [f.x, f.y, f.z]; f.to = [x, this.view.skin(x, z), z]; const d = Math.hypot(x - f.x, z - f.z); f.high = .012 + d * .22; f.dur = .10 + d / 1.1; f.u = 0; f.h = Math.atan2(z - f.z, x - f.x); f.st = 3; f.air = 0; return d; }

  // 派一只下水：优先挑离眼睛近的那个下水口
  sendDown() {
    const { dips, r, flies, eye } = this; if (!dips.length) return; let n = 0, close = false; for (const f of flies) if (f.dip) { n++; if (eye && Math.hypot(f.dip.x - eye[0], f.dip.z - eye[1]) < .11) close = true; } if (n >= 7) return;
    let d = dips[r() * dips.length | 0]; if (eye && !close) { let near = []; for (const R of [.11, .3]) if (!near.length) near = dips.filter(q => Math.hypot(q.x - eye[0], q.z - eye[1]) < R); if (near.length) d = near[r() * near.length | 0]; } let best = null, far = 9; for (let i = 0; i < this.live; i++) { const f = flies[i]; if (f.st > 2 || f.dip) continue; const q = Math.hypot(f.x - d.x, f.z - d.z); if (q < far) { far = q; best = f; } } if (!best || far > 1) return; best.dip = d; if (far > .012) this.go(best, d.x, d.z); else { best.st = 4; best.u = 0; }
  }
  // tip：温度计的尖头；离它太近会吓跑
  tick(dt, tip, eye, hear) {
    const { r, view } = this; dt = Math.min(dt, .05); const buzz = f => { if (hear && eye) hear(Math.hypot(f.x - eye[0], f.y - eye[1], f.z - eye[2]), f); }; if ((this.next = (this.next ?? 1) - dt) < 0) { this.next = 1.2 + 1.6 * r(); this.sendDown(); }
    for (let i = 0; i < this.live; i++) { const f = this.flies[i];
      f.t -= dt; if (f.st === 3) { f.u += dt / f.dur; const u = Math.min(1, f.u), e = u * u * (3 - 2 * u); f.x = f.from[0] + (f.to[0] - f.from[0]) * e; f.z = f.from[2] + (f.to[2] - f.from[2]) * e; f.y = f.from[1] + (f.to[1] - f.from[1]) * e + f.high * 4 * u * (1 - u); f.nx *= .8; f.nz *= .8; f.wing = 1; f.amp = 0; f.groom = 0; if (u >= 1) { f.wing = 0; this.sit(f); if (f.dip) { f.st = 4; f.u = 0; } else { f.st = 0; f.t = .4 + 2 * r(); } } continue; }
      if (f.st === 5) continue; if (tip) { const d = Math.hypot(tip[0] - f.x, tip[2] - f.z); if (d < (f.dip ? .035 : .10) && r() < .25) { f.dip = null; if (this.hop(f, .7, tip)) { buzz(f); continue; } } }
      if (f.st === 4) { // 走下去、吃一阵、再走上来
        const d = f.dip, L = Math.hypot(d.wx - d.x, d.wz - d.z), go = L / .0075, eat = 9; f.u += dt; const u = f.u < go ? f.u / go : f.u < go + eat ? 1 : 1 - (f.u - go - eat) / go; if (u < 0) { f.dip = null; f.st = 0; f.t = 1 + 2 * r(); f.air = 0; f.amp = 0; continue; } const out = f.u > go + eat, a = Math.atan2(d.wz - d.z, d.wx - d.x) + (out ? Math.PI : 0), k = Math.min(1, dt * 5); f.h += Math.atan2(Math.sin(a - f.h), Math.cos(a - f.h)) * k; const move = u < 1; f.x = d.x + (d.wx - d.x) * u; f.z = d.z + (d.wz - d.z) * u; this.sit(f); f.amp += ((move ? 1 : .15) - f.amp) * k; f.ph += dt * (move ? 11 : 2.5); f.groom = 0; f.air = smooth(-.0004, -.0022, f.y - view.water(f.x, f.z)); continue; }
      if (f.t < 0) { if (!this.ok(f.x, f.z, 42) && this.hop(f, 1.4)) continue; const q = r(); if (q < .46) { f.st = 1; f.t = .15 + .55 * r(); f.turn = (r() - .5) * 5; f.v = .006 + .016 * r(); } else if (q < .70) { f.st = 2; f.t = .8 + 2.2 * r(); } else if (q < .75) { const d = this.hop(f, r() < .6 ? .06 : .5); if (d > .1) buzz(f); if (d) continue; f.st = 0; f.t = 1; } else { f.st = 0; f.t = .5 + 3.5 * r(); } }
      if (f.st === 1) { f.h += f.turn * dt; const x = f.x + Math.cos(f.h) * f.v * dt, z = f.z + Math.sin(f.h) * f.v * dt; if (this.ok(x, z)) { f.x = x; f.z = z; this.sit(f); f.ph += dt * f.v * 1500; } else f.h += dt * 9; } const k = Math.min(1, dt * 14); f.amp += ((f.st === 1 ? 1 : 0) - f.amp) * k; f.groom += ((f.st === 2 ? 1 : 0) - f.groom) * k; f.wing = 0;
    }
    // 蜘蛛：多半蹲着不动，忽然冲出去一截；偶尔逮到一只
    for (const s of this.spiders) { if (!s.on) continue; s.t -= dt; if (tip && Math.hypot(tip[0] - s.x, tip[2] - s.z) < .09 && !s.run) { s.t = 0; s.h = Math.atan2(s.z - tip[2], s.x - tip[0]); s.scared = true; }
      if (s.t < 0) { if (s.run) { s.run = 0; s.t = s.prey ? 14 : 1.5 + 6 * r(); } else { if (s.prey) { this.hopBack(s.prey); s.prey = null; } let to = null; if (!s.scared && r() < .5) for (const f of this.flies) if (f.st < 3 && Math.hypot(f.x - s.x, f.z - s.z) < .13) { to = f; break; } if (to) s.h = Math.atan2(to.z - s.z, to.x - s.x); else if (!s.scared) s.h += (r() - .5) * 3.4; s.scared = false; s.aim = to; s.run = .16 + .12 * r(); s.t = to ? Math.hypot(to.x - s.x, to.z - s.z) / s.run : .12 + .5 * r(); } }
      if (s.run) { const x = s.x + Math.cos(s.h) * s.run * dt, z = s.z + Math.sin(s.h) * s.run * dt; if (this.floor(x, z)) { s.x = x; s.z = z; s.ph += dt * s.run * 330; this.sit(s, true); } else { s.h += (r() < .5 ? 1 : -1) * (1 + r()); s.t = Math.min(s.t, .1); } if (!s.prey) for (let i = 0; i < this.live; i++) { const f = this.flies[i]; if (f.st > 2 || f.dip) continue; const d = Math.hypot(f.x - s.x, f.z - s.z); if (d < .007 && f === s.aim && r() < .5) { s.prey = f; f.st = 5; f.groom = f.amp = f.wing = f.air = 0; s.t = 0; } else if (d < .03 && r() < dt * 14) { if (this.hop(f, .3, [s.x, 0, s.z])) buzz(f); } } }
      s.amp += ((s.run ? 1 : 0) - s.amp) * Math.min(1, dt * 20); if (s.prey) { const f = s.prey; f.x = s.x + Math.cos(s.h) * .0046 * s.size; f.z = s.z + Math.sin(s.h) * .0046 * s.size; f.y = s.y + .0004; f.h = s.h + 1.7; f.nx = .5; f.nz = .2; } }
    this.pack();
  }
  hopBack(f) { const h = this.home[this.r() * this.home.length | 0]; f.st = 0; if (h) { f.x = h[0]; f.z = h[1]; this.sit(f); } f.t = 2; }
  pack() {
    const { a0, a1, a2, flies, mesh, live, show } = this; let w = 0; for (let i = 0; i < live; i++) { const f = flies[i], k = i * 4; a0[k] = f.x; a0[k + 1] = f.y; a0[k + 2] = f.z; a0[k + 3] = f.h; a1[k] = f.ph; a1[k + 1] = f.groom; a1[k + 2] = f.amp; a1[k + 3] = f.wing; a2[k] = f.nx; a2[k + 1] = f.nz; a2[k + 2] = f.size * show; a2[k + 3] = f.tone; if (f.air > .02 && w < 16) this.b0.set([f.x, f.y + .00125 * f.size, f.z, f.size * f.air * show], w++ * 4); } this.wet = w; if (w) this.bubbles.put('i0', this.b0, w * 4); if (live) { mesh.put('i0', a0, live * 4); mesh.put('i1', a1, live * 4); mesh.put('i2', a2, live * 4); }
    this.spiders.forEach((s, i) => { this.s0.set([s.x, s.y, s.z, s.h], i * 4); this.s1.set([s.ph, 0, s.amp * 2.6, 0], i * 4); this.s2.set([s.nx, s.nz, s.size * show, 2 + i * .37], i * 4); }); this.webs.put('i0', this.s0); this.webs.put('i1', this.s1); this.webs.put('i2', this.s2);
  }
  near(x, z, d) { let n = 0; for (let i = 0; i < this.live; i++) { const f = this.flies[i]; if (f.st !== 3 && f.st !== 5 && Math.hypot(f.x - x, f.z - z) < d) n++; } return n; }
  diver(x, z, d) { for (let i = 0; i < this.live; i++) { const f = this.flies[i]; if (f.air > .6 && Math.hypot(f.x - x, f.z - z) < d) return f; } return null; }
  spider(x, z, d) { return this.spiders.some(s => s.on && Math.hypot(s.x - x, s.z - z) < d); }
}

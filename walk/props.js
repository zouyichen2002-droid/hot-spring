// 摆在地上的东西：木栈道、穿白袜子的枯松、落枝、远处的松林、草、石头、长柄温度计
import { BASE, SKY, SHADE, hex } from './glsl.js';
import { land, meadow, fbm, smooth, clamp } from './land.js';
import { v3, m4 } from './gl.js';

export const DECK = .27; // 木板面的高度
export const WALK = [{ x0: -6.3, x1: 7.95, z0: 2.86, z1: 4.06 }, { x0: 6.75, x1: 7.95, z0: -1.7, z1: 2.9 }]; // 能走的地方：沿着水沟一条，下游再横过去一座小桥
export const ROCKS = [.08, .10, .12]; // 三块石头的大小
const rand = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 一堆三角形。uv 是 (顺着的长, 横着的宽, 随机数, 材料)
export class Shape {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  box([x, y, z], [a, b, c], mat, { yaw = 0, roll = 0, seed = 0, long = 0 } = {}) { // long：木纹顺着哪条边
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll), put = v => { let [X, Y, Z] = v; [X, Y] = [X * cr - Y * sr, X * sr + Y * cr]; return [X * cy + Z * sy, Y, -X * sy + Z * cy]; };
    for (const [n, s, t] of [[[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) {
      const k = this.p.length / 3, h = [a, b, c], N = put(n); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 1, 2].map(q => (n[q] + s[q] * i + t[q] * j) * h[q]), w = put(v); this.p.push(x + w[0], y + w[1], z + w[2]); this.n.push(...N); const o = [0, 1, 2].filter(q => q !== long && !n[q])[0] ?? (long + 1) % 3; this.u.push(n[long] ? v[(long + 1) % 3] : v[long], v[o], seed, mat); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
  tube(pts, rad, sides, mat, { seed = 0, cap = true, lump = 0 } = {}) {
    let up = [0, 0, 1], len = 0, k0 = this.p.length / 3; pts.forEach((c, j) => {
      const d = v3.unit(v3.sub(pts[Math.min(j + 1, pts.length - 1)], pts[Math.max(j - 1, 0)])); let s = v3.cross(up, d); if (Math.hypot(...s) < .05) s = v3.cross([1, 0, .3], d); s = v3.unit(s); up = v3.cross(d, s); if (j) len += Math.hypot(...v3.sub(c, pts[j - 1]));
      for (let i = 0; i <= sides; i++) { const a = i / sides * 6.28318, n = v3.add(s.map(v => v * Math.cos(a)), up, Math.sin(a)), r = rad[j] * (1 + lump * Math.sin(a * 3 + seed * 9 + len * 2) + lump * .6 * Math.sin(a * 5 + len * 5)); this.p.push(...v3.add(c, n, r)); this.n.push(...n); this.u.push(len, i / sides * rad[j] * 6.28, seed, mat); }
      if (j) for (let i = 0; i < sides; i++) { const a = k0 + (j - 1) * (sides + 1) + i, b = a + sides + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
    });
    if (cap) { const e = pts.length - 1, k = this.p.length / 3, d = v3.unit(v3.sub(pts[e], pts[e - 1])); this.p.push(...pts[e]); this.n.push(...d); this.u.push(len, 0, seed, mat); const q = k0 + e * (sides + 1); for (let i = 0; i < sides; i++) this.i.push(q + i, k, q + i + 1); }
  }
  mesh(G) { return G.mesh({ pos: [3, new Float32Array(this.p)], nor: [3, new Float32Array(this.n)], uv: [4, new Float32Array(this.u)] }, new Uint32Array(this.i)); }
}

const VS = BASE + `in vec3 pos, nor; in vec4 uv; uniform mat4 vp, model; out vec3 P, N; out vec4 M; void main(){ P = (model * vec4(pos, 1.)).xyz; N = mat3(model) * nor; M = uv; gl_Position = vp * vec4(P, 1.); }`;
const FS = BASE + SKY + SHADE + `uniform sampler2D tM, tS, tSn; uniform vec3 eye; in vec3 P, N; in vec4 M; out vec4 o;
void main(){
  vec3 V = normalize(eye - P), n = normalize(N); float mat = floor(M.w + .5), wet = 0., soft = 0., ao = 1.; vec3 c; float dist = length(eye - P);
  if (mat < 1.) { // 旧木板：灰、有裂、两头各两颗钉子
    vec4 a = texture(tM, vec2(M.x / 1.4 + M.z * 7.3, M.y / .46 + M.z * 3.1)), b = texture(tM, vec2(M.x / .5 + M.z * 2.3, M.y / .17 + M.z * 5.7)); vec4 g = texture(tG, P.xz * .9); c = mix(${hex('6f675b')}, ${hex('a39a8b')}, a.r * .65 + b.r * .35); c *= .84 + .34 * fract(M.z * 17.31); c = mix(c, c * ${hex('d6b48c')} * 1.5, fract(M.z * 5.7) * .4); c *= mix(1., .38, smoothstep(.27, .17, a.r) * .85); c = mix(c, ${hex('b9b3a4')}, smoothstep(.55, .8, g.r) * .35 * step(.5, n.y));
    if (n.y > .5) { vec2 q = vec2(abs(abs(M.x) - .5), abs(abs(M.y) - .036)); float r = length(q); c = mix(c, ${hex('3a332c')}, smoothstep(.0052, .0038, r)); c *= 1. - .30 * smoothstep(.02, .004, r); } n = normalize(n + vec3(0., 0., 0.) + (n.y > .5 ? vec3(b.r - .5, 0., a.r - .5) * .35 : vec3(0.))); ao = P.y < ${(DECK - .045).toFixed(3)} ? .5 : 1.;
  } else if (mat < 2.) { // 枯松：树干发灰开裂，吸了硅的根部是白的
    vec4 a = texture(tM, vec2(M.x / 1.1 + M.z, M.y / .5)), b = texture(tM, vec2(M.x / .3, M.y / .2 + M.z * 3.)); c = mix(${hex('6d6a63')}, ${hex('b2aea4')}, a.r * .7 + b.r * .4); c = mix(c, ${hex('a8794c')}, smoothstep(.60, .78, a.a) * .55); c *= mix(1., .35, smoothstep(.26, .15, a.r)); float w = smoothstep(.12, -.12, M.x - .42 - .5 * fract(M.z * 7.7) + (a.r - .5) * .6 + (a.a - .5) * .5); c = mix(c, ${hex('ded9cf')} * (.8 + .3 * b.r), w * step(0., M.z)); n = normalize(n + (vec3(b.r, a.r, b.g) - .5) * .5);
  } else if (mat < 3.) { vec4 a = texture(tM, vec2(M.x / .5 + M.z, M.y / .25)); vec4 b = texture(tM, vec2(M.x / 1.7 + M.z * 3., M.y / .09)), g = texture(tG, P.xz * 1.9); c = mix(${hex('6f675c')}, ${hex('bdb5a7')}, a.r * .55 + b.r * .55); c = mix(c, ${hex('8a7258')}, smoothstep(.5, .75, g.r) * .5); c *= mix(1., .42, smoothstep(.34, .20, b.r) * .8); n = normalize(n + (vec3(a.r, b.r, a.b) - .5) * .7); ao = .45 + .55 * smoothstep(-.5, .6, n.y);
  } else if (mat < 4.) { // 石头：流纹岩，灰里带一点粉，有流动过的细纹
    vec3 q = M.xyz, w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; vec4 s = texture(tS, q.yz * 2.3) * w.x + texture(tS, q.xz * 2.3) * w.y + texture(tS, q.xy * 2.3) * w.z, g = texture(tG, q.yz * 3.1) * w.x + texture(tG, q.xz * 3.1) * w.y + texture(tG, q.xy * 3.1) * w.z, h = texture(tG, q.yz * 11.) * w.x + texture(tG, q.xz * 11.) * w.y + texture(tG, q.xy * 11.) * w.z;
    float band = .5 + .5 * sin(dot(q, vec3(21., 74., 33.)) + g.r * 16.); c = mix(${hex('6f6962')}, ${hex('a3988c')}, g.r * .7 + h.a * .35); c = mix(c, ${hex('b59c90')}, band * .30); c = mix(c, ${hex('4a4541')}, smoothstep(.60, .78, h.r * .75 + g.a * .25) * .7); c *= .75 + .45 * h.r; n = normalize(n + (vec3(h.r, h.a, g.a) - .5) * .85); float wy = waterY(P.xz), low = P.y - wy; wet = smoothstep(.028, .004, low + (h.r - .5) * .02) * step(P.y, ${DECK.toFixed(2)}); c *= mix(1., .52, wet); wet *= .85 * step(0., low); ao = mix(.55, 1., sat(n.y * .5 + .75));
  } else if (mat < 5.) { c = ${hex('9aa3a8')}; wet = .9; } else if (mat < 6.) { c = ${hex('c8452b')} * (.8 + .3 * step(.5, fract(M.x * 40.))); wet = .3; } else { c = ${hex('e8e4da')}; }
  if (air.y > 0. && mat < 4.) { float g = texture(tG, P.xz * 1.7).r, k = smoothstep(.30, .75, normalize(N).y + (g - .5) * .9) * smoothstep(0., .5, air.y + (g - .5) * .6); if (mat < 1.) k *= .92 * smoothstep(.22, .46, texture(tG, P.xz * .43).a) * step(.5, N.y) * smoothstep(.0, .012, min(.068 - abs(M.y), 1.)); else if (mat > 2.5) k *= smoothstep(.055, .10, P.y - waterY(P.xz)); c = mix(c, vec3(.80, .845, .90), k); n = normalize(mix(n, normalize(N), k)); wet *= 1. - k; ao = mix(ao, 1., k); soft = .4 * k; } // 雪落在朝上的面上
  o = vec4(fog(lit(c, P, n, V, shadow(P, n), ao, wet, soft), dist), 1.);
}`;
const DEPTH = 'void main(){}';

/* ── 松林：先用画笔画四棵，再一片片立起来 ── */
function pines() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), r = rand(77);
  for (let t = 0; t < 4; t++) { const cx = 128 + t * 256, top = 14 + r() * 14, H = 500 - top, wide = 40 + r() * 20; g.strokeStyle = '#3b3227'; g.lineCap = 'round'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx, 512); g.lineTo(cx, top + 40); g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(cx, top + 60); g.lineTo(cx, top); g.stroke();
    for (let pass = 0; pass < 2; pass++) for (let y = top; y < top + H * .84; y += 3.1) { const k = (y - top) / H, len = wide * Math.min(1, Math.pow(k * 2.4 + .02, .8)) * (.55 + .55 * r()) * (k > .62 ? 1 - (k - .62) * 1.2 : 1); for (const s of [-1, 1]) { if (r() < .12) continue; const n = 4 + len / 4 | 0; for (let i = 0; i < n; i++) { const a = i / n, x = cx + s * len * a, yy = y + len * a * (.34 - .22 * a) + (r() - .5) * 3, lit = pass ? .55 + .45 * (s < 0 ? 1 : .35) * (.5 + .5 * a) * r() + .12 : .28 + .2 * r(); g.strokeStyle = `rgb(${lit * 88 | 0},${lit * 104 | 0},${lit * 54 | 0})`; g.lineWidth = 1.2 + r(); g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * (3 + 5 * r()), yy + (r() - .75) * 7); g.stroke(); } } } }
  return c;
}
const TREE_VS = BASE + `in vec2 pos; in vec4 i0; in vec4 i1; uniform mat4 vp; uniform vec3 eye; out vec2 T; out vec3 P; out float tint; void main(){ vec2 d = normalize(eye.xz - i0.xz); P = i0.xyz + vec3(d.y, 0., -d.x) * pos.x * i1.x * .5 + vec3(0., (pos.y * .5 + .5) * i0.w, 0.); T = vec2((i1.y + (pos.x * i1.w * .5 + .5) * .98 + .01) / 4., .5 - pos.y * .5); tint = i1.z; gl_Position = vp * vec4(P, 1.); }`;
const TREE_FS = BASE + SKY + `uniform sampler2D art; uniform vec3 eye; in vec2 T; in vec3 P; in float tint; out vec4 o; void main(){ vec4 a = texture(art, T); if (a.a < .42) discard; vec3 c = pow(a.rgb / a.a, vec3(2.2)) * mix(vec3(.92, .90, .70), vec3(1.55, 1.36, .90), tint); c = mix(c, vec3(.55, .60, .68), air.y * smoothstep(.16, .50, lum(a.rgb) * 1.5 + (texture(tG, T * vec2(9., 3.)).r - .5) * .5) * .50); o = vec4(fog(c * (SUNC * .42 + ${hex('a8c2e2')} * .5 * lamp()), length(eye - P) * 1.35), 1.); }`;

/* ── 草 ── */
const GRASS_VS = BASE + `in vec3 pos; in vec4 i0; in vec4 i1; uniform mat4 vp; out vec3 P, N; out vec2 T; void main(){ float c = cos(i1.x), s = sin(i1.x), y = pos.y; vec3 q = vec3(pos.x * c + pos.z * s, pos.y, -pos.x * s + pos.z * c) * vec3(i0.w, i0.w * i1.y, i0.w); float w = sin(time * 1.7 + i0.x * .9 + i0.z * .6) * .5 + sin(time * 3.1 + i0.x * 2.3) * .25; q.xz += vec2(.9, .25) * w * y * y * i0.w * .16; P = i0.xyz + q; T = vec2(y, i1.z); N = normalize(vec3(q.x * .6, 1.2, q.z * .6)); gl_Position = vp * vec4(P, 1.); }`;
const GRASS_FS = BASE + SKY + SHADE + `uniform vec3 eye; in vec3 P, N; in vec2 T; out vec4 o; void main(){ vec3 c = mix(mix(${hex('5d6a2f')}, ${hex('8a8d47')}, T.x), mix(${hex('9a8a55')}, ${hex('d3c08a')}, T.x), max(T.y, air.w * .85)); c = mix(c, vec3(.72, .76, .82), air.y * .42 * T.x); c *= .45 + .65 * T.x; o = vec4(fog(lit(c, P, normalize(N), normalize(eye - P), 1., .4 + .6 * T.x, 0., .8), length(eye - P)), 1.); }`;

export class Props {
  constructor(view) {
    const { G, gl } = view, I = m4.place([0, 0, 0]), r = rand(5); this.view = view; const bare = !!view.place.bare, prop = G.prog('prop', VS, FS), depth = G.prog('depth', VS, DEPTH); this.prop = prop; this.depth = depth; const add = (mesh, model = I, more = {}) => { const t = { shade: true, model, on: true, draw(U, dark) { if (!this.on) return; (dark ? depth : prop).use(U, { model: this.model }); mesh.draw(); }, ...more }; view.things.push(t); return t; }; this.add = add;
    // 木栈道
    const s = new Shape(), deck = (x, z, along, seed) => s.box([x, DECK - .019 + (r() - .5) * .005, z], along ? [.068, .019, .6 + r() * .012] : [.6 + r() * .012, .019, .068], 0, { yaw: (r() - .5) * .012, roll: along ? (r() - .5) * .02 : 0, seed, long: along ? 2 : 0 });
    const [A, B] = WALK; for (let x = A.x0 + .07; x < A.x1; x += .149) deck(x, (A.z0 + A.z1) / 2, true, r()); for (let z = A.z0 - .08; z > B.z0; z -= .149) deck((B.x0 + B.x1) / 2, z, false, r());
    for (const z of [A.z0 + .14, A.z1 - .14]) s.box([(A.x0 + A.x1) / 2, DECK - .095, z], [(A.x1 - A.x0) / 2, .055, .022], 0, { seed: r() }); for (const x of [B.x0 + .14, B.x1 - .14]) s.box([x, DECK - .095, (B.z0 + A.z0) / 2], [.022, .055, (A.z0 - B.z0) / 2], 0, { seed: r(), long: 2 });
    for (let x = A.x0 + .3; x < A.x1; x += 1.7) for (const z of [A.z0 + .19, A.z1 - .19]) s.box([x, DECK - .18, z], [.045, .16, .045], 0, { seed: r(), long: 1 }); for (const z of [-1.5, -.35, 2.55]) for (const x of [B.x0 + .19, B.x1 - .19]) s.box([x, DECK - .18, z], [.045, .16, .045], 0, { seed: r(), long: 1 });
    const rail = (a, b, n) => { for (let i = 0; i < n; i++) { const p = v3.mix(a, b, (i + .5) / n), h = [(b[0] - a[0]) / n / 2 - .006, .02, (b[2] - a[2]) / n / 2 - .006].map(v => Math.abs(v)), q = h[0] > h[2]; h[q ? 2 : 0] = .044; s.box(p, h, 0, { seed: r(), long: q ? 0 : 2 }); s.box([p[0], p[1] - .055, p[2]], [q ? .09 : .04, .036, q ? .04 : .09], 0, { seed: r() }); } }; rail([A.x0 + .05, DECK + .09, A.z1 - .06], [A.x1 - .05, DECK + .09, A.z1 - .06], 6); rail([B.x1 - .06, DECK + .09, B.z0 + .05], [B.x1 - .06, DECK + .09, A.z1 - .2], 3); rail([B.x0 + .05, DECK + .09, B.z0 + .06], [B.x1 - .14, DECK + .09, B.z0 + .06], 1);
    // 枯松
    const twig = (o, d, len, rad, mat, seed) => { const n = 6, p = [o], q = [rad]; let c = o; for (let i = 1; i <= n; i++) { d = v3.unit([d[0] + (r() - .5) * .35, d[1] + (r() - .5) * .3 - .03, d[2] + (r() - .5) * .35]); c = v3.add(c, d, len / n); p.push(c); q.push(rad * (1 - i / n * .85)); } s.tube(p, q, 5, mat, { seed }); return p; };
    for (const [x, z, h, w, tilt = 0, way = 0] of [[-2.7, -3.1, 8.2, .12], [-1.1, -4.4, 9.6, .14, .03, 1], [1.9, -5.2, 7.4, .1, .05, 4], [5.1, -3.9, 8.8, .13], [9.7, -2.4, 9.2, .14, .02, 2], [-7.6, -.9, 7.8, .12, .06, 3], [-8.4, 2.6, 9, .13], [11.2, 3.2, 8.4, .12, .04, 5], [2.6, 8.8, 9.5, .14], [-4.4, 9.4, 8.2, .12, .05, 2], [13.4, -6.6, 9.8, .15], [6.9, -8.4, 8.6, .12, .28, .4], [-10.4, -5.8, 10, .15], [-13.4, 1.4, 8.8, .13, .02, 1], [-5.2, -7.8, 9.4, .13], [15.6, 5.8, 9, .14], [8.2, 11.6, 8.6, .13, .05, 3]]) {
      if (bare && Math.hypot(x - 1, z - 1) < 8.4) continue; // 诺里斯那边是一大片光秃秃的白，枯树都离得远
      const y = land(x, z) - .08, p = [], q = [], n = 13, seed = r(); for (let i = 0; i <= n; i++) { const k = i / n; p.push([x + Math.cos(way) * tilt * h * k + .05 * Math.sin(k * 5 + seed * 9), y + h * k, z + Math.sin(way) * tilt * h * k + .05 * Math.sin(k * 4 + seed * 5)]); q.push(w * (i === 0 ? 1.45 : i === 1 ? 1.06 : 1 - k * .72)); } p[1] = v3.mix(p[0], p[1], .4); s.tube(p, q, 11, 1, { seed, lump: .05 });
      for (let i = 0, m = 9 + r() * 12; i < m; i++) { const k = .28 + .7 * r(), a = r() * 6.28, j = Math.min(n - 1, k * n | 0), o = v3.mix(p[j], p[j + 1], k * n - j); twig(o, [Math.cos(a), -.05 - .3 * r(), Math.sin(a)], (.3 + 1.1 * r()) * (1.1 - k * .6), .016, 1, -.2 - r()); }
    }
    // 落在地上、晒得发白的枝条
    for (const [x, z, a, len, rad] of [[1.2, -1.75, .3, 1.9, .034], [-1.6, -1.9, 2.5, 1.3, .026], [4.4, -1.9, -.4, 2.3, .042], [8.9, .2, 1.2, 1.5, .03], [9.6, 4.6, 2.2, 1.8, .036], [-6.9, 1.6, .9, 1.6, .034], [2.9, 4.9, .15, 2.1, .04], [-2.2, 5.2, -.3, 1.6, .03], [-.4, -3.4, .8, 2.4, .05], [6, -2.6, 2, 1.2, .022], [5.6, 5.5, .6, 1.3, .026], [3.2, -1.35, 1.9, .7, .014], [-.3, -1.3, .4, .55, .011]]) {
      if (bare && len > 1.7) continue;
      const p = [], q = [], n = 9, seed = r(); let c = [x, 0, z], d = a; for (let i = 0; i <= n; i++) { const w = rad * (1 - i / n * .8); p.push([c[0], land(c[0], c[2]) + w * .72, c[2]]); q.push(w); d += (r() - .5) * .5; c = [c[0] + Math.cos(d) * len / n, 0, c[2] + Math.sin(d) * len / n]; } s.tube(p, q, 7, 2, { seed, lump: .08 }); for (let i = 0; i < 3 + len; i++) { const j = 2 + r() * (n - 3) | 0, b = a + (r() < .5 ? 1 : -1) * (.5 + r() * .7), m = len * (.12 + .22 * r()), k = [], w = []; for (let t = 0; t <= 4; t++) { const X = p[j][0] + Math.cos(b) * m * t / 4, Z = p[j][2] + Math.sin(b) * m * t / 4; k.push([X, land(X, Z) + q[j] * (.8 + (r() - .3) * 1.2), Z]); w.push(q[j] * .5 * (1 - t / 5)); } s.tube(k, w, 5, 2, { seed: r() }); }
    }
    add(s.mesh(G)); this.stones(add); this.rod(add);
    // 松林
    const art = { t: gl.createTexture() }; G.own(() => gl.deleteTexture(art.t)); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, art.t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pines()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const T0 = [], T1 = []; for (let i = 0; i < 6000 && T0.length < 1500 * 4; i++) { const a = r() * 6.2832, d = (bare ? 46 : 30) + (bare ? 72 : 85) * Math.pow(r(), .8), x = Math.cos(a) * d + 1, z = Math.sin(a) * d, n = fbm(x * .035 + 5, z * .035) + fbm(x * .11, z * .11 + 3) * .5 + smooth(34, 62, d) * .62 - .16; if (n < r() * .3) continue; const h = 7 + 9 * r() + 4 * smooth(40, 80, d); T0.push(x, land(x, z) - .3, z, h); T1.push(h * .5, r() * 4 | 0, r(), r() < .5 ? -1 : 1); }
    const tree = G.prog('tree', TREE_VS, TREE_FS), tm = G.mesh({ pos: [2, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])], i0: [4, new Float32Array(T0), 1], i1: [4, new Float32Array(T1), 1] }), tn = T0.length / 4; view.things.push({ late: true, draw(U) { tree.use(U, { art }); tm.draw(tn); } });
    // 草：一丛十六根
    const gp = [], gi = []; for (let b = 0; b < 16; b++) { const a = r() * 6.28, d = .32 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d, h = .5 + .55 * r(), w = .016 + .010 * r(), f = r() * 6.28, bx = Math.cos(a) * (.12 + .3 * r()), bz = Math.sin(a) * (.12 + .3 * r()), k = gp.length / 3; for (let t = 0; t < 4; t++) { const y = t / 3, ww = w * (1 - y * .92), px = x + bx * y * y, pz = z + bz * y * y; gp.push(px - Math.cos(f) * ww, h * y, pz - Math.sin(f) * ww, px + Math.cos(f) * ww, h * y, pz + Math.sin(f) * ww); if (t) gi.push(k + t * 2 - 2, k + t * 2 - 1, k + t * 2, k + t * 2, k + t * 2 - 1, k + t * 2 + 1); } }
    const g0 = [], g1 = []; for (let i = 0; i < 60000 && g0.length < 3600 * 4; i++) { const a = r() * 6.2832, d = 2 + 26 * Math.pow(r(), .75), x = 1 + Math.cos(a) * d * 1.25, z = 1.3 + Math.sin(a) * d, m = meadow(x, z); if (m < .12 + r() * .55 || z > 2.7 && z < 4.2 && x > -6.5 && x < 8.1) continue; const k = .16 + .22 * r() + .10 * smooth(6, 16, d); g0.push(x, land(x, z) - .01, z, k); g1.push(r() * 6.28, .8 + .7 * r(), smooth(.25, .75, fbm(x * .4, z * .4 + 6) + .5 + (r() - .5) * .5), 0); }
    const grass = G.prog('grass', GRASS_VS, GRASS_FS), gm = G.mesh({ pos: [3, new Float32Array(gp)], i0: [4, new Float32Array(g0), 1], i1: [4, new Float32Array(g1), 1] }, new Uint16Array(gi)), gn = g0.length / 4; view.things.push({ late: true, draw(U) { grass.use(U); gm.draw(gn); } }); this.count = { trees: tn, grass: gn };
  }

  // 三块石头，原来就躺在木栈道和水沟之间的碎石地上
  stones(add) {
    const { G } = this.view; this.rocks = [[ROCKS[0], 11, .62, 2.36], [ROCKS[1], 23, .16, 2.44], [ROCKS[2], 41, .40, 2.58]].map(([R, seed, x, z]) => {
      const r = rand(seed * 991), V = [], F = [], mid = new Map(), t = 1.618; for (const p of [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]) V.push(v3.unit(p)); let T = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      const half = (a, b) => { const k = a < b ? a * 9999 + b : b * 9999 + a; if (!mid.has(k)) { mid.set(k, V.length); V.push(v3.unit(v3.add(V[a], V[b]))); } return mid.get(k); }; for (let i = 0; i < 4; i++) T = T.flatMap(([a, b, c]) => { const x = half(a, b), y = half(b, c), z = half(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; });
      const cut = Array.from({ length: 13 }, () => [v3.unit([r() - .5, (r() - .5) * .9, r() - .5]), .70 + .22 * r()]), sx = .92 + .16 * r(), sz = .92 + .16 * r(), low = p => { let q = p; for (const [n, d] of cut) { const k = v3.dot(q, n) - d; if (k > 0) q = v3.add(q, n, -k * .88); } const w = 1 + .16 * fbm(p[0] * 1.7 + seed, p[1] * 1.7 + p[2] * 1.3) + .05 * fbm(p[0] * 5 + p[1] * 3, p[2] * 5 + seed); return [q[0] * R * w * sx, q[1] * R * w * .78, q[2] * R * w * sz]; };
      const P = V.map(low), N = V.map(() => [0, 0, 0]); for (const [a, b, c] of T) { const n = v3.cross(v3.sub(P[b], P[a]), v3.sub(P[c], P[a])); for (const k of [a, b, c]) N[k] = v3.add(N[k], n); } const bot = Math.min(...P.map(p => p[1])), s = new Shape(); P.forEach((p, i) => { s.p.push(p[0], p[1] - bot, p[2]); s.n.push(...v3.unit(N[i])); s.u.push(...p, 3); }); s.i = T.flat(); const home = [x, land(x, z) - .008, z], o = { r: R, tall: Math.max(...P.map(p => p[1])) - bot, home, at: [...home], yaw: r() * 6.28, wet: false, part: null }; o.part = add(s.mesh(G), m4.place(home, o.yaw)); return o;
    });
  }
  move(k, at, yaw = this.rocks[k].yaw) { this.view.stale = true; const o = this.rocks[k]; o.at = at; o.yaw = yaw; o.part.model = m4.place(at, yaw); }

  // 长柄温度计：尖头在原点，柄顺着 +x
  rod(add) { const s = new Shape(), L = 2.5; s.tube([[0, 0, 0], [.012, 0, 0], [.09, 0, 0]], [.0006, .0022, .0022], 8, 4); s.tube([[.09, 0, 0], [L, 0, 0]], [.0045, .0055], 10, 4); s.tube([[.09, 0, 0], [.125, 0, 0]], [.0066, .0066], 10, 6); s.tube([[L - .30, 0, 0], [L, 0, 0]], [.0125, .0125], 12, 5); this.stick = add(s.mesh(this.view.G), m4.place([0, -9, 0]), { on: false, shade: 2 }); }
  // 尖头插在 tip，柄搭在 hand 那边
  hold(tip, hand) { const x = v3.unit(v3.sub(hand, tip)), z = v3.unit(v3.cross(x, [0, 1, 0])), y = v3.cross(z, x); this.stick.on = true; this.stick.model = new Float32Array([...x, 0, ...y, 0, ...z, 0, ...tip, 1]); }
}
export { rand, clamp };

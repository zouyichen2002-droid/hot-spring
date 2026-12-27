// 石灰华台阶：水从坡顶冒出来，一级一级往下流。水里带着石头的料，气一跑，石头就留下来；流得急、走得薄的地方长得最快。
// 长度都是米，时间按天算。水是按真的浅水算的，别的都顺着水一格一格传。
import { fbm, smooth, clamp, base, HU, CELL, EW, EH, OX, OZ, X0, Z0, LX, LZ } from './land.js';
import { START } from './start.js';

export const W = 128, H = 56, N = W * H, DX = CELL;
const FA = () => new Float32Array(N), rnd = (a, b, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
const span = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

/* ── 坡和老台阶 ── */
// 整面坡的大样子：左边一直是老台阶，右边到桥跟前就落下去了。着色器里用的是同一份（HILL）
const CREST = .60, FOOT = -.03, TOP = .30, DEEP = 1.92, high = x => CREST - .56 * smooth(4.3, 6.7, x);
export const hill = (x, z) => { const c = high(x); return c + (FOOT - c) * clamp((z - TOP) / DEEP); };
export const HILL = `float c = ${CREST.toFixed(3)} - .56 * smoothstep(4.3, 6.7, p.x); return mix(c, ${FOOT.toFixed(3)}, clamp((p.y - ${TOP.toFixed(3)}) / ${DEEP.toFixed(3)}, 0., 1.));`;
const gutter = x => -.034 - .010 * Math.max(x, -2); // 坡脚的水沟，往右流
// 坡面有往外鼓的、有往里收的，有陡的、有缓的，拿来切成一级一级
const lean = (x, z) => { const c = high(x) + .02 * fbm(x * .7 + 3, 2.5), a = TOP + .06 + .26 * fbm(x * .62 + 11, 1.3), d = DEEP - .12 + .50 * fbm(x * .9 + 5, 7.7), t = (z - a) / d; return c - (c - FOOT) * (t < 0 ? t * .10 : t) + .085 * fbm(x * .95 + 2, z * 1.25 + 6) * smooth(.1, .5, z) + .012 * fbm(x * 2.9 + 7, z * 2.9 + 1) + .085 * (smooth(.55, .10, x) * smooth(-.7, -.1, x) + smooth(5.25, 5.72, x) * smooth(6.5, 5.95, x)) * smooth(2.3, 1.7, z); };
const LV = [.028, .082, .146, .236, .290, .378, .446, .528, .582]; // 一级一级的水面有多高
const wide = n => .36 + .60 * rnd(n, 3);                           // 一段弧有多宽
function lobe(n, x) { const w = wide(n), u = x / w + rnd(n, 9) * 7 + .55 * fbm(x * 1.3 + n * 3.1, n * 5.7), m = Math.floor(u), t = u - m; return { m, k: (1 - Math.pow(Math.abs(2 * t - 1), 2.6)) * (.45 + .85 * rnd(n, m, 1)), t, w }; }
// 老台阶：一圈圈池子，唇口是一段段往外鼓的弧。lev 是这一池的水面，low 是池底
export function terr(x, z) {
  const Y = lean(x, z), far = smooth(-6.6, -5.4, x) * smooth(6.9, 6.2, x) * smooth(-.96, -.25, z + .25 * fbm(x * 2.1, 3.3)), g = .30; let n = -1, me = null;
  for (let i = 0; i < LV.length; i++) { const l = lobe(i, x), v = Y + (l.k - .45) * .036 - LV[i]; if (v >= 0) { n = i; me = { ...l, v }; } }
  const flat = Math.min(Y, gutter(x) + (z > 2.42 ? .42 * (z - 2.42) : 0) + .004 * fbm(x * 5, z * 5)), bank = gutter(x) + .078 + .012 * fbm(x * 1.3, z * 1.3 + 4), ground = z > 2.2 ? Math.min(Math.max(flat, gutter(x) + .42 * (z - 2.42)), bank) : flat;
  if (!me) { const wall = (LV[0] - gutter(x)) * Math.pow(1 - clamp((LV[0] - Y) / g / .07), 1.5) * (z < 2.4 ? 1 : 0), y = Math.max(ground, gutter(x) + wall); return { lev: y, low: y }; }
  if (far <= 0) { const s = hill(x, z) + .02 * fbm(x * 1.4, z * 1.4); return { lev: s, low: s }; } const last = n + 1 >= LV.length, up = last ? null : lobe(n + 1, x), vu = up ? LV[n + 1] - (Y + (up.k - .45) * .036) : 9, a = me.v / g, b = Math.max(0, vu) / g, one = m => rnd(n, m, 7) < .42, L = one(me.m) && me.t > .5 || one(me.m - 1) && me.t <= .5; // one：和隔壁连成一池，中间没有坝
  const same = (m, q) => (rnd(q, m, 4) - .5) * .020, kin = m => { while (one(m - 1)) m--; return m; }, lev = LV[n] + same(kin(me.m), n), dam = L ? 9 : Math.min(me.t, 1 - me.t) * me.w + (last ? Math.max(0, .36 - z) * 1.6 : 0), e = Math.min(a, dam * 1.2 + .015), top = up ? LV[n + 1] + same(up.m, n + 1) : lev;
  const rim = .003 * (fbm(x * 9 + n * 5, z * 9) + .4), deep = .016 + .052 * rnd(n, kin(me.m), 6), bowl = deep * smooth(.02, .17, e) * smooth(.0, .09, b) * (last ? smooth(.06, .30, z) : 1), wall = Math.max(0, top - lev) * Math.pow(1 - clamp(b / .06), 1.6), y = lev + rim * smooth(.09, .02, e) - bowl + wall, s = hill(x, z) + .02 * fbm(x * 1.4, z * 1.4);
  return { lev: far < 1 ? lev + (s - lev) * (1 - far) : lev, low: far < 1 ? y + (s - y) * (1 - far) : y };
}
// 坡顶后面是一片平的老石灰华，慢慢往上抬
export const top = (x, z) => terr(x, z).low + .06 * smooth(.10, -.9, z) + .03 * smooth(.16, -.4, z) * (fbm(x * 1.1, z * 1.1) + .5) + .012 * smooth(.22, .0, z);

const RULES = { Q: 1.6e-4, cf: .02, nu: 4e-7, dt: .06, source: 73, air: 14, airWinter: -8, cool: 2.1e-5, coolWinter: 2.7e-5, gas: 5e-5, cap: 1.5e-4, rate: 2.4e-3, v0: .08, smooth: .02, mix: 1e-3, flows: 10, hold: 20, wide: 1, move: 5, bulk: 0 };

export class Terrace {
  constructor(rules) {
    const r = this.r = Object.assign({}, RULES, rules);
    Object.assign(this, { W, H, z: FA(), h: FA(), fx: FA(), fy: FA(), ax: FA(), ay: FA(), o: FA(), fill: FA(), was: FA(), z0: FA(), edge: FA(), grew: FA(), dug: FA(), live: FA(), c: FA(), s: FA(), R: FA(), // z 石面，h 水深，fill 漫出来以前能装到多高，grew 一共长了多少，c 水里还剩的气，s 还剩的石头料，R 长得多快
      T: FA(), D: FA(), q: FA(), vx: FA(), vy: FA(), B: FA(), U: FA(), S: FA(), M: FA(), F: FA(), G: FA(), Z: FA(), C: FA(), bed: FA(), rock: new Uint8Array(N), lo: new Int16Array(H), hi: new Int16Array(H), nx: new Int32Array(N), hd: new Int32Array(6000) }); // B 绿的，U 橙的，S 白丝，M 池面上的薄冰，Z 干了多久
    Object.assign(this, { flow: 1, winter: 0, cover: null, stone: null, level: 0, day: 0, source: r.source, seed: 7, vent: { x: 2.1, z: .31 }, next: null, u: 0, age: 0, last: 100, rk: [] });
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const x = (i + .5) * DX, z = (j + .5) * DX; this.z[k] = this.z0[k] = top(x, z); this.edge[k] = smooth(.10, .45, x) * smooth(5.92, 5.55, x) * smooth(.10, .26, z) * smooth(2.24, 2.02, z); this.T[k] = r.air + 2; }
    this.exit = new Uint8Array(H); for (let j = 0; j < H; j++) { const z = (j + .5) * DX; this.exit[j] = z > 2.16 && z < 2.56 ? 1 : 0; }
  }
  mild(a, b) { const w = this.winter; return !w ? a : w >= 1 ? b : a + (b - a) * w; }
  random() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  // 泉眼占的格子。换地方的那几天，两个眼一起冒，一个越来越小，一个越来越大
  well() { const l = [], V = this.next ? [[this.vent, 1 - this.u], [this.next, this.u]] : [[this.vent, 1]]; this.isS ||= FA(); this.isS.fill(0); for (const [v, w] of V) { const a = []; for (let j = Math.max(0, v.z / DX - 3 | 0); j < Math.min(H, v.z / DX + 3); j++) for (let i = Math.max(0, v.x / DX - 3 | 0); i < Math.min(W, v.x / DX + 3); i++) if (Math.hypot((i + .5) * DX - v.x, (j + .5) * DX - v.z) < .075) a.push(j * W + i); for (const k of a) { this.isS[k] += w / a.length; l.push(k); } } this.ks = l; }
  // 泉眼那儿是个洞。冒得越旺洞越深，堵上的时候自己填平
  pit(cut = true) { const { z, dug } = this, V = this.next ? [[this.vent, 1 - this.u], [this.next, this.u]] : [[this.vent, 1]]; for (let k = 0; k < N; k++) { const x = (k % W + .5) * DX, y = ((k / W | 0) + .5) * DX; let d = 0; for (const [v, w] of V) d += .085 * w * Math.exp(-((x - v.x) ** 2 + (y - v.z) ** 2) / .0075); if (d < 1e-4) d = 0; if (cut) z[k] -= d - dug[k]; dug[k] = d; } }
  // 从老台阶开始自己长（start.mjs 用）。平时都是接着存好的石面往下走
  begin() {
    this.well(); this.pit(); this.flood(); for (let k = 0; k < N; k++) { const z = ((k / W | 0) + .5) * DX, x = (k % W + .5) * DX; this.h[k] = Math.max(0, this.fill[k] - this.z[k], z > 2.05 && z < 2.6 ? gutter(x) + .008 - this.z[k] : 0); } this.run(800); this.heat(24); this.drain(1); this.run(140); this.heat(8); this.show();
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const n = fbm(i * .045 + 3, j * .06 + 8) + .5; this.Z[k] = this.live[k] > .05 ? 0 : clamp(.55 + .8 * (n - .35)); } for (let n = 0; n < 30; n++) this.life(1); this.grew.fill(0);
  }
  settle(days = 0) { if (!days) return this.open(); for (let n = 0; n < days; n++) this.step(1); this.day = 0; this.grew.fill(0); this.run(140); this.heat(8); this.show(); return this; }
  // 第一次来看到的样子：石面是事先长好存下来的（start.js），水和住户现场放
  open() { this.unpack(START); const { Z, live } = this; for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) Z[k] = live[k] > .04 ? 0 : clamp(.50 + .9 * fbm(i * .045 + 3, j * .06 + 8)); for (const f of [this.B, this.U, this.S, this.M]) f.fill(0); for (let n = 0; n < 45; n++) this.life(1); this.day = 0; this.grew.fill(0); this.show(); return this; }
  // 存档要多存的：石面有多高（两个字节一格，二十分之一毫米一档），水温、水里还剩多少气和石头料（要跑几百遍才稳，存下来省事），还有泉眼的来历
  pack() { const a = new Uint8Array(N * 5), one = (f, o, m) => { for (let k = 0; k < N; k++) a[o * N + k] = Math.round(clamp(f[k] / m) * 255); }; for (let k = 0; k < N; k++) { const v = clamp(Math.round((this.z[k] - this.z0[k]) * 2e4) + 32768, 0, 65535); a[k] = v >> 8; a[N + k] = v & 255; } one(this.T, 2, 102); one(this.c, 3, 1); one(this.s, 4, 1); let t = ''; for (let i = 0; i < a.length; i += 8192) t += String.fromCharCode(...a.subarray(i, i + 8192)); const { vent: v, next: n, u, age, last } = this; return { z: btoa(t), v: [v.x, v.z, n ? n.x : -1, n ? n.z : -1, u, age, last].map(q => +q.toFixed(3)) }; }
  unpack(d) {
    const t = atob(d.z || ''); if (t.length !== N * 5 || !d.v?.every(isFinite)) return false; for (let k = 0; k < N; k++) { this.z[k] = this.z0[k] + (t.charCodeAt(k) * 256 + t.charCodeAt(N + k) - 32768) / 2e4; this.T[k] = t.charCodeAt(2 * N + k) * .4; this.c[k] = t.charCodeAt(3 * N + k) / 255; this.s[k] = t.charCodeAt(4 * N + k) / 255; } const [x, z, a, b, u, age, last] = d.v; Object.assign(this, { vent: { x, z }, next: a > 0 ? { x: a, z: b } : null, u, age, last }); this.well(); this.pit(false); this.lay(); this.refill(); return true; }
  // 只知道石面，把水放回去：有水的池子先装满，再让它流一阵
  refill() { const { h, z, fill, fx, fy, ax, ay } = this; for (const f of [fx, fy, ax, ay]) f.fill(0); this.flood(); for (let k = 0; k < N; k++) { const y = ((k / W | 0) + .5) * DX, x = (k % W + .5) * DX; h[k] = this.rock[k] ? 0 : Math.max(0, fill[k] - z[k], y > 2.05 && y < 2.6 ? gutter(x) + .008 - z[k] : 0); } this.live.fill(0); this.run(700); this.heat(24); for (let k = 0; k < N; k++) if (this.live[k] < .04) h[k] = 0; this.run(120); this.heat(8); this.show(); }

  get eyes() { const v = this.vent, n = this.next; return new Float32Array([v.x, v.z, 1 - this.u, 0, n ? n.x : 0, n ? n.z : 0, n ? this.u : 0, 0]); } // 泉眼在哪、冒得多旺

  /* ── 水 ── */
  // 每个坑漫出来以前能装到多高：从出口往回漫，先漫低的。按半毫米一档排队
  flood() {
    const { z, fill, nx, hd, rock, exit } = this, Q = 5e3, LOW = -.2; hd.fill(-1); fill.fill(-9); let top = 0; const push = (k, v) => { fill[k] = v; const b = clamp((v - LOW) * Q | 0, 0, 5999); nx[k] = hd[b]; hd[b] = k; return b; };
    for (let j = 0; j < H; j++) if (exit[j]) push(j * W + W - 1, z[j * W + W - 1]);
    for (let b = 0; b < 6000; b++) while (hd[b] >= 0) { const k = hd[b]; hd[b] = nx[k]; const v = fill[k], i = k % W; let n; if (i && fill[n = k - 1] < -8) { const a = rock[n] ? z[n] + .3 : z[n], c = push(n, a > v ? a : v); if (c < b) b = c; } if (i < W - 1 && fill[n = k + 1] < -8) push(n, Math.max(v, rock[n] ? z[n] + .3 : z[n])); if (k >= W && fill[n = k - W] < -8) push(n, Math.max(v, rock[n] ? z[n] + .3 : z[n])); if (k < N - W && fill[n = k + W] < -8) push(n, Math.max(v, rock[n] ? z[n] + .3 : z[n])); }
  }
  // 圈出有水的那几段，别处不用算
  reach() { const { h, lo, hi } = this; for (let j = 0; j < H; j++) { let a = W, b = -1; const e = j * W; for (let i = 0; i < W; i++) if (h[e + i] > 1e-6) { a = i; break; } if (a < W) for (let i = W - 1; i >= a; i--) if (h[e + i] > 1e-6) { b = i; break; } lo[j] = a; hi[j] = b; } let pa = W, pb = -1; for (let j = 0; j < H; j++) { const a = Math.min(lo[j], pa, j < H - 1 ? lo[j + 1] : W), b = Math.max(hi[j], pb, j < H - 1 ? hi[j + 1] : -1); pa = lo[j]; pb = hi[j]; lo[j] = Math.max(0, a - 2); hi[j] = Math.min(W - 1, b + 2); } }
  water(n) { this.run(n); this.heat(1); this.show(); }
  run(n) {
    const { z, h, fx, fy, ax, ay, o, r, isS, ks, rk, exit, lo, hi } = this, dt = r.dt, g = 9.81 * dt / DX, m = dt / DX, src = this.flow * r.Q * dt / (DX * DX), nu = 3 * r.nu * dt, cf = r.cf, cd = cf * dt; for (const k of rk) z[k] += 1; // 石头那儿当成一堵墙
    while (n-- > 0) {
      if (!(n & 3)) this.reach(); for (const k of ks) h[k] += src * isS[k];
      for (let j = 0; j < H; j++) { const e = j * W, a = e + lo[j], b = e + hi[j], c = e + W - 1;
        for (let k = a, t = b < c ? b : c - 1; k <= t; k++) { const h0 = h[k], h1 = h[k + 1]; if (h0 + h1 <= 1e-5) { fx[k] = 0; continue; } const z0 = z[k], z1 = z[k + 1], e0 = z0 + h0, e1 = z1 + h1, hf = Math.max(e0, e1) - Math.max(z0, z1); if (hf <= 1e-5) { fx[k] = 0; continue; } const f = hf > .008 ? fx[k] * .98 : fx[k], q = hf * hf; fx[k] = (f - g * Math.min(hf, .02) * (e1 - e0)) * q / (q + cd * Math.abs(f) + nu); }
        if (b === c) fx[c] = exit[j] && h[c] > 1e-5 ? h[c] * Math.min(.4, Math.sqrt(9.81 * h[c] * .05 / cf)) : 0;
        if (j < H - 1) for (let k = a; k <= b; k++) { const h0 = h[k], h1 = h[k + W]; if (h0 + h1 <= 1e-5) { fy[k] = 0; continue; } const z0 = z[k], z1 = z[k + W], e0 = z0 + h0, e1 = z1 + h1, hf = Math.max(e0, e1) - Math.max(z0, z1); if (hf <= 1e-5) { fy[k] = 0; continue; } const f = hf > .008 ? fy[k] * .98 : fy[k], q = hf * hf; fy[k] = (f - g * Math.min(hf, .02) * (e1 - e0)) * q / (q + cd * Math.abs(f) + nu); } }
      for (let j = 0; j < H; j++) { const e = j * W; for (let k = e + lo[j], b = e + hi[j]; k <= b; k++) { const c = h[k]; if (c <= 0) { o[k] = 0; continue; } let u = 0, f = fx[k]; if (f > 0) u = f; if (k > e && (f = fx[k - 1]) < 0) u -= f; if ((f = fy[k]) > 0) u += f; if (j && (f = fy[k - W]) < 0) u -= f; u *= m; o[k] = u > c ? c / u : 1; } } // 流走的不能比有的多
      for (let j = 0; j < H; j++) { const e = j * W, c = e + W - 1; for (let k = e + lo[j], b = e + hi[j]; k <= b; k++) { let f = fx[k]; if (f > 1e-9 || f < -1e-9) { f *= f > 0 ? o[k] : k < c ? o[k + 1] : 0; fx[k] = f; h[k] -= f * m; if (k < c) h[k + 1] += f * m; } else fx[k] = f = 0; let a = ax[k] * .92 + .08 * f; ax[k] = a > 1e-9 || a < -1e-9 ? a : 0; f = fy[k]; if (f > 1e-9 || f < -1e-9) { f *= f > 0 ? o[k] : o[k + W]; fy[k] = f; h[k] -= f * m; h[k + W] += f * m; } else fy[k] = f = 0; a = ay[k] * .92 + .08 * f; ay[k] = a > 1e-9 || a < -1e-9 ? a : 0; } // 太小的数算起来特别慢，直接当成零
        }
    }
    for (const k of rk) z[k] -= 1; for (let k = 0; k < N; k++) if (h[k] < 0) h[k] = 0;
  }
  // 水温、还剩多少气、还剩多少石头料，顺着水一格一格传。一个池子里的水会自己搅匀
  heat(n) {
    const { ax, ay, h, T, c, s, q, R, r, isS, live, rock } = this, A = DX * DX, Q = r.Q * this.flow, air = this.mild(r.air, r.airWinter), cool = this.mild(r.cool, r.coolWinter);
    for (let m = 0; m < n; m++) { const di = m & 1 ? -1 : 1, dj = m & 2 ? -1 : 1;
      for (let jj = 0; jj < H; jj++) for (let ii = 0, j = dj > 0 ? jj : H - 1 - jj; ii < W; ii++) { const i = di > 0 ? ii : W - 1 - ii, k = j * W + i, hk = h[k];
        if (hk < 3e-5) { if (T[k] !== air + 2) { let a = 0, b = 0; if (i) { a += T[k - 1]; b++; } if (i < W - 1) { a += T[k + 1]; b++; } if (j) { a += T[k - W]; b++; } if (j < H - 1) { a += T[k + W]; b++; } T[k] = a / b * .72 + (air + 2) * .28; } q[k] = R[k] = 0; c[k] = 0; s[k] = 0; live[k] = live[k] > .02 ? live[k] * .5 : 0; continue; }
        const sq = Q * isS[k], th = hk < .05 ? hk : .05; let f, qi = sq, t = sq * r.source, cc = sq, ss = sq, lv = sq > 0 ? 1 : 0; const X = (n, f) => { qi += f; t += f * T[n]; cc += f * c[n]; ss += f * s[n]; if (f > 2e-8 && live[n] > lv) lv = live[n]; };
        if (i) { f = ax[k - 1] * DX; if (f < 0) f = 0; if (hk > .003 && h[k - 1] > .003) f += r.mix * Math.min(th, h[k - 1]); if (f > 0) X(k - 1, f); } if (i < W - 1) { f = -ax[k] * DX; if (f < 0) f = 0; if (hk > .003 && h[k + 1] > .003) f += r.mix * Math.min(th, h[k + 1]); if (f > 0) X(k + 1, f); }
        if (j) { f = ay[k - W] * DX; if (f < 0) f = 0; if (hk > .003 && h[k - W] > .003) f += r.mix * Math.min(th, h[k - W]); if (f > 0) X(k - W, f); } if (j < H - 1) { f = -ay[k] * DX; if (f < 0) f = 0; if (hk > .003 && h[k + W] > .003) f += r.mix * Math.min(th, h[k + W]); if (f > 0) X(k + W, f); }
        const gx = (ax[k] + (i ? ax[k - 1] : 0)) / 2, gz = (ay[k] + (j ? ay[k - W] : 0)) / 2, Q2 = Math.sqrt(gx * gx + gz * gz), v = Q2 / Math.max(hk, 3e-4), fv = v / (v + r.v0); q[k] = Q2; live[k] = lv * .985;
        const kc = cool * A * (.3 + .7 * clamp((T[k] - 18) / 45)); T[k] = (t + kc * air + 1e-9 * air) / (qi + kc + 1e-9); c[k] = cc / (qi + r.gas * A * (.35 + 1.65 * fv) + 1e-10); const w = (.35 + .65 * (1 - c[k])) * (.20 + .80 * fv); s[k] = ss / (qi + r.cap * A * w + 1e-10); R[k] = rock[k] ? 0 : w * s[k]; } }
  }
  // 没有水来的池子，几天就漏干
  drain(dt) { const { h, live, fill, z } = this; for (let k = 0; k < N; k++) if (h[k] > 0) { if (live[k] < .04) h[k] = Math.max(0, h[k] - .015 * dt - h[k] * Math.min(1, dt * .25)); else { const d = fill[k] - z[k] - h[k]; if (d > .0015) h[k] += d * Math.min(1, dt * 2); } } }

  /* ── 石头 ── */
  lay() { const { rock } = this, all = [].concat(this.stone || []); this.rk = []; for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { rock[k] = 0; for (const s of all) { const a = (i + .5) / W - s.x, b = ((j + .5) / H - s.y) * H / W; if (a * a + b * b < s.r * s.r) rock[k] = 1; } if (rock[k]) { this.h[k] = 0; this.rk.push(k); } } }
  put(stone) { this.stone = stone; this.lay(); this.flood(); }
  grow(dt) {
    const { z, h, R, r, o, isS, fill, was, edge, grew, B, U, S, dug } = this; was.set(fill); o.fill(0);
    for (let j = 1, k = W; j < H - 1; j++) for (let i = 0; i < W; i++, k++) { if (!R[k] || !edge[k]) continue; const a = i ? z[k - 1] : z[k], b = i < W - 1 ? z[k + 1] : z[k], u = z[k - W], d = z[k + W], gx = (b - a) / (2 * DX), gz = (d - u) / (2 * DX), G = gx * gx + gz * gz, bio = .4 + .6 * Math.max(B[k], U[k], S[k]), g = r.rate * R[k] * bio * Math.sqrt(1 + (G < 4 ? G : 4)) * dt * edge[k] * (1 - .9 * Math.min(1, dug[k] / .03)), lap = (a + b + u + d) / 4 - z[k]; o[k] = g + r.smooth * lap * Math.min(1, g / 1e-3); }
    for (let k = 0; k < N; k++) if (o[k]) { z[k] += o[k]; grew[k] += o[k]; }
    this.sink(dt); this.flood(); for (let k = 0; k < N; k++) if (h[k] > 0 && was[k] - z[k] > .0005) h[k] = Math.max(0, h[k] + fill[k] - was[k] - o[k]); // 唇口高了，池面跟着高
  }
  // 整座台阶平均抬高的那部分扣掉（当作木栈道跟着抬高了），只留下台阶自己的变化
  sink(dt) {
    const { z, z0, edge, o } = this, a = this.e1 ||= new Float32Array(16 * 7), b = this.e2 ||= new Float32Array(16 * 7), n = this.e3 ||= new Float32Array(16 * 7); a.fill(0); n.fill(0); for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const q = (j >> 3) * 16 + (i >> 3); a[q] += (z[k] - z0[k]) * edge[k]; n[q] += edge[k]; } for (let q = 0; q < 112; q++) a[q] /= Math.max(8, n[q]);
    for (let p = 0; p < this.r.wide; p++) { for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) b[j * 16 + i] = (a[j * 16 + Math.max(0, i - 1)] + 2 * a[j * 16 + i] + a[j * 16 + Math.min(15, i + 1)]) / 4; for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) a[j * 16 + i] = (b[Math.max(0, j - 1) * 16 + i] + 2 * b[j * 16 + i] + b[Math.min(6, j + 1) * 16 + i]) / 4; }
    const w = 1 - Math.exp(-dt / this.r.hold); for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { if (!edge[k]) continue; const u = clamp((i - 3.5) / 8, 0, 14.999), v = clamp((j - 3.5) / 8, 0, 5.999), p = u | 0, t = v | 0, f = u - p, g = v - t, q = t * 16 + p, d = w * edge[k] * ((a[q] * (1 - f) + a[q + 1] * f) * (1 - g) + (a[q + 16] * (1 - f) + a[q + 17] * f) * g); z[k] -= d; o[k] -= d; }
  }

  /* ── 住户 ── */
  life(dt) {
    const { T, h, q, B, U, S, M, Z, F, C, c, R, rock, live } = this, sun = this.mild(1, .8), cv = this.cover, lag = 1 - Math.exp(-dt / 4), rust = 1 - Math.exp(-dt / 90); this.day += dt;
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
      const t = T[k]; C[k] += (t - C[k]) * lag; const wet = h[k] > 1.2e-4 && live[k] > .04; if (!wet) { F[k] = 0; Z[k] += (1 - Z[k]) * rust; const d = Math.max(0, 1 - .42 * dt), fade = f => { if (f[k]) f[k] = f[k] > .002 ? f[k] * d : 0; }; fade(B); fade(U); fade(S); fade(M); continue; } // 没水了，几天就死光，剩下白的
      const x = (i + .5) / W, light = rock[k] || cv && x > cv[0] && x < cv[1] ? 0 : sun, v = q[k] / Math.max(h[k], 3e-4), bury = .10 * R[k], near = f => ((i ? f[k - 1] : 0) + (i < W - 1 ? f[k + 1] : 0) + (j ? f[k - W] : 0) + (j < H - 1 ? f[k + W] : 0)) / 4; Z[k] = Math.max(0, Z[k] - dt / 3); F[k] = c[k];
      const os = t > 57 ? span(t, 57, 62, 73.5, 76) * smooth(.04, .12, v) : 0, ou = t > 43 ? light * span(t, 43, 50, 62, 66) : 0, ob = t < 57 ? light * span(t, 9, 21, 52, 57) : 0; // 急水里的白丝不靠光
      S[k] = clamp(S[k] + dt * ((os && os * (.02 + .30 * S[k] + .06 * near(S)) * (1 - S[k])) - S[k] * (1 - os) * .45)); U[k] = clamp(U[k] + dt * ((ou && ou * (.012 + .34 * U[k] + .08 * near(U)) * (1 - U[k])) - U[k] * ((1 - ou) * .16 + bury + 1.2 * smooth(66, 70, t)))); B[k] = clamp(B[k] + dt * ((ob && ob * (.012 + .32 * B[k] + .08 * near(B)) * (1 - B[k])) - B[k] * ((1 - ob) * .16 + bury + 1.2 * smooth(58, 63, t))));
      const ice = h[k] > .006 && v < .01 ? span(t, 27, 34, 60, 65) * smooth(.010, .003, v) * smooth(.006, .014, h[k]) * (1 - c[k]) : 0; M[k] = clamp(M[k] + dt * (.55 * ice * (1 - M[k]) - M[k] * (.12 + 1.5 * (1 - Math.min(1, ice * 3))))); // 静水面上结的薄冰，其实是石头
    }
  }
  // 泉眼隔几个月就把自己堵上，水从旁边低的地方另冒一个
  wander(dt) {
    this.age += dt; if (this.next) { this.u = Math.min(1, this.u + dt / this.r.move); if (this.u >= 1) { this.vent = this.next; this.next = null; this.u = 0; this.age = 0; this.last = 70 + 90 * this.random(); this.moved = this.day; } this.well(); this.pit(); return; } if (this.age < this.last) return;
    let best = null, low = 9; for (let n = 0; n < 14; n++) { const x = .95 + 3.6 * this.random(), z = .30 + .40 * this.random() ** 1.6, d = Math.abs(x - this.vent.x); if (d < .9) continue; const k = (z / DX | 0) * W + (x / DX | 0), e = this.z[k] - .10 * z + .05 * this.random() + .02 * d; if (e < low && !this.rock[k]) { low = e; best = { x, z }; } } if (best) { this.next = best; this.u = 0; this.well(); }
  }

  /* ── 往前走 ── */
  step(dt) { this.wander(dt); this.grow(dt); const busy = this.next || this.age < 12 || this.stir > 0; if (this.stir > 0) this.stir -= dt; for (let n = 0, m = busy ? 4 : 2; n < m; n++) { this.run(this.quick ? 5 : this.r.flows); this.heat(busy ? 2 : 1); this.drain(dt / m); } this.life(dt); this.show(); }
  // 画面和量水温要的那几张表。单位换成和另外两条泉一样的
  show() {
    const { z, h, D, bed, vx, vy, ax, ay, q } = this; for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { bed[k] = (z[k] - base((i + .5) * DX)) / HU; vx[k] = (ax[k] + (i ? ax[k - 1] : 0)) / 2; vy[k] = (ay[k] + (j ? ay[k - W] : 0)) / 2; if (h[k] > 5e-5) { D[k] = h[k] / HU; continue; } vx[k] = (i ? z[k - 1] - z[k] : 0) + (i < W - 1 ? z[k] - z[k + 1] : 0); vy[k] = (j ? z[k - W] - z[k] : 0) + (j < H - 1 ? z[k] - z[k + W] : 0); vx[k] *= 1e-3; vy[k] *= 1e-3; let e = -9; // 干的地方记下坡朝哪边，画石头上的水痕用
      if (i && h[k - 1] > 5e-5) e = Math.max(e, z[k - 1] + h[k - 1]); if (i < W - 1 && h[k + 1] > 5e-5) e = Math.max(e, z[k + 1] + h[k + 1]); if (j && h[k - W] > 5e-5) e = Math.max(e, z[k - W] + h[k - W]); if (j < H - 1 && h[k + W] > 5e-5) e = Math.max(e, z[k + W] + h[k + W]); D[k] = clamp((e - z[k]) / HU, -.6, -.004); }
  }
  // 大表比算水的格子大一圈，外面是不会变的老台阶。多出来的第四张：池子能装到多高、装满有多深、现在离满还差多少、有没有石头挡着
  spread([a, b, c, e]) {
    const { z, h, fill, rock, bed } = this, air = this.mild(this.r.air, this.r.airWinter) + 2, old = Terrace.old ||= round();
    for (let j = 0, k = 0, m = 0; j < EH; j++) for (let i = 0; i < EW; i++, k += 4, m++) {
      const p = i - OX, q = j - OZ; if (p >= 0 && p < W && q >= 0 && q < H) {
        const n = q * W + p; a[k] = this.T[n]; a[k + 1] = this.D[n]; a[k + 2] = this.q[n] * 2500; a[k + 3] = this.F[n]; b[k] = this.B[n]; b[k + 1] = this.U[n]; b[k + 2] = this.M[n]; b[k + 3] = this.S[n]; c[k] = this.Z[n]; c[k + 1] = this.vx[n] * 60; c[k + 2] = this.vy[n] * 60; c[k + 3] = bed[n];
        if (!e) continue; let f = fill[n]; if (rock[n]) { f = 9; for (const o of [p ? n - 1 : -1, p < W - 1 ? n + 1 : -1, n - W, n + W]) if (o >= 0 && o < N && !rock[o]) f = Math.min(f, fill[o]); if (f > 8) f = z[n]; } const y = z[n] + h[n]; f = Math.max(f, y); e[k] = f; e[k + 1] = f - z[n]; e[k + 2] = h[n] > 5e-5 || rock[n] ? rock[n] ? 0 : f - y : f - z[n] + .012; e[k + 3] = rock[n]; continue; }
      a[k] = air; a[k + 1] = -.6; a[k + 2] = a[k + 3] = b[k] = b[k + 1] = b[k + 2] = b[k + 3] = 0; c[k] = old.age[m]; c[k + 1] = old.gx[m]; c[k + 2] = old.gz[m]; c[k + 3] = old.bed[m]; const x = X0 + (i + .5) * CELL, w = Z0 + (j + .5) * CELL; let lev = old.lev[m], low = old.low[m], gap = lev - low + .012;
      if (p >= W && w > 2.0 && w < 2.62) { // 坡脚的水沟出了这块地，从桥底下流过去，再往前就钻进石缝里不见了
        const n = q * W + W - 1, f = smooth(8.1, 7.4, x), y = z[n] + h[n] - .010 * (x - 6), wet = h[n] > 5e-5 ? y - low : -1; if (wet > 0 && f > 0) { a[k] = this.T[n] - (this.T[n] - air) * .07 * (x - 6); a[k + 1] = wet / HU; b[k] = this.B[n] * f; b[k + 1] = this.U[n] * f; c[k] = 0; c[k + 1] = this.vx[n] * 60 * f; a[k + 2] = this.q[n] * 2500; lev = Math.max(lev, y); gap = lev - y + .012 * (1 - f); } }
      if (e) { e[k] = lev; e[k + 1] = lev - low; e[k + 2] = gap; e[k + 3] = 0; }
    }
  }
  at(x, y) { return clamp(y * H | 0, 0, H - 1) * W + clamp(x * W | 0, 0, W - 1); }
}
export const acidity = c => 6.25 + 1.85 * Math.pow(1 - clamp(c), .8);          // 气跑得越多，水越不酸
export const sulfide = c => 78 * Math.pow(clamp(c), 1.25);                     // 硫化氢，微摩尔
// 外面那一圈老台阶：只算一次
function round() { const n = EW * EH, o = {}; for (const f of ['lev', 'low', 'bed', 'age', 'gx', 'gz']) o[f] = new Float32Array(n); for (let j = 0, k = 0; j < EH; j++) for (let i = 0; i < EW; i++, k++) { const x = X0 + (i + .5) * CELL, z = Z0 + (j + .5) * CELL, t = top(x, z), l = terr(x, z).lev; o.low[k] = t; o.lev[k] = Math.max(l, t); o.bed[k] = (t - base(x)) / HU; o.age[k] = clamp(.66 + .9 * fbm(i * .045 + 3 - OX * .045, j * .06 + 8 - OZ * .06) * smooth(0, .7, Math.min(x - X0, z - Z0, X0 + LX - x, Z0 + LZ - z))); }
  for (let j = 0, k = 0; j < EH; j++) for (let i = 0; i < EW; i++, k++) { const a = i ? k - 1 : k, b = i < EW - 1 ? k + 1 : k, u = j ? k - EW : k, d = j < EH - 1 ? k + EW : k; o.gx[k] = (o.low[a] - o.low[b]) * .06; o.gz[k] = (o.low[u] - o.low[d]) * .06; } return o; }

/* ── 台阶外面 ── */
// 左边一路都是干了的老台阶，坡顶后面是一片平的老石灰华，慢慢抬上去，再远是林子
function wild(x, z) {
  const back = smooth(-1.8, -9, z), c = CREST - .56 * smooth(4.3, 6.7, x) * (1 - back), y = c + (FOOT - c) * clamp((z - TOP) / DEEP) + .02 * fbm(x * 1.4, z * 1.4) + .06 * smooth(.10, -.9, z), front = smooth(2.2, 3, z), w = y + (gutter(x) + .078 + .012 * fbm(x * 1.3, z * 1.3 + 4) - y) * front;
  const d = Math.hypot(Math.max(0, X0 - x, x - X0 - LX), Math.max(0, Z0 - z, z - Z0 - LZ)), r = Math.hypot(x, z); return w + smooth(.3, 7, d) * (.20 * fbm(x * .16 + 9, z * .16) + .06 * fbm(x * .7, z * .7)) + 2.6 * smooth(22, 90, r) * (.7 + fbm(x * .02, z * .02 + 3)) + .5 * smooth(-4, -22, z);
}
export const lay = {
  land(x, z) { const d = Math.hypot(Math.max(0, X0 - x, x - X0 - LX), Math.max(0, Z0 - z, z - Z0 - LZ)), k = smooth(0, .7, d); return k >= 1 ? wild(x, z) : k > 0 ? top(x, z) * (1 - k) + wild(x, z) * k : top(x, z); },
  meadow(x, z) { const d = Math.hypot(Math.max(0, z < 0 ? -.6 - z : z - 3.4), Math.max(0, -5.7 - x, x - 8.4)), n = fbm(x * .33 + 2, z * .33 + 8) + .55 * fbm(x * 1.3, z * 1.3 + 4); return smooth(.02, .26, n + .5 * smooth(1.6, 16, d) - .30) * smooth(1.4, 4, d); }
};

// 毯子里头：从表面往下三毫米，光剩多少、氧气有多少。一格 0.05 毫米，时间按秒算
// 对着三组实测调的：55 度的毯子，正午一毫米深处氧气约 900 微摩尔，日出前没有氧气；拿东西遮住光，一两分钟就掉下去（Revsbech 和 Ward 1984）；靠光产氧的只有最上面 0.5 到 1.1 毫米，55 到 60 度最旺（同上）；正午以后产氧最多的地方在 0.3 毫米深（Ramsing 等 2000）
import { clamp, smooth } from './land.js';

export const DZ = .05, NZ = 60;
export const TUNE = { gain: 34, burn: 2.1, fade: .37 };
const span = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
// 太阳有多高（正弦值）。北纬 44.5 度，h 是太阳时，正午 12 点；d 从七月一日数起
export function sunAt(d, h) {
  const y = d + 182 + (h - 12) / 24, dec = .4091 * Math.sin(6.28319 * (284 + y) / 365), a = (h - 12) * .261799, sp = .7009, cp = .7133, up = sp * Math.sin(dec) + cp * Math.cos(dec) * Math.cos(a);
  return { up, east: -Math.cos(dec) * Math.sin(a), south: sp * Math.cos(dec) * Math.cos(a) - cp * Math.sin(dec) };
}
export function dayTimes(d) { const dec = .4091 * Math.sin(6.28319 * (284 + d + 182) / 365), c = clamp((-.0145 - .7009 * Math.sin(dec)) / (.7133 * Math.cos(dec)), -1, 1), w = Math.acos(c) / .261799; return { rise: 12 - w, set: 12 + w }; }
// 水面上的光，正午的夏天算 1
export const sunlight = (d, h) => clamp(sunAt(d, h).up / .93) ** 1.15;
// 和空气通着的热水里能溶多少氧，微摩尔。海拔两千两百米，水越烫溶得越少
export const airO2 = T => { const pw = .00603 * Math.exp(17.27 * T / (T + 237.3)), k = 1.26e-3 * Math.exp(1500 * (1 / (T + 273) - 1 / 298)) * (1 + .0035 * Math.max(0, T - 40)); return Math.max(0, .21 * (.765 - pw) * k * 1e6); };

export class Mat {
  // T 水温；B 靠光那层有几分；thick 整块毯子多厚（毫米）；wet 在不在水里
  constructor({ T, B, thick, wet }) {
    Object.assign(this, { T, thick, wet, water: airO2(T), C: new Float64Array(NZ), L: new Float64Array(NZ), P: new Float64Array(NZ), a: new Float64Array(NZ), b: new Float64Array(NZ) });
    this.live = clamp(B) * (1 - smooth(73, 75.5, T)); this.fade = TUNE.fade + .10 * smooth(52, 36, T); // 光每走这么深，剩三分之一多一点
    this.green = this.live > .05 ? Math.min(thick, (.72 + .45 * smooth(48, 60, T) * smooth(74, 64, T) + .25 * smooth(48, 36, T)) * (.45 + .55 * this.live)) : 0; // 绿的那层多厚
    this.best = span(T, 18, 54, 61, 74) * .92 + .08; this.D = 2.0e-3 * (1 + .021 * (T - 25)) * .8; this.C.fill(0); this.light = 0;
  }
  // 过去 dt 秒，表面的光是 I（0 到 1）
  run(dt, I) {
    const { C, L, P, a, b, D, green, live, fade, best, water, thick } = this, n = Math.min(NZ, Math.max(3, Math.round(thick / DZ))), q = D / DZ / DZ * dt, top = D / (this.wet ? .20 : .06) / DZ * dt; this.light = I;
    for (let i = 0; i < n; i++) {
      const z = (i + .5) * DZ, l = L[i] = I * Math.exp(-z / fade), here = live * smooth(green + .15, green - .15, z), x = l / .16; P[i] = TUNE.gain * best * here * Math.tanh(x) / (1 + (l / .95) ** 2 * .9);
      const R = (TUNE.burn + 2 * TUNE.burn * here + .3 * P[i]) * (.35 + .65 * best) * (live > .05 ? 1 : .25) / (6 + C[i]); // 呼吸：氧气越少越慢
      const up = i ? q : top, dn = i < n - 1 ? q : 0, d = 1 + up + dn + R * dt; let r = C[i] + P[i] * dt + (i ? 0 : top * water); if (i) { const m = -q / b[i - 1]; b[i] = d + m * q; a[i] = r - m * a[i - 1]; } else { b[0] = d; a[0] = r; }
    }
    for (let i = n - 1; i >= 0; i--) C[i] = (a[i] + (i < n - 1 ? q * C[i + 1] : 0)) / b[i]; for (let i = n; i < NZ; i++) C[i] = 0;
    for (let i = 0; i < n; i++) if (C[i] > 1150) C[i] = 1150 + (C[i] - 1150) * .3; // 再多就冒泡跑掉了
  }
  at(z) { const u = z / DZ - .5; if (u <= 0) return z <= 0 ? this.water + (this.C[0] - this.water) * clamp(1 + z / .25) : this.C[0]; const i = Math.min(NZ - 2, u | 0), f = Math.min(1, u - i); return this.C[i] * (1 - f) + this.C[i + 1] * f; }
  lit(z) { return Math.exp(-Math.max(0, z) / this.fade); }
  get peak() { let k = 0; for (let i = 1; i < NZ; i++) if (this.C[i] > this.C[k]) k = i; return { z: (k + .5) * DZ, C: this.C[k] }; }
  // 从 h0 时走到 h1 时，一分钟一步
  pass(d, h0, h1, shade = 1) { for (let t = h0; t < h1; t += 1 / 60) this.run(60, sunlight(d + Math.floor(t / 24), t % 24) * shade); }
}

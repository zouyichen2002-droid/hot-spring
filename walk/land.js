// 地形：把算水的那六米往四周接出去，补上泉眼、下游、干地。单位是米，x 往下游，z 往木栈道这边，y 朝上
import '../spring.js';
const { fbm, smooth, clamp } = window.Spring; let { shape, bedAt } = window.Spring;

export const CELL = 6 / 128, HU = .05;                    // 一格 4.7 厘米；模型里水深 1 = 5 厘米
export const EW = 300, EH = 86, OX = 123, OZ = 21;        // 外面多画一圈，一共 14 米 × 4 米
export const X0 = -OX * CELL, Z0 = -OZ * CELL, LX = EW * CELL, LZ = EH * CELL;
export let POOL = { x: -3.85, z: 1, r: 1.45 }, FULL = .3; // 泉眼；FULL 是平时的水位
let basin = null, barren = 0, lay = null; // lay：地势整个换掉的（石灰华台阶是一面坡）
// 换一个地方：沟底、泉眼、哪里长草，全跟着换（places.js 里写着两处各是什么样）
export function settleIn(p) { shape = p.shape; bedAt = p.bedAt; POOL = p.pool; FULL = p.full; basin = p.basin || null; barren = p.barren || 0; lay = p.lay || null; extend.bed = []; }
export const base = x => -.01 * Math.max(x, -2);          // 一米降一厘米，水才往下游走
export const middle = x => shape(x / 6).c * 2.625;        // 深槽的中线

const lobe = a => 1 + .13 * Math.sin(2 * a + .9) + .07 * Math.sin(3 * a + 2.1) + .035 * Math.sin(7 * a + .5);
export const pool = (x, z) => { if (basin) return basin(x, z); const dx = x - POOL.x, dz = z - POOL.z; return Math.hypot(dx, dz) / (POOL.r * lobe(Math.atan2(dz, dx))); }; // 小于 1 就在泉眼里
const low = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h); }; // 平滑地取小的那个

// 没有藻毯时地面有多高（格子单位）。岸上高到一定程度就摊平
const cap = (b, x, z) => low(b, 1.12 + .55 * fbm(x * .9 + 3, z * .9) + .3 * fbm(x * 3.1, z * 3.1 + 7), .5);
export function bed(x, z) {
  const far = Math.max(0, x - 7), xs = x / 6, s = shape(xs), ys = s.mid + (z / 2.625 - s.mid) / (1 + far * .13);
  let b = xs < -.55 ? 9 : bedAt(xs, ys); if (far) b *= 1 - .7 * smooth(0, 9, far); b = cap(b, x, z);
  const r = pool(x, z); if (basin && r < 1.5) { const q = r < 1 ? FULL - (.010 + .05 * smooth(1, .78, r) + .42 * smooth(.92, .25, r + .12 * fbm(x * 2.1, z * 2.1 + 5))) / HU : FULL - .20 + 6 * (r - 1); return low(b, Math.min(q, b + .4), .22); }
  if (r < 1.5) {
    const v = Math.hypot(x - POOL.x + .28, z - POOL.z + .12) / (POOL.r * .8), deep = .012 + .045 * smooth(1, .74, r) + 1.3 * smooth(.86, .08, v + .10 * fbm(x * 2.3, z * 2.3 + 5)) * smooth(.92, .62, r);
    const p = r < 1 ? FULL - deep / HU : FULL - .24 + 7 * (r - 1); b = low(b, Math.min(p, b + .4), .22);
  }
  return b;
}
// 真正的高度：离水沟远了慢慢起伏，再远是缓坡和林子
export function land(x, z) { if (lay) return lay.land(x, z); const d = Math.hypot(Math.max(0, Math.abs(z - 1.3) - 1.9), Math.max(0, -5.4 - x)), r = Math.hypot(x, z); return base(x) + HU * bed(x, z) + smooth(.4, 7, d) * (.16 * fbm(x * .16 + 9, z * .16) + .05 * fbm(x * .7, z * .7)) + 2.6 * smooth(22, 90, r) * (.7 + fbm(x * .02, z * .02 + 3)); }

// 模型只算中间六米。把它的结果铺到大一圈的格子上：上游接到泉眼（91 度），下游接着变凉
export function extend(s, out) {
  if (s.spread) return s.spread(out); // 石灰华台阶自己会铺
  const W = 128, H = 56, [a, b, c] = out, near = (f, i, y) => { const v = clamp(y * H - .5, 0, H - 1.001), j = v | 0, t = v - j; return f[j * W + i] * (1 - t) + f[(j + 1) * W + i] * t; };
  const air = s.mild(s.r.air, s.r.airWinter), dry = air + 2, gap = (s.vent ?? 91) - s.source, third = s.Z ? 'Z' : 'C'; // 酸泉的第三张表里放的是紫藻
  for (let j = 0, k = 0; j < EH; j++) for (let i = 0; i < EW; i++, k += 4) {
    const si = i - OX, sj = j - OZ, x = X0 + (i + .5) * CELL, z = Z0 + (j + .5) * CELL;
    if (si >= 0 && si < W && sj >= 0 && sj < H) { const n = sj * W + si; a[k] = s.T[n]; a[k + 1] = s.D[n]; a[k + 2] = s.q[n]; a[k + 3] = s.F[n]; b[k] = s.B[n]; b[k + 1] = s.U[n]; b[k + 2] = s.M[n]; b[k + 3] = s.S[n]; c[k] = s[third][n]; c[k + 1] = s.vx[n]; c[k + 2] = s.vy[n]; c[k + 3] = extend.bed[k / 4] ??= cap(s.bed[n], x, z); continue; }
    const g = extend.bed[k / 4] ??= bed(x, z), col = clamp(si, 0, W - 1), A = shape(x / 6), B = shape((col + .5) / W), wob = si >= W ? .05 * fbm(x * 3, z * 1.2) * smooth(6, 6.4, x) : 0, y = B.mid + (z / 2.625 - A.mid) / A.half * B.half + wob, in1 = y > 0 && y < 1 && x > -2.3, r = pool(x, z), P = r < 1.04 ? smooth(1.04, .9, r) : 0, f = n => in1 ? near(s[n], col, y) : 0;
    let T = in1 ? near(s.T, col, y) : dry, M = f('M'), bio = 1, vx = f('vx'), vy = vx * (shape((x + .1) / 6).c - shape((x - .1) / 6).c) * 2.625 / .2, S = f('S'), D;
    if (si < 0) { T += (T - air) / (s.source - air) * Math.min(gap, -gap / 2 * x); if (!s.Z) S *= smooth(90.2, 88.4, T); } if (si >= W) { T -= (T - air) / 40 * 2.2 * (x - 6); M *= clamp(.75 + 1.3 * fbm(x * 2.2, z * 2.2)); }
    if (P) { T += ((s.vent ?? 91) - T) * P; bio = 1 - P; M *= bio; S = 0; vx = .012 * P; vy = 0; }
    D = s.level - g - s.r.bulk * M; a[k] = T; a[k + 1] = D; a[k + 2] = Math.hypot(vx, vy); a[k + 3] = f('F') * bio; b[k] = f('B') * bio; b[k + 1] = f('U') * bio; b[k + 2] = M; b[k + 3] = S; c[k] = s.Z ? f('Z') * bio : (in1 ? near(s.C, col, y) : 16) + (si < 0 ? T - (in1 ? near(s.T, col, y) : 16) : si >= W ? -2.2 * (x - 6) : 0); c[k + 1] = vx; c[k + 2] = vy; c[k + 3] = g;
  }
}
extend.bed = [];

// 外面那一圈地：越远格子越大，中间挖掉的那块由细网格来画。uv 里存 草、湿、藻毯、泉眼远近
export function outskirts() {
  const line = (a, b) => { const L = [b]; for (let d = .14, v = b + e; v < 130; v += d, d *= 1.11) L.push(v); const R = [a]; for (let d = .14, v = a - e; v > -130; v -= d, d *= 1.11) R.unshift(v); const mid = []; for (let n = Math.round((b - a) / .16), i = 1; i < n; i++) mid.push(a + (b - a) * i / n); return [...R, ...mid, ...L]; };
  const e = .06, xs = line(X0 + e, X0 + LX - e), zs = line(Z0 + e, Z0 + LZ - e), nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 4), idx = [];
  const inside = (x, z) => x > X0 + e - .001 && x < X0 + LX - e + .001 && z > Z0 + e - .001 && z < Z0 + LZ - e + .001;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = xs[i], z = zs[j], h = land(x, z) - (inside(x, z) ? .004 : 0), q = .05 + Math.hypot(x, z) * .01, gx = (land(x + q, z) - land(x - q, z)) / q / 2, gz = (land(x, z + q) - land(x, z - q)) / q / 2, l = Math.hypot(gx, 1, gz), s = lay ? null : shape(x / 6), far = Math.max(0, x - 7), edge = s ? Math.abs(z / 2.625 - s.mid) / s.half / (1 + far * .13) : 9;
    pos.set([x, h, z], k * 3); nor.set([-gx / l, 1 / l, -gz / l], k * 3); uv.set([meadow(x, z), x > 6 ? smooth(1.35, .85, edge) : 0, x > 6 ? smooth(1.15, .6, edge) * smooth(34, 12, x) : 0, smooth(6, 0, Math.hypot(Math.max(0, Math.abs(z - 1.3) - 1.8), Math.max(0, x - 9, -5.5 - x)))], k * 4);
    if (i < nx - 1 && j < nz - 1 && !(inside(x, z) && inside(xs[i + 1], zs[j + 1]))) idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1);
  }
  return { attrs: { pos: [3, pos], nor: [3, nor], uv: [4, uv] }, index: new Uint32Array(idx) };
}
// 哪里长草：离热地两三米外，一片一片的
export function meadow(x, z) { if (lay) return lay.meadow(x, z); if (barren && Math.hypot(x - 1, z - 1) < barren) return 0; const d = Math.hypot(Math.max(0, Math.abs(z - 1.3) - 1.75), Math.max(0, -5.7 - x)), n = fbm(x * .33 + 2, z * .33 + 8) + .55 * fbm(x * 1.3, z * 1.3 + 4); return smooth(.02, .26, n + .5 * smooth(1.6, 16, d) - .24) * smooth(1.1, 3, d) * (barren ? smooth(barren, barren * 2.4, Math.hypot(x - 1, z - 1) + 6 * fbm(x * .2, z * .2 + 1)) : 1); }

// 一整块平铺的网格：从 (x0,z0) 起，每格 dx × dz
export function sheet(nx, nz, x0, z0, dx, dz) {
  const pos = new Float32Array(nx * nz * 2), idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k += 2) { pos[k] = x0 + i * dx; pos[k + 1] = z0 + j * dz; }
  for (let j = 0, n = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; idx[n++] = k; idx[n++] = k + nx; idx[n++] = k + 1; idx[n++] = k + 1; idx[n++] = k + nx; idx[n++] = k + nx + 1; }
  return { attrs: { pos: [2, pos] }, index: idx };
}
// 疏密不一样的一块网格：xs、zs 是一道道线的位置
export function weave(xs, zs) { const m = sheet(xs.length, zs.length, 0, 0, 1, 1), p = m.attrs.pos[1]; for (let k = 0; k < p.length; k += 2) { p[k] = xs[p[k]]; p[k + 1] = zs[p[k + 1]]; } return m; }
export { fbm, smooth, clamp, shape };

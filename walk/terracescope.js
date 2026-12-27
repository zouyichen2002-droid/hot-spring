// 台阶那边的玻片：烫水里结出一丛丛的针（文石），凉水里是一块块的方块（方解石），中间夹着住户。凭文字资料画的，不是照片
import { stage, rim } from './tools.js';
import { clamp, smooth } from './land.js';

export const kind = T => T >= 44 ? 0 : T > 30 ? 1 : 2; // 实测的分界：四十四度往上全是针，三十度往下全是方块
export function terraceScope(cv, { film, T, seed, lit = true }) {
  const Q = stage(cv, seed), { N, g, r, G, um } = Q, k = kind(T), n = clamp(film), needle = k === 0 ? 1 : k === 1 ? .5 : 0;
  const line = (p, w, col, soft) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineWidth = w + um * .5; g.strokeStyle = `rgba(250,252,240,${soft ? .25 : .7})`; g.stroke(); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  // 一丛针：从一个点往外炸开，尖头细
  const burst = () => { const x = r() * N, y = r() * N, L = G(9, 26) * um * (.35 + .65 * n), m = G(16, 42) | 0, open = r() < .5 ? 6.28 : G(1.4, 3), a0 = r() * 6.28; for (let i = 0; i < m; i++) { const a = a0 + open * (r() - .5), l = L * G(.5, 1), w = G(.7, 1.7) * um, c = Math.cos(a), s = Math.sin(a), X = x + c * l, Y = y + s * l; g.beginPath(); g.moveTo(x - s * w * .4, y + c * w * .4); g.lineTo(X - s * w * .22, Y + c * w * .22); g.lineTo(X + c * w * .9, Y + s * w * .9); g.lineTo(X + s * w * .22, Y - c * w * .22); g.lineTo(x + s * w * .4, y - c * w * .4); g.closePath(); const t = r(); g.fillStyle = `rgba(${226 + 26 * t | 0},${229 + 22 * t | 0},${222 + 24 * t | 0},.72)`; g.fill(); g.strokeStyle = `rgba(58,66,64,${.35 + .4 * t})`; g.lineWidth = um * .16; g.stroke(); } };
  // 一块方解石：歪着的方块，看得见三个面
  const block = () => { const x = r() * N, y = r() * N, q = G(3, 10) * um * (.4 + .6 * n), a = r() * 6.28, V = [0, 1, 2].map(i => { const b = a + i * 2.094 + (r() - .5) * .25; return [Math.cos(b) * q, Math.sin(b) * q]; }), f = (u, v, t) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + u[0], y + u[1]); g.lineTo(x + u[0] + v[0], y + u[1] + v[1]); g.lineTo(x + v[0], y + v[1]); g.closePath(); g.fillStyle = `rgba(${t},${t + 3},${t - 5},.88)`; g.fill(); g.strokeStyle = 'rgba(56,62,58,.62)'; g.lineWidth = um * .22; g.stroke(); }; f(V[0], V[1], 246); f(V[1], V[2], 214); f(V[2], V[0], 190); };
  const rod = soft => { const x = r() * N, y = r() * N, a = r() * 6.28, l = G(1.6, 4) * um, w = G(.5, .8) * um; line([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], w, `rgba(64,68,60,${soft ? .22 : .84})`, soft); };
  // 丝：烫的地方无色，五十几度橙褐，再凉是一圈圈拧着的绿丝
  const orange = lit ? smooth(46, 51, T) * smooth(65, 61, T) : 0, green = lit ? smooth(50, 45, T) * smooth(18, 27, T) : 0;
  const thread = soft => { let x = r() * N, y = r() * N, a = r() * 6.28; const p = [], c = r(), o = c < orange, e = !o && c < green + orange, m = G(30, 90) | 0; for (let i = 0; i < m; i++) { p.push([x + (e ? -Math.sin(a) * Math.sin(i * 1.25) * um * 1.1 : 0), y + (e ? Math.cos(a) * Math.sin(i * 1.25) * um * 1.1 : 0)]); a += (r() - .5) * (e ? .10 : .26); x += Math.cos(a) * um * .8; y += Math.sin(a) * um * .8; } line(p, (o ? 1.2 : e ? .8 : .6) * um, o ? `rgba(186,104,44,${soft ? .3 : .86})` : e ? `rgba(66,112,58,${soft ? .3 : .9})` : `rgba(70,74,66,${soft ? .2 : .8})`, soft); };
  for (let i = 0; i < n * 90; i++) rod(true); for (let i = 0; i < n * 16; i++) thread(true);
  for (let i = 0, m = n * 42; i < m; i++) r() < needle ? burst() : block(); for (let i = 0; i < n * (T > 58 ? 44 : 30); i++) thread(false); for (let i = 0; i < n * 200 + 2; i++) rod(false); for (let i = 0, m = n * 12; i < m; i++) r() < needle ? burst() : block(); rim(Q);
}

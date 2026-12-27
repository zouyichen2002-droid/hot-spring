// 酸泉：水和热跟碱泉同一套算法，沟底、住户、水里的硫化氢全是另一套
// 硫化氢照诺里斯的贝奥武夫泉调的：源头 75 度、120 微摩尔；六米外 66 度、8；七米半外 62 度、3（Kozubal 等 2012）。凉一分，它要少掉一大截
import '../spring.js';
const { fbm, smooth, clamp } = window.Spring, W = 128, H = 56, N = W * H, FA = () => new Float32Array(N);
const span = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t)), bump = (v, r) => Math.exp(-(v / r) * (v / r));

export const PH = 3.1, GAS = { vent: 120, source: 80, lose: 15.5 }; // 泉眼和模型上游边的硫化氢（微摩尔）；lose：散掉得比热快多少倍
export const ACID = {
  source: 74.5, discharge: .075, cool: 2.2e-5, coolWinter: 2.6e-5, air: 20, airWinter: 0, bulk: .32, // 地皮底下是热的，浅水凉到比气温高几度就停了（高几度是估的）
  eddy: .006, hatch: 4, eat: .03, eggs: .0009,
  sulfur: .10,                 // 硫磺和黄丝长满要两三周
  rust: .05, pile: .035,       // 铁锈铺开、变厚。实测：四天就住上了，两周到一个月看得见锈（Beam 等 2016）
  green: .62, lost: .125,      // 绿藻一天长多少、没光的时候一天少多少（没找到实测，是估的）
  purple: .13                  // 紫藻长得慢（估的）
};

// 水沟的样子：上半截一道窄槽，中间分成两股，绕过一片白滩；靠木栈道这边有一大片浅浅的湿地
export const shape = x => { const c = .37 + .085 * Math.sin(x * 5.3 + 2.5) + .03 * Math.sin(x * 11 + 1); return { c, run: .080 + .015 * Math.sin(x * 9 + 2) + .045 * smooth(.25, 1, x), mid: c + .02 + .10 * smooth(.2, .75, x), half: .15 + .20 * smooth(-.05, .6, x) + .025 * Math.sin(x * 8 + .6) + .012 * Math.sin(x * 23) }; };
export function bedAt(x, y) {
  const s = shape(x), w = .16 * fbm(x * 7 + 11, y * 3 + 2), edge = Math.abs(y - s.mid) / s.half + w, split = smooth(.34, .48, x) * (1 - smooth(.80, .94, x)), c2 = s.c + .225 + .03 * Math.sin(x * 14), n = fbm(x * 9 + 31, y * 4 + 7), m = fbm(x * 26 + 3, y * 11.4 + 5), isl = fbm(x * 15 + 60, y * 7.2 + 14), wide = smooth(.16, .46, x);
  const ap = smooth(.30, .52, x) * smooth(.03, .15, y - Math.max(s.c, s.c + (c2 - s.c) * split) - .05), lt = smooth(.02, .10, s.c - s.run - y); // ap：靠木栈道那片浅湿地；lt：对岸那条浅边
  let b = edge < 1 ? .20 - .16 * (1 - edge ** 6) : .20 + 1.7 * (edge - 1);
  b -= .80 * (1 - .28 * split) * bump(y - s.c, s.run) + .48 * split * bump(y - c2, .052) - .52 * split * bump(y - (s.c + c2) / 2 + .02 * Math.sin(x * 40), .046) * bump(x - .63, .13);
  return b + (ap * .20 + lt * .12) * (1 - smooth(.95, 1.1, edge)) + n * (.20 + .14 * ap) + m * (.07 + .11 * ap) + isl * wide * (.46 + .50 * Math.max(ap, lt)); // isl：高高低低的小滩，水在中间分了又合
}

export class AcidSpring extends window.Spring {
  constructor(rules) { super({ ...ACID, ...rules }); }
  ground(x, y) { return bedAt(x, y); }
  // 绿藻在 B，铁锈在 U，铺了多厚在 M，硫磺和黄丝在 S，紫藻在 Z，水里的硫化氢在 H2S
  begin() {
    this.H2S = FA(); this.Z = FA(); this.vent = 76.5; this.g1 = FA(); this.g2 = FA(); for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const x = i * 6 / W, z = j * 6 / W; this.g1[k] = .45 + .55 * smooth(-.20, .06, fbm(x * 2.6 + 17, z * 3.4 + 5)); this.g2[k] = smooth(-.10, .08, fbm(x * 2.6 + 41, z * 3.6 + 23) + .45 * fbm(x * 8 + 3, z * 10)); } // 地里有的地方好长，有的地方不好长（估的），所以绿的、紫的是一块一块的
    for (let n = 0; n < 30; n++) this.gas(4);
    for (let k = 0; k < N; k++) { const t = this.T[k], h = this.H2S[k], in1 = this.D[k] > 0; this.S[k] = in1 ? .7 * smooth(8, 26, h) : 0; this.U[k] = in1 ? .7 * smooth(14, 6, h) * smooth(30, 46, t) : 0; this.M[k] = this.U[k] * .5; this.B[k] = .8 * span(t, 34, 42, 53, 56); this.Z[k] = .6 * span(t, 17, 21, 31, 36); }
  }
  settle(days = 240) { for (let n = 0; n < days; n++) { this.water(n > days - 30 ? 8 : 3); this.life(1); } for (let n = 0; n < 12; n++) this.water(6); this.day = 0; return this; }
  water(n) { super.water(n); if (this.H2S) this.gas(2); }
  // 硫化氢跟着水走，从水面跑到空中，也被吃掉。水浅、水慢的地方先没了
  gas(n) {
    const { K, p, D, H2S: h, r, E } = this, lose = GAS.lose * this.mild(r.cool, r.coolWinter), mix = r.mix;
    while (n--) for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
      const k = j * W + i, c = K[k], pk = p[k]; if (D[k] <= 0) { h[k] = 0; continue; }
      const l = ((i ? K[k - 1] + c : c * 4) / 2) * ((i ? p[k - 1] : 1) - pk), e = ((i < W - 1 ? K[k + 1] + c : c * 4) / 2) * ((i < W - 1 ? p[k + 1] : 0) - pk), u = j ? (K[k - W] + c) / 2 * (p[k - W] - pk) : 0, d = j < H - 1 ? (K[k + W] + c) / 2 * (p[k + W] - pk) : 0;
      let q0 = 0, s = 0, m = 0, a = 0; if (l > 0) { q0 += l; s += l * (i ? h[k - 1] : GAS.source); } if (e > 0 && i < W - 1) { q0 += e; s += e * h[k + 1]; } if (u > 0) { q0 += u; s += u * h[k - W]; } if (d > 0) { q0 += d; s += d * h[k + W]; }
      for (const o of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, j ? k - W : -1, j < H - 1 ? k + W : -1]) if (o >= 0 && D[o] > 0) { m++; a += h[o]; if (E && E[k]) { const w = r.eddy * E[k] * Math.min(1, Math.min(D[k], D[o]) / .4) ** 1.5 / mix; m += w; a += w * h[o]; } }
      h[k] = (s + mix * a) / (q0 + lose + mix * m);
    }
  }
  life(dt) {
    const { T, D, q, B, U, M, S, Z, F, G, H2S: h, bed, rock, r } = this, sun = this.mild(1, .8), cv = this.cover; this.day += dt;
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
      const t = T[k], x = (i + .5) / W, dark = rock[k] || cv && x > cv[0] && x < cv[1], light = dark ? 0 : sun, up = this.level - bed[k], g = h[k], near = a => (i ? a[k - 1] : 0) + (i < W - 1 ? a[k + 1] : 0) + (j ? a[k - W] : 0) + (j < H - 1 ? a[k + W] : 0);
      const wet = smooth(-.02, .03, D[k]), damp = smooth(-.20, -.04, up), stone = rock[k] ? 0 : 1;
      // 硫磺：硫化氢还多的地方，挂在细菌丝上。硫化氢一没，慢慢就散了
      const so = smooth(7, 24, g) * wet * smooth(46, 58, t) * stone; S[k] = clamp(S[k] + dt * (r.sulfur * so * (1 - S[k]) - S[k] * (.02 + .10 * (1 - smooth(3, 10, g)))));
      // 铁锈：硫化氢走光了才留得住。不靠光
      const fe = smooth(13, 5, g) * smooth(-.05, .02, D[k]) * smooth(27, 44, t) * stone; U[k] = clamp(U[k] + dt * (r.rust * fe * (1.02 - U[k]) - U[k] * (.004 + .07 * smooth(8, 20, g)))); M[k] = clamp(M[k] + dt * (r.pile * U[k] * fe * (1 - .55 * smooth(.02, .08, q[k])) * (1 - M[k]) - M[k] * (.012 + .05 * smooth(8, 20, g))));
      // 绿藻：酸水里唯一在四十度以上还能靠光吃饭的，最烫到五十五六度
      const go = span(t, 33, 41, 53, 56.4) * light * Math.max(wet, damp * .75) * stone * this.g1[k]; B[k] = clamp(B[k] + dt * (B[k] * (r.green * go * (1 - B[k]) - r.lost * (1 - .55 * smooth(36, 26, t)) - 1.5 * smooth(56.5, 59, t)) + (3e-4 + .010 * near(B)) * go), 0, 1);
      // 紫藻：二三十度的湿边上，长得慢，也掉得慢
      const zo = span(t, 15.5, 20, 31, 36.5) * light * damp * smooth(.42, .14, D[k]) * stone * this.g2[k]; Z[k] = clamp(Z[k] + dt * (Z[k] * (r.purple * zo * (1 - Z[k]) - .012 * smooth(4, 14, t) - .5 * smooth(37, 42, t)) + (3e-4 + .006 * near(Z)) * zo));
      // 水蝇：只在绿的、紫的垫子上，水浅、不烫的地方
      let f = F[k]; if (f < .3 && t > 17 && t < 37 && D[k] < .07 && damp > .4 && Math.max(B[k], Z[k]) > .4 && stone) { const nb = Math.max(i ? F[k - 1] : 0, i < W - 1 ? F[k + 1] : 0, j ? F[k - W] : 0, j < H - 1 ? F[k + W] : 0); if (this.random() < (nb > .3 ? .022 : r.eggs) * dt) { f = .5 + .4 * this.random(); G[k] = 0; } }
      const a = G[k], eat = smooth(r.hatch - 1, r.hatch + 1.5, a) * (1 - smooth(16, 19, a)); f -= dt * f * (.05 * eat + .6 * smooth(23, 26, a) + 6 * smooth(40, 44, t) + .4 * (1 - smooth(9, 15, t)) + .5 * (1 - smooth(.08, .25, Math.max(B[k], Z[k])))); F[k] = f < .004 ? 0 : clamp(f); G[k] = F[k] ? a + dt : 0;
      B[k] = Math.max(0, B[k] - dt * r.eat * eat * f * B[k]); Z[k] = Math.max(0, Z[k] - dt * r.eat * .5 * eat * f * Z[k]);
    }
  }
  hail() { } // 酸泉这边没找到冰雹的记录，就不编了
}
window.AcidSpring = AcidSpring;

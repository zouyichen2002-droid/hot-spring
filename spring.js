// 热泉水沟的小模型：水往哪流、凉得多快、谁住得下。不画图，只算数。
// 一格约 5 厘米，时间按天算，温度是摄氏度。数字的出处写在 index.html 最后的「资料」里。
(function (root) {
  const W = 128, H = 56, N = W * H, FA = () => new Float32Array(N);
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const span = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t)); // 从 a 升到 b 满，过了 c 往下掉，到 d 归零
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
  const fbm = (x, y) => (noise(x, y) * 4 + noise(x * 2.1 + 5, y * 2.1) * 2 + noise(x * 4.3, y * 4.3 + 9)) / 7 - .5;

  // 可以调的数
  const RULES = {
    discharge: .055, cool: 2.2e-5, coolWinter: 2.6e-5, air: 14, airWinter: -8, mix: 2e-5, // 每刻流进来多少水；散热主要从水面走，冬天更快
    bulk: .95,                    // 毯子最厚时能垫高多少（和水深同一个单位）
    wash: .416, grow: 1.25,       // 七十度的地方，光合层一天被冲走多少（= 约 40 小时少一半）；长的速度是冲走的几倍
    thicken: .05, thin: .012, scour: .06, // 毯子变厚、自己烂掉、被急流刮薄
    shelf: .3,                    // 两边浅滩有多深
    eggs: .01, eat: .09,          // 露头的凉毯子一天有多大机会招来产卵；幼虫多到顶的时候一天吃掉多厚
    eddy: 0,                      // 石头后面打旋的回水，把旁边的热水搅进去多少。设计稿里没算，3D 版才打开
    hatch: 0,                     // 产下几天才孵出来。0 是一产下就开吃（设计稿）；3D 版填 4，孵出来才吃，十七天化蛹，二十五天飞走
  };

  // 水沟的样子。x 从 0 到 1 是算水的那六米；往两头也能接着问，3D 版拿它补上泉眼那边和下游
  const shape = x => { const c = .47 + .075 * Math.sin(x * 5 + .4); return { c, run: .15 + .02 * Math.sin(x * 11), mid: c + .05 * Math.sin(x * 4 + 2) * x, half: .2 + .125 * smooth(0, .6, x) + .025 * Math.sin(x * 9 + 1) }; };
  const bedAt = (x, y, depth = RULES.shelf) => {
    const s = shape(x), run = (y - s.c) / s.run, edge = Math.abs(y - s.mid) / s.half; // 中间一道深槽，两边一片浅滩，越往下游越宽
    return (edge < 1 ? -depth * (1 - edge ** 6) : 2.2 * (edge - 1)) - .6 * Math.exp(-run * run) + fbm(x * 10, y * 4.4) * .34;
  };

  // 3D 版的酸泉从这里接着写（walk/acid.js）：换沟底、换住户，水和热还是同一套算法
  class Spring {
    ground(x, y) { return bedAt(x, y, this.r.shelf); }
    constructor(rules) {
      const r = this.r = Object.assign({}, RULES, rules);
      Object.assign(this, { W, H, T: FA(), D: FA(), q: FA(), vx: FA(), vy: FA(), B: FA(), U: FA(), M: FA(), C: FA(), S: FA(), F: FA(), G: FA(), bed: FA(), K: FA(), p: FA(), rock: new Uint8Array(N) });
      Object.assign(this, { flow: 1, winter: 0, cover: null, stone: null, level: .1, day: 0, source: r.source ?? 88, seed: 7 }); // 画面从泉眼下游两米处开始，水已经从 91 度凉到 88 度
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = i / W, y = (j + .5) / H, k = j * W + i;
        this.bed[k] = this.ground(x, y); this.p[k] = 1 - x; this.T[k] = this.source - 40 * x;
      }
      this.lay(); this.Q1 = r.discharge; for (let n = 0; n < 100; n++) this.water(8);
      this.C.set(this.T); this.begin();
    }
    begin() {
      for (let k = 0; k < N; k++) { const t = this.T[k]; this.B[k] = span(t, 3, 10, 71, 75); this.U[k] = .8 * span(t, 36, 46, 70, 74); this.M[k] = .6 * span(t, 22, 38, 58, 72); }
    }
    // 先空跑一阵，让水沟自己长成老样子
    settle(days = 240) { for (let n = 0; n < days; n++) { this.water(n > days - 30 ? 8 : 3); this.life(1); } for (let n = 0; n < 12; n++) this.water(6); this.day = 0; return this; }
    // 冷到几分：0 是夏天，1 是冬天，中间是春秋
    mild(a, b) { const w = this.winter; return !w ? a : w >= 1 ? b : a + (b - a) * w; }
    random() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
    // 石头压在哪些格子上。可以是一块，也可以是一串
    lay() { const { rock } = this, all = [].concat(this.stone || []); this.E = this.r.eddy && all.length ? this.wake(all) : null; for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { rock[k] = 0; for (const s of all) { const a = (i + .5) / W - s.x, b = ((j + .5) / H - s.y) * H / W; if (a * a + b * b < s.r * s.r) rock[k] = 1; } } }
    // 石头四周和背后四五个身位，水是搅着走的
    wake(all) { const E = FA(); for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) for (const s of all) { const a = ((i + .5) / W - s.x) / s.r, b = Math.abs((j + .5) / H - s.y) * H / W / s.r; E[k] = Math.max(E[k], smooth(-1.6, -.6, a) * smooth(7, 2, a) * smooth(1.9, 1.1, b)); } return E; }
    put(stone) { this.stone = stone; this.lay(); }
    // 一场大冰雹：藻毯全打没，只剩零星几个活的
    hail() { for (let k = 0; k < N; k++) { this.B[k] *= .002; this.M[k] *= .12; this.U[k] *= .1; this.F[k] = 0; } }

    // 水：把水沟当成一块深浅不一的海绵，深的地方好走。水量固定，挡住了水位就涨
    water(n) {
      const { bed, M, D, K, p, rock, r } = this, w = 1.72;
      for (let k = 0; k < N; k++) { const d = this.level - bed[k] - r.bulk * M[k]; D[k] = rock[k] ? -.6 : d; K[k] = rock[k] ? 1e-7 : d > 0 ? Math.pow(d, 5 / 3) + 1e-6 : 1e-6; }
      while (n--) for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
        const c = K[k], a = i ? (K[k - 1] + c) / 2 : c * 2, b = i < W - 1 ? (K[k + 1] + c) / 2 : c * 2, u = j ? (K[k - W] + c) / 2 : 0, d = j < H - 1 ? (K[k + W] + c) / 2 : 0;
        p[k] += w * ((a * (i ? p[k - 1] : 1) + b * (i < W - 1 ? p[k + 1] : 0) + (u && u * p[k - W]) + (d && d * p[k + W])) / (a + b + u + d) - p[k]);
      }
      let Q = 0; for (let j = 0, i = W >> 1; j < H; j++) { const k = j * W + i; Q += (K[k] + K[k + 1]) / 2 * (p[k] - p[k + 1]); } this.Q = Q;
      if (this.Q1) this.level = clamp(this.level + .12 * clamp(this.flow * this.Q1 / Math.max(Q, 1e-6) - 1, -.5, .5), -.8, .8);
      this.heat(2);
    }
    // 热：水往前流，边流边从水面散热；水少、水慢的地方凉得快，所以沟边比沟中间凉
    heat(n) {
      const { K, p, T, D, q, vx, vy, r, E } = this, air = this.mild(r.air, r.airWinter), h = this.mild(r.cool, r.coolWinter), mix = r.mix, g = this.Q1 ? 1 / this.Q1 : 1;
      while (n--) for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
        const k = j * W + i, c = K[k], pk = p[k];
        const l = ((i ? K[k - 1] + c : c * 4) / 2) * ((i ? p[k - 1] : 1) - pk), e = ((i < W - 1 ? K[k + 1] + c : c * 4) / 2) * ((i < W - 1 ? p[k + 1] : 0) - pk);
        const u = j ? (K[k - W] + c) / 2 * (p[k - W] - pk) : 0, d = j < H - 1 ? (K[k + W] + c) / 2 * (p[k + W] - pk) : 0;
        let q0 = 0, s = 0, m = 0, a = 0;
        if (l > 0) { q0 += l; s += l * (i ? T[k - 1] : this.source); } if (e > 0 && i < W - 1) { q0 += e; s += e * T[k + 1]; } if (u > 0) { q0 += u; s += u * T[k - W]; } if (d > 0) { q0 += d; s += d * T[k + W]; }
        if (i) { m++; a += T[k - 1]; } if (i < W - 1) { m++; a += T[k + 1]; } if (j) { m++; a += T[k - W]; } if (j < H - 1) { m++; a += T[k + W]; }
        let e2 = 0, ea = 0; if (E && E[k] && D[k] > 0) { for (const o of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) if (D[o] > .01) { const w = r.eddy * E[k] * Math.min(1, Math.min(D[k], D[o]) / .4) ** 1.5; e2 += w; ea += w * T[o]; } }
        T[k] = Math.max(0, D[k] > 0 ? (s + h * air + mix * a + ea) / (q0 + h + mix * m + e2) : a / m * .86 + air * .14);
        q[k] = q0 * g; vx[k] = (l - e) / 2 * g; vy[k] = (u - d) / 2 * g;
      }
    }
    // 生物：水一变，温度马上变；藻毯要好几天才跟上
    life(dt) {
      const { T, D, q, B, U, M, C, S, F, bed, rock, r } = this, sun = this.mild(1, .92), cv = this.cover, lag = 1 - Math.exp(-dt / 4); this.day += dt;
      for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
        const t = T[k], x = (i + .5) / W, light = rock[k] || cv && x > cv[0] && x < cv[1] ? 0 : sun, wet = smooth(-.14, .02, this.level - bed[k]), hot = smooth(74.5, 77, t);
        let b = B[k], m = M[k], f = F[k];
        // 靠光吃饭的一层：没有光就被水冲走，七十度的地方约 40 小时少一半，越凉的地方越慢；长回来慢得多
        const ok = span(t, 3, 10, 72, 75.5) * light * wet, loss = r.wash * Math.max(.05, Math.pow(2, (Math.min(t, 74) - 70) / 14));
        b += dt * (b * ((r.grow * loss + .02) * ok * (1 - b / 5) - loss - 2.2 * hot) + (2e-4 + .012 * ((i ? B[k - 1] : 0) + (i < W - 1 ? B[k + 1] : 0) + (j ? B[k - W] : 0) + (j < H - 1 ? B[k + W] : 0))) * ok); // 最后一截：水带来的零星几个，和从隔壁爬过来的
        // 底毯：不靠光也能撑很久
        U[k] = clamp(U[k] + dt * (.05 * b * span(t, 36, 46, 70, 74) * (1 - U[k]) - U[k] * (.004 + 1.5 * smooth(75, 78, t))));
        // 厚度：慢水里越长越厚，长到露出水面为止；厚了就把水挤到别处去
        m += dt * (r.thicken * b * span(t, 20, 36, 60, 72) * smooth(-.05, .02, D[k]) * (1 - m) - m * (r.thin + r.scour * smooth(.02, .07, q[k]) + 1.2 * hot));
        // 水蝇：只在露出水面、四十度以下的厚毯子上产卵；幼虫一路吃藻毯，水漫回来就没有新卵，热水一来全死
        if (D[k] < .04 && t > 17 && t < 40 && m > .4 && wet > .3 && !rock[k] && f < .3) {
          const near = Math.max(i ? F[k - 1] : 0, i < W - 1 ? F[k + 1] : 0, j ? F[k - W] : 0, j < H - 1 ? F[k + W] : 0);
          if (this.random() < (near > .3 ? .5 : r.eggs) * dt) { f = .6 + .4 * this.random(); this.G[k] = 0; }
        }
        const g = this.G[k], up = r.hatch ? smooth(r.hatch - 1, r.hatch + 1.5, g) * (1 - smooth(16, 19, g)) : 1, off = r.hatch ? .6 * smooth(23, 26, g) : 0; // 正在吃的幼虫有几分；该飞走的走掉
        f -= dt * f * (.07 * up + off + 6 * smooth(41, 45, t) + .5 * (1 - smooth(.04, .14, m)) + .4 * (1 - smooth(10, 16, t))); f = f < .004 ? 0 : clamp(f);
        m -= dt * r.eat * up * f * smooth(.02, .2, m); b -= dt * .15 * up * f * b;
        B[k] = clamp(b, 0, 1.2); M[k] = clamp(m); F[k] = f; this.G[k] = f ? this.G[k] + dt : 0; C[k] += (t - C[k]) * lag;
        // 粉色细丝：八十多度的急流里才有
        S[k] = clamp(S[k] + dt * (.25 * span(t, 79, 83, 90, 94) * smooth(.012, .03, q[k]) * (1 - S[k]) - S[k] * (.02 + .8 * (1 - span(t, 76, 80, 91, 95)))));
      }
    }
    step(dt) { this.water(6); this.life(dt); }
    at(x, y) { return clamp(y * H | 0, 0, H - 1) * W + clamp(x * W | 0, 0, W - 1); }
    // V 的尖角：73 度线在水沟里最靠下游的那一点
    tip(t = 73) { let best = -1, y = .5; for (let j = 0; j < H; j++) for (let i = W - 1; i > best; i--) { const k = j * W + i; if (this.T[k] > t && this.D[k] > 0) { best = i; y = (j + .5) / H; break; } } return { x: (best + 1) / W, y }; }
  }
  Object.assign(Spring, { shape, bedAt, fbm, smooth, clamp });
  root.Spring = Spring; if (typeof module !== 'undefined') module.exports = Spring;
})(typeof window !== 'undefined' ? window : globalThis);

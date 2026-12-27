// 切开看：在毯子上切一刀，拿氧气针往下扎，让太阳走，或者用手遮住光
import { CUT_FS } from './cutgl.js';
import { Mat, sunlight, dayTimes } from './mat.js';
import { nameHour } from './sky.js';
import { clamp, smooth } from './land.js';

const $ = id => document.getElementById(id), WIDE = 15, TIGHT = .07, DEEP = 2.5, ROWS = 26, COLS = 144;
export const o2 = c => Math.max(0, Math.round(c < 100 ? c : c / 10) * (c < 100 ? 1 : 10));
export const times = (c, w) => { const n = c / w; return c < 1 ? '一点都没有' : n < .08 ? '几乎没有了' : n < .75 ? '比水里还少' : n < 1.5 ? '和水里差不多' : `水里的 ${n < 3 ? n.toFixed(1).replace('.0', '') : Math.round(n)} 倍`; };

export class Cut {
  constructor(view, host) {
    const { G, gl, T } = view; Object.assign(this, { view, host, on: false, bubs: [], buf: new Float32Array(14 * 4), P: G.prog('cut', G.FULL, CUT_FS) });
    { const d = this.noise = new Uint8Array(512 * 512 * 4), f = G.fbo([T.tG]); G.to(f); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, d); f.free(); }
    const ink = this.ink = $('ink'), at = new Map(); let pin = 0, mid = null, moved = 0; const spot = e => [e.clientX, e.clientY];
    ink.addEventListener('pointerdown', e => { ink.focus({ preventScroll: true }); try { ink.setPointerCapture(e.pointerId); } catch { } at.set(e.pointerId, spot(e)); moved = 0; if (at.size === 1 && e.pointerType !== 'mouse') this.aim(e.clientX, e.clientY - 46); if (at.size === 2) { const [a, b] = [...at.values()]; pin = Math.hypot(a[0] - b[0], a[1] - b[1]); mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; } });
    ink.addEventListener('pointermove', e => {
      const p = at.get(e.pointerId); if (e.pointerType === 'mouse') { if (p) { this.pan(e.clientX - p[0], e.clientY - p[1]); at.set(e.pointerId, spot(e)); } return this.aim(e.clientX, e.clientY); } if (!p) return; at.set(e.pointerId, spot(e));
      if (at.size === 1) this.aim(e.clientX, e.clientY - 46); else { const [a, b] = [...at.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; this.pan(m[0] - mid[0], m[1] - mid[1]); if (pin > 20) this.zoom(pin / d, ...m); pin = d; mid = m; }
    });
    const up = e => { at.delete(e.pointerId); }; ink.addEventListener('pointerup', up); ink.addEventListener('pointercancel', up); ink.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 33 : 1) * (e.ctrlKey ? .01 : .0016), -.4, .4)), e.clientX, e.clientY); }, { passive: false }); ink.addEventListener('contextmenu', e => e.preventDefault());
    $('run').onclick = () => { this.palm(false); this.go = this.go ? 0 : 1; this.stop = null; this.face(); }; $('palm').onclick = () => this.palm(!this.hand); $('shutcut').onclick = () => host.close();
    const day = $('daymap'); day.onclick = e => { const b = day.getBoundingClientRect(), h = (e.clientX - b.x) / b.width * 24; this.palm(false); this.stop = h > this.hour + .1 ? h : h + 24; this.go = 2; this.face(); };
  }
  // 和着色器里的 top 一样：表面的高低
  g(u, v, c) { const s = this.seed; u = (u + s - Math.floor(u + s)) * 512 - .5; v = (v + s - Math.floor(v + s)) * 512 - .5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, d = this.noise, at = (p, q) => d[((q & 511) * 512 + (p & 511)) * 4 + c]; return ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 255; }
  top(x) { const r = this.thick < .5 ? .3 : 1; return ((this.g(x / 23, 0, 0) - .5) * 2.1 + (this.g(x / 7.1 + .3, .3, 3) - .5) * .75) * r * (.6 + .65 * Math.max(this.kind[1], this.kind[2])) + (this.g(x * .10, 0, 0) - .5) * .22 * r + (this.g(x / 1.6, 0, 0) - .5) * .10 * r; }

  // q：这一点的情况；extra：黑布盖着没有、金刚砂埋了多深
  open(q, { hour, day, covered = false, grit = null }) {
    const bio = Math.max(q.B, q.U); this.q = q; this.seed = ((q.x * 7.31 + q.z * 3.17) % 1 + 1) % 1; this.T = q.T; this.thick = bio > .12 ? 47 * q.M + 1.1 + 1.6 * bio : .14; this.kind = [smooth(.08, .4, q.U), smooth(58, 47, q.C), smooth(41, 31, q.C), q.wet ? 1 : 0]; this.covered = covered; this.grit = grit; this.hour = hour; this.day = day; this.gloom = this.host.gloom();
    const m = this.mat = new Mat({ T: q.T, B: q.B, thick: this.thick, wet: q.wet }); this.crawl = 0; for (let h = hour - 26; h < hour; h += 1 / 30) { const I = this.lightAt(h); m.run(120, I); this.creep(120, I); }
    this.dark = 0; for (let h = hour; h > hour - 14 && this.lightAt(h) < .01; h -= .1) this.dark += .1;
    const W = innerWidth, H = innerHeight; this.span = W < 700 ? 8 : WIDE; this.cx = 0; this.cy = this.top(0) - .20 * this.span * H / W; this.want = { span: this.span, cx: this.cx, cy: this.cy }; this.bubs = []; this.tip = null; this.seen = null; this.go = 0; this.stop = null; this.hand = false; this.held = 0; this.num = null; this.still = 0; this.on = true; this.map = new Float32Array(COLS * ROWS).fill(-1); this.paint(); this.face(); $('laneh').hidden = false; $('laneh').style.textAlign = hour > 12 ? 'left' : 'right'; this.words = '';
    const z0 = this.thick > .5 ? .45 : .05; this.tip = [0, this.top(0) - z0]; this.aimed = [...this.tip]; this.aimPx = this.px(...this.tip); this.touched = false;
  }
  lightAt(h) { return this.covered ? 0 : sunlight(this.day + Math.floor(h / 24), ((h % 24) + 24) % 24) * (1 - .55 * this.gloom); }
  get light() { return this.lightAt(this.hour); }
  creep(sec, I) { const on = this.kind[0] > .3 && this.T > 42; this.crawl = clamp(this.crawl + sec * (on && I < .015 ? 1 / 14000 : -1 / 5000)); }

  /* ── 看哪儿 ── */
  mm(px, py) { const W = innerWidth, H = innerHeight, k = this.span / W; return [this.cx + (px - W / 2) * k, this.cy - (py - H / 2) * k]; }
  px(x, y) { const W = innerWidth, H = innerHeight, k = W / this.span; return [W / 2 + (x - this.cx) * k, H / 2 - (y - this.cy) * k]; }
  keep() { const w = this.want, h = w.span * innerHeight / innerWidth; w.span = clamp(w.span, TIGHT, WIDE); w.cx = clamp(w.cx, -16, 16); w.cy = clamp(w.cy, -(this.thick + 4) + h * .2, 2.4 + h * .1 - h * .2); }
  pan(dx, dy) { const k = this.span / innerWidth; this.want.cx -= dx * k; this.want.cy += dy * k; this.keep(); this.cx = this.want.cx; this.cy = this.want.cy; }
  zoom(f, px = innerWidth / 2, py = innerHeight / 2) { const w = this.want; if (f > 1 && w.span >= WIDE * .999) { this.out = (this.out || 0) + Math.log(f); if (this.out > 1.1) this.host.close(); return; } this.out = 0; const s = clamp(w.span * f, TIGHT, WIDE), k = s / w.span, W = innerWidth, H = innerHeight, x = w.cx + (px - W / 2) * w.span / W, y = w.cy - (py - H / 2) * w.span / W; w.cx = x + (w.cx - x) * k; w.cy = y + (w.cy - y) * k; w.span = s; this.keep(); }
  aim(px, py) { this.touched = true; this.aimed = this.mm(px, py); this.aimPx = [px, py]; }
  key(e) { const k = e.code, s = this.span * .012; if (k === 'Escape') return this.host.close(); if (k === 'Equal' || k === 'NumpadAdd') return this.zoom(.75); if (k === 'Minus' || k === 'NumpadSubtract') return this.zoom(1.33); if (e.target instanceof Element && e.target.closest('button')) return; if (k === 'Space') { e.preventDefault(); return $('run').click(); } const d = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[k]; if (!d) return; e.preventDefault(); this.touched = true; this.aimed = [this.aimed[0] + d[0] * s, this.aimed[1] + d[1] * s]; this.aimPx = null; const [x, y] = this.px(...this.aimed); if (x < 40 || x > innerWidth - 40) this.want.cx += d[0] * s * 3; if (y < 40 || y > innerHeight - 190) this.want.cy += d[1] * s * 3; this.keep(); }

  /* ── 让时间走 ── */
  palm(v) { if (v === this.hand) return; if (v && this.light < .05) return; this.hand = v; this.go = 0; this.stop = null; if (v) { this.held = 0; const d = this.depth(); this.from = d > .15 && d < 1.6 && this.mat.at(d) > 150 ? d : this.mat.peak.z; this.was = this.mat.at(this.from); this.done = false; } this.face(); }
  face() { $('run').textContent = this.go ? '停下' : '让太阳走'; $('run').setAttribute('aria-pressed', !!this.go); $('palm').textContent = this.hand ? '把手拿开' : '用手遮住光'; $('palm').setAttribute('aria-pressed', this.hand); $('palm').disabled = !this.hand && this.light < .05; }
  depth() { return this.tip ? this.top(this.tip[0]) - this.tip[1] : 0; }
  forward(sec) { // 时间往前走这么多秒
    for (let left = sec; left > 0;) { const h = Math.min(60, left); left -= h; if (this.go) { this.hour += h / 3600; if (this.stop && this.hour >= this.stop) { this.hour = this.stop; this.go = 0; left = 0; } if (this.hour >= 24) { this.hour -= 24; if (this.stop) this.stop -= 24; this.day++; this.host.night(); } } const I = this.hand ? 0 : this.light; this.mat.run(h, I); this.creep(this.go ? h : 0, this.light); if (this.go) { this.dark = this.light < .01 ? this.dark + h / 3600 : 0; const c = Math.min(COLS - 1, this.hour * 6 | 0); for (let r = 0; r < ROWS; r++) this.map[r * COLS + c] = this.mat.at((r + .5) / ROWS * DEEP); this.fresh = true; $('laneh').hidden = true; } }
  }
  tick(dt) {
    const k = 1 - Math.exp(-dt * 11), w = this.want; this.span *= Math.pow(w.span / this.span, k); this.cx += (w.cx - this.cx) * k; this.cy += (w.cy - this.cy) * k; if (this.aimPx) this.aimed = this.mm(...this.aimPx);
    const was = !!this.go; if (this.go) { this.forward(dt * (this.go > 1 ? 7200 : 3000)); this.host.clock(this.day, this.hour); $('palm').disabled = this.light < .05; if (!this.go) this.face(); } else this.forward(dt * 20);
    if (this.hand) { this.held += dt * 20; const c = this.mat.at(this.from); if (!this.done && c < this.was * .1) { this.done = true; this.host.shaded({ sec: this.held, from: this.was, to: c, z: this.from }); } if (this.light < .05) this.palm(false); } if (was && !this.go) this.host.settle();
    if (this.tip) { const e = 1 - Math.exp(-dt * 16), m = Math.hypot(this.aimed[0] - this.tip[0], this.aimed[1] - this.tip[1]) / this.span; this.tip = [this.tip[0] + (this.aimed[0] - this.tip[0]) * e, this.tip[1] + (this.aimed[1] - this.tip[1]) * e]; this.still = m < .012 ? this.still + dt : 0; const z = this.depth(), c = this.mat.at(z); this.num = this.num == null ? c : this.num + (c - this.num) * (1 - Math.exp(-dt * 9)); if (z > 0) this.seen = this.seen ? [Math.min(this.seen[0], z), Math.max(this.seen[1], z)] : [z, z]; if (this.still > .45 && this.touched) this.host.read(this.info(z)); }
    this.fizz(dt); if (this.fresh && (this.tickd = (this.tickd || 0) + 1) % 4 === 0) { this.fresh = false; this.paint(); }
  }
  info(z) { const m = this.mat; return { z, C: m.at(z), water: m.water, light: this.light * m.lit(z), share: m.lit(z), day: this.light, hour: this.hour, green: m.green, T: this.T, U: this.q.U, thick: this.thick, dark: this.covered ? 0 : this.dark, crawl: this.covered ? 0 : this.crawl, span: this.span, hand: this.hand, grit: this.grit, peak: m.peak }; }
  // 气泡：氧气多得溶不下了，在半毫米深的地方鼓出来，顶出表面，飘走
  fizz(dt) {
    const m = this.mat, rich = smooth(380, 950, m.at(.45)) * (this.q.wet ? 1 : 0), B = this.bubs; this.next = (this.next ?? .2) - dt * rich * (this.go ? 3 : 1); if (this.next < 0 && B.length < 14) { this.next = .25 + .7 * Math.random(); const x = this.cx + (Math.random() - .5) * Math.max(4, this.span * 1.1); B.push({ x, d: .18 + .5 * Math.random() ** 2, r: .012, max: .07 + .26 * Math.random() ** 2, up: 0, a: 1, w: Math.random() * 6 }); }
    for (let i = B.length - 1; i >= 0; i--) { const b = B[i], f = this.go ? 3 : 1; if (!b.up) { b.r += dt * f * (.055 * rich * (.4 + b.max * 2) - .02 * (1 - rich)); b.d -= dt * f * .02 * rich; b.y = this.top(b.x) - b.d + b.r * .7; if (b.r < .008) { B.splice(i, 1); continue; } if (b.r > b.max) b.up = .01; } else { b.up = Math.min(7, b.up + dt * 9 * Math.sqrt(b.r / .2)); b.y += b.up * dt; b.x += Math.sin(this.view.G ? performance.now() * .006 + b.w : 0) * dt * .35 * Math.min(1, b.up); if (b.y > this.cy + this.span) B.splice(i, 1); } }
  }

  /* ── 画 ── */
  draw(time) {
    const { view: v, P } = this, { G } = v, I = this.hand ? this.light * .03 : this.light, night = smooth(.10, .0, this.light); this.shown = (this.shown ?? I) + (I - (this.shown ?? I)) * .2; this.buf.fill(0); this.bubs.forEach((b, i) => this.buf.set([b.x, b.y, b.r, smooth(.008, .03, b.r)], i * 4)); const gr = this.grit; G.to(null, v.w, v.h);
    P.use({ ...v.T, time: time % 3600, size: [v.w, v.h], seat: [this.cx, this.cy, this.span], body: [this.q.C, this.thick, this.mat.green, this.mat.live], kind: this.kind, state: [this.shown, this.mat.fade, this.crawl, night], grit: gr ? [gr.z, 1, 0, 0] : [0, 0, 0, 0], bub: this.buf, seed: this.seed }); G.full(); this.pen();
  }
  names() { const q = this.q, m = this.mat, t = this.thick, L = []; if (m.green) L.push([0, m.green, q.C > 58 ? '聚球藻，靠光' : q.C > 41 ? '聚球藻和丝状蓝细菌' : '丝状蓝细菌和眉藻']); if (this.kind[0] > .3 && t > 1.5) { const e = Math.min(t, 4.5); L.push([Math.max(.1, m.green), e, '橙红的底毯']); if (t > 7) L.push([e + .4, Math.min(t, 40), '老毯子，正在烂掉']); } else if (!m.green && t > .5) L.push([0, t, '没了绿层的毯子']); if (t < .5) L.push([0, t, '薄薄一层细菌']); L.push([t, t + 6, '硅华']); return L; }
  pen() { // 针、氧气曲线、每一层的名字
    const c = this.ink, d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); const F = '"PingFang SC","Microsoft YaHei",sans-serif', low = H - $('dock').offsetHeight - 26, small = W < 700, out = (t, x, y, a = 'left') => { g.textAlign = a; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#06161ccc'; g.strokeText(t, x, y); g.fillStyle = '#f4f8f6'; g.fillText(t, x, y); };
    g.textBaseline = 'middle'; g.font = `600 ${small ? 14 : 16}px ${F}`; const lx = small ? 14 : 30, sx = this.mm(lx, 0)[0], s = this.top(sx), k = W / this.span; for (const [a, b, n] of this.names()) { let y0 = this.px(0, s - a)[1], y1 = this.px(0, s - b)[1]; const Y0 = Math.max(y0, 92), Y1 = Math.min(y1, low); if (Y1 - Y0 < 17) continue; g.strokeStyle = '#06161c99'; g.lineWidth = 5; g.beginPath(); g.moveTo(lx, Y0 + 3); g.lineTo(lx, Y1 - 3); g.stroke(); g.strokeStyle = '#f4f8f6'; g.lineWidth = 2; g.stroke(); out(n, lx + 11, clamp((Y0 + Math.min(Y1, Y0 + 260)) / 2, Y0 + 9, Y1 - 9)); }
    // 氧气曲线：针走过的深度才有
    const m = this.mat, tip = this.tip; if (this.seen && tip) { const t0 = this.top(tip[0]), full = 1200, pw = small ? W * .30 : Math.min(300, W * .22), X = W - pw - (small ? 12 : 34), y0 = this.px(0, t0)[1], yz = z => y0 + z * k, a = this.seen[0] < .5 ? -.25 : this.seen[0], b = this.seen[1], bt = Math.max(74, y0 - 40), hd = bt + 32, yb = Math.min(low, yz(Math.max(b, .3))); if (yb > hd + 12) {
        g.fillStyle = '#06161ca8'; g.beginPath(); g.roundRect(X - 10, bt, pw + 20, yb - bt + 10, 8); g.fill(); g.save(); g.beginPath(); g.rect(X - 10, hd, pw + 20, yb - hd + 8); g.clip(); const xw = X + m.water / full * pw; g.setLineDash([4, 4]); g.strokeStyle = '#9fc3c8'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xw, hd); g.lineTo(xw, yb); g.stroke(); g.setLineDash([]); g.beginPath(); let first = true; for (let i = 0; i <= 90; i++) { const z = a + (b - a) * i / 90, x = X + clamp(m.at(z) / full) * pw, y = yz(z); if (first) { g.moveTo(X, y); first = false; } g.lineTo(x, y); } g.lineTo(X, yz(b)); g.closePath(); g.fillStyle = '#7fd8ea55'; g.fill(); g.beginPath(); for (let i = 0; i <= 90; i++) { const z = a + (b - a) * i / 90; g.lineTo(X + clamp(m.at(z) / full) * pw, yz(z)); } g.strokeStyle = '#b8f0fb'; g.lineWidth = 2.5; g.stroke(); const z = this.depth(); if (z > -.3) { g.fillStyle = '#ffd257'; g.beginPath(); g.arc(X + clamp(m.at(z) / full) * pw, yz(z), 5, 0, 7); g.fill(); } g.restore(); g.font = `600 ${small ? 13 : 15}px ${F}`; const yl = bt + 17; out(small ? '氧气' : '氧气有多少', X, yl); if (!small) { g.font = `500 14px ${F}`; g.fillStyle = '#c5dcdf'; g.textAlign = 'right'; g.fillText('虚线：水里的', X + pw, yl); } } }
    // 氧气针：一根拉得极细的玻璃管
    if (tip) { const [x, y] = this.px(...tip), L = Math.hypot(W, H), a = small ? -1.25 : -1.02, cs = Math.cos(a), sn = Math.sin(a), w1 = 15; g.save(); g.translate(x, y); g.rotate(a); const gr = g.createLinearGradient(0, -w1, 0, w1); gr.addColorStop(0, '#e9f6f7d8'); gr.addColorStop(.35, '#a9cdd366'); gr.addColorStop(.7, '#7fa9b255'); gr.addColorStop(1, '#dff1f3b8'); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(150, -2.5, 330, -w1); g.lineTo(L, -w1); g.lineTo(L, w1); g.lineTo(330, w1); g.quadraticCurveTo(150, 2.5, 0, 0); g.fillStyle = gr; g.fill(); g.strokeStyle = '#f3fbfcb0'; g.lineWidth = 1; g.stroke(); g.beginPath(); g.moveTo(26, 0); g.lineTo(L, 0); g.strokeStyle = '#c9a24a'; g.lineWidth = 1.6; g.stroke(); g.restore(); g.beginPath(); g.arc(x, y, 6, 0, 7); g.strokeStyle = '#06161c'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#ffd257'; g.lineWidth = 2; g.stroke(); void cs; void sn; }
    // 比例尺
    const step = [5, 2, 1, .5, .2, .1, .05, .02, .01].find(v => v * k < W * (small ? .3 : .16)) || .01, bx = small ? 14 : 30, by = low + 6; g.strokeStyle = '#06161ccc'; g.lineWidth = 6; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + step * k, by); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.font = `600 15px ${F}`; out(step >= .1 ? `${step} 毫米` : `${Math.round(step * 1000)} 微米`, bx + step * k + 9, by);
    this.read();
  }
  read() { // 针旁边的数，和底下那句话
    const z = this.depth(), m = this.mat, [x, y] = this.px(...this.tip), el = $('cutnum'), C = this.num, share = Math.round(m.lit(z) * 100), W = innerWidth, dark = this.light < .015 || this.hand; const t = `<b>${o2(C)}<small>微摩尔氧气</small></b>${z <= 0 ? '还在表面以上' : `${z < .995 ? z.toFixed(2) : z.toFixed(1)} 毫米深`}，${times(C, m.water)}${z > 0 && !dark ? `<br>光还剩${share < 1 ? '不到 1' : ` ${share}`}%` : ''}`; if (el.innerHTML !== t) el.innerHTML = t; const w = el.offsetWidth, h = el.offsetHeight, X = x - w - 24 > 8 ? x - w - 24 : Math.min(W - w - 8, x + 28); el.style.transform = W < 700 ? `translate(${W - w - 10}px,${innerHeight - $('dock').offsetHeight - h - 20}px)` : `translate(${X.toFixed(1)}px,${clamp(y - h / 2, 66, innerHeight - $('dock').offsetHeight - h - 40).toFixed(1)}px)`;
    const s = this.hand ? `遮了 ${this.held < 60 ? `${Math.round(this.held)} 秒` : `${Math.floor(this.held / 60)} 分 ${Math.round(this.held % 60)} 秒`}。${this.done ? '氧气掉了九成。把手拿开，它马上又涨回来。' : '没了光，产氧停了，呼吸没停。'}` : this.tell(z, dark); if (s !== this.words) { this.words = s; $('cutsay').textContent = s; } const w2 = `${Math.floor(this.hour)} 点　${nameHour(((this.day % 365) + 365) % 365, this.hour)}`; if ($('cuthour').textContent !== w2) $('cuthour').textContent = w2; this.dot();
  }
  tell(z, dark) {
    const { thick: t, kind: k, T, q } = this, m = this.mat, g = m.green, n = this.grit; if (n && n.z > .02 && Math.abs(z - n.z) < Math.max(.12, this.span * .01)) return `一粒粒黑的是你撒的金刚砂。${n.days} 天，埋到了 ${n.z.toFixed(1)} 毫米深。`; if (z < 0) return q.wet ? '还在水里。往下扎，扎进毯子里看看。' : '这块毯子露在水外头。往下扎扎看。'; if (z > t) return '硅华。泉水里的硅一层层结成的石头，毯子就长在它上面。'; if (t < .5) return T > 74 ? '太烫了，靠光的住不下。只有薄薄一层不靠光的细菌，趴在硅华上。' : '这儿还没长起来，只有薄薄一层细菌。';
    if (this.covered && z < Math.max(g, .5)) return '黑布底下没有光，和夜里一样：没人产氧，剩下的早用光了。橙粉色的细丝也爬到了上面。';
    if (!g && z < 2) return '绿的那层没了，剩下的是不靠它也能撑很久的底毯。'; if (this.crawl > .35 && z < .45) return '橙粉色的细丝夜里爬上来了。毯子里没了氧气，它们就往表面凑，这儿还有一点。'; if (z < g) return dark ? '绿的还在，只是歇着。没有光，它们不产氧，靠白天攒下的东西过夜。' : this.span < .5 && q.C > 50 ? z > .38 && z < .85 && this.light > .7 ? '一根短杆就是一个聚球藻。正午前后，这一带的都竖了起来。' : '一根短杆就是一个聚球藻，几微米长。它们正晒着太阳产氧。' : k[2] > .5 && z < .35 ? '最上面的眉藻裹着一层褐色的鞘，能挡紫外线。' : this.bubs.length ? '绿的这层晒着太阳产氧。氧气多得溶不下，鼓成了气泡。' : '绿的这层晒着太阳产氧。光越往下越少。'; if (z < 4.6) return dark ? '橙红的底毯。这会儿一点氧气都没有，住在这儿的细菌也不需要。' : '橙红的底毯，丝状的细菌住这儿。它们不产氧，靠上面漏下来的东西过活。'; return '越往下越老。这儿没有光，也没有氧气，老毯子被一点点拆掉，又变回水里的养分。';
  }
  paint() { // 一天的氧气：横着是钟点，竖着是深度
    const c = $('daymap'), g = c.getContext('2d'), im = new ImageData(COLS, ROWS); for (let i = 0; i < COLS * ROWS; i++) { const v = this.map[i], u = clamp(v / 1100); let r = 34, G = 56, b = 64; if (v >= 0) { const s = u < .12 ? u / .12 : 1, t = clamp((u - .12) / .88); r = 6 + 24 * s + 200 * t ** 1.3; G = 14 + 86 * s + 145 * t; b = 24 + 116 * s + 112 * t; } else if (((i % COLS) + (i / COLS | 0)) % 4 === 0) { r = 48; G = 72; b = 80; } im.data.set([r, G, b, 255], i * 4); } c.width = COLS; c.height = ROWS; g.putImageData(im, 0, 0);
  }
  dot() { const f = this.hour / 24 * 100, t = dayTimes(this.day), a = $('now'); a.style.left = f.toFixed(2) + '%'; a.classList.toggle('moon', this.hour < t.rise || this.hour > t.set); }
}

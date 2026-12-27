// 画面的总管：烤贴图、排好每一帧先画什么后画什么
import { open, m4, v3 } from './gl.js';
import { EW, EH, X0, Z0, LX, LZ, CELL, HU, FULL, extend, outskirts, sheet, weave, base, clamp, smooth, meadow } from './land.js';
import { TILE, BAKE, GROUND_VS, GROUND_FS, LAND_VS, LAND_FS } from './ground.js';
import { WAVE, WATER_VS, WATER_FS } from './water.js';
import { STEAM, DOWN, RISE, BLUR, FINAL, SKY_VS, SKY_FS } from './post.js';
import { SUN, LIE } from './glsl.js';

export class View {
  constructor(canvas, place, { fine = 4096, G = open(canvas) } = {}) {
    this.G = G; this.place = place; const gl = this.gl = G.gl, own = place.shaders || {}, tall = this.tall = !!own.LIE; G.swap = tall ? [LIE, own.LIE] : null; this.canvas = canvas; this.milk = place.milk || [0, 0, 0, 0]; this.scale = 1; this.things = []; this.rocks = new Float32Array(12); this.pokes = []; this.near = 0; this.air = [0, 0, 0, 0]; this.sun = SUN; this.beam = [3.35, 3.08, 2.62]; this.day = [0, 0, 1, 0]; this.torch = 0; this.grit = [0, 0, 0, 0]; this.fizz = 1;
    const P = this.P = {}; for (const [n, vs, fs] of [['grain', 0, TILE.grain], ['gravel', 0, TILE.gravel], ['mat', 0, TILE.mat], ['wavy', 0, TILE.wave], ['slope', 0, TILE.slope], ['up', 0, BAKE.up], ['lic', 0, own.LIC || BAKE.lic], ['height', 0, own.HEIGHT || BAKE.height], ['relief', 0, own.RELIEF || BAKE.relief], ['pack', 0, BAKE.pack], ['wave', 0, WAVE], ['ground', own.GROUND_VS || GROUND_VS, own.GROUND_FS || GROUND_FS], ['land', LAND_VS, own.LAND_FS || LAND_FS], ['water', own.WATER ? 0 : WATER_VS, own.WATER || WATER_FS], ['sky', SKY_VS, SKY_FS], ['steam', 0, STEAM], ['down', 0, DOWN], ['rise', 0, RISE], ['blur', 0, BLUR], ['final', 0, FINAL]]) P[n] = G.prog(n, vs || G.FULL, fs);
    gl.disable(gl.DITHER); gl.depthFunc(gl.LEQUAL);
    // 小贴图
    const T = this.T = {}, bake = (p, t, u = {}) => { const all = [].concat(t), f = G.fbo(all); G.to(f); P[p].use(u); G.full(); for (const q of all) if (q.mip) q.mips(); f.free(); return t; };
    T.tG = bake('grain', G.tex('rgba8', 512, 512, { repeat: true, mip: true })); T.tS = bake('gravel', G.tex('rgba8', 1024, 1024, { repeat: true, mip: true, sharp: 8 })); T.tSn = bake('slope', G.tex('rgba8', 1024, 1024, { repeat: true, mip: true, sharp: 8 }), { src: T.tS, kind: 0 });
    T.tM = bake('mat', G.tex('rgba8', 1024, 1024, { repeat: true, mip: true, sharp: 8 })); T.tMn = bake('slope', G.tex('rgba8', 1024, 1024, { repeat: true, mip: true, sharp: 8 }), { src: T.tM, kind: 1 }); T.tW = bake('wavy', G.tex('rgba8', 512, 512, { repeat: true, mip: true, sharp: 4 }));
    // 模型的数据，和放大四倍以后的
    this.raw = [0, 1, 2].map(() => new Float32Array(EW * EH * 4)); this.small = this.raw.map(() => G.tex('rgba16f', EW, EH)); if (tall) { this.raw.push(new Float32Array(EW * EH * 4)); this.small.push(G.tex('rgba32f', EW, EH, { near: true })); } const up = [0, 1, 2].map(() => G.tex('half4', EW * 4, EH * 4)); this.up = G.fbo(up); [T.uA, T.uB, T.uC] = up; this.hot = new Uint8Array(EW * EH * 4); T.tT = G.tex('rgba8', EW, EH, { mip: true });
    // 大图
    const bw = this.bw = Math.min(fine, gl.getParameter(gl.MAX_TEXTURE_SIZE)), bh = this.bh = Math.round(bw * LZ / LX); T.tK = G.tex('rgba8', bw, bh, { mip: true, sharp: 8 }); T.tH = G.tex('rg16f', bw, bh, { mip: true }); T.tN = G.tex('rgba8', bw, bh, { mip: true, sharp: 8 }); if (tall) T.tQ = G.tex('rgba8', bw, bh, { mip: true, sharp: 8 }); this.bake = bake;
    const e = new Uint8Array(512 * 512 * 4); for (let j = 0, k = 0; j < 512; j++) for (let i = 0; i < 512; i++, k += 4) e[k] = 255 * meadow((i + .5) / 6.4 - 40, (j + .5) / 6.4 - 40); T.tE = G.tex('rgba8', 512, 512, { data: e, mip: true });
    // 水波
    const ww = 704, wh = Math.round(ww * LZ / LX); this.wave = [0, 1].map(() => { const t = G.tex('rg16f', ww, wh); return G.fbo([t]); }); for (const f of this.wave) { G.to(f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    // 网格
    let m; const line = (a, b, u, v, fine, wide) => { const L = [], n = (p, q, s) => { const c = Math.max(1, Math.round((q - p) / s)); for (let i = 0; i < c; i++) L.push(p + (q - p) * i / c); }; n(a, u, wide); n(u, v, fine); n(v, b, wide); L.push(b); return L; }; this.inner = tall ? [.0115, .021].map(f => { m = weave(line(X0, X0 + LX, -.3, 6.4, f, .036), line(Z0, Z0 + LZ, .02, 2.66, f, .036)); return G.mesh(m.attrs, m.index); }) : [2, 3].map(k => { const a = 800 / k | 0, b = 230 / k | 0; m = sheet(a, b, X0, Z0, LX / (a - 1), LZ / (b - 1)); return G.mesh(m.attrs, m.index); }); // 三角形太碎，核显要把一个像素算好几遍
    m = sheet(232, 232, -1, -1, 2 / 231, 2 / 231); for (const k in m.attrs) { const a = m.attrs[k][1]; if (a.length === 232 * 232 * 2) for (let i = 0; i < a.length; i++) a[i] = 199.5 * (.42 * a[i] + .58 * a[i] ** 3); } this.patch = G.mesh(m.attrs, m.index); // 跟着眼睛走的那片：中间密，外面稀
    m = outskirts(); this.outer = G.mesh(m.attrs, m.index); m = sheet(560, 162, X0, Z0, LX / 559, LZ / 161); this.sea = G.mesh(m.attrs, m.index);
    // 影子
    this.sh = [2048, 1024].map(n => { const t = G.tex('shadow', n, n); return G.fbo([], t); }); const box = []; for (const x of [-6.6, 9.2]) for (const y of [-.4, 3.2]) for (const z of [-5.2, 4.7]) box.push([x, y, z]); this.aim = sun => { this.sun = sun; const c = [1.3, 1, 0], lv = m4.look(v3.add(c, sun, 20), sun.map(v => -v)); let hw = 0, hh = 0; for (const p of box) { const q = m4.apply(lv, p); hw = Math.max(hw, Math.abs(q[0])); hh = Math.max(hh, Math.abs(q[1])); } this.m1 = m4.mul(m4.ortho(hw, hh, 1, 40), lv); this.stale = true; }; this.aim(SUN);
  }
  // 模型变了（放了石头、水位动了）就把数据送上去
  fields(s) {
    this.s = s; const { G, gl, T } = this; extend(s, this.raw); this.small.forEach((t, i) => t.put(this.raw[i])); G.to(this.up); this.P.up.use({ tA: this.small[0], tB: this.small[1], tC: this.small[2] }); G.full();
    const [hot0, hot1] = this.place.steam || [52, 38], h = this.hot, a = this.raw[0], N = EW, bl = this.bl ||= new Float32Array(EW * EH), b2 = this.b2 ||= new Float32Array(EW * EH); for (let k = 0; k < bl.length; k++) bl[k] = a[k * 4 + 1] > 0 ? clamp((a[k * 4] - hot0) / hot1) : 0; for (const [i, j, v] of this.place.vents || []) bl[j * EW + i] = v * 9;
    for (let r = 0; r < 2; r++) { for (let j = 0; j < EH; j++) { let s = 0; for (let i = -5; i < N; i++) { s += (i + 5 < N ? bl[j * N + i + 5] : 0) - (i - 6 >= 0 ? bl[j * N + i - 6] : 0); if (i >= 0) b2[j * N + i] = s / 11; } } for (let i = 0; i < N; i++) { let s = 0; for (let j = -5; j < EH; j++) { s += (j + 5 < EH ? b2[(j + 5) * N + i] : 0) - (j - 6 >= 0 ? b2[(j - 6) * N + i] : 0); if (j >= 0) bl[j * N + i] = s / 11; } } }
    for (let j = 0, k = 0; j < EH; j++) for (let i = 0; i < N; i++, k++) h[k * 4] = i && j && i < N - 1 && j < EH - 1 ? bl[k] * 255 : 0; T.tT.put(h); T.tT.mips();
  }
  // 把水沟的高低和纹路烤出来，再读一份回来给走路和水蝇用。quick：日子飞快走的时候，用小一号的图凑合
  grow(s, quick = false) {
    this.fields(s); const { G, gl, T, bake, tall } = this, u = { tG: T.tG, uA: T.uA, uB: T.uB, uC: T.uC, uE: this.small[3], sB: this.small[1], sC: this.small[2], level: s.level, full: FULL, air: this.air, sun: this.sun }; this.big ||= [T.tH, T.tN, T.tQ];
    if (quick) { this.tiny ||= (k => [G.tex('rg16f', this.bw / k, Math.round(this.bh / k), { mip: true }), G.tex('rgba8', this.bw / k, Math.round(this.bh / k), { mip: true, sharp: 8 }), tall && G.tex('rgba8', this.bw / k, Math.round(this.bh / k), { mip: true, sharp: 8 })])(this.light ? 4 : 2); [T.tH, T.tN] = this.tiny; } else [T.tH, T.tN] = this.big; if (tall) { T.tQ = (quick ? this.tiny : this.big)[2]; T.tL = T.tH; } if (!quick) bake('lic', T.tK, u); bake('height', tall ? [T.tH, T.tQ] : T.tH, { ...u, tK: T.tK }); bake('relief', T.tN, { ...u, tH: T.tH }); if (quick) return;
    const w = this.gw = 2048, h = this.gh = Math.round(w * LZ / LX), t = G.tex('rgba8', w, h), f = G.fbo([t]), d = new Uint8Array(w * h * 4), read = top => { G.to(f); this.P.pack.use({ tH: T.tH, top }); G.full(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); const o = new Float32Array(w * h); for (let k = 0; k < o.length; k++) o[k] = (d[k * 4] + (d[k * 4 + 1] + d[k * 4 + 2] / 255) / 255) / 255 * 3 - 2; return o; }; this.H = read(0); this.Y = tall ? read(1) : null; f.free(); t.free(); if (!this.tS) for (const n of ['tS', 'tM']) { const g = G.fbo([T[n]]), q = this[n] = new Uint8Array(1024 * 1024 * 4); G.to(g); gl.readPixels(0, 0, 1024, 1024, gl.RGBA, gl.UNSIGNED_BYTE, q); g.free(); }
  }
  relief() { const { T } = this; this.bake('relief', T.tN, { tG: T.tG, tH: T.tH, sun: this.sun }); } // 只有太阳挪了的时候，重算哪儿晒得到
  inside(x, z) { return x > X0 + .03 && x < X0 + LX - .03 && z > Z0 + .03 && z < Z0 + LZ - .03; }
  ground(x, z, H = this.H) { const { gw: w, gh: h } = this, a = clamp((x - X0) / LX * w - .5, 0, w - 1.001), b = clamp((z - Z0) / LZ * h - .5, 0, h - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * w + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v; }
  // 加上着色器里那层更细的起伏（ground.js 的 fine），差不到半毫米
  skin(x, z) {
    if (this.place.skin) return this.place.skin(this, x, z);
    const pick = (d, u, v, c) => { u = (u - Math.floor(u)) * 1024 - .5; v = (v - Math.floor(v)) * 1024 - .5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (p, q) => d[((q & 1023) * 1024 + (p & 1023)) * 4 + c]; return ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 255; };
    const T = this.at(x, z, 2, 0), th = this.at(x, z, 1, 2), mat = smooth(.15, .5, Math.max(this.at(x, z, 1, 0), this.at(x, z, 1, 1))), q = z - 2.625 * (.47 + .075 * Math.sin(x / 6 * 5 + .4)), g = pick(this.tS, x / .6, z / .6, 3), f = pick(this.tM, x / .32, q / .32, 0), n = pick(this.tM, x / .32, q / .32, 1);
    const h = this.ground(x, z), dry = smooth(-.02, .2, (h - this.water(x, z)) / HU); return h + (g - .3) * .0052 * (1 - mat) + mat * ((f - .5) * .0016 * smooth(36, 50, T) * (1 - .8 * dry) + (n - .4) * .0044 * (1 - smooth(40, 56, T)) * smooth(.05, .4, th));
  }
  // 查模型的数：第几张表、第几个数。表 0 是 水温 水深 流量 幼虫，1 是 薄膜 底毯 厚度 细丝，2 是 住惯的水温 流向 沟底
  at(x, z, sheet, c) { const u = clamp((x - X0) / CELL - .5, 0, EW - 1.001), v = clamp((z - Z0) / CELL - .5, 0, EH - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, f = this.raw[sheet], k = (j * EW + i) * 4 + c, w = EW * 4; return (f[k] * (1 - a) + f[k + 4] * a) * (1 - b) + (f[k + w] * (1 - a) + f[k + w + 4] * a) * b; }
  water(x, z) { return this.Y ? this.ground(x, z, this.Y) : base(x) + this.s.level * HU; } // 水面有多高

  resize() {
    const { G, gl, canvas: c } = this, d = Math.min(window.devicePixelRatio || 1, 2) * this.scale, w = Math.max(16, Math.round(c.clientWidth * d)), h = Math.max(16, Math.round(c.clientHeight * d)); if (this.w === w && this.h === h) return; c.width = this.w = w; c.height = this.h = h;
    for (const f of this.sized || []) { f.free(); for (const t of f.colors || []) t.free(); if (f.depth) f.depth.free(); } const tex = (k, W, H, o) => G.tex(k, Math.max(2, W | 0), Math.max(2, H | 0), o), S = this.S = {};
    S.ms = G.msaa(w, h, this.samples ?? 4); S.a = G.fbo([tex('hdr', w, h)], tex('depth', w, h)); S.b = G.fbo([tex('hdr', w, h)]); S.steam = G.fbo([tex('half4', w / 3, h / 3)]); S.soft = G.fbo([tex('half4', w / 2, h / 2)]); S.glow = []; for (let i = 0, a = w / 2, b = h / 2; i < 6 && b > 6; i++, a /= 2, b /= 2) S.glow.push(G.fbo([tex('hdr', a, b)])); this.sized = [S.ms, S.a, S.b, S.steam, S.soft, ...S.glow];
  }

  // cam: { eye, dir, fov, focus:[x,y,z], lean: 0 站着 … 1 蹲着 … 2 贴近 }
  render(cam, time, dt) {
    const { G, gl, P, T, S, s, tall } = this, near = .025, far = 260, asp = this.w / this.h, V = m4.look(cam.eye, cam.dir), pr = m4.persp(cam.fov, asp, near, far), vp = this.vp = m4.mul(pr, V), ivp = this.ivp = invert(vp), dist = Math.hypot(...v3.sub(cam.focus, cam.eye));
    const close = this.close = clamp((cam.lean - .35) * 2), c2 = cam.focus, half = cam.lean > 1.4 ? .55 : .95, texel = half * 2 / 1024, SUN = this.sun, lv0 = m4.look([0, 0, 0], SUN.map(v => -v)), q = m4.apply(lv0, c2), sx = Math.round(q[0] / texel) * texel, sy = Math.round(q[1] / texel) * texel, l2 = m4.look([0, 0, 0], SUN.map(v => -v)); l2[12] = -sx; l2[13] = -sy; l2[14] = -q[2] - 3; const m2 = m4.mul(m4.ortho(half, half, .1, 6), l2);
    const U = this.U = { ...T, vp, ivp, eye: cam.eye, time: time % 3600, level: s.level, air: this.air, gloom: this.gloom || 0, sun: this.sun, beam: this.beam, day: this.day, torch: [...cam.dir, this.torch], grit: this.grit, fizz: this.fizz, milk: this.milk, lampAt: [cam.eye[0], cam.eye[1] + .06, cam.eye[2]], sh1: this.sh[0].depth, sh2: this.sh[1].depth, m1: this.m1, m2, close, rocks: this.rocks, size: [this.w, this.h], spring: s.eyes, tR: this.wave[0].colors[0], seed: Math.random() * 100 };
    gl.disable(gl.BLEND);
    // 水波走一步
    const poke = new Float32Array(24); this.pokes.splice(0, 6).forEach((p, i) => poke.set(p, i * 4)); for (let n = 0, m = Math.min(3, Math.max(1, Math.round(dt * 60))); n < m; n++) { G.to(this.wave[1]); P.wave.use(U, { src: this.wave[0].colors[0], poke: n ? new Float32Array(24) : poke }); G.full(); this.wave.reverse(); } U.tR = this.wave[0].colors[0];
    // 影子。大的那张只在石头动过以后重画
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); for (let i = 0; i < 2; i++) { if (!i && this.stale === false) continue; G.to(this.sh[i]); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); if (i && !close) continue; for (const t of this.things) if (t.shade && (!i || t.shade !== 1) && (i || t.shade !== 2)) t.draw({ ...U, vp: i ? m2 : this.m1, eye: v3.add(c2, SUN, 40) }, true); } this.stale = false; gl.disable(gl.POLYGON_OFFSET_FILL);
    // 不透明的
    G.to(S.ms); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); for (const t of this.things) if (!t.late) t.draw(U, false);
    let hole = [0, 0, 0, 0]; if (cam.lean > .55 && this.inside(c2[0], c2[2])) { const g = cam.lean > 1.5 ? .0016 : cam.lean > 1.15 ? .0030 : .0058, n = 199.5 * g; hole = [Math.round(c2[0] / g) * g, Math.round(c2[2] / g) * g, n * .985, 0]; P.ground.use(U, { patchAt: [hole[0], hole[1], g, 199.5], lod: 0, hole: [0, 0, 0, 0] }); this.patch.draw(); }
    P.ground.use(U, { patchAt: [0, 0, 0, 0], lod: 1.6, hole }); this.inner[this.light ? 1 : 0].draw(); P.land.use(U); this.outer.draw(); for (const t of this.things) if (t.late) t.draw(U, false);
    P.sky.use(U); G.full(); G.blit(S.ms, S.a, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
    // 水：看着刚才画好的水底来画
    G.blit(S.a, S.b, gl.COLOR_BUFFER_BIT); G.to(S.b); P.water.use(U, { bg: S.a.colors[0], bgz: S.a.depth }); if (tall) G.full(); else this.sea.draw();
    // 热气、光晕、虚化
    G.to(S.steam); P.steam.use(U, { bgz: S.a.depth }); G.full(); let src = S.b.colors[0]; P.down.use(); for (const f of S.glow) { G.to(f); P.down.use({ src }); G.full(); src = f.colors[0]; } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); for (let i = S.glow.length - 1; i > 0; i--) { G.to(S.glow[i - 1]); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); P.rise.use({ src: S.glow[i].colors[0], k: .62 }); G.full(); } gl.disable(gl.BLEND);
    const dof = clamp((cam.lean - .8) * 1.6); if (dof) { G.to(S.soft); P.blur.use(U, { src: S.b.colors[0], bgz: S.a.depth, clip: [near, far], lens: [dist, .8 + 1.1 * clamp(cam.lean - 1), (.010 + .008 * clamp(cam.lean - 1)) * Math.min(1, .4 + .6 * asp)] }); G.full(); }
    G.to(null, this.w, this.h); P.final.use(U, { src: S.b.colors[0], glow: S.glow[0].colors[0], steam: S.steam.colors[0], soft: S.soft.colors[0], dof, expo: this.expo ?? .62 }); G.full();
  }
}
export function invert(m) {
  const o = new Float32Array(16), a = [...m], b = Array.from({ length: 16 }, (_, i) => i % 5 ? 0 : 1); for (let i = 0; i < 4; i++) { let p = i; for (let r = i + 1; r < 4; r++) if (Math.abs(a[i * 4 + r]) > Math.abs(a[i * 4 + p])) p = r; for (let c = 0; c < 4; c++) { [a[c * 4 + i], a[c * 4 + p]] = [a[c * 4 + p], a[c * 4 + i]]; [b[c * 4 + i], b[c * 4 + p]] = [b[c * 4 + p], b[c * 4 + i]]; } const d = a[i * 4 + i]; for (let c = 0; c < 4; c++) { a[c * 4 + i] /= d; b[c * 4 + i] /= d; } for (let r = 0; r < 4; r++) if (r !== i) { const f = a[i * 4 + r]; for (let c = 0; c < 4; c++) { a[c * 4 + r] -= f * a[c * 4 + i]; b[c * 4 + r] -= f * b[c * 4 + i]; } } } o.set(b); return o;
}
